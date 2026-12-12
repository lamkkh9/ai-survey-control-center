from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import List, Optional
from app.database import get_db
from app.models import Account, Device
from app.security import verify_admin_key, verify_client_key
from datetime import datetime

router = APIRouter(prefix="/api/v1/account", tags=["Account API"])

class AccountImportItem(BaseModel):
    id: Optional[int] = None
    username: str
    pass_word: Optional[str] = ""
    two_fa: Optional[str] = ""
    platform: Optional[str] = "TIKTOK"
    note: Optional[str] = ""
    assigned_device: Optional[str] = "Chưa gán"
    status: Optional[str] = "LIVE"

class BatchImportRequest(BaseModel):
    accounts: List[dict]

class BatchDeleteRequest(BaseModel):
    ids: List[int]

class UpdateAccountRequest(BaseModel):
    username: Optional[str] = None
    password: Optional[str] = None
    two_fa: Optional[str] = None
    platform: Optional[str] = None
    assigned_device: Optional[str] = None
    status: Optional[str] = None
    note: Optional[str] = None

class BatchUpdateAccountsRequest(BaseModel):
    account_ids: List[int] = Field(min_length=1, max_length=20000)
    status: Optional[str] = None
    platform: Optional[str] = None
    assigned_device: Optional[str] = None
    note: Optional[str] = None

class DistributeAccountsRequest(BaseModel):
    account_ids: List[int] = Field(min_length=1, max_length=20000)
    device_ids: List[str] = Field(min_length=1, max_length=500)

@router.post('/distribute', dependencies=[Depends(verify_admin_key)])
def distribute_accounts(req: DistributeAccountsRequest, db: Session = Depends(get_db)):
    account_ids = list(dict.fromkeys(req.account_ids))
    device_ids = list(dict.fromkeys(req.device_ids))
    if any(i <= 0 for i in account_ids) or any(not device.strip() for device in device_ids):
        raise HTTPException(422, 'ID tài khoản hoặc thiết bị không hợp lệ')
    targets = {d.device_id for d in db.query(Device).filter(Device.device_id.in_(device_ids)).all()}
    rows = {a.id: a for a in db.query(Account).filter(Account.id.in_(account_ids)).all()}
    if set(device_ids) != targets:
        raise HTTPException(404, 'Có máy đã chọn không tồn tại; chưa thay đổi tài khoản')
    if set(account_ids) != set(rows):
        raise HTTPException(404, 'Có tài khoản đã chọn không tồn tại; chưa thay đổi tài khoản')
    counts = dict.fromkeys(device_ids, 0)
    for index, account_id in enumerate(account_ids):
        device_id = device_ids[index % len(device_ids)]
        rows[account_id].assigned_device = device_id
        counts[device_id] += 1
    db.commit()
    return {'status': 'success', 'assigned_count': len(account_ids),
            'distribution': [{'device_id': key, 'count': count} for key, count in counts.items()]}

class UpdateAccountStatusRequest(BaseModel):
    username: str
    status: str  # Ví dụ: LIVE, WRONG_USER, WRONG_PASS, WRONG_2FA, BANNED

# ----------------------------------------------------
# 1. API LẤY DANH SÁCH TÀI KHOẢN (Cho Web Dashboard)
# ----------------------------------------------------
@router.get("/list", dependencies=[Depends(verify_admin_key)])
def get_all_accounts(platform: Optional[str] = Query(None), db: Session = Depends(get_db)):
    query = db.query(Account)
    if platform:
        query = query.filter(Account.platform == platform.upper())
    accounts = query.all()
    return [
        {
            "id": acc.id,
            "username": acc.username,
            "password": acc.password,
            "pass": acc.password,
            "two_fa": acc.two_fa,
            "twoFA": acc.two_fa,
            "platform": getattr(acc, "platform", "TIKTOK") or "TIKTOK",
            "note": getattr(acc, "note", "") or "",
            "assigned_device": acc.assigned_device,
            "assignedDevice": acc.assigned_device,
            "status": acc.status,
            "last_login": acc.last_login.strftime("%Y-%m-%d %H:%M:%S") if getattr(acc, "last_login", None) else None,
            "last_active": acc.last_active.strftime("%Y-%m-%d %H:%M:%S") if getattr(acc, "last_active", None) else None
        }
        for acc in accounts
    ]

