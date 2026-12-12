import unittest
from sqlalchemy import create_engine, text
from app.video_migrations import migrate_video_targets


class VideoMigrationTests(unittest.TestCase):
    def test_legacy_targets_use_first_recorded_count_once(self):
        engine = create_engine('sqlite://')
        with engine.begin() as conn:
            conn.execute(text('CREATE TABLE videos (id INTEGER PRIMARY KEY, video_id TEXT, target_views INTEGER, current_views INTEGER, status TEXT, created_at TEXT, completed_at TEXT)'))
            conn.execute(text('CREATE TABLE view_logs (id INTEGER PRIMARY KEY, video_id TEXT, views INTEGER, created_at TEXT)'))
            conn.execute(text("INSERT INTO videos VALUES (1,'123',10000,200,'PROCESSING','2026-10-16 00:00:00',NULL)"))
            conn.execute(text("INSERT INTO view_logs VALUES (1,'123',999,'2026-10-15 00:00:00'),(2,'123',151,'2026-10-16 00:00:01')"))
        migrate_video_targets(engine)
        with engine.begin() as conn:
            self.assertEqual(tuple(conn.execute(text('SELECT initial_views,requested_views,target_views FROM videos')).one()), (151,10000,10151))
            conn.execute(text('UPDATE videos SET current_views=9999'))
        migrate_video_targets(engine)
        with engine.connect() as conn:
            self.assertEqual(conn.execute(text('SELECT target_views FROM videos')).scalar_one(), 10151)
        engine.dispose()
