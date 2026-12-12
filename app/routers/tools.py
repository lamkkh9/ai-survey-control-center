from app.security import verify_admin_key, verify_client_key
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import date, datetime
from pydantic import BaseModel, Field, field_validator
from typing import List
from app.database import get_db
from app.models import Video, DailyViewsLog
from app.view_updates import record_observation, locked_video_rows

router = APIRouter(prefix="/api/v1/tool", tags=["Tool Integration"])

class RealViewItem(BaseModel):
    video_id: int
    real_views: int = Field(ge=0)

class UpdateRealViewsReq(BaseModel):
    updates: List[RealViewItem]

@router.get("/pending-videos", dependencies=[Depends(verify_client_key)])
def get_pending_videos(db: Session = Depends(get_db)):
    videos = db.query(Video).filter(Video.status == "PROCESSING").all()
    return [{"id": v.id, "video_id": v.video_id, "url": v.url, "target_views": v.target_views, "current_views": v.current_views} for v in videos]

@router.post("/update-real-views", dependencies=[Depends(verify_client_key)])
def update_real_views(req: UpdateRealViewsReq, db: Session = Depends(get_db)):
    total_added = 0
    # Resolve database row IDs to public video IDs, then update all orders together.
    observations = {}
    for item in req.updates:
        video = db.get(Video, item.video_id)
        if video:
            observations[video.video_id] = item.real_views
    for video_id, count in observations.items():
        rows = locked_video_rows(db, video_id)
        total_added += record_observation(db, rows, count)
    db.commit()
    return {"status": "success", "added_views": total_added}


class CheckVideoViewRequest(BaseModel):
    url: str = Field(min_length=1,max_length=8192,description='URL HTTPS TikTok cần lấy view qua proxy đã lưu trên server.')

    @field_validator('url')
    @classmethod
    def validate_url(cls,value):
        from app.tiktok_metadata import validate_tiktok_url
        return validate_tiktok_url(value)

@router.post('/check-video-view', dependencies=[Depends(verify_client_key)])
def check_video_view(req: CheckVideoViewRequest):
    from app.tiktok_metadata import fetch_tiktok_metadata,VideoLookupError
    try:
        metadata=fetch_tiktok_metadata(req.url)
        return {'video_id':metadata.video_id,'current_views':metadata.current_views}
    except (VideoLookupError,ValueError):
        raise HTTPException(502,'Chưa lấy được view qua cấu hình proxy trên server; giữ nguyên dữ liệu và thử lại sau.') from None
