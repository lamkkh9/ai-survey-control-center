import json
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT/'dist')))
    Thread(target=server.serve_forever,daemon=True).start()
    calls=[]
    inputs=[]
    states={d:{'device_id':d,'cursor':1,'source':'','requested':False,'has_frame':False,'app':None,'message':'waiting'} for d in ['A','B']}
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(channel='chrome',headless=True)
            page=browser.new_page(viewport={'width':1440,'height':1000})
            errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
            def route_api(route):
                path=route.request.url.split('/api/',1)[1]
                if path=='v1/device/list': payload=[{'id':i,'device_id':d,'device_name':'Phone '+d,'status':'ACTIVE','battery':80} for i,d in enumerate(['A','B'],1)]
                elif path.startswith('v1/monitor/'):
                    d=path.split('/')[2]; action=path.split('/')[3].split('?')[0]; calls.append((d,action))
                    if action=='input-mode':
                        states[d].update(input_enabled=route.request.post_data_json['enabled'],input_ready=route.request.post_data_json['enabled']);payload=states[d]
                    elif action=='input':
                        inputs.append((d,route.request.post_data_json));ident='cmd'+str(len(inputs));states[d]['last_input']={'id':ident,'status':'SUCCEEDED'};payload={'id':ident,'status':'QUEUED'}
                    elif action=='watch':payload={**states[d],'stream_url':'/fake-stream','ticket':'fixture'}
                    elif action=='logs':payload={'events':[{'cursor':1,'time':1000,'message':'log only '+d}] if 'after=0' in path else [],'cursor':1}
                    elif action=='request':states[d].update(requested=True,source=route.request.post_data_json['source']);payload=states[d]
                    elif action=='stop':states[d]['requested']=False;payload=states[d]
                    else:payload=states[d]
                else:payload=[]
                route.fulfill(status=200,content_type='application/json',body=json.dumps(payload))
            page.route('**/api/**',route_api)
            page.route('**/fake-stream',lambda route:route.fulfill(status=200,content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960"><rect width="540" height="960" fill="gray"/></svg>'))
            page.goto(f'http://127.0.0.1:{server.server_port}')
            page.get_by_text('Devices',exact=True).first.click()
            for d in ['A','B']:
                page.get_by_role('button',name='Phone '+d,exact=True).click()
                dialog=page.get_by_role('dialog',name='Theo dõi Phone '+d,exact=True)
                dialog.get_by_text('log only '+d,exact=False).wait_for()
                assert dialog.get_by_text('log only '+('B' if d=='A' else 'A'),exact=False).count()==0
                dialog.get_by_role('button',name='Yêu cầu chia sẻ Internet').click()
                page.wait_for_function('document.body.innerText.includes("Mở app trên điện thoại")')
                dialog.get_by_role('button',name='USB/ADB',exact=True).click()
                dialog.get_by_role('button',name='Dừng chia sẻ',exact=True).click()
                dialog.get_by_role('button',name='Đóng theo dõi').click()
            assert states['A']['source']==states['B']['source']=='adb'
            assert not states['A']['requested'] and not states['B']['requested']
            states['A']['has_frame']=True
            page.get_by_role('button',name='Phone A',exact=True).click()
            dialog=page.get_by_role('dialog',name='Theo dõi Phone A',exact=True)
            img=dialog.get_by_role('img',name='Màn hình Phone A')
            img.wait_for()
            page.wait_for_function('document.querySelector("[role=dialog] img")?.naturalWidth > 0')
            expect(dialog.get_by_role('button',name='Home',exact=True)).to_be_disabled()
            dialog.get_by_role('button',name='Bật điều khiển tay').click()
            home=dialog.get_by_role('button',name='Home',exact=True)
            expect(home).to_be_enabled()
            box=img.bounding_box()
            page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)
            expect(home).to_be_enabled(timeout=15000)
            assert inputs[-1][0]=='A' and inputs[-1][1]['action']=='tap'
            assert abs(inputs[-1][1]['x']-0.5)<0.02 and abs(inputs[-1][1]['y']-0.5)<0.02
            page.mouse.move(box['x']+box['width']/2,box['y']+box['height']*0.7)
            page.mouse.down();page.mouse.move(box['x']+box['width']/2,box['y']+box['height']*0.3,steps=5);page.mouse.up()
            expect(home).to_be_enabled(timeout=15000)
            assert inputs[-1][1]['action']=='swipe'
            dialog.get_by_label('Nội dung nhập từ xa').fill('Xin chào 123')
            dialog.get_by_role('button',name='Nhập',exact=True).click()
            expect(home).to_be_enabled(timeout=15000)
            assert inputs[-1][1]['text']=='Xin chào 123'
            home.click();expect(home).to_be_enabled(timeout=15000)
            assert inputs[-1][1]['action']=='home'
            dialog.get_by_role('button',name='Đóng theo dõi').click()
            page.wait_for_timeout(300)
            assert not states['A']['input_enabled']
            assert not errors,errors
            browser.close()
            print('PASS: device-specific modal/logs, source switching, stop, close, no browser errors; remote tap/swipe/text/Home and control revoked on close.')
    finally:server.shutdown();server.server_close()
if __name__=='__main__':main()
