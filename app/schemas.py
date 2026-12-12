import re
from pydantic import BaseModel, Field, field_validator, ValidationInfo, model_validator
from typing import List, Optional, Dict, Any, Union

class SettingCreate(BaseModel):
    setting_name: str
    open_link_delay: int = Field(..., gt=0, description="Phải là số nguyên > 0")
    video_load_delay: int = Field(..., gt=0, description="Phải là số nguyên > 0")
    watch_time_min: int = Field(..., gt=0, description="Phải là số nguyên > 0")
    watch_time_max: int = Field(..., gt=0, description="Phải là số nguyên > 0")
    views_before_rest: int = Field(..., gt=0, description="Phải là số nguyên > 0")
    rest_time_minutes: int = Field(..., gt=0, description="Phải là số nguyên > 0")
    max_views_per_video: int = Field(..., gt=0, description="Phải là số nguyên > 0")

    @model_validator(mode='after')
    def validate_watch_time(self):
        if self.watch_time_max < self.watch_time_min:
            raise ValueError('watch_time_max phải lớn hơn hoặc bằng watch_time_min')
        return self

class SettingResponse(SettingCreate):
    id: int
    class Config:
        from_attributes = True

# Accounts Import Schema
class AccountImportRequest(BaseModel):
    accounts_data: List[str]

    @field_validator('accounts_data')
    def validate_format(cls, v):
        for line in v:
            if "|" not in line or len(line.split("|")) < 2:
                raise ValueError(f"Định dạng tài khoản không hợp lệ: '{line}'. Yêu cầu dạng user|pass")
        return v

# Batch Video Import Schema
class VideoBatchImportRequest(BaseModel):
    setting_id: int
    videos_data: List[str]

    @field_validator('videos_data')
    def validate_video_lines(cls, v):
        for line in v:
            parts = line.split("|")
            if len(parts) != 2 or not parts[1].strip().isdigit() or int(parts[1].strip()) <= 0:
                raise ValueError(f"Dữ liệu video không hợp lệ: '{line}'. Yêu cầu dạng Link|Target (Target > 0)")
        return v

# =====================================================================
# SCENARIO AUTOMATION SCHEMAS (SCHEMA VERSION 2)
# =====================================================================

class ScenarioVariableSchema(BaseModel):
    name: str
    type: str  # Static | Dynamic Account | Runtime
    value: str

    @field_validator("name")
    def validate_variable_name(cls, v: str) -> str:
        # Kiểm tra ký tự hợp lệ: chỉ chứa chữ cái, chữ số, dấu gạch dưới
        if not re.match(r"^[A-Za-z0-9_]+$", v):
            raise ValueError(
                "Tên biến chỉ được chứa chữ cái, chữ số và dấu gạch dưới (_)"
            )
        # Kiểm tra phải chứa ít nhất 1 chữ cái hoặc dấu gạch dưới (không chứa toàn số)
        if not re.search(r"[A-Za-z_]", v):
            raise ValueError(
                "Tên biến không được chứa toàn chữ số, phải có ít nhất 1 chữ cái hoặc dấu gạch dưới"
            )
        return v

class ScenarioNodeSchema(BaseModel):
    id: str
    type: str
    category: Optional[str] = None
    title: Optional[str] = None
    desc: Optional[str] = None
    x: Optional[float] = None
    y: Optional[float] = None
    config: Optional[Dict[str, Any]] = None
    extra: Optional[str] = None

class ScenarioEdgeSchema(BaseModel):
    id: str
    from_: str = Field(..., alias="from")
    fromPort: str
    to: str

    class Config:
        populate_by_name = True

# Request tạo mới / cập nhật kịch bản
class ScenarioCreateRequest(BaseModel):
    schemaVersion: int = Field(2, ge=2, le=2)
    id: Optional[Union[str, int]] = None
    name: str = Field(..., min_length=1, max_length=255)
    nodes: List[ScenarioNodeSchema]
    edges: List[ScenarioEdgeSchema]
    variables: List[ScenarioVariableSchema] = Field(default_factory=list)
    updatedAt: Optional[str] = None

class ScenarioUpdateRequest(ScenarioCreateRequest):
    expectedUpdatedAt: Optional[str] = None

class ScenarioRenameRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)

# Response danh sách kịch bản
class ScenarioSummaryResponse(BaseModel):
    id: str
    name: str
    updated_at: Optional[str] = None

# Response chi tiết kịch bản
class ScenarioDetailResponse(BaseModel):
    id: str
    name: str
    document: Dict[str, Any]
    updated_at: Optional[str] = None

    class Config:
        from_attributes = True
