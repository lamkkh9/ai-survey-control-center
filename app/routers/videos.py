from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from datetime import datetime, timedelta
from pydantic import BaseModel, Field, field_validator, SecretStr
from typing import List, Optional
from app.database import get_db, SessionLocal
from app.video_import_jobs import jobs
from app.models import Video, ViewLog
from app.security import verify_admin_key, verify_partner_key, verify_client_key
from app.tiktok_metadata import fetch_tiktok_metadata, validate_tiktok_url, VideoLookupError
import re
import threading
from functools import wraps
from urllib.parse import urlsplit
from app.provider_http import validate_proxy_url
from app.view_updates import record_observation, locked_video_rows

IMPORT_LOCK = threading.RLock()
def _serialize_import(function):
    @wraps(function)
    def wrapped(*args, **kwargs):
        with IMPORT_LOCK:
            return function(*args, **kwargs)
    return wrapped

router = APIRouter(prefix="/api/v1", tags=["Videos"])


# ----------------------------------------------------
# SCHEMAS (PYDANTIC MODELS)
# ----------------------------------------------------
class VideoBatchImportRequest(BaseModel):
    videos_data: List[str] = Field(min_length=1, max_length=500)
    proxy_url: SecretStr | None = Field(default=None, description='Proxy HTTP(S) tùy chọn chỉ cho check view, không trả lại trong phản hồi.')
    setting_id: int = Field(1, ge=1)

    @field_validator('proxy_url')
    @classmethod
    def validate_proxy(cls, value):
        if value is not None:
            validate_proxy_url(value.get_secret_value())
        return value

    @field_validator("videos_data")
    @classmethod
    def validate_video_lines(cls, value):
        for line in value:
            parts = line.strip().split("|")
            if len(parts) != 2 or not parts[0].strip() or not parts[1].strip().isdigit() or int(parts[1].strip()) <= 0:
                raise ValueError(f"Dữ liệu video không hợp lệ: '{line}'. Yêu cầu dạng Link|View cần thêm (số nguyên > 0)")
            validate_tiktok_url(parts[0].strip())
        return value


class PartnerVideoItem(BaseModel):
    url: str = Field(..., min_length=1)
    current_views: int = Field(0, ge=0)
    target_views: int = Field(1000, gt=0)


class PartnerAddVideoRequest(BaseModel):
    partner_key: Optional[str] = None
    videos: List[PartnerVideoItem]


class BatchStatusCheckRequest(BaseModel):
    video_ids: List[str]


class UpdateVideoViewsRequest(BaseModel):
    video_id: str
    current_views: int = Field(..., ge=0)
    status: Optional[str] = None


# ----------------------------------------------------
# 1. API IMPORT VIDEO HÀNG LOẠT (Từ Web Admin)
# ----------------------------------------------------
@router.post("/video/batch-import", dependencies=[Depends(verify_admin_key)])
def batch_import_videos(req: VideoBatchImportRequest, db: Session = Depends(get_db)):
    return import_video_batch(req, db)


def public_id(url):
    try:
        path = urlsplit(url).path
    except (TypeError, ValueError):
        return None
    match = re.search(r'/video/([0-9]+)(?:/|$)', path)
    return match.group(1) if match else None


def import_video_batch(req, db, progress=None):
    resolved, duplicates, seen_ids, seen_urls = [], [], set(), set()
    with IMPORT_LOCK:
        existing = {row[0] for row in db.query(Video.video_id).distinct().all()}
        existing_urls = {row[0].split('?')[0].rstrip('/') for row in db.query(Video.url).distinct().all()}
        existing.update(ident for url in existing_urls if (ident := public_id(url)))
    for index, line in enumerate(req.videos_data, 1):
        url, target = (part.strip() for part in line.split('|'))
        ident = public_id(url)
        key = url.split('?')[0].split('#')[0].rstrip('/')
        duplicate = ident and (ident in existing or ident in seen_ids) or key in existing_urls or key in seen_urls
        if not duplicate:
            try:
                proxy = req.proxy_url.get_secret_value() if req.proxy_url else None
                metadata = fetch_tiktok_metadata(url, proxy_url=proxy) if proxy else fetch_tiktok_metadata(url)
            except (VideoLookupError, ValueError) as exc:
                raise HTTPException(502, detail=f'Dòng {index}: Không lấy được view. Kiểm tra link công khai, proxy hoặc kết nối rồi thử lại. Chưa lưu video nào trong lần nhập này.') from None
            ident = metadata.video_id
            duplicate = ident in existing or ident in seen_ids
            if not duplicate:
                resolved.append((url, int(target), metadata))
                seen_ids.add(ident)
            seen_urls.add(key)
        if duplicate:
            duplicates.append({'line':index, 'video_id':ident, 'reason':'Video đã có hoặc trùng trong lần nhập'})
        if progress:
            progress(index, len(req.videos_data), len(duplicates))
    imported = []
    with IMPORT_LOCK:
        # Re-check after lookups: another request may have imported the same ID.
        existing = {row[0] for row in db.query(Video.video_id).distinct().all()}
        existing.update(ident for row in db.query(Video.url).distinct().all() if (ident := public_id(row[0])))
        for url, requested, metadata in resolved:
            if metadata.video_id in existing:
                duplicates.append({'video_id':metadata.video_id, 'reason':'Video vừa được nhập ở yêu cầu khác'})
                continue
            now = datetime.now()
            db.add(Video(video_id=metadata.video_id, url=url, target_views=metadata.current_views+requested,
                current_views=metadata.current_views, initial_views=metadata.current_views, requested_views=requested,
                setting_id=req.setting_id, status='PROCESSING', created_at=now, completed_at=None))
            db.add(ViewLog(video_id=metadata.video_id, views=metadata.current_views, created_at=now))
            imported.append({'video_id':metadata.video_id,'initial_views':metadata.current_views,'requested_views':requested,'target_views':metadata.current_views+requested})
            existing.add(metadata.video_id)
        db.commit()
    return {'status':'success','count':len(imported),'skipped_duplicates':len(duplicates),
        'duplicates':duplicates,'imported':imported,'message':f'Đã thêm {len(imported)} video, bỏ qua {len(duplicates)} video trùng.'}


