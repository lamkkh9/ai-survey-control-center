import json
import unittest
import asyncio
from pathlib import Path
from tempfile import TemporaryDirectory
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import Session
from fastapi import HTTPException
from fastapi import FastAPI
from app.database import get_db
from app.database import Base
from app.models import Device, Scenario, Account
from app.routers import runs, devices, scenario
from app.schemas import ScenarioCreateRequest
from app.schemas import ScenarioUpdateRequest
from app.scenario_contract import validate_document

ROOT = Path(__file__).resolve().parents[1]

class ExecutionTests(unittest.TestCase):
    def test_stale_editor_cannot_overwrite_newer_document(self):
        with TemporaryDirectory() as directory:
            previous = scenario.SCENARIO_DIR
            scenario.SCENARIO_DIR = Path(directory)
            try:
                current = scenario.get_scenario_detail(1, self.db)
                version = current['updated_at']
                first = {**self.doc, 'name': 'First edit', 'expectedUpdatedAt': version}
                saved = scenario.update_scenario(1, ScenarioUpdateRequest.model_validate(first), self.db)
                self.assertNotEqual(saved['updated_at'], version)
                second = {**self.doc, 'name': 'Stale edit', 'expectedUpdatedAt': version}
                with self.assertRaises(HTTPException) as error:
                    scenario.update_scenario(1, ScenarioUpdateRequest.model_validate(second), self.db)
                self.assertEqual(error.exception.status_code, 409)
                self.assertEqual(scenario.get_scenario_detail(1, self.db)['name'], 'First edit')
                self.assertNotIn('expectedUpdatedAt', scenario.get_scenario_detail(1, self.db)['document'])
            finally:
                scenario.SCENARIO_DIR = previous

    def setUp(self):
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.doc = json.loads((ROOT / 'examples/scenario-e2e.json').read_text(encoding='utf-8'))
        self.db.add(Device(device_id='DEV_1', device_name='One'))
        self.db.add(Scenario(id=1, name=self.doc['name'], document=json.dumps(self.doc)))
        self.db.commit()

    def tearDown(self):
        self.db.close(); self.engine.dispose()

    def test_snapshot_claim_acknowledgement(self):
        run = runs.start(runs.StartRequest(device_id='DEV_1', scenario_id=1), self.db, True)
        with self.assertRaises(HTTPException):
            runs.start(runs.StartRequest(device_id='DEV_1', scenario_id=1), self.db, True)
        received = runs.next_run('DEV_1', self.db)['run']
        self.assertEqual(received['id'], run['id'])
        self.assertEqual(received['document'], self.doc)
        self.assertIsNone(runs.next_run('DEV_1', self.db)['run'])
        acknowledged = runs.report(run['id'], runs.ReportRequest(device_id='DEV_1', status='SUCCEEDED', message='sum=6'), self.db)
        self.assertEqual(acknowledged['status'], 'SUCCEEDED')
        self.assertEqual(runs.get_run(run['id'], self.db)['message'], 'sum=6')

    def test_all_36_card_configs_survive_persistence_and_dispatch(self):
        document = json.loads((ROOT / 'tests/fixtures/all-card-configs.json').read_text(encoding='utf-8'))
        end = next(n for n in document['nodes'] if n['type'] == 'END')
        document['edges'] = [{'id': 'start-to-end', 'from': 'start', 'fromPort': 'TRUE', 'to': end['id']}]
        with TemporaryDirectory() as directory:
            previous = scenario.SCENARIO_DIR
            scenario.SCENARIO_DIR = Path(directory)
            try:
                created = scenario.create_scenario(ScenarioCreateRequest.model_validate(document), self.db)
                loaded = scenario.get_scenario_detail(int(created['id']), self.db)['document']
                self.assertEqual(loaded['nodes'], document['nodes'])
                runs.start(runs.StartRequest(device_id='DEV_1', scenario_id=int(created['id'])), self.db, True)
                received = runs.next_run('DEV_1', self.db)['run']['document']
                self.assertEqual(received['nodes'], document['nodes'])
                self.assertEqual(len([node for node in received['nodes'] if node['type'] != 'START']), 36)
            finally:
                scenario.SCENARIO_DIR = previous

    def test_cancelled_run_not_replayed(self):
        run = runs.start(runs.StartRequest(device_id='DEV_1', scenario_id=1), self.db, True)
        runs.cancel(run['id'], self.db, True)
        self.assertIsNone(runs.next_run('DEV_1', self.db)['run'])

    def test_device_assignment_is_exact(self):
        self.db.add_all([Account(username='ours', password='a', assigned_device='DEV_1'),
                         Account(username='other', password='b', assigned_device='DEV_10')])
        self.db.commit()
        self.assertEqual([a['username'] for a in devices.get_device_config_by_id('DEV_1', self.db)['accounts']], ['ours'])

    def test_default_sentinel_no_unbound_scenario(self):
        self.db.query(Device).first().scenario_id = -1
        self.db.commit()
        self.assertTrue(devices.get_device_config_by_id('DEV_1', self.db)['scenario']['use_app_default'])

    def test_config_only_returns_selected_scenario_and_never_latest(self):
        self.db.add(Scenario(id=2, name='Unselected', document=json.dumps({**self.doc, 'id': '2', 'name': 'Unselected'})))
        device = self.db.query(Device).first()
        device.scenario_id = 1
        self.db.commit()
        config = devices.get_device_config_by_id('DEV_1', self.db)
        self.assertEqual(config['scenario']['id'], '1')
        self.assertNotIn('scenarios', config)
        device.scenario_id = None
        self.db.commit()
        self.assertIsNone(devices.get_device_config_by_id('DEV_1', self.db)['scenario'])

    def test_invalid_graph_rejected(self):
        self.doc['edges'].append({'from':'start','to':'missing','fromPort':'TRUE'})
        with self.assertRaises(HTTPException): validate_document(self.doc)

    def test_save_and_reload_full_document(self):
        with TemporaryDirectory() as directory:
            previous = scenario.SCENARIO_DIR
            scenario.SCENARIO_DIR = Path(directory)
            try:
                self.doc['name'] = 'Saved E2E'
                created = scenario.create_scenario(ScenarioCreateRequest.model_validate(self.doc), self.db)
                loaded = scenario.get_scenario_detail(int(created['id']), self.db)
                self.assertEqual(loaded['document']['nodes'], self.doc['nodes'])
                self.assertTrue((Path(directory) / (created['id']+'.json')).is_file())
            finally: scenario.SCENARIO_DIR = previous

    def test_api_round_trip_save_dispatch_receive_report(self):
        application = FastAPI()
        application.include_router(scenario.router); application.include_router(runs.router)
        application.dependency_overrides[get_db] = lambda: self.db
        application.dependency_overrides[runs.verify_admin_key] = lambda: True

        async def request(method, path, payload=None):
            sent = []
            body = json.dumps(payload).encode() if payload is not None else b''
            async def receive():
                return {'type': 'http.request', 'body': body, 'more_body': False}
            async def send(message): sent.append(message)
            await application({'type': 'http', 'asgi': {'version': '3.0'}, 'http_version': '1.1',
                               'method': method, 'scheme': 'http', 'path': path, 'raw_path': path.encode(),
                               'query_string': b'', 'root_path': '', 'headers': [(b'content-type', b'application/json')],
                               'server': ('test', 80), 'client': ('test', 1)}, receive, send)
            status = next(item['status'] for item in sent if item['type'] == 'http.response.start')
            content = json.loads(b''.join(item.get('body', b'') for item in sent if item['type'] == 'http.response.body'))
            self.assertLess(status, 300, content)
            return content

        async def flow():
            self.doc['name'] = 'API E2E'
            saved = await request('POST', '/api/v1/scenario/create', self.doc)
            queued = await request('POST', '/api/v1/runs/start', {'device_id': 'DEV_1', 'scenario_id': int(saved['id'])})
            received = await request('GET', '/api/v1/runs/next/DEV_1')
            self.assertEqual(received['run']['id'], queued['id'])
            self.assertEqual((await request('GET', '/api/v1/scenario/example/data'))['rounds'], 4)
            await request('POST', '/api/v1/runs/'+queued['id']+'/report', {'device_id': 'DEV_1', 'status': 'SUCCEEDED', 'message': 'E2E_OK sum=6'})
            self.assertEqual((await request('GET', '/api/v1/runs/'+queued['id']))['status'], 'SUCCEEDED')

        with TemporaryDirectory() as directory:
            previous = scenario.SCENARIO_DIR; scenario.SCENARIO_DIR = Path(directory)
            try: asyncio.run(flow())
            finally: scenario.SCENARIO_DIR = previous

if __name__ == '__main__': unittest.main()
