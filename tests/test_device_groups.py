import unittest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from fastapi import FastAPI
from app.database import Base, get_db
from app.models import Device, DeviceGroup
from app.routers import devices
from test_system_hardening import ASGIClient

class DeviceGroupTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.db.add_all([
            Device(id=1, device_id="DEV_01", device_name="Máy 1", group_name="Mặc định", status="ACTIVE", battery=90),
            Device(id=2, device_id="DEV_02", device_name="Máy 2", group_name="Mặc định", status="ACTIVE", battery=85),
            Device(id=3, device_id="DEV_03", device_name="Máy 3", group_name="Box A", status="OFFLINE", battery=50),
        ])
        self.db.commit()

        app = FastAPI()
        app.include_router(devices.router)
        app.dependency_overrides[get_db] = lambda: self.db
        self.client = ASGIClient(app)

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_get_devices_returns_group_name(self):
        res = self.client.get("/api/v1/device/list")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(len(data), 3)
        self.assertEqual(data[0]["group_name"], "Mặc định")
        self.assertEqual(data[2]["group_name"], "Box A")

    def test_update_device_name_and_group(self):
        res = self.client.request("PUT", "/api/v1/device/update-name/1", json={"name": "Máy VIP 1", "group_name": "Box VIP"})
        self.assertEqual(res.status_code, 200)
        d1 = self.db.query(Device).filter(Device.id == 1).first()
        self.assertEqual(d1.device_name, "Máy VIP 1")
        self.assertEqual(d1.group_name, "Box VIP")

    def test_batch_update_device_group(self):
        res = self.client.post("/api/v1/device/batch-group", json={
            "device_ids": ["DEV_01", "DEV_02"],
            "group_name": "Box Farming"
        })
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["updated_count"], 2)
        self.assertEqual(data["group_name"], "Box Farming")

        d1 = self.db.query(Device).filter(Device.device_id == "DEV_01").first()
        d2 = self.db.query(Device).filter(Device.device_id == "DEV_02").first()
        d3 = self.db.query(Device).filter(Device.device_id == "DEV_03").first()
        self.assertEqual(d1.group_name, "Box Farming")
        self.assertEqual(d2.group_name, "Box Farming")
        self.assertEqual(d3.group_name, "Box A")

    def test_group_crud_endpoints(self):
        # 1. List groups (auto-syncs Mặc định and Box A)
        res = self.client.get("/api/v1/device/groups")
        self.assertEqual(res.status_code, 200)
        groups = res.json()
        group_names = [g["name"] for g in groups]
        self.assertIn("Mặc định", group_names)
        self.assertIn("Box A", group_names)

        # 2. Create new group
        res_create = self.client.post("/api/v1/device/groups", json={"name": "Box TikTok", "note": "Kênh chính"})
        self.assertEqual(res_create.status_code, 201)
        created = res_create.json()
        self.assertEqual(created["name"], "Box TikTok")

        # Reject duplicate
        res_dup = self.client.post("/api/v1/device/groups", json={"name": "box tiktok"})
        self.assertEqual(res_dup.status_code, 409)

        # 3. Delete group (moves devices in that group back to Mặc định)
        box_a = next(g for g in self.client.get("/api/v1/device/groups").json() if g["name"] == "Box A")
        res_del = self.client.request("DELETE", f"/api/v1/device/groups/{box_a['id']}")
        self.assertEqual(res_del.status_code, 200)

        # DEV_03 should now be in Mặc định
        d3 = self.db.query(Device).filter(Device.device_id == "DEV_03").first()
        self.assertEqual(d3.group_name, "Mặc định")

        # Cannot delete Mặc định
        mac_dinh = next(g for g in self.client.get("/api/v1/device/groups").json() if g["name"] == "Mặc định")
        res_del_default = self.client.request("DELETE", f"/api/v1/device/groups/{mac_dinh['id']}")
        self.assertEqual(res_del_default.status_code, 400)

if __name__ == "__main__":
    unittest.main()
