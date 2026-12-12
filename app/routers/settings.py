from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field, model_validator, ValidationError, SecretStr, field_validator
from typing import Optional
from app.database import get_db
from app.models import Setting
from app.security import verify_admin_key, verify_client_key

router = APIRouter(prefix="/api/v1/setting", tags=["Settings"])

class UpdateSettingRequest(BaseModel):
    open_link_delay: Optional[int] = Field(5, gt=0)
    video_load_delay: Optional[int] = Field(3, gt=0)
    watch_time_min: Optional[int] = Field(15, gt=0)
    watch_time_max: Optional[int] = Field(30, gt=0)
    views_before_rest: Optional[int] = Field(10, gt=0)
    rest_time_minutes: Optional[int] = Field(5, gt=0)
    max_views_per_video: Optional[int] = Field(1000, gt=0)
    target_platform: Optional[str] = "ALL"
    default_scenario_id: Optional[int] = None

    @model_validator(mode="after")
    def validate_watch_range(self):
        if {'watch_time_min', 'watch_time_max'} <= self.model_fields_set and self.watch_time_min is not None and self.watch_time_max is not None and self.watch_time_max < self.watch_time_min:
            raise ValueError("watch_time_max phải lớn hơn hoặc bằng watch_time_min")
        return self

# ----------------------------------------------------
# 1. API LẤY CẤU HÌNH (TỰ ĐỘNG TẠO BẢN GHI NẾU CHƯA CÓ)
# ----------------------------------------------------
@router.get("/list", dependencies=[Depends(verify_client_key)])
def get_settings(db: Session = Depends(get_db)):
    setting = db.query(Setting).first()
    if not setting:
        # Bổ sung setting_name="DEFAULT_SETTING" để không vi phạm NOT NULL
        setting = Setting(
            id=1,
            setting_name="DEFAULT_SETTING",
            open_link_delay=5,
            video_load_delay=3,
            watch_time_min=15,
            watch_time_max=30,
            views_before_rest=10,
            rest_time_minutes=5,
            max_views_per_video=1000,
            target_platform="ALL",
            default_scenario_id=None
        )
        db.add(setting)
        db.commit()
        db.refresh(setting)
    return [setting]

# ----------------------------------------------------
# 2. API CẬP NHẬT CẤU HÌNH (UPSERT)
# ----------------------------------------------------
@router.put("/update/{setting_id}")
def update_setting(setting_id: int, req: UpdateSettingRequest, db: Session = Depends(get_db), _admin: bool = Depends(verify_admin_key)):
    setting = db.query(Setting).filter(Setting.id == setting_id).first()
    
    # Nếu chưa có trong CSDL thì khởi tạo mới kèm setting_name
    if not setting:
        setting = Setting(id=setting_id, setting_name="DEFAULT_SETTING")
        db.add(setting)

    # Đảm bảo trường setting_name luôn có giá trị
    if not setting.setting_name:
        setting.setting_name = "DEFAULT_SETTING"

    defaults = UpdateSettingRequest().model_dump()
    current = {key: getattr(setting, key, None) for key in defaults}
    current = {key: (defaults[key] if value is None and key not in ('default_scenario_id', 'target_platform') else value)
               for key, value in current.items()}
    changes = req.model_dump(exclude_unset=True)
    if any(value is None and key not in ('default_scenario_id', 'target_platform') for key, value in changes.items()):
        raise HTTPException(422, 'Thông số thời gian và số lượng không được null')
    merged = {**current, **changes}
    try:
        UpdateSettingRequest.model_validate(merged)
    except ValidationError:
        raise HTTPException(422, 'Khoảng thời gian xem không hợp lệ') from None
    for key, value in merged.items():
        setattr(setting, key, value)

    db.commit()
    return {
        "status": "success",
        "message": f"Đã cập nhật cấu hình ID {setting_id} thành công!"
    }


class ViewProxyRequest(BaseModel):
    proxies_text: SecretStr = Field(description='Mỗi dòng ip:port hoặc ip:port:user:pass. Chuỗi rỗng để xóa danh sách. Không trả lại mật khẩu.')

    @field_validator('proxies_text')
    @classmethod
    def validate_lines(cls, value):
        from app.proxy_pool import parse_proxy_lines
        parse_proxy_lines(value.get_secret_value())
        return value

@router.get('/view-proxies', dependencies=[Depends(verify_admin_key)])
def get_view_proxies():
    from app.proxy_pool import proxy_summary
    try:
        return proxy_summary()
    except ValueError as error:
        raise HTTPException(500,str(error)) from None

@router.put('/view-proxies', dependencies=[Depends(verify_admin_key)])
def update_view_proxies(req: ViewProxyRequest):
    from app.proxy_pool import save_proxies
    try:
        return {'status':'success',**save_proxies(req.proxies_text.get_secret_value())}
    except OSError:
        raise HTTPException(500,'Không lưu được proxy trên server; kiểm tra quyền ghi thư mục .runtime') from None
