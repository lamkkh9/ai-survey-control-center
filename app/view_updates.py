"""One public observation updates every order for that video, with one history point."""
from datetime import datetime
from sqlalchemy import select, update
from app.models import DailyViewsLog, ViewLog, Video


def locked_video_rows(db, video_id):
    # SELECT FOR UPDATE is ignored by SQLite. Acquire its writer lock before reading.
    db.execute(update(Video).where(Video.video_id == video_id)
               .values(current_views=Video.current_views).execution_options(synchronize_session=False))
    return db.query(Video).filter(Video.video_id == video_id).populate_existing().all()


def record_observation(db, rows, count, status=None, now=None):
    now = now or datetime.now()
    previous = max((row.current_views or 0 for row in rows), default=count)
    if status == 'BANNED':
        for row in rows:
            row.status = 'BANNED'
        return 0
    for row in rows:
        row.current_views = count
        if row.status == 'BANNED':
            continue
        completed = count >= row.target_views
        row.status = 'COMPLETED' if completed else 'PROCESSING'
        row.completed_at = (row.completed_at or now) if completed else None
    db.add(ViewLog(video_id=rows[0].video_id, views=count, created_at=now))
    gained = max(0, count - previous)
    if gained:
        # Atomic increments prevent concurrent workers from losing daily totals.
        dialect = db.get_bind().dialect.name
        if dialect in {'sqlite', 'postgresql'}:
            if dialect == 'sqlite':
                from sqlalchemy.dialects.sqlite import insert
            else:
                from sqlalchemy.dialects.postgresql import insert
            statement = insert(DailyViewsLog).values(log_date=now.date(), total_views=gained)
            db.execute(statement.on_conflict_do_update(
                index_elements=['log_date'],
                set_={'total_views': DailyViewsLog.total_views + gained}))
        else:
            daily = db.execute(select(DailyViewsLog).where(DailyViewsLog.log_date == now.date()).with_for_update()).scalar_one_or_none()
            if daily is None:
                db.add(DailyViewsLog(log_date=now.date(), total_views=gained))
            else:
                daily.total_views += gained
    return gained
