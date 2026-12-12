import os
import sys
import time
import requests
from app.provider_http import tikwm_get
from datetime import datetime

def normalize_backend_url(value: str) -> str:
    # cmd.exe's `set NAME=value && ...` includes the space before &&.
    return value.strip().rstrip('/') or 'http://192.168.100.6/api/v1'


# Lấy cấu hình từ biến môi trường hoặc fallback về localhost
DEFAULT_URL = normalize_backend_url(os.getenv("BACKEND_BASE_URL", "http://192.168.100.6/api/v1"))
DELAY_BETWEEN_VIDEOS = int(os.getenv("DELAY_BETWEEN_VIDEOS", "30"))
CHECK_INTERVAL_EMPTY = int(os.getenv("CHECK_INTERVAL_EMPTY", "15"))
REQUEST_TIMEOUT = 12

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
}

# Keep backend credentials separate from public TikWM request headers.
BACKEND_HEADERS = {**HEADERS}
if os.getenv("DEVICE_API_KEY"):
    BACKEND_HEADERS["X-Device-Key"] = os.environ["DEVICE_API_KEY"]


def log(msg: str):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{timestamp}] {msg}"
    try:
        print(line, flush=True)
    except UnicodeEncodeError:
        print(line.encode(sys.stdout.encoding or 'utf-8', errors='backslashreplace').decode(sys.stdout.encoding or 'utf-8'), flush=True)

def json_object(response, source):
    """Never treat HTTP 200/null or an HTML response as a valid API result."""
    try:
        data = response.json()
    except ValueError:
        log(f"[{source} JSON ERROR] Phản hồi không phải JSON hợp lệ (HTTP {response.status_code}).")
        return None
    if not isinstance(data, dict):
        log(f"[{source} JSON ERROR] Cần JSON object, nhận {type(data).__name__}. Kiểm tra URL API/cấu hình server.")
        return None
    return data

def find_working_backend_url(base_url: str) -> str:
    """Kiểm tra kết nối tới backend, tự động fallback nếu localhost/IP thay đổi"""
    base_url = normalize_backend_url(base_url)
    candidates = [base_url]
    if "127.0.0.1" in base_url:
        candidates.append(base_url.replace("127.0.0.1", "localhost"))
    elif "localhost" in base_url:
        candidates.append(base_url.replace("localhost", "127.0.0.1"))
    
    for url in candidates:
        try:
            res = requests.get(f"{url}/video/uncompleted", headers=BACKEND_HEADERS, allow_redirects=False, timeout=3)
            if res.status_code == 200:
                data = res.json()
                if isinstance(data, dict) and isinstance(data.get('videos'), list):
                    return url
        except Exception:
            continue
    return base_url

BACKEND_BASE_URL = DEFAULT_URL

def get_real_tiktok_views(video_url: str):
    """
    Gọi TikWM API lấy view thực tế của video TikTok.
    Trả về: (views_count, status_code)
    status_code: 'OK' | 'BANNED' | 'ERROR'
    """
    try:
        response = tikwm_get(video_url)
        if response.status_code == 200:
            data = json_object(response, 'TIKWM')
            if data is None:
                return -1, "ERROR"
            code = data.get("code")
            if code == 0:
                video = data.get('data')
                if not isinstance(video, dict):
                    log("   [TIKWM JSON ERROR] Thiếu object data của video; giữ nguyên view.")
                    return -1, "ERROR"
                raw_views = video.get('play_count')
                if isinstance(raw_views, bool) or not str(raw_views).isdigit():
                    log("   [TIKWM JSON ERROR] play_count thiếu hoặc không phải số nguyên không âm; giữ nguyên view.")
                    return -1, "ERROR"
                views = int(raw_views)
                return views, "OK"
            elif code in [-1, 10001, 10002]:  # TikWM báo link die / video bị gỡ / bị ẩn
                return 0, "BANNED"
            else:
                log(f"   [TIKWM INFO] API trả mã lỗi: {code} - {data.get('msg', 'Không rõ')}")
                return -1, "ERROR"
        else:
            log(f"   [TIKWM HTTP ERROR] Mã phản hồi: {response.status_code}")
    except requests.exceptions.Timeout:
        log("   [TIKWM TIMEOUT] Hết thời gian chờ kết nối tới TikWM (12s)")
    except requests.exceptions.RequestException as e:
        log("   [TIKWM LỖI MẠNG] Không thể lấy view; kiểm tra proxy/kết nối hoặc giới hạn request.")
    except Exception as e:
        log("   [TIKWM LỖI] Không lấy được view; giữ nguyên dữ liệu.")
    return -1, "ERROR"

