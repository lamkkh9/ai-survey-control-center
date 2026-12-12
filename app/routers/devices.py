from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import List, Optional
from app.database import get_db
from app.models import Device, DeviceGroup, Account, Setting, Scenario
import json
from app.security import verify_admin_key, verify_client_key
from datetime import datetime


router = APIRouter(prefix="/api/v1/device", tags=["Device & Client API"])

# ----------------------------------------------------
# SCHEMAS (Pydantic Models)
# ----------------------------------------------------
class UpdateDeviceNameRequest(BaseModel):
    name: str
    group_name: Optional[str] = None

class BatchUpdateGroupRequest(BaseModel):
    device_ids: List[str]
    group_name: str

class CreateDeviceGroupRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    note: Optional[str] = None

class RegisterDeviceRequest(BaseModel):
    device_id: str = Field(..., min_length=1, max_length=100)
    device_name: Optional[str] = None  # Tên hiển thị gợi nhớ (Nếu không truyền sẽ lấy theo device_id)
    battery: Optional[int] = Field(100, ge=0, le=100)


# ----------------------------------------------------
# 1. API LẤY DANH SÁCH THIẾT BỊ (Dùng cho Web Dashboard)
# ----------------------------------------------------
@router.get("/list", dependencies=[Depends(verify_admin_key)])
def get_devices(db: Session = Depends(get_db)):
    """Lấy danh sách toàn bộ thiết bị trong CSDL"""
    devices = db.query(Device).all()
    return [
        {
            "id": d.id,
            "device_id": d.device_id,
            "device_name": d.device_name,
            "name": d.device_name,
            "group_name": getattr(d, "group_name", "Mặc định") or "Mặc định",
            "status": d.status,
            "battery": d.battery
        }
        for d in devices
    ]


