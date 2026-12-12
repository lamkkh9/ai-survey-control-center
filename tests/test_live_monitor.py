import http.client
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import threading
import unittest
from unittest.mock import patch
from http.server import ThreadingHTTPServer

from scripts.live_monitor import Monitor, choose_device, select_device, handler_for, jpeg_frames


class LiveMonitorTests(unittest.TestCase):
    def test_requires_unambiguous_authorized_device(self):
        listing = 'List of devices attached\none\tdevice\ntwo\tunauthorized\nthree\toffline\n'
        self.assertEqual(choose_device(listing), 'one')
        with self.assertRaises(ValueError): choose_device(listing, 'two')
        with self.assertRaises(ValueError): choose_device('List of devices attached\n')
        with self.assertRaises(ValueError): choose_device('one device\ntwo device\n')
        self.assertEqual(choose_device('one device\ntwo device\n', 'two'), 'two')

    def test_video_frames_survive_arbitrary_pipe_boundaries(self):
        frames = [b'\xff\xd8first\xff\xd9', b'\xff\xd8second\xff\xd9']
        stream = b'noise' + b''.join(frames) + b'\xff\xd8unfinished'
        for size in (1, 2, 5, 100):
            self.assertEqual(list(jpeg_frames(stream[i:i+size] for i in range(0, len(stream), size))), frames)

    def test_app_restart_does_not_reuse_monitor_log_cursor(self):
        with TemporaryDirectory() as folder:
            monitor = Monitor('demo', 'adb', 'ffmpeg', Path(folder))
            monitor.event({'source': 'app', 'seq': 1, 'message': 'first process', 'running': True})
            monitor.event({'source': 'app', 'seq': 1, 'message': 'new process', 'running': False})
            self.assertEqual([event['cursor'] for event in monitor.events], [1, 2])
            self.assertEqual(monitor.snapshot()['app']['message'], 'new process')
            saved = [json.loads(line) for line in (Path(folder) / 'events.jsonl').read_text(encoding='utf-8').splitlines()]
            self.assertEqual(len(saved), 2)

    def test_http_is_token_protected_read_only_and_does_not_allow_dns_rebinding(self):
        with TemporaryDirectory() as folder:
            monitor = Monitor('demo', 'adb', 'ffmpeg', Path(folder))
            monitor.frame = b'\xff\xd8frame\xff\xd9'
            monitor.event({'source': 'app', 'message': 'step', 'running': True})
            server = ThreadingHTTPServer(('127.0.0.1', 0), handler_for(monitor, 'synthetic-token'))
            server.daemon_threads = True
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            def request(path, method='GET', headers=None):
                conn = http.client.HTTPConnection('127.0.0.1', server.server_port, timeout=3)
                try:
                    conn.request(method, path, headers=headers or {})
                    response = conn.getresponse()
                    return response.status, response.read()
                finally:
                    conn.close()
            try:
                self.assertEqual(request('/api/status')[0], 403)
                self.assertEqual(request('/api/status?token=wrong')[0], 403)
                self.assertEqual(request('/api/status?token=synthetic-token', headers={'Host': 'untrusted.example'})[0], 403)
                status, body = request('/api/status?token=synthetic-token')
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(body)['serial'], 'demo')
                self.assertEqual(request('/api/logs?token=synthetic-token&after=1')[1], b'[]')
                self.assertEqual(request('/frame.jpg?token=synthetic-token')[1], monitor.frame)
                self.assertEqual(request('/../private?token=synthetic-token')[0], 404)
                self.assertEqual(request('/api/start?token=synthetic-token', 'POST')[0], 404)
            finally:
                server.shutdown(); server.server_close(); monitor.close(); thread.join(timeout=3)

    def test_connection_errors_distinguish_unauthorized_offline_and_wifi(self):
        for listing, expected in [('one unauthorized', 'Allow USB debugging'), ('one offline', 'offline'), ('List of devices attached\n', 'Wi-Fi')]:
            with self.assertRaisesRegex(ValueError, expected): choose_device(listing)
        with self.assertRaisesRegex(ValueError, 'Cho phép gỡ lỗi USB'): choose_device('one unauthorized', 'one')

    def test_launcher_can_retry_and_choose_without_switching_silently(self):
        with patch('scripts.live_monitor.subprocess.check_output', side_effect=[b'List of devices attached\n', b'one device\ntwo device\n', b'one device\ntwo device\n']), patch('builtins.input', side_effect=['', '2']), patch('builtins.print'):
            self.assertEqual(select_device('adb', interactive=True), 'two')
        with patch('scripts.live_monitor.subprocess.check_output', return_value=b'one device\n'), patch('builtins.input', return_value='q'), patch('builtins.print'):
            with self.assertRaisesRegex(ValueError, 'Đã dừng'): select_device('adb', requested='another', interactive=True)