def get_real_tiktok_views_from_backend(video_url: str):
    """Keep proxy credentials and the shared limiter on the backend, even for remote tools."""
    try:
        response=requests.post(f"{BACKEND_BASE_URL}/tool/check-video-view",json={'url':video_url},
            headers=BACKEND_HEADERS,allow_redirects=False,timeout=(6,180))
        if response.status_code == 404:
            log('[CHECK VIEW] Backend cũ chưa có API proxy tập trung; dùng cấu hình proxy cục bộ.')
            return get_real_tiktok_views(video_url)
        if response.status_code != 200:
            log(f'[CHECK VIEW] Backend HTTP {response.status_code}; giữ nguyên view.')
            return -1,'ERROR'
        data=json_object(response,'BACKEND CHECK VIEW')
        views=data.get('current_views') if data else None
        if isinstance(views,bool) or not str(views).isdigit():
            return -1,'ERROR'
        return int(views),'OK'
    except (requests.RequestException,ValueError):
        log('[CHECK VIEW] Không kết nối được API check view của backend; giữ nguyên dữ liệu.')
        return -1,'ERROR'


def update_views_to_backend(video_id: str, current_views: int, status: str = "PROCESSING"):
    global BACKEND_BASE_URL
    payload = {
        "video_id": video_id,
        "current_views": current_views,
        "status": status
    }
    try:
        response = requests.post(
            f"{BACKEND_BASE_URL}/video/update-views",
            json=payload,
            headers=BACKEND_HEADERS,
            allow_redirects=False,
            timeout=REQUEST_TIMEOUT
        )
        if response.status_code == 200:
            res_data = json_object(response, 'BACKEND UPDATE')
            if res_data is None:
                return False
            log(f"   [CẬP NHẬT THÀNH CÔNG] Video: {video_id} -> Status: {res_data.get('video_status')} (Views: {current_views})")
            return True
        else:
            log(f"   [CẬP NHẬT THẤT BÀI] Backend trả mã HTTP {response.status_code}: {response.text}")
    except requests.exceptions.RequestException as e:
        log(f"   [LỖI KẾT NỐI BACKEND] Không gửi được dữ liệu về {BACKEND_BASE_URL}: {e}")
        # Thử dò lại URL backend
        BACKEND_BASE_URL = find_working_backend_url(DEFAULT_URL)
    return False