# ----------------------------------------------------
# 2. API CẬP NHẬT TÊN THIẾT BỊ VĨNH VIỄN
# ----------------------------------------------------
@router.put("/update-name/{device_id}")
def update_device_name(device_id: int, req: UpdateDeviceNameRequest, db: Session = Depends(get_db), _admin: bool = Depends(verify_admin_key)):
    """Cập nhật tên thiết bị vĩnh viễn vào CSDL SQLite"""
    device = db.query(Device).filter(Device.id == device_id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Không tìm thấy thiết bị")
    
    device.device_name = req.name
    if req.group_name is not None:
        device.group_name = req.group_name.strip() or "Mặc định"
    db.commit()
    return {"status": "success", "message": f"Đã cập nhật máy ID {device_id} thành '{req.name}'", "name": device.device_name, "group_name": device.group_name}


# ----------------------------------------------------
# 2.5 API GÁN NHÓM HÀNG LOẠT CHO THIẾT BỊ
# ----------------------------------------------------
@router.post("/batch-group", dependencies=[Depends(verify_admin_key)])
def batch_update_device_group(req: BatchUpdateGroupRequest, db: Session = Depends(get_db)):
    """Gán nhóm hàng loạt cho các thiết bị"""
    group = req.group_name.strip() or "Mặc định"
    updated = 0
    for did in req.device_ids:
        device = db.query(Device).filter(Device.device_id == did).first()
        if not device and did.isdigit():
            device = db.query(Device).filter(Device.id == int(did)).first()
        if device:
            device.group_name = group
            updated += 1
    db.commit()
    return {"status": "success", "updated_count": updated, "group_name": group}


# ----------------------------------------------------
# 2.6 QUẢN LÝ NHÓM THIẾT BỊ (DEVICE GROUPS)
# ----------------------------------------------------
def _ensure_default_groups(db: Session):
    default_group = db.query(DeviceGroup).filter(DeviceGroup.name == "Mặc định").first()
    if not default_group:
        default_group = DeviceGroup(name="Mặc định", note="Nhóm mặc định")
        db.add(default_group)
        db.commit()
    
    existing_group_names = {g.name for g in db.query(DeviceGroup).all()}
    device_groups = db.query(Device.group_name).distinct().all()
    for (g_name,) in device_groups:
        clean = (g_name or "").strip()
        if clean and clean not in existing_group_names:
            db.add(DeviceGroup(name=clean))
            existing_group_names.add(clean)
    db.commit()


@router.get("/groups", dependencies=[Depends(verify_admin_key)])
def get_device_groups(db: Session = Depends(get_db)):
    """Lấy danh sách các nhóm thiết bị đã tạo kèm số lượng máy"""
    _ensure_default_groups(db)
    groups = db.query(DeviceGroup).order_by(DeviceGroup.id.asc()).all()
    device_counts = dict(db.query(Device.group_name, func.count(Device.id)).group_by(Device.group_name).all())
    return [
        {
            "id": g.id,
            "name": g.name,
            "note": g.note or "",
            "device_count": device_counts.get(g.name, 0)
        }
        for g in groups
    ]


@router.post("/groups", status_code=status.HTTP_201_CREATED, dependencies=[Depends(verify_admin_key)])
def create_device_group(req: CreateDeviceGroupRequest, db: Session = Depends(get_db)):
    """Tạo một nhóm thiết bị mới"""
    name = req.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Tên nhóm không được để trống")
    existing = db.query(DeviceGroup).filter(func.lower(DeviceGroup.name) == name.lower()).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Nhóm '{name}' đã tồn tại")
    new_group = DeviceGroup(name=name, note=req.note)
    db.add(new_group)
    db.commit()
    db.refresh(new_group)
    return {"status": "success", "id": new_group.id, "name": new_group.name}


@router.delete("/groups/{group_id}", dependencies=[Depends(verify_admin_key)])
def delete_device_group(group_id: int, db: Session = Depends(get_db)):
    """Xóa một nhóm thiết bị (các máy trong nhóm tự chuyển về Mặc định)"""
    group = db.query(DeviceGroup).filter(DeviceGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Không tìm thấy nhóm")
    if group.name == "Mặc định":
        raise HTTPException(status_code=400, detail="Không thể xóa nhóm 'Mặc định'")
    db.query(Device).filter(Device.group_name == group.name).update({"group_name": "Mặc định"})
    db.delete(group)
    db.commit()
    return {"status": "success", "message": f"Đã xóa nhóm '{group.name}', các máy đã được chuyển về 'Mặc định'"}


# ----------------------------------------------------
# 3. API XÓA THIẾT BỊ VĨNH VIỄN
# ----------------------------------------------------
@router.delete("/delete/{device_id}")
def delete_device(device_id: int, db: Session = Depends(get_db), _admin: bool = Depends(verify_admin_key)):
    """Xóa thiết bị ra khỏi CSDL SQLite"""
    device = db.query(Device).filter(Device.id == device_id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Không tìm thấy thiết bị để xóa")
    
    db.delete(device)
    db.commit()
    return {"status": "success", "message": f"Đã xóa thiết bị ID {device_id} khỏi hệ thống"}


# ----------------------------------------------------
# 4. API ĐĂNG KÝ / ĐỒNG BỘ THIẾT BỊ MỚI (Dùng cho App Android Client)
# ----------------------------------------------------
@router.post("/register", dependencies=[Depends(verify_client_key)])
def register_device(req: RegisterDeviceRequest, db: Session = Depends(get_db)):
    """
    App Android gọi API này khi vừa mở app:
    - Nếu máy CHƯA CÓ trong CSDL -> Thêm mới & trả về 'Đã đăng ký thành công'
    - Nếu máy ĐÃ TỒN TẠI trong CSDL -> Cập nhật Pin/Trạng thái & trả về 'Thiết bị đã tồn tại'
    """
    device = db.query(Device).filter(Device.device_id == req.device_id).first()

    if not device:
        # Trường hợp CHƯA CÓ -> Tạo mới
        device_name = req.device_name if req.device_name else f"Máy {req.device_id}"
        new_device = Device(
            device_id=req.device_id,
            device_name=device_name,
            status="ACTIVE",
            battery=req.battery
        )
        db.add(new_device)
        db.commit()
        db.refresh(new_device)

        return {
            "status": "success",
            "message": "Đã đăng ký thành công",
            "is_new": True,
            "data": {
                "id": new_device.id,
                "device_id": new_device.device_id,
                "device_name": new_device.device_name,
                "status": new_device.status,
                "battery": new_device.battery
            }
        }
    else:
        # Trường hợp ĐÃ TỒN TẠI -> Cập nhật Pin & Trạng thái
        device.status = "ACTIVE"
        device.last_active_at = datetime.now()
        if req.battery is not None:
            device.battery = req.battery
        db.commit()

        return {
            "status": "exist",
            "message": "Thiết bị đã tồn tại",
            "is_new": False,
            "data": {
                "id": device.id,
                "device_id": device.device_id,
                "device_name": device.device_name,
                "status": device.status,
                "battery": device.battery
            }
        }


# ----------------------------------------------------
# 5. API LẤY DANH SÁCH ACC & SETTINGS GÁN CHO MÁY (Dùng cho App Android Client)
# ----------------------------------------------------
@router.get("/get-config/{device_id}", dependencies=[Depends(verify_client_key)])
def get_device_config_by_id(device_id: str, db: Session = Depends(get_db)):
    """
    App Android truyền tham số chính xác 'device_id' duy nhất (ví dụ: DEV_01)
    để lấy danh sách Tài khoản được gán và Cấu hình thông số chạy (Settings).
    Dù các máy có tên trùng nhau thì vẫn nhận diện chính xác qua device_id.
    """
    # 1. Bắt buộc lọc theo device_id duy nhất
    device = db.query(Device).filter(Device.device_id == device_id).first()

    if not device:
        raise HTTPException(
            status_code=404, 
            detail=f"Không tìm thấy thiết bị có device_id='{device_id}' trong CSDL"
        )

    device.status = "ACTIVE"
    if hasattr(device, 'last_active_at'):
        device.last_active_at = datetime.now()
    db.commit()
    db.refresh(device)

    # 2. Lấy cấu hình chạy ngẫu nhiên (Settings) mới nhất
    setting = db.query(Setting).order_by(Setting.id.desc()).first()

    # 3. Truy vấn danh sách tài khoản gán cho máy này (lọc theo target_platform nếu được cấu hình)
    account_query = db.query(Account).filter(
        (Account.assigned_device == device.device_id) | 
        (Account.assigned_device == device.device_name)
    )
    if setting and hasattr(setting, 'target_platform') and setting.target_platform:
        plat = str(setting.target_platform).strip().upper()
        if plat and plat != 'ALL':
            account_query = account_query.filter(Account.platform == plat)

    # Sắp xếp theo yêu cầu: Tài khoản chưa login lần cuối lên đầu, tiếp đến tài khoản login từ lâu nhất đến gần nhất
    account_query = account_query.order_by(
        Account.last_login.isnot(None),
        Account.last_login.asc(),
        Account.id.asc()
    )
    accounts = account_query.all()

    setting_data = {
        "open_link_delay": setting.open_link_delay if setting else 5,
        "video_load_delay": setting.video_load_delay if setting else 3,
        "watch_time_min": setting.watch_time_min if setting else 15,
        "watch_time_max": setting.watch_time_max if setting else 30,
        "views_before_rest": setting.views_before_rest if setting else 10,
        "rest_time_minutes": setting.rest_time_minutes if setting else 5,
        "max_views_per_video": setting.max_views_per_video if setting else 1000,
        "target_platform": getattr(setting, "target_platform", "ALL") or "ALL",
        "default_scenario_id": setting.default_scenario_id if setting and hasattr(setting, 'default_scenario_id') else None
    }

    # 4. Lấy kịch bản (Scenario) được gán hoặc kịch bản mặc định / mới nhất
    scenario_data = None
    scenario = None
    use_app_default = False

    if hasattr(device, 'scenario_id') and device.scenario_id is not None:
        if device.scenario_id == -1:
            use_app_default = True
        else:
            scenario = db.query(Scenario).filter(Scenario.id == device.scenario_id).first()
    elif setting and hasattr(setting, 'default_scenario_id') and setting.default_scenario_id is not None:
        if setting.default_scenario_id == -1:
            use_app_default = True
        else:
            scenario = db.query(Scenario).filter(Scenario.id == setting.default_scenario_id).first()
    # No implicit latest fallback: only an explicit device/global selection.
        
    if use_app_default:
        scenario_data = {
            "id": "-1",
            "name": "Kịch bản mặc định của App",
            "document": None,
            "updated_at": None,
            "use_app_default": True
        }
    elif scenario:
        try:
            doc = json.loads(scenario.document) if isinstance(scenario.document, str) else scenario.document
        except:
            doc = {}
        scenario_data = {
            "id": str(scenario.id),
            "name": scenario.name,
            "document": doc,
            "updated_at": scenario.updated_at.isoformat() if scenario.updated_at else None,
            "use_app_default": False
        }

    return {
        "status": "success",
        "device_info": {
            "id": device.id,
            "device_id": device.device_id,
            "device_name": device.device_name,
            "status": device.status,
            "battery": device.battery,
            "scenario_id": device.scenario_id if hasattr(device, 'scenario_id') else None
        },
        "settings": setting_data,
        "scenario": scenario_data,
        "total_accounts": len(accounts),
        "accounts": [
            {
                "id": acc.id,
                "username": acc.username,
                "password": acc.password,
                "two_fa": acc.two_fa,
                "platform": getattr(acc, "platform", "TIKTOK") or "TIKTOK",
                "status": acc.status,
                "last_login": acc.last_login.isoformat() if getattr(acc, "last_login", None) else None
            }
            for acc in accounts
        ]
    }
