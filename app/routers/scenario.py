from app.security import verify_admin_key, verify_client_key
from fastapi import APIRouter, Depends, HTTPException, status, Query, Response
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime
import json
import threading
import uuid
from functools import wraps
from pathlib import Path

from app.database import get_db  # Import hàm lấy DB session của bạn
from app.models import Scenario, Device, Setting, ScenarioRun
from app.scenario_contract import validate_document
from app.schemas import (
    ScenarioCreateRequest,
    ScenarioUpdateRequest,
    ScenarioRenameRequest,
    ScenarioSummaryResponse,
    ScenarioDetailResponse
)

router = APIRouter(prefix="/api/v1/scenario", tags=["Scenario Automation"])
SCENARIO_DIR = Path(__file__).resolve().parents[2] / "kich_ban"
SCENARIO_DIR.mkdir(parents=True, exist_ok=True)

SCENARIO_LOCK = threading.RLock()

def _serialized(function):
    @wraps(function)
    def wrapped(*args, **kwargs):
        with SCENARIO_LOCK:
            return function(*args, **kwargs)
    return wrapped

def _scenario_file(scenario_id: int) -> Path:
    return SCENARIO_DIR / f"{scenario_id}.json"

def _save_scenario_file(scenario_id: int, document: dict):
    path = _scenario_file(scenario_id)
    temp_path = path.with_suffix(".json.tmp")
    temp_path.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp_path.replace(path)

def _normalized_name(name: str) -> str:
    return " ".join(name.split()).casefold()

def _ensure_unique_name(db: Session, name: str, exclude_id: int | None = None):
    normalized = _normalized_name(name)
    if not normalized:
        raise HTTPException(status_code=422, detail="Tên kịch bản không được để trống")
    query = db.query(Scenario)
    if exclude_id is not None:
        query = query.filter(Scenario.id != exclude_id)
    if any(_normalized_name(item.name) == normalized for item in query.all()):
        raise HTTPException(status_code=409, detail=f"Tên kịch bản đã tồn tại: '{name.strip()}'")

@_serialized
def _sync_disk_to_db(db: Session):
    for path in SCENARIO_DIR.glob("*.json"):
        if not path.is_file():
            continue
        try:
            with open(path, "r", encoding="utf-8") as f:
                doc = json.load(f)
            
            name = doc.get("name", path.stem)
            validate_document(doc)
            file_id = int(path.stem) if path.stem.isdigit() else None
            
            scenario = None
            if file_id is not None:
                scenario = db.query(Scenario).filter(Scenario.id == file_id).first()
            
            if not scenario:
                normalized = _normalized_name(name)
                for s in db.query(Scenario).all():
                    if _normalized_name(s.name) == normalized:
                        scenario = s
                        break
            
            if not scenario:
                new_scenario = Scenario(
                    name=name,
                    document=json.dumps(doc, ensure_ascii=False),
                    updated_at=datetime.utcnow()
                )
                if file_id is not None:
                    new_scenario.id = file_id
                
                db.add(new_scenario)
                db.commit()
                db.refresh(new_scenario)
                
                doc["id"] = str(new_scenario.id)
                new_scenario.document = json.dumps(doc, ensure_ascii=False)
                db.commit()
                _save_scenario_file(new_scenario.id, doc)
                
                if path.stem != str(new_scenario.id):
                    try:
                        path.unlink()
                    except:
                        pass
        except Exception as e:
            print(f"Lỗi khi sync {path.name}: {e}")

# 1. Danh sách kịch bản (GET /api/v1/scenario/list)
@router.get("/example/e2e")
def get_e2e_example():
    return json.loads((Path(__file__).resolve().parents[2] / "examples/scenario-e2e.json").read_text(encoding="utf-8"))

@router.get("/example/data")
def get_e2e_data():
    return {"rounds": 4, "expected_sum": 6}

@router.get("/list", response_model=List[ScenarioSummaryResponse], dependencies=[Depends(verify_client_key)])
def get_scenario_list(db: Session = Depends(get_db)):
    _sync_disk_to_db(db)
    scenarios = db.query(Scenario).order_by(Scenario.updated_at.desc()).all()
    return [
        ScenarioSummaryResponse(
            id=str(s.id),
            name=s.name,
            updated_at=s.updated_at.isoformat() if s.updated_at else None
        )
        for s in scenarios
    ]

# 1.5. Danh sách toàn bộ kịch bản chi tiết (GET /api/v1/scenario/list-full)
@router.get("/list-full", dependencies=[Depends(verify_client_key)])
def get_scenario_list_full(db: Session = Depends(get_db)):
    """Trả về danh sách tất cả các kịch bản bao gồm cả nội dung JSON (document).
    Dành cho App tải toàn bộ dữ liệu offline về máy.
    """
    _sync_disk_to_db(db)
    scenarios = db.query(Scenario).order_by(Scenario.updated_at.desc()).all()
    result = []
    for s in scenarios:
        doc = json.loads(s.document) if isinstance(s.document, str) else s.document
        result.append({
            "id": str(s.id),
            "name": s.name,
            "document": doc,
            "updated_at": s.updated_at.isoformat() if s.updated_at else None
        })
    return {"status": "success", "data": result}