# ----------------------------------------------------
# 2. API IMPORT / CẬP NHẬT TÀI KHOẢN HÀNG LOẠT
# ----------------------------------------------------
@router.post("/batch-import", dependencies=[Depends(verify_admin_key)])
def batch_import_accounts(req: BatchImportRequest, db: Session = Depends(get_db)):
    added_count = 0
    for acc in req.accounts:
        username = acc.get("username")
        if not username:
            continue
            
        existing = db.query(Account).filter(Account.username == username).first()
        assigned = acc.get("assignedDevice") or acc.get("assigned_device") or "Chưa gán"
        pass_val = acc.get("pass") or acc.get("password") or ""
        two_fa_val = acc.get("twoFA") or acc.get("two_fa") or ""
        platform_val = str(acc.get("platform") or "TIKTOK").upper()
        note_val = acc.get("note") or ""
        status_val = str(acc.get("status") or "LIVE").upper()

        if not existing:
            new_acc = Account(
                username=username,
                password=pass_val,
                two_fa=two_fa_val,
                platform=platform_val,
                note=note_val,
                assigned_device=assigned,
                status=status_val
            )
            db.add(new_acc)
            added_count += 1
        else:
            existing.assigned_device = assigned
            if pass_val: existing.password = pass_val
            if two_fa_val: existing.two_fa = two_fa_val
            if platform_val: existing.platform = platform_val
            if note_val: existing.note = note_val
            existing.status = status_val

    db.commit()
    return {"status": "success", "message": f"Đã đồng bộ {len(req.accounts)} tài khoản vào CSDL SQLite"}

# ----------------------------------------------------
# 3. API XÓA 1 TÀI KHOẢN THEO ID KHỎI CSDL
# ----------------------------------------------------
@router.delete("/delete/{account_id}")
def delete_account(account_id: int, db: Session = Depends(get_db), _admin: bool = Depends(verify_admin_key)):
    account = db.query(Account).filter(Account.id == account_id).first()
    if not account:
        raise HTTPException(status_code=404, detail="Tài khoản không tồn tại trong CSDL")
    
    db.delete(account)
    db.commit()
    return {"status": "success", "message": f"Đã xóa tài khoản ID {account_id} khỏi CSDL"}

# ----------------------------------------------------
# 5. API XÓA HÀNG LOẠT TÀI KHOẢN KHỎI CSDL
# ----------------------------------------------------
@router.post("/batch-delete")
def batch_delete_accounts(req: BatchDeleteRequest, db: Session = Depends(get_db), _admin: bool = Depends(verify_admin_key)):
    if req.ids:
        # Xóa các account có ID nằm trong mảng req.ids
        db.query(Account).filter(Account.id.in_(req.ids)).delete(synchronize_session='fetch')
        db.commit()
    return {"status": "success", "message": f"Đã xóa vĩnh viễn {len(req.ids)} tài khoản khỏi CSDL"}

# ----------------------------------------------------
# 6. API CẬP NHẬT TRẠNG THÁI TÀI KHOẢN (Cho App Android)
# ----------------------------------------------------
class RecordLoginRequest(BaseModel):
    username: str
    device_id: Optional[str] = None
    status: Optional[str] = "LIVE"

@router.post("/record-login", dependencies=[Depends(verify_client_key)])
def record_account_login(req: RecordLoginRequest, db: Session = Depends(get_db)):
    """
    App Android gọi sau khi login thành công.
    Server ghi nhận thời điểm nhận request là thời gian login lần cuối (last_login).
    """
    acc = db.query(Account).filter(Account.username == req.username).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản trong CSDL")
    
    now = datetime.now()
    acc.last_login = now
    acc.last_active = now
    if req.status:
        acc.status = req.status.upper()
    if req.device_id:
        acc.assigned_device = req.device_id
    db.commit()
    db.refresh(acc)
    
    return {
        "status": "success",
        "message": f"Đã ghi nhận đăng nhập lần cuối cho tài khoản '{acc.username}' lúc {acc.last_login}",
        "username": acc.username,
        "last_login": acc.last_login.strftime("%Y-%m-%d %H:%M:%S") if acc.last_login else None,
        "status_account": acc.status
    }

