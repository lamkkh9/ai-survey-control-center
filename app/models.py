from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, Date, ForeignKey, func, Index
from app.database import Base

class DeviceGroup(Base):
    __tablename__ = "device_groups"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(100), unique=True, nullable=False, index=True)
    note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class Device(Base):
    __tablename__ = "devices"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    device_id = Column(String(100), unique=True, nullable=False, index=True)
    device_name = Column(String(150), nullable=False)
    group_name = Column(String(100), nullable=True, default="Mặc định")
    status = Column(String(20), default='IDLE', index=True)
    battery = Column(Integer, default=100)
    ip_address = Column(String(45))
    last_active_at = Column(DateTime(timezone=True), server_default=func.now())
    scenario_id = Column(Integer, ForeignKey("scenarios.id", ondelete="SET NULL"), nullable=True)

class ScenarioRun(Base):
    __tablename__ = "scenario_runs"
    id = Column(String(36), primary_key=True)
    device_id = Column(String(100), nullable=False, index=True)
    scenario_id = Column(Integer, nullable=False)
    document = Column(Text, nullable=False)
    name = Column(String(255), nullable=False)
    status = Column(String(20), nullable=False, default="QUEUED")
    message = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)

class Account(Base):
    __tablename__ = "accounts"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    password = Column(String)
    two_fa = Column(String, nullable=True)
    platform = Column(String(50), default="TIKTOK", index=True)
    note = Column(Text, nullable=True)
    assigned_device = Column(String, nullable=True)
    status = Column(String, default="LIVE")
    last_active = Column(DateTime, default=datetime.now)
    last_login = Column(DateTime, nullable=True, default=None)

class Setting(Base):
    __tablename__ = "settings"

    id = Column(Integer, primary_key=True, index=True)
    setting_name = Column(String(100), nullable=False)
    open_link_delay = Column(Integer, nullable=False)
    video_load_delay = Column(Integer, nullable=False)
    watch_time_min = Column(Integer, nullable=False)
    watch_time_max = Column(Integer, nullable=False)
    views_before_rest = Column(Integer, nullable=False)
    rest_time_minutes = Column(Integer, nullable=False)
    max_views_per_video = Column(Integer, nullable=False)
    target_platform = Column(String(50), default="ALL", nullable=True)
    default_scenario_id = Column(Integer, ForeignKey("scenarios.id", ondelete="SET NULL"), nullable=True)

class TikTokAccount(Base):
    __tablename__ = "tiktok_accounts"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(100), nullable=False)
    password = Column(String(255), nullable=False)
    status = Column(String(20), default='LIVE', index=True)
    device_id = Column(
        Integer,
        ForeignKey("devices.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class Video(Base):
    __tablename__ = "videos"

    id = Column(Integer, primary_key=True, index=True)
    video_id = Column(String(100), nullable=False)
    url = Column(Text, nullable=False)
    target_views = Column(Integer, nullable=False)
    current_views = Column(Integer, default=0)
    initial_views = Column(Integer, nullable=True)
    requested_views = Column(Integer, nullable=True)
    setting_id = Column(Integer, ForeignKey("settings.id", ondelete="SET NULL"), nullable=True)
    status = Column(String(20), default='PROCESSING', index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    completed_at = Column(DateTime(timezone=True), nullable=True)

    @property
    def views_increased(self) -> int:
        if self.initial_views is not None and self.current_views is not None:
            return self.current_views - self.initial_views
        return 0  # <-- THỜI GIAN HOÀN THÀNH

class DailyViewsLog(Base):
    __tablename__ = "daily_views_log"

    id = Column(Integer, primary_key=True, index=True)
    log_date = Column(Date, unique=True, nullable=False, server_default=func.current_date(), index=True)
    total_views = Column(Integer, default=0)

class ViewLog(Base):
    __tablename__ = "view_logs"
    __table_args__ = (Index('ix_view_logs_video_time_id', 'video_id', 'created_at', 'id'),)

    id = Column(Integer, primary_key=True, index=True)
    video_id = Column(String, index=True)
    views = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.now)



class Scenario(Base):
    __tablename__ = "scenarios"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(255), nullable=False)
    document = Column(
        Text, nullable=False
    )  # Lưu nguyên văn JSON document kịch bản
    updated_at = Column(
        DateTime, default=func.now(), onupdate=func.now()
    )

class SurveyQuestion(Base):
    __tablename__ = "survey_questions"

    id = Column(String(36), primary_key=True)
    fingerprint = Column(String(64), nullable=False, unique=True)
    question = Column(Text, nullable=False)
    options = Column(Text, nullable=False)
    status = Column(String(20), nullable=False, index=True)
    answer_index = Column(Integer)
    error = Column(Text)
    lease_until = Column(DateTime)
    claim_token = Column(String(32))
    created_at = Column(DateTime, nullable=False, server_default=func.now())
