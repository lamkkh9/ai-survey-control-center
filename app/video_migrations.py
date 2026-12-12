"""Idempotent migration from the old Link|Target input to Link|ViewsToAdd."""
from sqlalchemy import inspect, text
from app.models import ViewLog


def migrate_video_targets(engine):
    for index in ViewLog.__table__.indexes:
        if index.name == 'ix_view_logs_video_time_id':
            index.create(bind=engine, checkfirst=True)
    columns = {column['name'] for column in inspect(engine).get_columns('videos')}
    with engine.begin() as connection:
        for name in ('initial_views', 'requested_views'):
            if name not in columns:
                connection.execute(text(f'ALTER TABLE videos ADD COLUMN {name} INTEGER'))
        # Prefer the first recorded count after import. For old rows without a
        # history, only the currently stored count can be recovered.
        legacy = connection.execute(text('''
            SELECT id, target_views, COALESCE(
                (SELECT views FROM view_logs
                 WHERE view_logs.video_id = videos.video_id
                   AND view_logs.created_at >= videos.created_at
                 ORDER BY view_logs.created_at, view_logs.id LIMIT 1),
                current_views, 0) AS baseline FROM videos
            WHERE requested_views IS NULL
        ''')).mappings().all()
        for row in legacy:
            connection.execute(text('''
            UPDATE videos SET initial_views = :baseline, requested_views = :requested,
                target_views = :goal,
                status = CASE WHEN status = 'BANNED' THEN status
                              WHEN current_views >= :goal THEN 'COMPLETED'
                              ELSE 'PROCESSING' END,
                completed_at = CASE WHEN current_views >= :goal
                                    THEN completed_at ELSE NULL END
            WHERE id = :id AND requested_views IS NULL
            '''), {'id': row['id'], 'baseline': row['baseline'],
                   'requested': row['target_views'], 'goal': row['baseline'] + row['target_views']})
