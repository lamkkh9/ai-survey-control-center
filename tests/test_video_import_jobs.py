import threading
import time
import unittest
from unittest.mock import patch
from app.video_import_jobs import ImportJobs
from app.routers.videos import VideoBatchImportRequest
from fastapi import HTTPException
from contextlib import nullcontext

class ImportJobTests(unittest.TestCase):
 def test_progress_and_result_omit_proxy_and_failure_does_not_echo_secret(self):
  jobs=ImportJobs()
  try:
   req=VideoBatchImportRequest(videos_data=['https://vt.tiktok.com/demo/|100'],proxy_url='http://u:private@proxy.test:80')
   def worker(req,db,progress):
    progress(1,1,0);return {'count':1,'message':'done'}
   job=jobs.submit(req,worker,lambda:nullcontext(None))
   for _ in range(100):
    state=jobs.snapshot(job['id'])
    if state['status']=='SUCCEEDED':break
    time.sleep(.01)
   self.assertEqual(state['status'],'SUCCEEDED');self.assertEqual(state['checked'],1)
   self.assertNotIn('private',str(state));self.assertIsNone(req.proxy_url)
   def fail(*args):raise RuntimeError('private credential must stay hidden')
   job=jobs.submit(req,fail,lambda:nullcontext(None))
   for _ in range(100):
    state=jobs.snapshot(job['id'])
    if state['status']=='FAILED':break
    time.sleep(.01)
   self.assertEqual(state['status'],'FAILED');self.assertNotIn('private',str(state))
  finally:jobs.pool.shutdown(wait=True)
 def test_queue_is_bounded_and_unknown_job_is_404(self):
  jobs=ImportJobs();block=threading.Event()
  try:
   req=VideoBatchImportRequest(videos_data=['https://vt.tiktok.com/demo/|100'])
   def wait(*args):block.wait(3);return {}
   for _ in range(8):jobs.submit(req.model_copy(deep=True),wait,lambda:nullcontext(None))
   with self.assertRaises(HTTPException) as caught:jobs.submit(req,wait,lambda:nullcontext(None))
   self.assertEqual(caught.exception.status_code,429)
   with self.assertRaises(HTTPException) as caught:jobs.snapshot('unknown')
   self.assertEqual(caught.exception.status_code,404)
  finally:block.set();jobs.pool.shutdown(wait=True)

 def test_job_routes_require_admin_and_do_not_expose_publisher_access(self):
  from fastapi import FastAPI
  from app import security
  from app.routers import videos
  from test_system_hardening import ASGIClient
  app=FastAPI();app.include_router(videos.router);client=ASGIClient(app)
  with patch.multiple(security,ADMIN_API_KEY='admin',DEVICE_API_KEY='device'),patch.object(videos.jobs,'submit',return_value={'id':'job','status':'QUEUED'}) as submit,patch.object(videos.jobs,'snapshot',return_value={'id':'job','status':'RUNNING'}):
   body={'videos_data':['https://vt.tiktok.com/demo/|100']}
   self.assertEqual(client.post('/api/v1/video/import-jobs',json=body,headers={'X-Device-Key':'device'}).status_code,401)
   self.assertEqual(client.get('/api/v1/video/import-jobs/job').status_code,401)
   self.assertEqual(client.post('/api/v1/video/import-jobs',json=body,headers={'X-Admin-Key':'admin'}).status_code,202)
   self.assertEqual(client.get('/api/v1/video/import-jobs/job',headers={'X-Admin-Key':'admin'}).json()['status'],'RUNNING')
   self.assertEqual(submit.call_count,1)
