import unittest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from app.database import Base
from app.models import Account, Device, Setting
from app.routers.settings import UpdateSettingRequest, update_setting
from app.routers.devices import get_device_config_by_id

class TargetPlatformFilterTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://')
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)

        # Create setting
        self.setting = Setting(
            id=1,
            setting_name="default",
            open_link_delay=5,
            video_load_delay=3,
            watch_time_min=15,
            watch_time_max=30,
            views_before_rest=10,
            rest_time_minutes=5,
            max_views_per_video=1000,
            target_platform="ALL"
        )
        self.db.add(self.setting)

        # Create device
        self.device = Device(id=1, device_id="DEV_01", device_name="Device 1", status="ACTIVE")
        self.db.add(self.device)

        # Create accounts across different platforms
        self.accounts = [
            Account(id=1, username="user_tiktok", password="p1", two_fa="", platform="TIKTOK", assigned_device="DEV_01", status="LIVE"),
            Account(id=2, username="user_fb", password="p2", two_fa="", platform="FACEBOOK", assigned_device="DEV_01", status="LIVE"),
            Account(id=3, username="user_zalo", password="p3", two_fa="", platform="ZALO", assigned_device="DEV_01", status="LIVE"),
            Account(id=4, username="user_tiktok_other_dev", password="p4", two_fa="", platform="TIKTOK", assigned_device="OTHER_DEV", status="LIVE"),
        ]
        self.db.add_all(self.accounts)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_default_or_all_returns_all_assigned_accounts(self):
        res = get_device_config_by_id("DEV_01", self.db)
        self.assertEqual(res["status"], "success")
        usernames = [acc["username"] for acc in res["accounts"]]
        self.assertEqual(len(usernames), 3)
        self.assertIn("user_tiktok", usernames)
        self.assertIn("user_fb", usernames)
        self.assertIn("user_zalo", usernames)
        self.assertNotIn("user_tiktok_other_dev", usernames)

    def test_target_platform_facebook_filters_accounts(self):
        update_setting(1, UpdateSettingRequest(target_platform="FACEBOOK"), self.db)
        res = get_device_config_by_id("DEV_01", self.db)
        self.assertEqual(res["status"], "success")
        self.assertEqual(res["settings"]["target_platform"], "FACEBOOK")
        usernames = [acc["username"] for acc in res["accounts"]]
        self.assertEqual(usernames, ["user_fb"])

    def test_target_platform_tiktok_filters_accounts(self):
        update_setting(1, UpdateSettingRequest(target_platform="TIKTOK"), self.db)
        res = get_device_config_by_id("DEV_01", self.db)
        self.assertEqual(res["status"], "success")
        self.assertEqual(res["settings"]["target_platform"], "TIKTOK")
        usernames = [acc["username"] for acc in res["accounts"]]
        self.assertEqual(usernames, ["user_tiktok"])

    def test_target_platform_case_insensitivity(self):
        update_setting(1, UpdateSettingRequest(target_platform="zalo"), self.db)
        res = get_device_config_by_id("DEV_01", self.db)
        self.assertEqual(res["status"], "success")
        usernames = [acc["username"] for acc in res["accounts"]]
        self.assertEqual(usernames, ["user_zalo"])

if __name__ == "__main__":
    unittest.main()
