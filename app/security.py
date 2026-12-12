import os
import secrets
from fastapi import Header, HTTPException, status
from typing import Optional

ADMIN_API_KEY = os.getenv("ADMIN_API_KEY")
PARTNER_API_KEY = os.getenv("PARTNER_API_KEY")
DEVICE_API_KEY = os.getenv("DEVICE_API_KEY")

def _matches(expected, supplied):
    return bool(expected and supplied and secrets.compare_digest(expected.encode(), supplied.encode()))

def verify_client_key(
    x_device_key: Optional[str] = Header(None, alias="X-Device-Key"),
    x_admin_key: Optional[str] = Header(None, alias="X-Admin-Key"),
):
    """Local mode stays compatible; secured mode requires a device or admin key."""
    if not ADMIN_API_KEY and not DEVICE_API_KEY:
        return True
    if _matches(ADMIN_API_KEY, x_admin_key) or _matches(DEVICE_API_KEY, x_device_key):
        return True
    raise HTTPException(401, "Cần X-Device-Key hoặc X-Admin-Key hợp lệ để truy cập API thiết bị.")

def verify_admin_key(x_admin_key: Optional[str] = Header(None, alias="X-Admin-Key")):
    """
    Xác thực quyền Admin cho các tác vụ nhạy cảm (xóa thiết bị, xóa acc, đổi cấu hình).
    - Nếu môi trường CHƯA đặt ADMIN_API_KEY: Cho phép đi qua (Chế độ local mặc định, tiện dùng).
    - Nếu môi trường ĐÃ đặt ADMIN_API_KEY: Bắt buộc client phải truyền đúng X-Admin-Key.
    """
    if ADMIN_API_KEY:
        if not _matches(ADMIN_API_KEY, x_admin_key):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Truy cập bị từ chối: Khóa Admin (X-Admin-Key) không hợp lệ hoặc chưa được cung cấp."
            )
    elif DEVICE_API_KEY:
        raise HTTPException(503, "Server cần cấu hình ADMIN_API_KEY để dùng API quản trị.")
    return True

def verify_partner_key(partner_key: Optional[str]):
    """
    Xác thực khóa tích hợp đối tác API video.
    - Nếu đã đặt PARTNER_API_KEY: Yêu cầu partner_key khớp.
    """
    if PARTNER_API_KEY:
        if not _matches(PARTNER_API_KEY, partner_key):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Khóa đối tác (partner_key) không hợp lệ."
            )
    elif ADMIN_API_KEY or DEVICE_API_KEY:
        raise HTTPException(503, "Tích hợp đối tác chưa được cấu hình PARTNER_API_KEY.")
    return True
