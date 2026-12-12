import unittest
from types import SimpleNamespace
import asyncio
from fastapi import FastAPI
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.models import Account, Device
from app.routers import accounts
from app import security

class ASGIClient:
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
    def put(self, path, **kwargs): return self.request('PUT', path, **kwargs)
    def delete(self, path, **kwargs): return self.request('DELETE', path, **kwargs)


class AccountUpdateTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            'sqlite://',
            connect_args={'check_same_thread': False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.db.add_all([
            Device(device_id='DEV_1', device_name='Phone 1'),
            Device(device_id='DEV_2', device_name='Phone 2'),
            Account(id=1, username='user_one', password='pwd1', two_fa='2fa1', platform='TIKTOK', assigned_device='DEV_1', status='LIVE', note='Initial note 1'),
            Account(id=2, username='user_two', password='pwd2', two_fa='2fa2', platform='FACEBOOK', assigned_device='DEV_2', status='LIVE', note='Initial note 2'),
            Account(id=3, username='user_three', password='pwd3', two_fa='2fa3', platform='ZALO', assigned_device='Chưa gán', status='LIVE', note=''),
        ])
        self.db.commit()

        self.app = FastAPI()
        self.app.include_router(accounts.router)
        self.app.dependency_overrides[get_db] = lambda: self.db
        self.client = ASGIClient(self.app)

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_update_single_account_status_and_fields(self):
        resp = self.client.put('/api/v1/account/update/1', json={
            'status': 'BANNED',
            'password': 'new_password_123',
            'two_fa': 'NEW2FAKEY',
            'platform': 'YOUTUBE',
            'assigned_device': 'DEV_2',
            'note': 'Account suspended by test'
        })
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data['status'], 'success')
        self.assertEqual(data['account']['status'], 'BANNED')
        self.assertEqual(data['account']['password'], 'new_password_123')
        self.assertEqual(data['account']['two_fa'], 'NEW2FAKEY')
        self.assertEqual(data['account']['platform'], 'YOUTUBE')
        self.assertEqual(data['account']['assigned_device'], 'DEV_2')
        self.assertEqual(data['account']['note'], 'Account suspended by test')

        # Check DB directly
        db_acc = self.db.query(Account).filter(Account.id == 1).first()
        self.assertEqual(db_acc.status, 'BANNED')
        self.assertEqual(db_acc.password, 'new_password_123')
        self.assertEqual(db_acc.platform, 'YOUTUBE')

    def test_update_account_username(self):
        resp = self.client.put('/api/v1/account/update/1', json={'username': 'user_one_renamed'})
        self.assertEqual(resp.status_code, 200)
        db_acc = self.db.query(Account).filter(Account.id == 1).first()
        self.assertEqual(db_acc.username, 'user_one_renamed')

    def test_update_account_username_conflict_raises_409(self):
        resp = self.client.put('/api/v1/account/update/1', json={'username': 'user_two'})
        self.assertEqual(resp.status_code, 409)
        self.assertIn('Username này đã tồn tại', resp.json()['detail'])

    def test_update_account_empty_username_raises_422(self):
        resp = self.client.put('/api/v1/account/update/1', json={'username': '   '})
        self.assertEqual(resp.status_code, 422)

    def test_update_account_not_found_raises_404(self):
        resp = self.client.put('/api/v1/account/update/999', json={'status': 'LIVE'})
        self.assertEqual(resp.status_code, 404)

    def test_batch_update_accounts_status(self):
        resp = self.client.post('/api/v1/account/batch-update', json={
            'account_ids': [1, 2, 3],
            'status': 'WRONG_PASS'
        })
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()['updated_count'], 3)

        for acc_id in [1, 2, 3]:
            db_acc = self.db.query(Account).filter(Account.id == acc_id).first()
            self.assertEqual(db_acc.status, 'WRONG_PASS')

    def test_batch_update_accounts_device_and_platform(self):
        resp = self.client.post('/api/v1/account/batch-update', json={
            'account_ids': [1, 3],
            'assigned_device': 'DEV_1',
            'platform': 'INSTAGRAM'
        })
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()['updated_count'], 2)

        acc1 = self.db.query(Account).filter(Account.id == 1).first()
        acc2 = self.db.query(Account).filter(Account.id == 2).first()
        acc3 = self.db.query(Account).filter(Account.id == 3).first()

        self.assertEqual(acc1.assigned_device, 'DEV_1')
        self.assertEqual(acc1.platform, 'INSTAGRAM')
        self.assertEqual(acc2.assigned_device, 'DEV_2') # Unchanged
        self.assertEqual(acc2.platform, 'FACEBOOK')     # Unchanged
        self.assertEqual(acc3.assigned_device, 'DEV_1')
        self.assertEqual(acc3.platform, 'INSTAGRAM')

    def test_batch_update_invalid_ids(self):
        resp = self.client.post('/api/v1/account/batch-update', json={
            'account_ids': [1, -5],
            'status': 'LIVE'
        })
        self.assertEqual(resp.status_code, 422)

    def test_batch_update_not_found(self):
        resp = self.client.post('/api/v1/account/batch-update', json={
            'account_ids': [998, 999],
            'status': 'LIVE'
        })
        self.assertEqual(resp.status_code, 404)

    def test_admin_key_security(self):
        orig_key = security.ADMIN_API_KEY
        try:
            security.ADMIN_API_KEY = 'secret-admin-token'
            # Without key -> 401
            resp = self.client.put('/api/v1/account/update/1', json={'status': 'LIVE'})
            self.assertEqual(resp.status_code, 401)

            resp_batch = self.client.post('/api/v1/account/batch-update', json={'account_ids': [1], 'status': 'LIVE'})
            self.assertEqual(resp_batch.status_code, 401)

            # With correct key -> 200
            resp_ok = self.client.put(
                '/api/v1/account/update/1',
                json={'status': 'LIVE'},
                headers={'X-Admin-Key': 'secret-admin-token'}
            )
            self.assertEqual(resp_ok.status_code, 200)

            resp_batch_ok = self.client.post(
                '/api/v1/account/batch-update',
                json={'account_ids': [1], 'status': 'LIVE'},
                headers={'X-Admin-Key': 'secret-admin-token'}
            )
            self.assertEqual(resp_batch_ok.status_code, 200)
        finally:
            security.ADMIN_API_KEY = orig_key


if __name__ == '__main__':
    unittest.main()
