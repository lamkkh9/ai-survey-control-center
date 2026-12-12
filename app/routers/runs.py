"""Persistent run queue. A claimed run is never replayed automatically."""
import json
import uuid
import os
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import update
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Device, Scenario, ScenarioRun
from app.security import verify_admin_key, verify_client_key
from app.scenario_contract import validate_document, validate_execution
from app.routers.scenario import _serialized

router = APIRouter(prefix='/api/v1/runs', tags=['Scenario execution'])

class StartRequest(BaseModel):
    device_id: str = Field(min_length=1, max_length=100)
    scenario_id: int

class ReportRequest(BaseModel):
    device_id: str
    status: str
    message: str = Field(default='', max_length=2000)

class HeartbeatRequest(BaseModel):
    device_id: str = Field(min_length=1, max_length=100)

RUN_HEARTBEAT_TIMEOUT = max(30, int(os.getenv('RUN_HEARTBEAT_TIMEOUT_SECONDS', '120')))

def view(run):
    return {'id': run.id, 'device_id': run.device_id, 'scenario_id': run.scenario_id,
            'status': run.status, 'message': run.message,
            'updated_at': run.updated_at.isoformat() if run.updated_at else None,
            'needs_attention': run.status == 'RUNNING' and run.updated_at is not None and
                (datetime.utcnow() - run.updated_at).total_seconds() > RUN_HEARTBEAT_TIMEOUT}

@router.post('/start')
def start(req: StartRequest, db: Session = Depends(get_db), _admin: bool = Depends(verify_admin_key)):
    # Serialize dispatches on this device, including SQLite where FOR UPDATE is ignored.
    db.execute(update(Device).where(Device.device_id == req.device_id)
               .values(scenario_id=Device.scenario_id).execution_options(synchronize_session=False))
    device = db.query(Device).filter_by(device_id=req.device_id).first()
    scenario = db.get(Scenario, req.scenario_id)
    if not device or not scenario:
        raise HTTPException(404, 'Không tìm thấy thiết bị hoặc kịch bản')
    if db.query(ScenarioRun).filter(ScenarioRun.device_id == req.device_id,
                                  ScenarioRun.status.in_(['QUEUED', 'RUNNING'])).first():
        raise HTTPException(409, 'Máy đã có lượt chạy chờ/đang chạy; hủy lượt cũ trước')
    validate_execution(json.loads(scenario.document))
    run = ScenarioRun(id=str(uuid.uuid4()), device_id=req.device_id, scenario_id=scenario.id,
                      name=scenario.name, document=scenario.document, status='QUEUED')
    device.scenario_id = scenario.id
    db.add(run); db.commit()
    return view(run)

@router.get('/next/{device_id}', dependencies=[Depends(verify_client_key)])
def next_run(device_id: str, db: Session = Depends(get_db)):
    device = db.query(Device).filter_by(device_id=device_id).first()
    if not device:
        raise HTTPException(404, 'Thiết bị chưa đăng ký')
    device.last_active_at = datetime.now()
    run = db.query(ScenarioRun).filter_by(device_id=device_id, status='QUEUED').order_by(ScenarioRun.created_at).first()
    if not run:
        db.commit(); return {'run': None}
    # Atomic claim prevents two simultaneous pollers executing the same snapshot.
    claimed = db.execute(update(ScenarioRun).where(ScenarioRun.id == run.id, ScenarioRun.status == 'QUEUED')
                         .values(status='RUNNING', updated_at=datetime.utcnow())).rowcount
    db.commit()
    if not claimed:
        return {'run': None}
    return {'run': {**view(run), 'name': run.name, 'document': json.loads(run.document)}}

@router.post('/{run_id}/heartbeat', dependencies=[Depends(verify_client_key)])
def heartbeat(run_id: str, req: HeartbeatRequest, db: Session = Depends(get_db)):
    run = db.get(ScenarioRun, run_id)
    if not run or run.device_id != req.device_id:
        raise HTTPException(404, 'Không tìm thấy lượt chạy của thiết bị')
    if run.status == 'RUNNING':
        db.execute(update(ScenarioRun).where(ScenarioRun.id == run_id, ScenarioRun.status == 'RUNNING')
                   .values(updated_at=datetime.utcnow()))
        db.execute(update(Device).where(Device.device_id == req.device_id)
                   .values(last_active_at=datetime.now(), status='ACTIVE'))
        db.commit()
        db.refresh(run)
    return view(run)

@router.post('/{run_id}/report', dependencies=[Depends(verify_client_key)])
def report(run_id: str, req: ReportRequest, db: Session = Depends(get_db)):
    run = db.get(ScenarioRun, run_id)
    if not run or run.device_id != req.device_id:
        raise HTTPException(404, 'Không tìm thấy lượt chạy của thiết bị')
    if req.status not in {'SUCCEEDED', 'FAILED', 'CANCELLED'}:
        raise HTTPException(422, 'Trạng thái không hợp lệ')
    if run.status == 'CANCELLED':
        return view(run)
    if run.status != 'RUNNING':
        if run.status == req.status: return view(run)
        raise HTTPException(409, 'Lượt chạy đã kết thúc hoặc chưa nhận')
    run.status = req.status; run.message = req.message; run.updated_at = datetime.utcnow()
    db.commit(); return view(run)

@router.get('/{run_id}', dependencies=[Depends(verify_client_key)])
def get_run(run_id: str, db: Session = Depends(get_db)):
    run = db.get(ScenarioRun, run_id)
    if not run: raise HTTPException(404, 'Không tìm thấy lượt chạy')
    return view(run)

@router.delete('/{run_id}')
def cancel(run_id: str, db: Session = Depends(get_db), _admin: bool = Depends(verify_admin_key)):
    run = db.get(ScenarioRun, run_id)
    if not run: raise HTTPException(404, 'Không tìm thấy lượt chạy')
    if run.status in {'QUEUED', 'RUNNING'}:
        run.status = 'CANCELLED'; run.updated_at = datetime.utcnow(); db.commit()
    return view(run)
