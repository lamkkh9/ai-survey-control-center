import unittest
from unittest.mock import patch
from fastapi import FastAPI, HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app import security
from app.database import Base, get_db
from app.models import Device
from app.monitoring import MonitorHub
from app.routers import monitor
from scripts.monitor_bridge import backend_origin
from test_system_hardening import ASGIClient


class DeviceMonitorTests(unittest.TestCase):
    def setUp(self):
        self.now = 1000
        self.hub = MonitorHub(clock=lambda: self.now)
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.db.add_all([Device(device_id='A', device_name='Phone A'), Device(device_id='B', device_name='Phone B')])
        self.db.commit()
        self.app = FastAPI(); self.app.include_router(monitor.router)
        self.app.dependency_overrides[get_db] = lambda: self.db
        self.hub_patch = patch.object(monitor, 'hub', self.hub); self.hub_patch.start()
        self.auth = patch.multiple(security, ADMIN_API_KEY='admin', DEVICE_API_KEY='device'); self.auth.start()
        self.client = ASGIClient(self.app)
        self.admin = {'X-Admin-Key': 'admin'}
        self.device = {'X-Device-Key': 'device'}

    def tearDown(self):
        self.auth.stop(); self.hub_patch.stop(); self.db.close(); self.engine.dispose()

    def test_viewer_and_publisher_permissions_are_separate(self):
        for path in ('watch', 'request', 'stop'):
            body = {'source': 'remote'} if path == 'request' else None
            self.assertEqual(self.client.post('/api/v1/monitor/A/' + path, json=body).status_code, 401)
        self.assertEqual(self.client.get('/api/v1/monitor/A/status', headers=self.device).status_code, 401)
        self.assertEqual(self.client.get('/api/v1/monitor/A/control').status_code, 401)
        self.assertEqual(self.client.post('/api/v1/monitor/missing/watch', headers=self.admin).status_code, 404)

    def test_remote_requires_a_request_then_a_device_scoped_upload_token(self):
        self.assertFalse(self.client.get('/api/v1/monitor/A/control', headers=self.device).json()['requested'])
        self.client.post('/api/v1/monitor/A/request', json={'source': 'remote'}, headers=self.admin)
        command = self.client.get('/api/v1/monitor/A/control', headers=self.device).json()
        self.assertEqual(command['source'], 'remote')
        self.assertTrue(command['requested'])
        headers = {'X-Monitor-Token': command['upload_token']}
        frame = b'\xff\xd8' + b'synthetic image' + b'\xff\xd9'
        self.assertEqual(self.client.request('PUT', '/api/v1/monitor/B/frame', content=frame, headers=headers).status_code, 401)
        self.assertEqual(self.client.request('PUT', '/api/v1/monitor/A/frame', content=frame, headers=headers).status_code, 200)
        self.assertTrue(self.client.get('/api/v1/monitor/A/status', headers=self.admin).json()['has_frame'])
        self.assertFalse(self.client.get('/api/v1/monitor/B/status', headers=self.admin).json()['has_frame'])
        bad = {'events': [{'message': 'wrong phone', 'deviceId': 'B'}]}
        self.assertEqual(self.client.post('/api/v1/monitor/A/events', json=bad, headers=headers).status_code, 422)
        self.assertEqual(self.hub.get_logs('A', 0), [])
        good = {'events': [{'message': 'step 1', 'deviceId': 'A', 'running': True, 'serviceConnected': True}]}
        self.assertEqual(self.client.post('/api/v1/monitor/A/events', json=good, headers=headers).status_code, 200)
        response = self.client.get('/api/v1/monitor/A/logs?after=0', headers=self.admin).json()
        self.assertEqual(response['events'][0]['message'], 'step 1')
        self.assertEqual(response['cursor'], 1)
        self.assertEqual(self.client.get('/api/v1/monitor/B/logs', headers=self.admin).json()['events'], [])
        self.assertEqual(self.client.get('/api/v1/monitor/A/logs?after=1', headers=self.admin).json()['events'], [])

    def test_stop_revokes_uploads_and_clears_live_frame_without_stopping_automation(self):
        token = self.hub.request('A', 'remote')
        self.hub.put_frame('A', token, b'image')
        self.client.post('/api/v1/monitor/A/stop', headers=self.admin)
        self.assertFalse(self.hub.control('A')['requested'])
        self.assertEqual(self.hub.get_frame('A'), (None, 0))
        with self.assertRaises(HTTPException): self.hub.put_frame('A', token, b'image')
        self.assertNotEqual(token, self.hub.request('A', 'remote'))

    def test_view_tickets_are_short_lived_and_cannot_cross_devices(self):
        ticket = self.client.post('/api/v1/monitor/A/watch', headers=self.admin).json()['ticket']
        self.hub.verify_ticket('A', ticket)
        with self.assertRaises(HTTPException): self.hub.verify_ticket('B', ticket)
        self.now += 121
        with self.assertRaises(HTTPException): self.hub.verify_ticket('A', ticket)

    def test_expired_remote_session_and_stale_frame_do_not_appear_live(self):
        token = self.hub.request('A', 'remote'); self.hub.put_frame('A', token, b'image')
        self.now += 11
        self.assertFalse(self.hub.status('A')['has_frame'])
        self.now += 901
        self.assertFalse(self.hub.control('A')['requested'])
        with self.assertRaises(HTTPException): self.hub.put_logs('A', token, [])

    def test_switching_source_revokes_old_token_and_bridge_cannot_override_remote(self):
        remote = self.hub.request('A', 'remote')
        self.assertEqual(self.client.post('/api/v1/monitor/A/bridge', headers=self.device).status_code, 409)
        adb = self.hub.request('A', 'adb')
        self.assertNotEqual(remote, adb)
        with self.assertRaises(HTTPException): self.hub.put_frame('A', remote, b'old')
        self.assertEqual(self.client.post('/api/v1/monitor/A/bridge', headers=self.device).json()['upload_token'], adb)

    def test_frames_are_bounded_and_malformed_frames_are_rejected(self):
        headers = {'X-Monitor-Token': self.hub.request('A', 'adb')}
        self.assertEqual(self.client.request('PUT', '/api/v1/monitor/A/frame', content=b'not jpeg', headers=headers).status_code, 422)
        self.assertEqual(self.client.request('PUT', '/api/v1/monitor/A/frame', content=b'x' * (512 * 1024 + 1), headers=headers).status_code, 413)
        self.assertEqual(self.client.request('PUT', '/api/v1/monitor/A/frame', content=b'x', headers={'X-Monitor-Token': 'é'}).status_code, 401)

    def test_log_cursor_does_not_skip_a_concurrent_new_event(self):
        token = self.hub.request('A', 'adb')
        self.hub.put_logs('A', token, [{'message': 'first'}])
        original = self.hub.get_logs
        def concurrent(device, after):
            result = original(device, after)
            self.hub.put_logs('A', token, [{'message': 'arrived concurrently'}])
            return result
        with patch.object(self.hub, 'get_logs', concurrent):
            result = self.client.get('/api/v1/monitor/A/logs', headers=self.admin).json()
        self.assertEqual(result['cursor'], 1)
        self.assertEqual(original('A', 1)[0]['message'], 'arrived concurrently')

    def test_bridge_origin_rejects_credentials_and_external_redirect_inputs(self):
        self.assertEqual(backend_origin('https://example.test/control/api/v1/'), 'https://example.test/control')
        for origin in ('file:///private', 'https://user:pass@example.test', 'https://example.test?key=x', '//example.test'):
            with self.assertRaises(ValueError): backend_origin(origin)

    def enable_input(self, device='A'):
        token = self.hub.request(device, 'adb')
        self.hub.put_frame(device, token, b'image')
        self.hub.input_mode(device, True)
        epoch = self.hub.control(device)['input_epoch']
        self.hub.next_input(device, token, epoch)
        return token, epoch

    def test_input_claims_once_and_result_never_exposes_text(self):
        token, epoch = self.enable_input()
        command = self.client.post('/api/v1/monitor/A/input', headers=self.admin, json={'action': 'text', 'text': 'fixture secret'}).json()
        self.assertNotIn('text', str(self.hub.status('A')))
        first = self.hub.next_input('A', token, epoch)['command']
        self.assertEqual(first['id'], command['id'])
        self.assertGreater(first['valid_for_ms'], 0)
        self.assertLessEqual(first['valid_for_ms'], 8000)
        self.assertIsNone(self.hub.next_input('A', token, epoch)['command'])
        self.hub.input_result('A', token, epoch, first['id'], 'SUCCEEDED', '')
        self.assertEqual(self.hub.status('A')['last_input']['status'], 'SUCCEEDED')
        self.assertEqual(self.hub.sessions['A'].commands[-1]['payload'], {})

    def test_input_rejects_unready_stale_and_parallel_actions(self):
        with self.assertRaises(HTTPException): self.hub.input_mode('A', True)
        token = self.hub.request('A', 'remote'); self.hub.put_frame('A', token, b'image')
        self.hub.input_mode('A', True)
        with self.assertRaises(HTTPException): self.hub.enqueue_input('A', {'action':'home'})
        epoch = self.hub.control('A')['input_epoch']; self.hub.next_input('A', token, epoch)
        self.hub.enqueue_input('A', {'action':'home'})
        with self.assertRaises(HTTPException): self.hub.enqueue_input('A', {'action':'back'})
        self.now += 9
        self.assertIsNone(self.hub.next_input('A', token, epoch)['command'])
        self.assertEqual(self.hub.status('A')['last_input']['status'], 'EXPIRED')
        self.now += 11
        with self.assertRaises(HTTPException): self.hub.enqueue_input('A', {'action':'home'})

    def test_input_auth_validation_and_session_revocation(self):
        token, epoch = self.enable_input()
        for payload in ({'action':'shell'}, {'action':'tap','x':2,'y':0}, {'action':'tap','x':0,'y':0}, {'action':'text'}, {'action':'swipe','x':0,'y':0,'aspect':0.5}):
            self.assertEqual(self.client.post('/api/v1/monitor/A/input', headers=self.admin, json=payload).status_code, 422)
        self.assertEqual(self.client.post('/api/v1/monitor/A/input', headers=self.device, json={'action':'home'}).status_code, 401)
        self.assertEqual(self.client.get('/api/v1/monitor/B/input-next', headers={'X-Monitor-Token':token,'X-Input-Epoch':epoch}).status_code, 401)
        self.hub.input_mode('A', False)
        with self.assertRaises(HTTPException): self.hub.next_input('A', token, epoch)
        self.hub.input_mode('A', True)
        with self.assertRaises(HTTPException): self.hub.next_input('A', token, epoch)
        self.hub.request('A', 'remote')
        self.assertFalse(self.hub.status('A')['input_enabled'])

    def test_input_delivered_late_has_only_remaining_lifetime(self):
        token, epoch = self.enable_input()
        self.hub.enqueue_input('A', {'action':'home'})
        self.now += 7
        command = self.hub.next_input('A', token, epoch)['command']
        self.assertEqual(command['valid_for_ms'], 1000)
        self.assertEqual(self.client.post('/api/v1/monitor/A/input-mode', json={'enabled':False}, headers=self.device).status_code, 401)