# ----------------------------------------------------
# 2. API CHO ĐỐI TÁC THÊM VIDEO
# ----------------------------------------------------
@router.post("/video/partner/add-video")
@_serialize_import
def partner_add_video(req: PartnerAddVideoRequest, db: Session = Depends(get_db)):
    verify_partner_key(req.partner_key)
    added_videos = []
    existing = {row[0] for row in db.query(Video.video_id).distinct().all()}
    existing.update(ident for row in db.query(Video.url).distinct().all() if (ident := public_id(row[0])))
    skipped = 0
    
    for item in req.videos:
        url = item.url.strip()
        if not url:
            continue
            
        v_id = public_id(url) or urlsplit(url).path.rstrip('/').split('/')[-1]
        if v_id in existing:
            skipped += 1
            continue
        existing.add(v_id)
        
        video = Video(
            video_id=v_id,
            url=url,
            current_views=item.current_views,
            initial_views=item.current_views,
            requested_views=max(0, item.target_views-item.current_views),
            target_views=item.target_views,
            setting_id=1,
            status="PROCESSING",
            created_at=datetime.now()
        )
        db.add(video)
        added_videos.append({
            "video_id": v_id,
            "url": url,
            "current_views": item.current_views,
            "target_views": item.target_views
        })
        
    db.commit()
    
    return {
        "status": "success",
        "message": f"Đã nhận và lưu thành công {len(added_videos)} video từ đối tác.",
        "data": added_videos, "skipped_duplicates": skipped
    }


# ----------------------------------------------------
# 3. API LẤY DANH SÁCH VIDEO CHƯA HOÀN THÀNH
# ----------------------------------------------------
@router.get("/video/uncompleted", dependencies=[Depends(verify_client_key)])
def get_uncompleted_videos(db: Session = Depends(get_db)):
    uncompleted_videos = db.query(Video).filter(
        (Video.current_views < Video.target_views) & 
        (Video.status != "COMPLETED") & 
        (Video.status != "BANNED")
    ).all()

    return {
        "status": "success",
        "total": len(uncompleted_videos),
        "videos": [
            {
                "id": v.id,
                "video_id": v.video_id,
                "url": v.url,
                "target_views": v.target_views,
                "current_views": v.current_views,
                "initial_views": v.initial_views,
                "requested_views": v.requested_views,
                "views_increased": (v.current_views - v.initial_views) if (v.initial_views is not None and v.current_views is not None) else 0,
                "status": v.status,
                "created_at": v.created_at.strftime("%Y-%m-%d %H:%M:%S") if v.created_at else None
            }
            for v in uncompleted_videos
        ]
    }


# ----------------------------------------------------
# 4. API LẤY TOÀN BỘ DANH SÁCH VIDEO
# ----------------------------------------------------
@router.get("/video/list", dependencies=[Depends(verify_admin_key)])
def get_all_videos(db: Session = Depends(get_db)):
    videos = db.query(Video).order_by(Video.id.desc()).all()
    return [
        {
            "id": v.id,
            "video_id": v.video_id,
            "url": v.url,
            "target_views": v.target_views,
            "current_views": v.current_views,
            "initial_views": v.initial_views,
            "requested_views": v.requested_views,
            "views_increased": (v.current_views - v.initial_views) if (v.initial_views is not None and v.current_views is not None) else 0,
            "status": v.status,
            "created_at": v.created_at.strftime("%Y-%m-%d %H:%M:%S") if v.created_at else None,
            "completed_at": v.completed_at.strftime("%Y-%m-%d %H:%M:%S") if v.completed_at else None
        }
        for v in videos
    ]


