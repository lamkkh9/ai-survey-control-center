import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from datetime import datetime
from fastapi import FastAPI
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app import security
from app.database import Base, get_db
from app.models import Scenario, Device, Setting, ScenarioRun
from app.routers import scenario
from test_system_hardening import ASGIClient

class ScenarioDeleteTests(unittest.TestCase):
    def setUp(self):
        self.tmp=TemporaryDirectory(); self.folder=Path(self.tmp.name)
        self.disk=patch.object(scenario,'SCENARIO_DIR',self.folder);self.disk.start()
        self.auth=patch.multiple(security,ADMIN_API_KEY='admin',DEVICE_API_KEY='device');self.auth.start()
        self.engine=create_engine('sqlite://',connect_args={'check_same_thread':False},poolclass=StaticPool)
        Base.metadata.create_all(self.engine);self.db=Session(self.engine)
        self.doc={'schemaVersion':2,'id':'1','name':'Delete me','variables':[],'nodes':[{'id':'s','type':'START'},{'id':'e','type':'END'}],'edges':[{'from':'s','to':'e','fromPort':'TRUE'}]}
        self.db.add(Scenario(id=1,name='Delete me',document=json.dumps(self.doc),updated_at=datetime(2026,1,1)))
        self.db.commit()
        for name in ['1.json','legacy-name.json']: (self.folder/name).write_text(json.dumps(self.doc),encoding='utf-8')
        app=FastAPI();app.include_router(scenario.router);app.dependency_overrides[get_db]=lambda:self.db
        self.client=ASGIClient(app);self.headers={'X-Admin-Key':'admin'}
    def tearDown(self):
        self.db.close();self.engine.dispose();self.disk.stop();self.auth.stop();self.tmp.cleanup()
    def delete(self,**kwargs):return self.client.request('DELETE','/api/v1/scenario/delete/1',headers=self.headers,**kwargs)
    def test_deletion_unassigns_and_keeps_history_without_disk_resurrection(self):
        self.db.add(Device(device_id='demo',device_name='Demo',scenario_id=1))
        self.db.add(Setting(setting_name='s',open_link_delay=1,video_load_delay=1,watch_time_min=1,watch_time_max=2,views_before_rest=1,rest_time_minutes=1,max_views_per_video=1,default_scenario_id=1))
        self.db.add(ScenarioRun(id='history',device_id='demo',scenario_id=1,name='Delete me',document=json.dumps(self.doc),status='SUCCEEDED'))
        self.db.commit()
        result=self.delete();self.assertEqual(result.status_code,200)
        self.db.expire_all();self.assertIsNone(self.db.query(Device).first().scenario_id);self.assertIsNone(self.db.query(Setting).first().default_scenario_id)
        self.assertEqual(self.db.query(ScenarioRun).count(),1)
        self.assertFalse(list(self.folder.glob('*.json')))
        self.assertEqual(len(list((self.folder/'.deleted').rglob('*.json'))),2)
        self.assertEqual(self.client.get('/api/v1/scenario/list',headers=self.headers).json(),[])
        self.assertEqual(self.delete().status_code,404)
    def test_auth_stale_version_active_runs_and_references_block_deletion(self):
        self.assertEqual(self.client.request('DELETE','/api/v1/scenario/delete/1',headers={'X-Device-Key':'device'}).status_code,401)
        self.assertEqual(self.client.request('DELETE','/api/v1/scenario/delete/1?expectedUpdatedAt=old',headers=self.headers).status_code,409)
        for status in ['QUEUED','RUNNING']:
            run=ScenarioRun(id=status,device_id='demo',scenario_id=1,name='Delete me',document='{}',status=status);self.db.add(run);self.db.commit()
            self.assertEqual(self.delete().status_code,409);self.db.delete(run);self.db.commit()
        for target in ['1','Delete me']:
            other=Scenario(id=2,name='Caller',document=json.dumps({'nodes':[{'type':'CALL_SCENARIO','config':{'targetType':'scenario','scenarioId':target}}]}));self.db.add(other);self.db.commit()
            self.assertEqual(self.delete().status_code,409);self.db.delete(other);self.db.commit()
        self.assertTrue((self.folder/'1.json').exists())
    def test_failed_database_commit_restores_json_files(self):
        with patch.object(self.db,'commit',side_effect=RuntimeError('test failure')):
            self.assertEqual(self.delete().status_code,500)
        self.assertTrue((self.folder/'1.json').exists());self.assertTrue((self.folder/'legacy-name.json').exists())
        self.assertIsNotNone(self.db.query(Scenario).filter_by(id=1).first())
    def test_export_scenario_as_attachment(self):
        res = self.client.get('/api/v1/scenario/export/1', headers={'X-Device-Key': 'device'})
        self.assertEqual(res.status_code, 200)
        self.assertIn('attachment; filename="Delete_me.json"', res.headers.get('content-disposition', ''))
        data = res.json()
        self.assertEqual(data['id'], '1')
        self.assertEqual(data['name'], 'Delete me')
        self.assertEqual(self.client.get('/api/v1/scenario/export/999', headers={'X-Device-Key': 'device'}).status_code, 404)
