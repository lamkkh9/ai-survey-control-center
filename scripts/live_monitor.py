"""Local developer viewer: continuous H.264 screen stream + app-only structured logcat.

No UiAutomation, accessibility tree inspection, screenshots, or input injection.
"""
import argparse
from collections import deque
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import threading
import time
from urllib.parse import parse_qs, urlsplit
import webbrowser
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
CREATE_NO_WINDOW = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


def adb_devices(output):
    return {parts[0]: parts[1] for line in output.splitlines()
            if not line.startswith(('List of devices', '*')) and len(parts := line.split()) >= 2}


def choose_device(output, requested=None):
    states = adb_devices(output)
    devices = [serial for serial, state in states.items() if state == 'device']
    if requested:
        if requested in devices:
            return requested
        state = states.get(requested)
        if state == 'unauthorized':
            raise ValueError('Máy ' + requested + ': mở khóa điện thoại và bấm Cho phép gỡ lỗi USB (Allow USB debugging).')
        if state == 'offline':
            raise ValueError('Máy ' + requested + ' đang offline. Rút/cắm lại cáp và kiểm tra gỡ lỗi USB.')
        raise ValueError('Chưa thấy máy ' + requested + ' trong ADB. Kiểm tra cáp dữ liệu và gỡ lỗi USB.')
    if len(devices) == 1:
        return devices[0]
    if len(devices) > 1:
        raise ValueError('Có nhiều máy ADB: ' + ', '.join(devices) + '. Chọn --serial hoặc chọn máy trong lối tắt.')
    if any(state == 'unauthorized' for state in states.values()):
        raise ValueError('Điện thoại chưa cho phép ADB. Mở khóa máy và bấm Allow USB debugging.')
    if any(state == 'offline' for state in states.values()):
        raise ValueError('Điện thoại đang offline. Rút/cắm lại cáp và kiểm tra gỡ lỗi USB.')
    raise ValueError('ADB chưa thấy điện thoại. Cắm cáp dữ liệu, bật USB debugging. Nếu app đang chia sẻ Wi-Fi, mở Devices → Realtime trên web; không cần lối tắt USB này.')


def select_device(adb, requested=None, interactive=False):
    while True:
        listing = subprocess.check_output([adb, 'devices'], creationflags=CREATE_NO_WINDOW).decode(errors='replace')
        try:
            return choose_device(listing, requested)
        except ValueError as error:
            if not interactive:
                raise
            print(str(error), flush=True)
            connected = [serial for serial, state in adb_devices(listing).items() if state == 'device']
            for index, serial in enumerate(connected, 1):
                print(f'  {index}. {serial}', flush=True)
            try:
                answer = input('Enter: kiểm tra lại; số/serial: chọn máy; Q: thoát > ').strip()
            except (EOFError, KeyboardInterrupt):
                raise ValueError('Đã dừng chọn máy.') from None
            if answer.lower() == 'q':
                raise ValueError('Đã dừng chọn máy.')
            if answer:
                requested = connected[int(answer) - 1] if answer.isdigit() and 1 <= int(answer) <= len(connected) else answer


def jpeg_frames(chunks):
    buffer = bytearray()
    for chunk in chunks:
        buffer.extend(chunk)
        while True:
            start = buffer.find(b'\xff\xd8')
            if start < 0:
                if len(buffer) > 1:
                    del buffer[:-1]
                break
            if start:
                del buffer[:start]
            end = buffer.find(b'\xff\xd9', 2)
            if end < 0:
                if len(buffer) > 4 * 1024 * 1024:
                    raise ValueError('Khung hình vượt 4 MB')
                break
            yield bytes(buffer[:end + 2])
            del buffer[:end + 2]