# 2. Chi tiết kịch bản theo ID (GET /api/v1/scenario/get/{id})
@router.get("/get/{scenario_id}", dependencies=[Depends(verify_client_key)])
def get_scenario_detail(scenario_id: int, db: Session = Depends(get_db)):
    scenario = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not scenario:
        raise HTTPException(status_code=404, detail="Không tìm thấy kịch bản trong CSDL")
    
    doc = json.loads(scenario.document) if isinstance(scenario.document, str) else scenario.document
    return {
        "id": str(scenario.id),
        "name": scenario.name,
        "document": doc,
        "updated_at": scenario.updated_at.isoformat() if scenario.updated_at else None
    }

# 2.1 Xuất kịch bản thành file JSON tải về (GET /api/v1/scenario/export/{scenario_id})
@router.get("/export/{scenario_id}", dependencies=[Depends(verify_client_key)])
def export_scenario_file(scenario_id: int, db: Session = Depends(get_db)):
    """Xuất kịch bản thành file JSON và trả về dạng attachment để máy khách tự động tải về."""
    scenario = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not scenario:
        raise HTTPException(status_code=404, detail="Không tìm thấy kịch bản trong CSDL")
    
    doc = json.loads(scenario.document) if isinstance(scenario.document, str) else scenario.document
    clean_name = "".join(c for c in scenario.name if c.isalnum() or c in (' ', '_', '-')).strip() or f"scenario_{scenario_id}"
    filename = f"{clean_name.replace(' ', '_')}.json"
    content = json.dumps(doc, ensure_ascii=False, indent=2) + "\n"
    return Response(
        content=content,
        media_type="application/json; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        }
    )

# 2.5 Lấy kịch bản mới nhất (GET /api/v1/scenario/latest) - Dùng cho App Android tải về
@router.get("/latest", dependencies=[Depends(verify_client_key)])
def get_latest_scenario(db: Session = Depends(get_db)):
    scenario = db.query(Scenario).order_by(Scenario.updated_at.desc()).first()
    if not scenario:
        raise HTTPException(status_code=404, detail="Chưa có kịch bản nào trên server")
    
    doc = json.loads(scenario.document) if isinstance(scenario.document, str) else scenario.document
    return {
        "id": str(scenario.id),
        "name": scenario.name,
        "document": doc,
        "updated_at": scenario.updated_at.isoformat() if scenario.updated_at else None
    }

# 3. Tạo mới kịch bản (POST /api/v1/scenario/create)
@router.post("/create", status_code=status.HTTP_201_CREATED, dependencies=[Depends(verify_admin_key)])
@_serialized
def create_scenario(req: ScenarioCreateRequest, db: Session = Depends(get_db)):
    name = req.name.strip()
    _ensure_unique_name(db, name)
    doc_dict = req.model_dump(by_alias=True, exclude_none=True)
    validate_document(doc_dict)
    
    new_scenario = Scenario(
        name=name,
        document=json.dumps(doc_dict, ensure_ascii=False),
        updated_at=datetime.utcnow()
    )
    db.add(new_scenario)
    db.commit()
    db.refresh(new_scenario)
    
    # Cập nhật ID tự sinh từ CSDL vào ngược document
    doc_dict["id"] = str(new_scenario.id)
    new_scenario.document = json.dumps(doc_dict, ensure_ascii=False)
    db.commit()
    _save_scenario_file(new_scenario.id, doc_dict)
    
    return {"id": str(new_scenario.id), "updated_at": new_scenario.updated_at.isoformat()}

# 4. Cập nhật kịch bản (PUT /api/v1/scenario/update/{id})
@router.put("/update/{scenario_id}", dependencies=[Depends(verify_admin_key)])
@_serialized
def update_scenario(scenario_id: int, req: ScenarioUpdateRequest, db: Session = Depends(get_db)):
    scenario = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not scenario:
        raise HTTPException(status_code=404, detail="Không tìm thấy kịch bản để cập nhật")
    observed = scenario.updated_at
    if req.expectedUpdatedAt is not None and (observed is None or req.expectedUpdatedAt != observed.isoformat()):
        raise HTTPException(409, 'Kịch bản trên server đã thay đổi. Bản soạn hiện tại được giữ; xuất JSON để sao lưu rồi mở lại bản mới trước khi lưu.')
    
    name = req.name.strip()
    _ensure_unique_name(db, name, exclude_id=scenario_id)
    doc_dict = req.model_dump(by_alias=True, exclude_none=True)
    doc_dict.pop('expectedUpdatedAt', None)
    doc_dict["id"] = str(scenario_id)
    validate_document(doc_dict)
    
    updated = datetime.utcnow()
    query = db.query(Scenario).filter(Scenario.id == scenario_id)
    if req.expectedUpdatedAt is not None:
        # Compare the exact document too: legacy SQLite timestamps may omit
        # fractional seconds, so datetime equality can falsely reject a fresh read.
        query = query.filter(Scenario.document == scenario.document)
    count = query.update({'name': name, 'document': json.dumps(doc_dict, ensure_ascii=False), 'updated_at': updated}, synchronize_session=False)
    if count != 1:
        db.rollback()
        raise HTTPException(409, 'Kịch bản vừa được cập nhật ở nơi khác; chưa ghi đè. Hãy sao lưu bản soạn và mở lại.')
    
    db.commit()
    _save_scenario_file(scenario.id, doc_dict)
    return {"status": "success", "id": str(scenario_id), "updated_at": updated.isoformat()}

