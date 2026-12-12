import json
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
def main():
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT/'dist')));Thread(target=server.serve_forever,daemon=True).start()
 summary={'count':0,'entries':[],'environment_proxy':False};puts=[];errors=[];cancel={'value':True}
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(headless=True,channel='chrome');page=browser.new_page(viewport={'width':1440,'height':1000});page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('dialog',lambda d:d.dismiss() if d.type=='confirm' and cancel['value'] else d.accept())
   def route_api(route):
    path=urlsplit(route.request.url).path
    if path=='/api/v1/setting/view-proxies':
     if route.request.method=='PUT':
      text=route.request.post_data_json['proxies_text'];puts.append(text)
      if 'invalid' in text:
       route.fulfill(status=422,content_type='application/json',body=json.dumps({'detail':'Dòng 1: dùng ip:port hoặc ip:port:user:pass.'}));return
      summary.update(count=2 if text else 0,entries=[{'address':'1.2.3.4:8080','authenticated':True},{'address':'5.6.7.8:3128','authenticated':False}] if text else [])
     payload=summary
    elif path=='/api/v1/setting/update/1':payload={'status':'success'}
    else:payload=[]
    route.fulfill(status=200,content_type='application/json',body=json.dumps(payload))
   page.route('**/api/**',route_api);page.goto(f'http://127.0.0.1:{server.server_port}')
   page.get_by_role('button',name='Settings',exact=True).click()
   field=page.get_by_label('Danh sách proxy check view');save=page.get_by_role('button',name='Lưu danh sách proxy',exact=True)
   expect(save).to_be_disabled()
   text='1.2.3.4:8080:demo:private-secret\n5.6.7.8:3128\n1.2.3.4:8080:demo:private-secret'
   field.fill(text);save.click();page.get_by_role('status').filter(has_text='Đã lưu 2 proxy').wait_for();expect(field).to_have_value('')
   assert puts==[text]
   assert 'private-secret' not in page.evaluate('JSON.stringify({...localStorage,...sessionStorage})')
   page.get_by_role('button',name='Lưu Cấu Hình',exact=True).click();assert len(puts)==1
   page.reload();page.get_by_role('button',name='Settings',exact=True).click();expect(page.get_by_label('Danh sách proxy check view')).to_have_value('');page.get_by_text('1. 1.2.3.4:8080',exact=False).wait_for()
   clear=page.get_by_role('button',name='Xóa danh sách proxy',exact=True);clear.click();assert len(puts)==1
   cancel['value']=False;clear.click();page.get_by_role('status').filter(has_text='Đã lưu 0 proxy').wait_for();assert puts[-1]==''
   field=page.get_by_label('Danh sách proxy check view');field.fill('invalid');page.get_by_role('button',name='Lưu danh sách proxy',exact=True).click()
   page.get_by_role('alert').filter(has_text='Dòng 1').wait_for();expect(field).to_have_value('invalid')
   page.get_by_role('button',name='Videos',exact=True).click();page.get_by_role('button',name='Import Video Mới',exact=False).click()
   page.get_by_text('Proxy check view được cấu hình tại Settings',exact=False).wait_for()
   assert page.get_by_label('Proxy check view',exact=True).count()==0 and not errors,errors
   browser.close();print('PASS: multiline settings save/masked reload, separate numeric save, clear confirmation, validation preserves input, Videos uses Settings.')
 finally:server.shutdown();server.server_close()
if __name__=='__main__':main()
