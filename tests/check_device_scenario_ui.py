import json
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
def main():
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT/'dist')))
 Thread(target=server.serve_forever,daemon=True).start()
 items=[{'id':'1','name':'Scenario A','updated_at':'2026-10-28T00:00:00'},{'id':'2','name':'Scenario B','updated_at':'2026-10-28T00:00:00'}]
 devices=[{'id':1,'device_id':'ABC123','device_name':'Điện thoại A','status':'ACTIVE','battery':90},{'id':2,'device_id':'ABC456','device_name':'Samsung B','status':'OFFLINE','battery':30}]
 deletes=[];confirm={'cancel':False};fail={'value':True};errors=[]
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(headless=True,channel='chrome');page=browser.new_page(viewport={'width':1600,'height':1000});page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('dialog',lambda d:d.dismiss() if d.type=='confirm' and confirm['cancel'] else d.accept())
   def route_api(route):
    path=urlsplit(route.request.url).path
    if path=='/api/v1/device/list':payload=devices
    elif path=='/api/v1/scenario/list':payload=items
    elif '/scenario/get/' in path:
     ident=path.rsplit('/',1)[-1];item=next(x for x in items if x['id']==ident)
     payload={**item,'document':{'schemaVersion':2,'id':ident,'name':item['name'],'variables':[],'nodes':[{'id':'s','type':'START'},{'id':'e','type':'END'}],'edges':[{'from':'s','to':'e','fromPort':'TRUE'}]}}
    elif '/scenario/delete/' in path:
     deletes.append(route.request.url)
     if fail['value']:
      route.fulfill(status=409,content_type='application/json',body=json.dumps({'detail':'Kịch bản có lượt đang chạy'}));return
     ident=path.rsplit('/',1)[-1];items[:]=[x for x in items if x['id']!=ident];payload={'status':'success'}
    else:payload=[]
    route.fulfill(status=200,content_type='application/json',body=json.dumps(payload))
   page.route('**/api/**',route_api);page.goto(f'http://127.0.0.1:{server.server_port}')
   page.get_by_text('Devices',exact=True).first.click()
   page.get_by_label('Tìm thiết bị').fill('dien thoai')
   expect(page.get_by_role('button',name='Điện thoại A',exact=True)).to_be_visible();expect(page.get_by_role('button',name='Samsung B',exact=True)).to_have_count(0)
   page.get_by_label('Tìm thiết bị').fill('abc');page.get_by_label('Lọc trạng thái thiết bị').select_option('OFFLINE')
   expect(page.get_by_role('button',name='Samsung B',exact=True)).to_be_visible();expect(page.get_by_role('button',name='Điện thoại A',exact=True)).to_have_count(0)
   page.get_by_label('Tìm thiết bị').fill('no match');expect(page.get_by_role('status')).to_contain_text('Không có thiết bị')
   page.get_by_role('button',name='Xóa bộ lọc').click();expect(page.get_by_role('button',name='Điện thoại A',exact=True)).to_be_visible()
   page.get_by_text('Kịch bản',exact=True).first.click()
   selector=page.get_by_label('Chọn kịch bản');expect(selector).to_have_value('1')
   button=page.get_by_role('button',name='Xóa kịch bản đang mở',exact=True)
   confirm['cancel']=True;button.click();assert not deletes
   confirm['cancel']=False;button.click();expect(selector).to_have_value('1');assert len(deletes)==1
   fail['value']=False;button.click();expect(selector).to_have_value('2');assert 'expectedUpdatedAt=' in deletes[-1]
   button.click();expect(selector).to_have_value('__new__');expect(button).to_be_disabled()
   assert not items and not errors,errors
   browser.close();print('PASS: accent/id/status filters, empty/reset; delete cancel, conflict preserves draft, delete next/last, version sent.')
 finally:server.shutdown();server.server_close()
if __name__=='__main__':main()