@router.post("/update-status", dependencies=[Depends(verify_client_key)])
def update_account_status(req: UpdateAccountStatusRequest, db: Session = Depends(get_db)):
    """
    App Android gọi khi cập nhật trạng thái hoặc báo kết quả login.
    Các status gợi ý: LIVE, WRONG_USER, WRONG_PASS, WRONG_2FA, BANNED
    Nếu status là LIVE / LOGIN_SUCCESS / LOGGED_IN -> tự động cập nhật last_login.
    """
    acc = db.query(Account).filter(Account.username == req.username).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản trong CSDL")
    
    status_upper = req.status.upper()
    acc.status = status_upper
    now = datetime.now()
    acc.last_active = now
    if status_upper in ("LIVE", "LOGIN_SUCCESS", "LOGGED_IN", "SUCCESS"):
        acc.last_login = now
        
    db.commit()
    
    return {
        "status": "success",
        "message": f"Đã cập nhật trạng thái tài khoản '{req.username}' thành '{acc.status}'",
        "last_login": acc.last_login.strftime("%Y-%m-%d %H:%M:%S") if getattr(acc, "last_login", None) else None
    }

# ----------------------------------------------------
# 7. API CẬP NHẬT THÔNG TIN / TRẠNG THÁI 1 TÀI KHOẢN (Cho Web)
# ----------------------------------------------------
@router.put("/update/{account_id}", dependencies=[Depends(verify_admin_key)])
def update_account(account_id: int, req: UpdateAccountRequest, db: Session = Depends(get_db)):
    account = db.query(Account).filter(Account.id == account_id).first()
    if not account:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản trong CSDL")

    if req.username is not None:
        trimmed_user = req.username.strip()
        if not trimmed_user:
            raise HTTPException(status_code=422, detail="Username không được để trống")
        if trimmed_user != account.username:
            existing = db.query(Account).filter(Account.username == trimmed_user).first()
            if existing and existing.id != account_id:
                raise HTTPException(status_code=409, detail="Username này đã tồn tại trên tài khoản khác")
            account.username = trimmed_user

    if req.password is not None:
        account.password = req.password
    if req.two_fa is not None:
        account.two_fa = req.two_fa
    if req.platform is not None:
        account.platform = req.platform.strip().upper()
    if req.assigned_device is not None:
        account.assigned_device = req.assigned_device.strip()
    if req.status is not None:
        account.status = req.status.strip().upper()
    if req.note is not None:
        account.note = req.note

    db.commit()
    db.refresh(account)

    return {
        "status": "success",
        "message": f"Đã cập nhật thông tin tài khoản '{account.username}'",
        "account": {
            "id": account.id,
            "username": account.username,
            "password": account.password,
            "pass": account.password,
            "two_fa": account.two_fa,
            "twoFA": account.two_fa,
            "platform": getattr(account, "platform", "TIKTOK") or "TIKTOK",
            "note": getattr(account, "note", "") or "",
            "assigned_device": account.assigned_device,
            "assignedDevice": account.assigned_device,
            "status": account.status,
        }
    }

# ----------------------------------------------------
# 8. API CẬP NHẬT HÀNG LOẠT TÀI KHOẢN (Cho Web)
# ----------------------------------------------------
@router.post("/batch-update", dependencies=[Depends(verify_admin_key)])
def batch_update_accounts(req: BatchUpdateAccountsRequest, db: Session = Depends(get_db)):
    account_ids = list(dict.fromkeys(req.account_ids))
    if any(i <= 0 for i in account_ids):
        raise HTTPException(422, "ID tài khoản không hợp lệ")

    accounts = db.query(Account).filter(Account.id.in_(account_ids)).all()
    if not accounts:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản nào phù hợp")

    for acc in accounts:
        if req.status is not None:
            acc.status = req.status.strip().upper()
        if req.platform is not None:
            acc.platform = req.platform.strip().upper()
        if req.assigned_device is not None:
            acc.assigned_device = req.assigned_device.strip()
        if req.note is not None:
            acc.note = req.note

    db.commit()
    return {
        "status": "success",
        "updated_count": len(accounts),
        "message": f"Đã cập nhật {len(accounts)} tài khoản thành công"
    }
