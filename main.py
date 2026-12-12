import os
from fastapi import FastAPI, HTTPException
from contextlib import asynccontextmanager
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.openapi.utils import get_openapi
from app.api_documentation import annotate_openapi
from apscheduler.schedulers.background import BackgroundScheduler
from datetime import datetime, timedelta

from app.database import SessionLocal, engine, Base
from app.models import Device
from app.video_migrations import migrate_video_targets
from app.static_paths import resolve_static_file
from app.routers import devices, accounts, videos, tools
from app.routers import settings
from app.routers import scenario
from app.routers import runs
from app.routers import ai_scenarios
from app.routers import monitor
from app.routers import survey_ai

Base.metadata.create_all(bind=engine)
migrate_video_targets(engine)

@asynccontextmanager
async def lifespan(app):
    scheduler.start()
    try:
        yield
    finally:
        scheduler.shutdown(wait=False)

app = FastAPI(title="AutoPhone Control Center API", docs_url="/docs", lifespan=lifespan)

# Cấu hình CORS để các thiết bị trong mạng LAN / Internet truy cập được API
cors_origins_raw = os.getenv("CORS_ORIGINS", "*")
cors_origins = [o.strip() for o in cors_origins_raw.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins if cors_origins else ["*"],
    allow_credentials="*" not in cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

def check_device_timeouts():
    db = SessionLocal()
    try:
        now = datetime.now()
        device_list = db.query(Device).all()
        for dev in device_list:
            if dev.last_active_at:
                diff_minutes = (now - dev.last_active_at).total_seconds() / 60.0
                if diff_minutes > 20:
                    dev.status = "OFFLINE"
                elif diff_minutes > 10:
                    dev.status = "IDLE"
        db.commit()
    finally:
        db.close()

scheduler = BackgroundScheduler()
scheduler.add_job(check_device_timeouts, 'interval', minutes=1)
scheduler.add_job(survey_ai.process_next_question, 'interval', seconds=2, max_instances=1)

# Đăng ký các API Routers
app.include_router(devices.router)
app.include_router(accounts.router)
app.include_router(videos.router)
app.include_router(tools.router)
app.include_router(settings.router)
app.include_router(scenario.router)
app.include_router(runs.router)
app.include_router(ai_scenarios.router)
app.include_router(monitor.router)
app.include_router(survey_ai.router)

def documented_openapi():
    if app.openapi_schema is None:
        app.openapi_schema = annotate_openapi(get_openapi(title=app.title, version=app.version, routes=app.routes))
    return app.openapi_schema

app.openapi = documented_openapi
# ----------------------------------------------------
# CẤU HÌNH PHỤC VỤ WEB FRONTEND REACT (DIST) TẠI PORT 9999
# ----------------------------------------------------
DIST_DIR = os.path.join(os.path.dirname(__file__), "dist")

if os.path.exists(DIST_DIR):
    # Mount tĩnh thư mục assets chứa js/css/images
    app.mount("/assets", StaticFiles(directory=os.path.join(DIST_DIR, "assets")), name="assets")

    # Xử lý phục vụ Single Page Application (SPA) React
    @app.get("/{full_path:path}")
    async def serve_react_app(full_path: str):
        # Giữ lại các đường dẫn API và Docs không bị đè bởi React
        if full_path.startswith("api/") or full_path in ["api", "docs", "redoc", "openapi.json"]:
            raise HTTPException(404, "Không tìm thấy API")

        file_path = resolve_static_file(DIST_DIR, full_path)
        if full_path and file_path.is_file():
            return FileResponse(file_path)

        # Mặc định trả về index.html cho các route React Frontend
        return FileResponse(os.path.join(DIST_DIR, "index.html"))
else:
    @app.get("/")
    def read_root():
        return {
            "system": "AutoPhone Control Center",
            "status": "online",
            "message": "Chưa tìm thấy thư mục 'dist'. Hãy build web trước (npm run build)!",
            "docs_url": "/docs"
        }
