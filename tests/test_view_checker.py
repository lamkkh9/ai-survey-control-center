import unittest
from unittest.mock import Mock, patch
import tool_check_view as tool

def response(payload):
    result = Mock(status_code=200)
    result.json.return_value = payload
    return result

class ViewCheckerTests(unittest.TestCase):
    def test_windows_launcher_whitespace_is_removed_before_request(self):
        dirty = '  http://127.0.0.1:9999/api/v1 \r\n'
        with patch.object(tool.requests, 'get', return_value=response({'videos': []})) as get:
            self.assertEqual(tool.find_working_backend_url(dirty), 'http://127.0.0.1:9999/api/v1')
        self.assertEqual(get.call_args.args[0], 'http://127.0.0.1:9999/api/v1/video/uncompleted')
        self.assertEqual(tool.normalize_backend_url('http://localhost:9999/api/v1/ '), 'http://localhost:9999/api/v1')
        self.assertEqual(tool.normalize_backend_url(' '), 'http://192.168.100.6/api/v1')

    def test_null_nonobject_and_invalid_json_do_not_crash_list(self):
        for payload in [None, [], 'html', {'videos': None}, {'videos': {}}]:
            with patch.object(tool.requests, 'get', return_value=response(payload)):
                self.assertEqual(tool.fetch_uncompleted_videos(), [])
        result = response(None)
        result.json.side_effect = ValueError('HTML')
        with patch.object(tool.requests, 'get', return_value=result):
            self.assertEqual(tool.fetch_uncompleted_videos(), [])

    def test_bad_row_does_not_skip_remaining_valid_videos(self):
        valid = {'video_id': '123', 'url': 'https://example.invalid/video/123', 'target_views': '100', 'current_views': 12}
        with patch.object(tool.requests, 'get', return_value=response({'videos': [None, {}, {**valid, 'current_views': None}, valid]})):
            items = tool.fetch_uncompleted_videos()
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['target_views'], 100)

    def test_tikwm_null_or_missing_views_preserves_existing_count(self):
        for payload in [None, {'code': 0, 'data': None}, {'code': 0, 'data': {}}, {'code': 0, 'data': {'play_count': -1}}, {'code': 0, 'data': {'play_count': True}}]:
            with patch.object(tool.requests, 'get', return_value=response(payload)):
                self.assertEqual(tool.get_real_tiktok_views('https://example.invalid'), (-1, 'ERROR'))
        with patch.object(tool.requests, 'get', return_value=response({'code': 0, 'data': {'play_count': '321'}})):
            self.assertEqual(tool.get_real_tiktok_views('https://example.invalid'), (321, 'OK'))

    def test_null_update_response_returns_failure(self):
        with patch.object(tool.requests, 'post', return_value=response(None)):
            self.assertFalse(tool.update_views_to_backend('123', 12))

    def test_probe_rejects_200_null(self):
        with patch.object(tool.requests, 'get', side_effect=[response(None), response({'videos': []})]):
            self.assertEqual(tool.find_working_backend_url('http://127.0.0.1:9999/api/v1'), 'http://localhost:9999/api/v1')

    def test_remote_tool_uses_backend_proxy_endpoint_without_receiving_credentials(self):
        with patch.object(tool.requests,'post',return_value=response({'current_views':0,'video_id':'123'})) as post,patch.object(tool,'get_real_tiktok_views') as direct:
            self.assertEqual(tool.get_real_tiktok_views_from_backend('https://vt.tiktok.com/test/'),(0,'OK'))
            self.assertTrue(post.call_args.args[0].endswith('/tool/check-video-view'))
            self.assertFalse(post.call_args.kwargs['allow_redirects']);direct.assert_not_called()
        with patch.object(tool.requests,'post',return_value=response(None)):
            self.assertEqual(tool.get_real_tiktok_views_from_backend('https://vt.tiktok.com/test/'),(-1,'ERROR'))
        with patch.object(tool.requests,'post',return_value=Mock(status_code=401)),patch.object(tool,'get_real_tiktok_views') as direct:
            self.assertEqual(tool.get_real_tiktok_views_from_backend('https://vt.tiktok.com/test/'),(-1,'ERROR'));direct.assert_not_called()


if __name__ == '__main__':
    unittest.main()
