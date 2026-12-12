import unittest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from app.database import Base
from app.models import Account, Device
from app.routers.accounts import DistributeAccountsRequest, distribute_accounts

class AccountDistributionTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://')
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.db.add_all([Device(device_id=f'DEV_{i}', device_name=f'Phone {i}') for i in range(3)])
        self.db.add_all([Account(id=i, username=f'user{i}', password='keep-password', two_fa='keep-2fa', status='BANNED' if i == 1 else 'LIVE', assigned_device='old-device') for i in range(1, 9)])
        self.db.commit()
    def tearDown(self):
        self.db.close(); self.engine.dispose()
    def test_balanced_only_selected_accounts_and_preserves_credentials_and_status(self):
        result = distribute_accounts(DistributeAccountsRequest(account_ids=list(range(1, 8)), device_ids=['DEV_0', 'DEV_1', 'DEV_2']), self.db)
        self.assertEqual([r['count'] for r in result['distribution']], [3, 2, 2])
        self.assertEqual(result['assigned_count'], 7)
        self.assertEqual(self.db.get(Account, 8).assigned_device, 'old-device')
        for i in range(1, 8):
            row = self.db.get(Account, i)
            self.assertEqual(row.assigned_device, f'DEV_{(i-1)%3}')
            self.assertEqual(row.password, 'keep-password')
            self.assertEqual(row.two_fa, 'keep-2fa')
        self.assertEqual(self.db.get(Account, 1).status, 'BANNED')
    def test_invalid_device_or_account_changes_nothing(self):
        for request in [DistributeAccountsRequest(account_ids=[1, 99], device_ids=['DEV_0']), DistributeAccountsRequest(account_ids=[1], device_ids=['DEV_0', 'missing'])]:
            with self.assertRaises(HTTPException) as error: distribute_accounts(request, self.db)
            self.assertEqual(error.exception.status_code, 404)
            self.assertEqual(self.db.get(Account, 1).assigned_device, 'old-device')
    def test_duplicates_do_not_duplicate_assignment_or_target(self):
        result = distribute_accounts(DistributeAccountsRequest(account_ids=[2, 2, 1], device_ids=['DEV_2', 'DEV_2', 'DEV_1']), self.db)
        self.assertEqual(result['assigned_count'], 2)
        self.assertEqual(result['distribution'], [{'device_id': 'DEV_2', 'count': 1}, {'device_id': 'DEV_1', 'count': 1}])
        self.assertEqual(self.db.get(Account, 2).assigned_device, 'DEV_2')
        self.assertEqual(self.db.get(Account, 1).assigned_device, 'DEV_1')