@router.put("/rename/{scenario_id}", dependencies=[Depends(verify_admin_key)])
@_serialized
def rename_scenario(scenario_id: int, req: ScenarioRenameRequest, db: Session = Depends(get_db)):
    scenario = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if not scenario:
        raise HTTPException(status_code=404, detail="Không tìm thấy kịch bản để đổi tên")
    name = req.name.strip()
    _ensure_unique_name(db, name, exclude_id=scenario_id)
    try:
        document = json.loads(scenario.document) if isinstance(scenario.document, str) else dict(scenario.document)
    except (TypeError, json.JSONDecodeError):
        document = {}
    document["name"] = name
    scenario.name = name
    scenario.document = json.dumps(document, ensure_ascii=False)
    scenario.updated_at = datetime.utcnow()
    db.commit()
    _save_scenario_file(scenario.id, document)
    return {"status": "success", "id": str(scenario_id), "name": name, "updated_at": scenario.updated_at.isoformat()}


@router.delete('/delete/{scenario_id}', dependencies=[Depends(verify_admin_key)])
@_serialized
def delete_scenario(scenario_id: int, expectedUpdatedAt: str | None = Query(default=None, description='Phiên bản đã mở, để tránh xóa bản vừa được sửa ở nơi khác.'), db: Session = Depends(get_db)):
    item = db.query(Scenario).filter(Scenario.id == scenario_id).first()
    if item is None:
        raise HTTPException(404, 'Không tìm thấy kịch bản để xóa')
    if expectedUpdatedAt is not None and (item.updated_at is None or expectedUpdatedAt != item.updated_at.isoformat()):
        raise HTTPException(409, 'Kịch bản đã thay đổi; mở lại bản mới trước khi xóa')
    if db.query(ScenarioRun.id).filter(ScenarioRun.scenario_id == scenario_id, ScenarioRun.status.in_(['QUEUED', 'RUNNING'])).first():
        raise HTTPException(409, 'Kịch bản có lượt chờ hoặc đang chạy. Hủy/hoàn tất lượt chạy trước khi xóa.')
    for other in db.query(Scenario).filter(Scenario.id != scenario_id).all():
        try:
            doc = json.loads(other.document)
        except (TypeError, ValueError):
            continue
        if not isinstance(doc, dict):
            continue
        for node in doc.get('nodes', []):
            if not isinstance(node, dict):
                continue
            config = node.get('config', node.get('data', {}).get('config', {})) or {}
            if not isinstance(config, dict):
                continue
            target = str(config.get('scenarioId', '')).strip()
            if node.get('type') == 'CALL_SCENARIO' and config.get('targetType') != 'subroutine' and (target == str(scenario_id) or _normalized_name(target) == _normalized_name(item.name)):
                raise HTTPException(409, 'Kịch bản đang được gọi bởi "' + other.name + '". Sửa card Gọi kịch bản trước khi xóa.')
    # Move numeric and legacy named copies out of the import directory first,
    # otherwise a later list request would import the deleted scenario again.
    paths = []
    for path in SCENARIO_DIR.glob('*.json'):
        matches = path == _scenario_file(scenario_id)
        if not matches and path.stem.isdigit():
            continue
        if not matches:
            try:
                doc = json.loads(path.read_text(encoding='utf-8'))
                matches = str(doc.get('id', '')) == str(scenario_id) or _normalized_name(str(doc.get('name', ''))) == _normalized_name(item.name)
            except (OSError, ValueError, TypeError):
                continue
        if matches:
            paths.append(path)
    moved = []
    try:
        if paths:
            archive = SCENARIO_DIR / '.deleted' / uuid.uuid4().hex
            archive.mkdir(parents=True)
            for path in paths:
                destination = archive / path.name
                path.rename(destination)
                moved.append((path, destination))
        devices = db.query(Device).filter(Device.scenario_id == scenario_id).update({'scenario_id': None}, synchronize_session=False)
        db.query(Setting).filter(Setting.default_scenario_id == scenario_id).update({'default_scenario_id': None}, synchronize_session=False)
        db.delete(item)
        db.commit()
    except Exception:
        db.rollback()
        for original, backup in reversed(moved):
            backup.rename(original)
        raise HTTPException(500, 'Không thể xóa kịch bản; đã giữ lại dữ liệu để thử lại')
    return {'status': 'success', 'id': str(scenario_id), 'unassigned_devices': devices}
