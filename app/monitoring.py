"""Bounded, per-device live frames/logs. Run one backend worker (no shared memory)."""
from collections import deque
from dataclasses import dataclass, field
import secrets
import threading
import time
from fastapi import HTTPException


@dataclass
class Session:
    source: str = ''
    requested: bool = False
    expires: float = 0
    token: str = ''
    frame: bytes | None = None
    frame_at: float = 0
    frame_number: int = 0
    cursor: int = 0
    logs: deque = field(default_factory=lambda: deque(maxlen=1500))
    last_app: dict | None = None
    last_contact: float = 0
    input_enabled: bool = False
    input_epoch: str = ''
    input_ready_at: float = 0
    commands: deque = field(default_factory=lambda: deque(maxlen=50))
    message: str = 'Chưa bật chia sẻ màn hình'


class MonitorHub:
    def __init__(self, clock=time.time, max_sessions=64):
        self.clock = clock
        self.max_sessions = max_sessions
        self.lock = threading.RLock()
        self.sessions = {}
        self.tickets = {}

    def prune(self):
        now = self.clock()
        self.tickets = {key: value for key, value in self.tickets.items() if value[1] > now}
        for session in self.sessions.values():
            if session.requested and session.expires <= now:
                session.input_enabled = False
                session.commands.clear()
                session.requested = False
                session.token = ''
                session.frame = None
                session.message = 'Phiên theo dõi đã hết hạn'
        # Active viewers renew their lease. Inactive devices cannot grow memory forever.
        for device in list(self.sessions):
            session = self.sessions[device]
            if not session.requested and max(session.last_contact, session.expires) < now - 1800:
                del self.sessions[device]

    def session(self, device):
        self.prune()
        if device not in self.sessions:
            if len(self.sessions) >= self.max_sessions:
                raise HTTPException(503, 'Đã đạt giới hạn phiên theo dõi đồng thời')
            self.sessions[device] = Session(expires=self.clock() + 900)
        return self.sessions[device]

    def status(self, device):
        with self.lock:
            self.prune()
            s = self.sessions.get(device, Session())
            return {'device_id': device, 'source': s.source, 'requested': s.requested,
                    'connected': s.requested and s.last_contact > self.clock() - 10,
                    'has_frame': s.requested and s.frame is not None and s.frame_at > self.clock() - 10,
                    'frame_age_seconds': round(self.clock() - s.frame_at, 2) if s.frame_at else None,
                    'input_enabled': s.input_enabled, 'input_ready': s.input_enabled and s.input_ready_at > self.clock() - 5,
                    'last_input': ({k: v for k, v in s.commands[-1].items() if k != 'payload'} if s.commands else None),
                    'frames': s.frame_number, 'cursor': s.cursor, 'app': s.last_app, 'message': s.message}

    def watch(self, device):
        with self.lock:
            s = self.session(device)
            s.expires = self.clock() + 900
            if len(self.tickets) >= 2000:
                raise HTTPException(503, 'Quá nhiều người xem đồng thời')
            ticket = secrets.token_urlsafe(24)
            self.tickets[ticket] = (device, self.clock() + 120)
            return ticket

    def verify_ticket(self, device, ticket):
        with self.lock:
            self.prune()
            value = self.tickets.get(ticket)
            if not value or value[0] != device:
                raise HTTPException(401, 'Phiên xem đã hết hạn hoặc không thuộc thiết bị này')

    def request(self, device, source):
        with self.lock:
            s = self.session(device)
            if source != s.source or not s.requested:
                s.input_enabled = False
                s.commands.clear()
                s.input_ready_at = 0
                s.token = secrets.token_urlsafe(32)
                s.frame = None
                s.frame_at = 0
                s.last_contact = 0
            s.source, s.requested = source, True
            s.expires = self.clock() + 900
            s.message = ('Chờ người dùng trên điện thoại đồng ý chia sẻ màn hình' if source == 'remote'
                         else 'Chờ bộ theo dõi USB/ADB gửi video')
            return s.token

    def publisher(self, device, token):
        self.prune()
        s = self.sessions.get(device)
        if not s or not s.requested or not token or not secrets.compare_digest(s.token.encode(), token.encode()):
            raise HTTPException(401, 'Phiên phát không hợp lệ hoặc đã dừng')
        return s

    def open_bridge(self, device):
        with self.lock:
            s = self.session(device)
            if s.requested and s.source == 'remote':
                raise HTTPException(409, 'Thiết bị đang dùng chia sẻ Internet; không ghi đè bằng USB')
            return self.request(device, 'adb')

    def control(self, device):
        with self.lock:
            self.prune()
            s = self.sessions.get(device)
            active = bool(s and s.requested)
            return {'requested': active, 'source': s.source if s else '', 'upload_token': s.token if active else '',
                    'input_enabled': bool(active and s.input_enabled), 'input_epoch': s.input_epoch if active else ''}

    def put_frame(self, device, token, frame):
        with self.lock:
            s = self.publisher(device, token)
            s.frame, s.frame_at = frame, self.clock()
            s.frame_number += 1
            s.last_contact = self.clock()
            s.message = 'Đang truyền màn hình qua ' + ('USB/ADB' if s.source == 'adb' else 'Internet')

    def put_logs(self, device, token, events):
        with self.lock:
            s = self.publisher(device, token)
            for event in events:
                if event.get('deviceId') and event['deviceId'] != device:
                    raise HTTPException(422, 'Log không thuộc thiết bị này')
            for event in events:
                s.cursor += 1
                value = {**event, 'cursor': s.cursor, 'received': self.clock()}
                s.logs.append(value)
                s.last_app = value
            s.last_contact = self.clock()

    def get_logs(self, device, after):
        with self.lock:
            self.prune()
            s = self.sessions.get(device)
            return [entry for entry in s.logs if entry['cursor'] > after] if s else []

    def get_frame(self, device):
        with self.lock:
            self.prune()
            s = self.sessions.get(device)
            if not s or not s.requested or s.frame_at <= self.clock() - 10:
                return None, 0
            return s.frame, s.frame_number

    def stop(self, device, message='Đã dừng chia sẻ màn hình'):
        with self.lock:
            s = self.sessions.get(device)
            if s:
                s.input_enabled = False
                s.commands.clear()
                s.input_ready_at = 0
                s.requested = False
                s.token = ''
                s.frame = None
                s.message = message


    def input_mode(self, device, enabled):
        with self.lock:
            s = self.session(device)
            if enabled and (not s.requested or s.frame_at <= self.clock() - 10):
                raise HTTPException(409, 'Cần màn hình realtime trước khi bật điều khiển')
            s.input_enabled = enabled
            s.input_epoch = secrets.token_urlsafe(16)
            s.input_ready_at = 0
            s.commands.clear()

    def enqueue_input(self, device, payload):
        with self.lock:
            s = self.session(device)
            if not s.input_enabled or s.input_ready_at <= self.clock() - 5 or not s.requested or s.frame_at <= self.clock() - 10:
                raise HTTPException(409, 'Điện thoại chưa sẵn sàng hoặc màn hình đã cũ')
            if any(c['status'] in ('QUEUED', 'DISPATCHED') and c['expires'] > self.clock() for c in s.commands):
                raise HTTPException(409, 'Chờ lệnh trước hoàn tất')
            command = {'id': secrets.token_urlsafe(16), 'status': 'QUEUED', 'expires': self.clock() + 8,
                       'payload': payload, 'message': ''}
            s.commands.append(command)
            return {'id': command['id'], 'status': command['status']}

    def next_input(self, device, token, epoch):
        with self.lock:
            s = self.publisher(device, token)
            if not s.input_enabled or epoch != s.input_epoch:
                raise HTTPException(409, 'Chế độ điều khiển đã thay đổi')
            s.input_ready_at = self.clock()
            for command in s.commands:
                if command['status'] in ('QUEUED', 'DISPATCHED') and command['expires'] <= self.clock():
                    command['status'] = 'EXPIRED'
                    command['payload'] = {}
                if command['status'] == 'QUEUED':
                    command['status'] = 'DISPATCHED'
                    return {'command': {'id': command['id'], 'valid_for_ms': max(1, int((command['expires'] - self.clock()) * 1000)), **command['payload']}}
            return {'command': None}

    def input_result(self, device, token, epoch, ident, status, message):
        with self.lock:
            s = self.publisher(device, token)
            if not s.input_enabled or epoch != s.input_epoch:
                raise HTTPException(409, 'Chế độ điều khiển đã thay đổi')
            command = next((c for c in s.commands if c['id'] == ident), None)
            if not command:
                raise HTTPException(404, 'Không có lệnh này trong phiên')
            if command['status'] != 'DISPATCHED':
                raise HTTPException(409, 'Lệnh không chờ kết quả')
            command['status'], command['message'], command['payload'] = status, message, {}


hub = MonitorHub()
