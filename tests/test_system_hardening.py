import json
import tempfile
import unittest
import asyncio
from types import SimpleNamespace
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, HTTPException
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import security
from app.database import Base, get_db
from app.models import Device, Setting, Scenario, ScenarioRun, Video, ViewLog, DailyViewsLog
from app.routers import accounts, devices, settings, scenario, videos, tools, runs
from app.static_paths import resolve_static_file


class ASGIClient:
    """Exercise FastAPI dependency resolution without optional HTTP test packages."""
    def __init__(self, app): self.app = app
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def request(self, method, path, json=None, headers=None, content=None):
        payload = content if content is not None else __import__('json').dumps(json).encode() if json is not None else b''
        messages = []
        async def execute():
            async def receive(): return {'type': 'http.request', 'body': payload, 'more_body': False}
            async def send(message): messages.append(message)
            scope = {'type': 'http', 'asgi': {'version': '3.0'}, 'http_version': '1.1',
                     'method': method, 'scheme': 'http', 'path': path.split('?')[0], 'raw_path': path.split('?')[0].encode(),
                     'query_string': path.partition('?')[2].encode(), 'root_path': '', 'server': ('test', 80), 'client': ('127.0.0.1', 1),
                     'headers': [(b'content-type', b'application/json')] +
                         [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()]}
            await self.app(scope, receive, send)
        asyncio.run(execute())
        body = b''.join(m.get('body', b'') for m in messages if m['type'] == 'http.response.body')
        start = next(m for m in messages if m['type'] == 'http.response.start')
        resp_headers = {k.decode('latin1').lower(): v.decode('latin1') for k, v in start.get('headers', [])}
        return SimpleNamespace(status_code=start['status'], headers=resp_headers,
                               body=body, json=lambda: __import__('json').loads(body))
    def get(self, path, **kwargs): return self.request('GET', path, **kwargs)
    def post(self, path, **kwargs): return self.request('POST', path, **kwargs)


class HardeningTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_security_applies_to_http_routes_and_device_cannot_write_admin_data(self):
        app = FastAPI()
        for module in (accounts, devices, settings, scenario, videos, tools, runs):
            app.include_router(module.router)
        app.dependency_overrides[get_db] = lambda: self.db
        self.db.add(Device(device_id='demo', device_name='Demo'))
        self.db.commit()
        with patch.multiple(security, ADMIN_API_KEY='admin-test', DEVICE_API_KEY='device-test', PARTNER_API_KEY=None), ASGIClient(app) as client:
            for method, path, body in [
                ('GET', '/api/v1/account/list', None),
                ('POST', '/api/v1/account/batch-import', {'accounts': []}),
                ('GET', '/api/v1/device/get-config/demo', None),
                ('POST', '/api/v1/device/register', {'device_id': 'new'}),
                ('GET', '/api/v1/scenario/list-full', None),
                ('POST', '/api/v1/video/update-views', {'video_id': '1', 'current_views': 1}),
                ('GET', '/api/v1/runs/next/demo', None),
                ('POST', '/api/v1/runs/fake/report', {'device_id': 'demo', 'status': 'SUCCEEDED'}),
            ]:
                with self.subTest(path=path):
                    self.assertEqual(client.request(method, path, json=body).status_code, 401)
            self.assertEqual(client.get('/api/v1/account/list', headers={'X-Device-Key': 'device-test'}).status_code, 401)
            self.assertEqual(client.get('/api/v1/account/list', headers={'X-Admin-Key': 'admin-test'}).status_code, 200)
            self.assertEqual(client.get('/api/v1/device/get-config/demo', headers={'X-Device-Key': 'device-test'}).status_code, 200)
            self.assertEqual(client.get('/api/v1/device/get-config/demo', headers={'X-Admin-Key': 'admin-test'}).status_code, 200)
            self.assertEqual(client.post('/api/v1/video/partner/add-video', json={'videos': []}).status_code, 503)

    def test_local_mode_and_incomplete_security_configuration(self):
        with patch.multiple(security, ADMIN_API_KEY=None, DEVICE_API_KEY=None):
            self.assertTrue(security.verify_admin_key(None))
            self.assertTrue(security.verify_client_key(None, None))
        with patch.multiple(security, ADMIN_API_KEY=None, DEVICE_API_KEY='device'):
            with self.assertRaises(HTTPException) as caught:
                security.verify_admin_key(None)
            self.assertEqual(caught.exception.status_code, 503)

    def test_static_traversal_absolute_paths_and_symlinks_are_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / 'dist'
            root.mkdir()
            for request in ('../private.txt', '..\\private.txt', str(Path(temporary) / 'private.txt'), '/outside', 'bad\x00name'):
                with self.subTest(request=request), self.assertRaises(HTTPException):
                    resolve_static_file(root, request)
            self.assertEqual(resolve_static_file(root, 'assets/app.js'), root / 'assets' / 'app.js')

    def test_partial_settings_preserve_fields_and_validate_merged_range(self):
        self.db.add(Setting(id=1, setting_name='test', open_link_delay=99, video_load_delay=3,
                            watch_time_min=15, watch_time_max=60, views_before_rest=10,
                            rest_time_minutes=5, max_views_per_video=1000, default_scenario_id=7))
        self.db.commit()
        settings.update_setting(1, settings.UpdateSettingRequest(watch_time_min=40), self.db, True)
        stored = self.db.get(Setting, 1)
        self.assertEqual((stored.open_link_delay, stored.watch_time_min, stored.watch_time_max, stored.default_scenario_id), (99, 40, 60, 7))
        with self.assertRaises(HTTPException):
            settings.update_setting(1, settings.UpdateSettingRequest(watch_time_max=20), self.db, True)
        settings.update_setting(1, settings.UpdateSettingRequest(default_scenario_id=None), self.db, True)
        self.assertIsNone(stored.default_scenario_id)

    def seed_orders(self):
        for target in (120, 200):
            self.db.add(Video(video_id='123', url='https://www.tiktok.com/@demo/video/123',
                              target_views=target, current_views=100))
        self.db.commit()

    def test_both_view_endpoints_update_all_orders_and_one_history_per_observation(self):
        self.seed_orders()
        videos.update_video_views(videos.UpdateVideoViewsRequest(video_id='123', current_views=150), self.db)
        rows = self.db.query(Video).order_by(Video.id).all()
        self.assertEqual([(v.current_views, v.status) for v in rows], [(150, 'COMPLETED'), (150, 'PROCESSING')])
        completed_at = rows[0].completed_at
        result = tools.update_real_views(tools.UpdateRealViewsReq(updates=[tools.RealViewItem(video_id=rows[1].id, real_views=170)]), self.db)
        self.db.refresh(rows[0]); self.db.refresh(rows[1])
        self.assertEqual((rows[0].current_views, rows[1].current_views), (170, 170))
        self.assertEqual(rows[0].completed_at, completed_at)
        self.assertEqual(result['added_views'], 20)
        self.assertEqual(self.db.query(ViewLog).count(), 2)
        self.assertEqual(self.db.query(DailyViewsLog).one().total_views, 70)
        videos.update_video_views(videos.UpdateVideoViewsRequest(video_id='123', current_views=170), self.db)
        self.db.expire_all()
        self.assertEqual(self.db.query(DailyViewsLog).one().total_views, 70)

    def test_speed_stats_count_public_video_once_and_use_one_database_statement(self):
        self.seed_orders()
        self.db.add(ViewLog(video_id='123', views=40, created_at=datetime.now() - timedelta(hours=2)))
        self.db.commit()
        statements = []
        def record(conn, cursor, statement, parameters, context, executemany):
            statements.append(statement)
        event.listen(self.engine, 'before_cursor_execute', record)
        try:
            result = videos.get_video_speed_stats(self.db)
        finally:
            event.remove(self.engine, 'before_cursor_execute', record)
        self.assertEqual([result[f'gain_{m}m'] for m in (5, 15, 30, 60)], [60] * 4)
        self.assertEqual(len(statements), 1)

    def test_heartbeat_reports_lost_contact_without_replay_or_reviving_cancellation(self):
        self.db.add(Device(device_id='demo', device_name='Demo'))
        self.db.add(ScenarioRun(id='run', device_id='demo', scenario_id=1, document='{}', name='test',
                                status='RUNNING', updated_at=datetime.utcnow() - timedelta(hours=1)))
        self.db.commit()
        self.assertTrue(runs.get_run('run', self.db)['needs_attention'])
        self.assertIsNone(runs.next_run('demo', self.db)['run'])
        result = runs.heartbeat('run', runs.HeartbeatRequest(device_id='demo'), self.db)
        self.assertFalse(result['needs_attention'])
        runs.cancel('run', self.db, True)
        self.assertEqual(runs.heartbeat('run', runs.HeartbeatRequest(device_id='demo'), self.db)['status'], 'CANCELLED')
        with self.assertRaises(HTTPException):
            runs.heartbeat('run', runs.HeartbeatRequest(device_id='other'), self.db)

    def test_reregister_refreshes_last_active(self):
        self.db.add(Device(device_id='demo', device_name='Demo', last_active_at=datetime(2020, 1, 1)))
        self.db.commit()
        devices.register_device(devices.RegisterDeviceRequest(device_id='demo'), self.db)
        self.assertGreater(self.db.query(Device).one().last_active_at, datetime.now() - timedelta(seconds=10))
