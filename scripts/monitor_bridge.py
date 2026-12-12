"""Forward a USB monitor to the same backend/device used by the Android app."""
import json
import os
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit, urlunsplit, quote
from urllib.request import build_opener, HTTPRedirectHandler, Request


def backend_origin(value):
    parsed = urlsplit(value.strip())
    if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError('Backend monitor phải là địa chỉ HTTP/HTTPS, không chứa tài khoản, query hoặc fragment')
    path = parsed.path.rstrip('/')
    if path.endswith('/api/v1'):
        path = path[:-7]
    return urlunsplit((parsed.scheme, parsed.netloc, path, '', ''))


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl): return None


class BackendBridge:
    def __init__(self, monitor, backend=None, device_id=None):
        self.monitor, self.backend, self.device_id = monitor, backend, device_id
        self.opener = build_opener(NoRedirect)
        self.state = 'Chờ log nhận diện thiết bị/backend từ APK mới'
        self.after = 0
        self.last_frame = -1
        self.identity = None
        self.open_first = True

    def request(self, base, path, data=None, token=None, method=None, mime='application/json'):
        headers = {'Content-Type': mime}
        if os.getenv('ADMIN_API_KEY'): headers['X-Admin-Key'] = os.environ['ADMIN_API_KEY']
        if os.getenv('DEVICE_API_KEY'): headers['X-Device-Key'] = os.environ['DEVICE_API_KEY']
        if token: headers['X-Monitor-Token'] = token
        if isinstance(data, dict): data = json.dumps(data).encode()
        request = Request(base + path, data=data, headers=headers, method=method)
        with self.opener.open(request, timeout=4) as response:
            return json.load(response)

    def run(self):
        warned = ''
        token = ''
        while not self.monitor.stop.is_set():
            try:
                with self.monitor.changed:
                    app = next((event for event in reversed(self.monitor.events) if event.get('source') == 'app'), {})
                device = self.device_id or app.get('deviceId')
                backend = self.backend or app.get('server')
                if not device or not backend:
                    self.monitor.stop.wait(2); continue
                if app.get('deviceId') and app['deviceId'] != device:
                    raise ValueError('Mã thiết bị cấu hình không khớp điện thoại đang nối USB; đã chặn gửi nhầm hình')
                origin = backend_origin(backend)
                identity = (origin, device)
                if self.identity != identity:
                    self.identity = identity
                    token = ''; self.after = 0; self.last_frame = -1; self.open_first = True
                base = origin + '/api/v1/monitor/' + quote(device, safe='')
                if self.open_first:
                    self.open_first = False
                    try:
                        token = self.request(base, '/bridge', {}, method='POST')['upload_token']
                    except HTTPError as error:
                        if error.code != 409: raise
                command = self.request(base, '/control')
                if not command.get('requested') or command.get('source') != 'adb':
                    self.state = 'USB sẵn sàng; chờ chọn nguồn USB/ADB trong Devices'
                    self.monitor.stop.wait(2); continue
                new_token = command['upload_token']
                if token != new_token:
                    token = new_token; self.last_frame = -1
                with self.monitor.changed:
                    frame, number = self.monitor.frame, self.monitor.frame_number
                    events = [event for event in self.monitor.events if event['cursor'] > self.after]
                if frame and number != self.last_frame:
                    self.request(base, '/frame', frame, token, 'PUT', 'image/jpeg')
                    self.last_frame = number
                rows = [event for event in events if event.get('source') == 'app' and (not event.get('deviceId') or event['deviceId'] == device)]
                for index in range(0, len(rows), 100):
                    batch = rows[index:index + 100]
                    self.request(base, '/events', {'events': batch}, token, 'POST')
                    self.after = batch[-1]['cursor']
                self.state = 'Đang gửi USB lên web cho thiết bị ' + device
                warned = ''
                self.monitor.stop.wait(0.4)
            except HTTPError as error:
                self.state = f'Backend monitor HTTP {error.code}; kiểm tra bản backend và khóa truy cập'
                if warned != self.state:
                    self.monitor.notice(self.state); warned = self.state
                if error.code == 401: token = ''
                self.open_first = True if error.code == 404 else self.open_first
                self.monitor.stop.wait(5)
            except (OSError, ValueError, KeyError) as error:
                self.state = 'Cầu nối backend: ' + str(error)
                if warned != self.state:
                    self.monitor.notice(self.state); warned = self.state
                self.monitor.stop.wait(5)
