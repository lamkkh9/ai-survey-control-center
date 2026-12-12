import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock,patch
import requests
from app.provider_http import ProviderGate,tikwm_get,validate_proxy_url,ProviderRateLimited

class ProviderHttpTests(unittest.TestCase):
 def setUp(self):
  self.proxy=patch('app.provider_http.next_proxy',return_value=None);self.proxy.start();self.addCleanup(self.proxy.stop)
 def test_shared_file_enforces_one_second_even_between_instances_and_on_failure(self):
  with TemporaryDirectory() as folder:
   now=[1000.0];times=[]
   def sleep(seconds):now[0]+=seconds
   a=ProviderGate(Path(folder)/'rate.sqlite',clock=lambda:now[0],sleep=sleep)
   b=ProviderGate(Path(folder)/'rate.sqlite',clock=lambda:now[0],sleep=sleep)
   for gate in [a,b,a]:gate.call(lambda:times.append(now[0]))
   self.assertGreaterEqual(times[1]-times[0],1)
   self.assertGreaterEqual(times[2]-times[1],1)
   a.defer(10);b.call(lambda:times.append(now[0]));self.assertGreaterEqual(times[-1]-times[-2],10)
 def test_proxy_validation_and_retry_after_do_not_rotate_or_leak_credentials(self):
  self.assertEqual(validate_proxy_url('http://user:pass@localhost:8080'),'http://user:pass@localhost:8080')
  for value in ['socks5://host:1','http://host:99999','http://host/path','http://host?x=1']:
   with self.assertRaises(ValueError):validate_proxy_url(value)
  limited=Mock(status_code=429,headers={'Retry-After':'7'})
  good=Mock(status_code=200);good.json.return_value={'code':0,'data':{'play_count':1}}
  with patch('app.provider_http.gate') as gate,patch('app.provider_http.requests.get',side_effect=[limited,good]) as get:
   gate.call.side_effect=lambda request:request()
   self.assertIs(tikwm_get('https://vt.tiktok.com/test/', 'http://u:p@proxy.test:8080'),good)
   gate.defer.assert_called_once_with(7)
   self.assertEqual(get.call_args.kwargs['proxies']['https'],'http://u:p@proxy.test:8080')
   self.assertFalse(get.call_args.kwargs['allow_redirects'])
 def test_rate_limit_payload_is_error_not_banned_or_zero(self):
  limited=Mock(status_code=200);limited.json.return_value={'code':-1,'msg':'Free API requests are too frequent'}
  with patch('app.provider_http.gate') as gate,patch('app.provider_http.requests.get',return_value=limited):
   gate.call.side_effect=lambda request:request()
   with self.assertRaises(ProviderRateLimited):tikwm_get('https://vt.tiktok.com/test/')
   self.assertEqual(gate.defer.call_count,2)

  import tool_check_view as tool
  with patch.object(tool,'tikwm_get',side_effect=ProviderRateLimited('limited')),patch.object(tool,'log'):
   self.assertEqual(tool.get_real_tiktok_views('https://vt.tiktok.com/test/'),(-1,'ERROR'))