def fetch_uncompleted_videos():
    global BACKEND_BASE_URL
    try:
        res = requests.get(f"{BACKEND_BASE_URL}/video/uncompleted", headers=BACKEND_HEADERS, allow_redirects=False, timeout=REQUEST_TIMEOUT)
        if res.status_code == 200:
            data = json_object(res, 'BACKEND LIST')
            if data is None:
                return []
            items = data.get('videos')
            if not isinstance(items, list):
                log('[BACKEND LIST JSON ERROR] videos phải là danh sách; không thể quét phản hồi này.')
                return []
            videos = []
            for index, item in enumerate(items, start=1):
                if not isinstance(item, dict):
                    log(f'[BACKEND VIDEO ERROR] Bỏ qua dòng {index}: cần object, nhận {type(item).__name__}.')
                    continue
                # update-views uses the TikTok video_id, not the database row id.
                video_id = item.get('video_id')
                url = item.get('url')
                if not isinstance(video_id, (str, int)) or isinstance(video_id, bool) or not str(video_id).strip() or not isinstance(url, str) or not url.strip():
                    log(f'[BACKEND VIDEO ERROR] Bỏ qua dòng {index}: thiếu video_id hoặc URL hợp lệ.')
                    continue
                if any(isinstance(item.get(k), bool) or not str(item.get(k)).isdigit() for k in ('target_views', 'current_views')):
                    log(f'[BACKEND VIDEO ERROR] Bỏ qua dòng {index}: target_views/current_views không hợp lệ.')
                    continue
                videos.append({**item, 'video_id': str(video_id).strip(), 'url': url.strip(), 'target_views': int(item['target_views']), 'current_views': int(item['current_views'])})
            return videos
        else:
            log(f"[BACKEND CẢNH BÁO] Không lấy được danh sách video, HTTP code: {res.status_code}")
    except requests.exceptions.RequestException as e:
        log(f"[BACKEND LỖI KẾT NỐI] Không kết nối được tới {BACKEND_BASE_URL}: {e}")
        BACKEND_BASE_URL = find_working_backend_url(DEFAULT_URL)
    return []

def main():
    global BACKEND_BASE_URL
    BACKEND_BASE_URL = find_working_backend_url(DEFAULT_URL)
    log("====================================================================")
    log(" Khởi động TOOL AUTO CHECK VIEW TIKTOK (TikWM Engine)")
    log(f" - Backend Endpoint : {BACKEND_BASE_URL}")
    log(f" - Tần suất giãn cách: {DELAY_BETWEEN_VIDEOS}s/video")
    log("====================================================================")

    consecutive_errors = 0

    while True:
        try:
            video_list = fetch_uncompleted_videos()

            if not video_list:
                log(f"[DANH SÁCH TRỐNG] Không có video nào cần tăng view. Chờ {CHECK_INTERVAL_EMPTY}s...")
                time.sleep(CHECK_INTERVAL_EMPTY)
                continue

            log(f"[BẮT ĐẦU QUÉT] Đang có {len(video_list)} video cần kiểm tra view...")

            for index, item in enumerate(video_list, start=1):
                v_id = item.get("video_id") or str(item.get("id"))
                url = item.get("url")
                target = item.get("target_views", 0)
                current = item.get("current_views", 0)

                log(f"[{index}/{len(video_list)}] Đang kiểm tra Video ID: {v_id} (Hiện tại: {current}/{target})")
                views, status_code = get_real_tiktok_views_from_backend(url)

                if status_code == "BANNED":
                    log(f"    --> ⚠️ CẢNH BÁO: Video đã bị gỡ / Banned / Private trên TikTok! Link: {url}")
                    update_views_to_backend(v_id, current, status="BANNED")
                    consecutive_errors = 0
                elif status_code == "OK":
                    log(f"    --> ✅ View thực tế: {views:,} / Target: {target:,}")
                    update_views_to_backend(v_id, views)
                    consecutive_errors = 0
                else:
                    log(f"    --> ❌ Không lấy được view cho video {v_id}, giữ nguyên view hiện tại.")
                    consecutive_errors += 1
                    if consecutive_errors >= 5:
                        log("    --> [CẢNH BÁO] Gặp lỗi liên tiếp 5 lần với TikWM, tạm nghỉ 60s để tránh bị chặn IP...")
                        time.sleep(60)
                        consecutive_errors = 0

                time.sleep(DELAY_BETWEEN_VIDEOS)

        except KeyboardInterrupt:
            log("Nhận tín hiệu dừng từ người dùng (Ctrl+C). Đang thoát...")
            sys.exit(0)
        except Exception as e:
            log(f"[LỖI NGOẠI LỆ TRONG VÒNG LẶP CHÍNH] {e}")
            time.sleep(10)

if __name__ == "__main__":
    main()