# ----------------------------------------------------
# 5. API CẬP NHẬT VIEWS, TRẠNG THÁI & GHI LOG TỰ ĐỘNG
# ----------------------------------------------------
@router.post("/video/update-views", dependencies=[Depends(verify_client_key)])
def update_video_views(req: UpdateVideoViewsRequest, db: Session = Depends(get_db)):
    rows = locked_video_rows(db, req.video_id)
    if not rows:
        raise HTTPException(status_code=404, detail="Không tìm thấy video trong CSDL")
    record_observation(db, rows, req.current_views, (req.status or '').upper())
    video = rows[0]
    db.commit()
    return {
        "status": "success",
        "video_id": video.video_id,
        "current_views": video.current_views,
        "initial_views": video.initial_views,
        "requested_views": video.requested_views,
        "target_views": video.target_views,
        "views_increased": (video.current_views - video.initial_views) if (video.initial_views is not None and video.current_views is not None) else 0,
        "video_status": video.status
    }


# ----------------------------------------------------
# 6. API TÍNH TỐC ĐỘ TĂNG VIEW (5p, 15p, 30p, 60p)
# ----------------------------------------------------
@router.get("/video/speed-stats", dependencies=[Depends(verify_admin_key)])
def get_video_speed_stats(db: Session = Depends(get_db)):
    now = datetime.now()
    # Count a public video once even when several orders refer to it.
    current = select(Video.video_id, func.max(Video.current_views).label('views')).group_by(Video.video_id).subquery()
    from sqlalchemy import case
    gains = []
    for minutes in (5, 15, 30, 60):
        historical = (select(ViewLog.views)
            .where(ViewLog.video_id == current.c.video_id,
                   ViewLog.created_at <= now - timedelta(minutes=minutes))
            .order_by(ViewLog.created_at.desc(), ViewLog.id.desc())
            .limit(1).correlate(current).scalar_subquery())
        delta = current.c.views - historical
        gains.append(func.coalesce(func.sum(case((delta > 0, delta), else_=0)), 0))
    values = db.execute(select(*gains).select_from(current)).one()
    return {'status': 'success', **{f'gain_{minutes}m': value for minutes, value in zip((5, 15, 30, 60), values)}}


# ----------------------------------------------------
# 7. API KIỂM TRA TRẠNG THÁI HÀNG LOẠT VIDEO
# ----------------------------------------------------
@router.post("/video/batch-status", dependencies=[Depends(verify_client_key)])
def check_batch_video_status(req: BatchStatusCheckRequest, db: Session = Depends(get_db)):
    cleaned_ids = [v_id.rstrip("/").split("/")[-1].strip() for v_id in req.video_ids if v_id.strip()]
    
    videos = db.query(Video).filter(Video.video_id.in_(cleaned_ids)).all()
    found_dict = {v.video_id: v for v in videos}
    
    results = []
    for v_id in cleaned_ids:
        if v_id in found_dict:
            v = found_dict[v_id]
            baseline = v.initial_views or 0
            requested = v.requested_views if v.requested_views is not None else max(0, v.target_views-baseline)
            progress = round(max(0, v.current_views-baseline) / requested * 100, 2) if requested > 0 else (100.0 if v.current_views >= v.target_views else 0.0)
            results.append({
                "video_id": v.video_id,
                "url": v.url,
                "current_views": v.current_views,
                "initial_views": v.initial_views,
                "requested_views": v.requested_views,
                "target_views": v.target_views,
                "views_increased": (v.current_views - v.initial_views) if (v.initial_views is not None and v.current_views is not None) else 0,
                "progress_percent": progress,
                "status": v.status,
                "created_at": v.created_at.strftime("%Y-%m-%d %H:%M:%S") if v.created_at else None,
                "completed_at": v.completed_at.strftime("%Y-%m-%d %H:%M:%S") if v.completed_at else None
            })
        else:
            results.append({
                "video_id": v_id,
                "status": "NOT_FOUND",
                "message": "Video chưa được đăng ký trong hệ thống"
            })

    return {
        "status": "success",
        "total_requested": len(cleaned_ids),
        "data": results
    }


# ----------------------------------------------------
# 8. API XÓA VIDEO THEO ID
# ----------------------------------------------------
@router.delete("/video/delete/{video_id}")
def delete_video(video_id: int, db: Session = Depends(get_db), _admin: bool = Depends(verify_admin_key)):
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video không tồn tại")
    
    db.delete(video)
    db.commit()
    return {"status": "success", "message": f"Đã xóa video ID {video_id}"}


@router.post('/video/import-jobs', status_code=202, dependencies=[Depends(verify_admin_key)])
def start_video_import(req: VideoBatchImportRequest):
    return jobs.submit(req, import_video_batch, SessionLocal)

@router.get('/video/import-jobs/{job_id}', dependencies=[Depends(verify_admin_key)])
def get_video_import(job_id: str):
    return jobs.snapshot(job_id)