class Monitor:
    def __init__(self, serial, adb, ffmpeg, directory, record=True, backend=None, device_id=None):
        self.serial, self.adb, self.ffmpeg, self.directory, self.record = serial, adb, ffmpeg, directory, record
        self.stop = threading.Event()
        self.changed = threading.Condition()
        self.frame = None
        self.frame_number = 0
        self.frame_time = 0
        self.events = deque(maxlen=3000)
        self.sequence = 0
        self.video_state = 'Đang kết nối'
        self.log_state = 'Đang kết nối'
        self.processes = set()
        self.process_lock = threading.Lock()
        self.started = time.time()
        try:
            from .monitor_bridge import BackendBridge
        except ImportError:
            from monitor_bridge import BackendBridge
        self.bridge = BackendBridge(self, backend, device_id)

    def spawn(self, args, **kwargs):
        process = subprocess.Popen(args, creationflags=CREATE_NO_WINDOW, **kwargs)
        with self.process_lock:
            self.processes.add(process)
        return process

    def release(self, process):
        try:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=3)
        except OSError:
            pass  # A shutdown request can race a worker's own cleanup.
        with self.process_lock:
            self.processes.discard(process)

    def event(self, event):
        with self.changed:
            self.sequence += 1
            event = {**event, 'cursor': self.sequence, 'received': time.time()}
            self.events.append(event)
            with (self.directory / 'events.jsonl').open('a', encoding='utf-8') as file:
                file.write(json.dumps(event, ensure_ascii=False) + '\n')
            self.changed.notify_all()

    def notice(self, message):
        self.event({'source': 'monitor', 'message': message})

    def log_worker(self):
        while not self.stop.is_set():
            process = None
            try:
                with (self.directory / 'logcat-errors.log').open('ab') as errors:
                    process = self.spawn([self.adb, '-s', self.serial, 'logcat', '-v', 'raw', '-T', '1', 'ScenarioMonitor:I', '*:S'], stdout=subprocess.PIPE, stderr=errors)
                    self.log_state = 'Đang nghe log của app'
                    for line in iter(process.stdout.readline, b''):
                        if self.stop.is_set():
                            break
                        try:
                            event = json.loads(line.decode('utf-8'))
                            if isinstance(event, dict) and isinstance(event.get('message'), str):
                                self.event({**event, 'source': 'app'})
                                self.log_state = 'Đã nhận log realtime'
                        except (ValueError, UnicodeError):
                            pass
            except OSError as error:
                self.notice('Lỗi log: ' + str(error))
            finally:
                if process:
                    self.release(process)
            self.log_state = 'Đang kết nối lại log'
            self.stop.wait(2)

    def video_worker(self):
        segment = 0
        while not self.stop.is_set():
            segment += 1
            encoder = decoder = None
            try:
                with (self.directory / 'video-errors.log').open('ab') as errors:
                    decoder = self.spawn([self.ffmpeg, '-hide_banner', '-loglevel', 'error', '-probesize', '32', '-analyzeduration', '0', '-flags', 'low_delay', '-f', 'h264', '-i', 'pipe:0', '-vf', 'scale=540:-2', '-f', 'image2pipe', '-c:v', 'mjpeg', '-q:v', '5', 'pipe:1'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=errors, bufsize=0)
                    encoder = self.spawn([self.adb, '-s', self.serial, 'exec-out', 'screenrecord', '--output-format=h264', '--size', '540x960', '--bit-rate', '1000000', '--time-limit', '175', '-'], stdout=subprocess.PIPE, stderr=errors, bufsize=0)
                    self.video_state = 'Đang truyền video'
                    self.notice(f'Bắt đầu đoạn video {segment}; không dùng UiAutomation')

                    def forward_video(encoder=encoder, decoder=decoder):
                        recording = (self.directory / f'screen-{segment:04d}.h264').open('wb') if self.record else None
                        try:
                            while not self.stop.is_set():
                                chunk = encoder.stdout.read(65536)
                                if not chunk:
                                    break
                                if recording:
                                    recording.write(chunk)
                                decoder.stdin.write(chunk)
                        except (BrokenPipeError, OSError):
                            pass
                        finally:
                            if recording:
                                recording.close()
                            try:
                                decoder.stdin.close()
                            except OSError:
                                pass

                    threading.Thread(target=forward_video, daemon=True).start()
                    chunks = iter(lambda: decoder.stdout.read(65536), b'')
                    saved_at = 0
                    for frame in jpeg_frames(chunks):
                        if self.stop.is_set():
                            break
                        with self.changed:
                            self.frame = frame
                            self.frame_number += 1
                            self.frame_time = time.time()
                            self.changed.notify_all()
                        if time.monotonic() - saved_at >= 1:
                            temporary = self.directory / 'latest.jpg.tmp'
                            temporary.write_bytes(frame)
                            temporary.replace(self.directory / 'latest.jpg')
                            saved_at = time.monotonic()
                    if encoder.poll() not in (None, 0):
                        self.notice('Video bị ngắt; xem video-errors.log, kiểm tra cáp USB và màn hình bảo mật.')
            except (OSError, ValueError) as error:
                self.notice('Lỗi video: ' + str(error))
            finally:
                for process in (encoder, decoder):
                    if process:
                        self.release(process)
            self.video_state = 'Đang nối lại video (giới hạn screenrecord của Android)'
            self.stop.wait(1)

    def snapshot(self):
        with self.changed:
            app = next((event for event in reversed(self.events) if event.get('source') == 'app'), None)
            return {'serial': self.serial, 'frames': self.frame_number,
                    'frame_age_seconds': round(time.time() - self.frame_time, 2) if self.frame_time else None,
                    'video': self.video_state, 'logs': self.log_state, 'app': app,
                    'cursor': self.sequence, 'recording': self.record, 'session': str(self.directory), 'bridge': self.bridge.state}

    def close(self):
        self.stop.set()
        with self.changed:
            self.changed.notify_all()
        with self.process_lock:
            processes = list(self.processes)
        for process in processes:
            self.release(process)


def handler_for(monitor, token):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args): pass  # Do not print URL access tokens.

        def authorized(self):
            host = self.headers.get('Host', '').split(':')[0]
            supplied = parse_qs(urlsplit(self.path).query).get('token', [''])[0]
            return host in ('127.0.0.1', 'localhost') and secrets.compare_digest(supplied, token)

        def reply(self, data, mime='application/json', status=200):
            self.send_response(status)
            self.send_header('Content-Type', mime)
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Frame-Options', 'DENY')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if not self.authorized():
                return self.reply(b'{"error":"Unauthorized"}', status=403)
            path = urlsplit(self.path).path
            if path == '/':
                return self.reply((ROOT / 'scripts' / 'live_monitor.html').read_bytes(), 'text/html; charset=utf-8')
            if path == '/api/status':
                return self.reply(json.dumps(monitor.snapshot(), ensure_ascii=False).encode())
            if path == '/api/logs':
                try:
                    after = int(parse_qs(urlsplit(self.path).query).get('after', ['0'])[0])
                except ValueError:
                    return self.reply(b'{"error":"Invalid cursor"}', status=400)
                with monitor.changed:
                    events = [event for event in monitor.events if event['cursor'] > after]
                return self.reply(json.dumps(events, ensure_ascii=False).encode())
            if path == '/frame.jpg':
                with monitor.changed:
                    frame = monitor.frame
                return self.reply(frame, 'image/jpeg') if frame else self.reply(b'{"error":"Waiting for video"}', status=503)
            if path == '/stream':
                self.send_response(200)
                self.send_header('Content-Type', 'multipart/x-mixed-replace; boundary=frame')
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
                last = -1
                try:
                    while not monitor.stop.is_set():
                        with monitor.changed:
                            monitor.changed.wait_for(lambda: monitor.stop.is_set() or monitor.frame_number != last, timeout=5)
                            frame, last = monitor.frame, monitor.frame_number
                        if frame:
                            self.wfile.write(b'--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ' + str(len(frame)).encode() + b'\r\n\r\n' + frame + b'\r\n')
                            self.wfile.flush()
                except (ConnectionError, OSError):
                    pass
                return
            self.reply(b'{"error":"Not found"}', status=404)

        def do_POST(self):
            if not self.authorized():
                return self.reply(b'{"error":"Unauthorized"}', status=403)
            if urlsplit(self.path).path == '/api/stop':
                self.reply(b'{"stopping":true}')
                threading.Thread(target=self.server.shutdown, daemon=True).start()
            else:
                self.reply(b'{"error":"Not found"}', status=404)
    return Handler


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='backslashreplace')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--serial')
    parser.add_argument('--interactive', action='store_true', help='Cho chọn máy hoặc thử lại kết nối ADB trong cửa sổ lối tắt')
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--no-open', action='store_true')
    parser.add_argument('--no-record', action='store_true')
    parser.add_argument('--backend', default=os.getenv('MONITOR_BACKEND_URL'), help='Backend origin; auto-detected from new Android debug logs if omitted')
    parser.add_argument('--device-id', help='Exact Android application device_id; auto-detected from new debug logs if omitted')
    parser.add_argument('--duration', type=int, default=1800, help='Maximum monitor duration in seconds; does not stop Android automation')
    args = parser.parse_args()
    existing_file = ROOT / '.runtime' / 'live-monitor' / 'current.json'
    try:
        existing = json.loads(existing_file.read_text(encoding='utf-8'))
        if existing['port'] == args.port:
            probe = f"http://127.0.0.1:{args.port}/api/status?token={existing['token']}"
            status = json.load(urllib.request.urlopen(probe, timeout=1))
            if args.serial and args.serial != status['serial']:
                parser.error('Đang theo dõi máy khác ở cổng này. Chọn --port khác.')
            print('Mở phiên đang theo dõi: ' + existing['url'], flush=True)
            if not args.no_open:
                webbrowser.open(existing['url'])
            return
    except (OSError, ValueError, KeyError):
        pass
    adb = shutil.which('adb')
    if not adb:
        parser.error('Không tìm thấy adb trong PATH.')
    try:
        import imageio_ffmpeg
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        parser.error('Thiếu thư viện theo dõi. Chạy: python -m pip install -r requirements-monitor.txt')
    try:
        serial = select_device(adb, args.serial, args.interactive)
    except (ValueError, subprocess.CalledProcessError, OSError) as error:
        parser.error(str(error))
    directory = ROOT / '.runtime' / 'live-monitor' / datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S-%fZ')
    directory.mkdir(parents=True)
    token = secrets.token_urlsafe(24)
    monitor = Monitor(serial, adb, ffmpeg, directory, not args.no_record, args.backend, args.device_id)
    server = ThreadingHTTPServer(('127.0.0.1', args.port), handler_for(monitor, token))
    server.daemon_threads = True
    server.timeout = 1
    url = f'http://127.0.0.1:{server.server_port}/?token={token}'
    current = directory.parent / 'current.json'
    current.write_text(json.dumps({'pid': os.getpid(), 'url': url, 'token': token, 'port': server.server_port, 'serial': serial, 'session': str(directory)}, indent=2), encoding='utf-8')
    print('Theo dõi realtime: ' + url, flush=True)
    print('Dừng bằng Ctrl+C hoặc nút Dừng theo dõi. Không tự khởi chạy kịch bản.', flush=True)
    for worker in (monitor.video_worker, monitor.log_worker, monitor.bridge.run):
        threading.Thread(target=worker, daemon=True).start()
    timer = threading.Timer(max(10, args.duration), server.shutdown)
    timer.daemon = True
    timer.start()
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        pass
    finally:
        timer.cancel()
        monitor.close()
        server.server_close()


if __name__ == '__main__':
    main()
