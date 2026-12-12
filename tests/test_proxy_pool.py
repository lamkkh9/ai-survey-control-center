import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import urlsplit,unquote
from fastapi import FastAPI
from app import proxy_pool,security
from app.routers import settings
from app.proxy_pool import parse_proxy_lines,save_proxies,proxy_summary,next_proxy
from test_system_hardening import ASGIClient

class ProxyPoolTests(unittest.TestCase):
 def setUp(self):
  self.tmp=TemporaryDirectory();self.root=Path(self.tmp.name)
  self.file=patch.object(proxy_pool,'PROXY_FILE',self.root/'proxies.json');self.file.start()
 def tearDown(self):self.file.stop();self.tmp.cleanup()
 def test_formats_encoding_dedup_rotation_and_persistence(self):
  text='1.2.3.4:8080:user:p@ss:#%\n5.6.7.8:3128\n1.2.3.4:8080:user:p@ss:#%'
  parsed=parse_proxy_lines(text);self.assertEqual(len(parsed),2)
  self.assertEqual(unquote(urlsplit(parsed[0]).password),'p@ss:#%')
  summary=save_proxies(text);self.assertEqual(summary['count'],2)
  self.assertNotIn('p@ss',json.dumps(summary));self.assertNotIn('user',json.dumps(summary))
  db=self.root/'rate.sqlite'
  self.assertEqual([next_proxy(db) for _ in range(3)],[parsed[0],parsed[1],parsed[0]])
  self.assertEqual(proxy_summary()['count'],2)
  self.assertEqual(save_proxies('')['count'],0);self.assertIsNone(next_proxy(db))
 def test_invalid_input_reports_line_without_password_and_keeps_old_list(self):
  save_proxies('1.2.3.4:80')
  for text in ['1.2.3.4:80:user','1.2.3.4:65536:user:SECRET','http://host:80','1.2.3.4:80::SECRET']:
   with self.assertRaises(ValueError) as caught:save_proxies(text)
   self.assertIn('Dòng 1',str(caught.exception));self.assertNotIn('SECRET',str(caught.exception))
   self.assertEqual(proxy_summary()['count'],1)
  (self.root/'proxies.json').write_text('broken',encoding='utf-8')
  with self.assertRaisesRegex(ValueError,'Không đọc được'):next_proxy(self.root/'rate.sqlite')
 def test_api_is_admin_only_and_client_settings_never_receive_credentials(self):
  app=FastAPI();app.include_router(settings.router);client=ASGIClient(app)
  with patch.multiple(security,ADMIN_API_KEY='admin',DEVICE_API_KEY='device'):
   self.assertEqual(client.get('/api/v1/setting/view-proxies',headers={'X-Device-Key':'device'}).status_code,401)
   self.assertEqual(client.request('PUT','/api/v1/setting/view-proxies',json={'proxies_text':'1.2.3.4:80:u:SECRET'}).status_code,401)
   result=client.request('PUT','/api/v1/setting/view-proxies',json={'proxies_text':'1.2.3.4:80:u:SECRET'},headers={'X-Admin-Key':'admin'})
   self.assertEqual(result.status_code,200);self.assertEqual(result.json()['count'],1);self.assertNotIn('SECRET',str(result.json()))
   self.assertNotIn('SECRET',str(client.get('/api/v1/setting/view-proxies',headers={'X-Admin-Key':'admin'}).json()))
 def test_provider_uses_saved_pool_and_explicit_override_without_password_in_headers(self):
  import app.provider_http as provider
  from unittest.mock import Mock
  save_proxies('1.2.3.4:80:u:SECRET')
  response=Mock(status_code=200);response.json.return_value={'code':0}
  with patch.object(provider,'gate') as gate,patch.object(provider.requests,'get',return_value=response) as get:
   gate.path=self.root/'rate.sqlite';gate.call.side_effect=lambda request:request()
   provider.tikwm_get('https://vt.tiktok.com/demo/')
   self.assertEqual(get.call_args.kwargs['proxies']['https'],'http://u:SECRET@1.2.3.4:80')
   self.assertNotIn('SECRET',str(get.call_args.kwargs['headers']))
   provider.tikwm_get('https://vt.tiktok.com/demo/','http://override.test:8080')
   self.assertEqual(get.call_args.kwargs['proxies']['https'],'http://override.test:8080')

 def test_remote_check_endpoint_keeps_proxy_secrets_on_server(self):
  from app.routers import tools
  from app.tiktok_metadata import TikTokMetadata,VideoLookupError
  app=FastAPI();app.include_router(tools.router);client=ASGIClient(app)
  with patch.multiple(security,ADMIN_API_KEY='admin',DEVICE_API_KEY='device'),patch('app.tiktok_metadata.fetch_tiktok_metadata',return_value=TikTokMetadata('123',12)) as lookup:
   body={'url':'https://vt.tiktok.com/demo/'}
   self.assertEqual(client.post('/api/v1/tool/check-video-view',json=body).status_code,401)
   result=client.post('/api/v1/tool/check-video-view',json=body,headers={'X-Device-Key':'device'})
   self.assertEqual(result.json(),{'video_id':'123','current_views':12});self.assertEqual(lookup.call_count,1)
  with patch.multiple(security,ADMIN_API_KEY='admin',DEVICE_API_KEY='device'),patch('app.tiktok_metadata.fetch_tiktok_metadata',side_effect=VideoLookupError('failed')):
   self.assertEqual(client.post('/api/v1/tool/check-video-view',json=body,headers={'X-Device-Key':'device'}).status_code,502)
