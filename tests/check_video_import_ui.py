import json
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
def main():
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT/'dist')))
 Thread(target=server.serve_forever,daemon=True).start()
 videos=[{'id':1,'video_id':'123','url':'https://www.tiktok.com/@demo/video/123','status':'PROCESSING','initial_views':10,'requested_views':100,'target_views':110,'current_views':10},{'id':2,'video_id':'123','url':'https://www.tiktok.com/@demo/video/123?share=1','status':'PROCESSING','initial_views':10,'requested_views':200,'target_views':210,'current_views':10},{'id':3,'video_id':'456','url':'https://www.tiktok.com/@demo/video/456','status':'COMPLETED','current_views':99,'target_views':99}]
 posts=[];done={'value':False};errors=[]
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(headless=True,channel='chrome');page=browser.new_page(viewport={'width':1440,'height':1000});page.on('pageerror',lambda e:errors.append(str(e)))
   def route_api(route):
    path=urlsplit(route.request.url).path
    if path=='/api/v1/video/list':payload=videos
    elif path=='/api/v1/video/import-jobs' and route.request.method=='POST':
     posts.append(route.request.post_data_json);payload={'id':'job'+str(len(posts)),'status':'QUEUED','checked':0,'total':2,'duplicates':0}
     route.fulfill(status=202,content_type='application/json',body=json.dumps(payload));return
    elif path.endswith('/import-jobs/job1'):
     payload={'id':'job1','status':'RUNNING','checked':1,'total':2,'duplicates':1}
     if done['value']:
      payload.update(status='SUCCEEDED',result={'count':1,'skipped_duplicates':1,'message':'Đã thêm 1 video, bỏ qua 1 video trùng.'})
      if len(videos)==3:videos.append({'id':4,'video_id':'789','url':'https://www.tiktok.com/@demo/video/789','initial_views':321,'requested_views':1000,'target_views':1321,'current_views':321,'status':'PROCESSING'})
    elif path.endswith('/import-jobs/job2'):payload={'id':'job2','status':'FAILED','error':'Không lấy được view; chưa lưu video nào','checked':0,'total':1,'duplicates':0}
    else:payload=[]
    route.fulfill(status=200,content_type='application/json',body=json.dumps(payload))
   page.route('**/api/**',route_api);page.goto(f'http://127.0.0.1:{server.server_port}')
   page.get_by_role('button',name='Videos',exact=True).click()
   expect(page.locator('tbody tr')).to_have_count(3)
   page.get_by_label('Chỉ video trùng',exact=False).check();expect(page.locator('tbody tr')).to_have_count(2)
   page.get_by_label('Chỉ video trùng',exact=False).uncheck()
   page.get_by_role('button',name='Import Video Mới',exact=False).click()
   page.get_by_label('Danh sách link video nhập').fill('https://www.tiktok.com/@demo/video/123|100\nhttps://www.tiktok.com/@demo/video/789|1000')

   page.get_by_role('button',name='Xác Nhận Thêm Video').click()
   expect(page.get_by_role('button',name='Đang lấy lượt xem',exact=False)).to_be_disabled()
   page.reload();page.get_by_role('button',name='Videos',exact=True).click()
   page.get_by_text('Đang kiểm tra:',exact=False).wait_for()
   assert len(posts)==1
   done['value']=True
   page.get_by_text('Đã thêm 1 video, bỏ qua 1 video trùng.',exact=True).wait_for()
   expect(page.locator('tbody tr')).to_have_count(4)
   assert 'proxy_url' not in posts[0]
   assert page.evaluate("sessionStorage.getItem('video_import_job')") is None
   page.get_by_label('Danh sách link video nhập').fill('https://www.tiktok.com/@demo/video/999|100')
   page.get_by_role('button',name='Xác Nhận Thêm Video').click()
   page.get_by_role('alert').filter(has_text='Không lấy được view').wait_for()
   expect(page.get_by_label('Danh sách link video nhập')).to_have_value('https://www.tiktok.com/@demo/video/999|100')
   assert len(videos)==4 and not errors,errors
   browser.close();print('PASS: existing duplicates filter, proxy input, background progress/reload without duplicate POST, count refresh, failure preserves input.')
 finally:server.shutdown();server.server_close()
if __name__=='__main__':main()
