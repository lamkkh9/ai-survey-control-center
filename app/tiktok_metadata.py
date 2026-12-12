"""Read the initial view count; a failed lookup must never become zero views."""
import re
from dataclasses import dataclass
from urllib.parse import urlsplit

import requests
from app.provider_http import tikwm_get


class VideoLookupError(ValueError):
    pass


@dataclass(frozen=True)
class TikTokMetadata:
    video_id: str
    current_views: int


def validate_tiktok_url(url: str) -> str:
    try:
        parsed = urlsplit(url)
        if (parsed.scheme != 'https' or not parsed.hostname
                or not (parsed.hostname == 'tiktok.com' or parsed.hostname.endswith('.tiktok.com'))
                or parsed.username or parsed.password or parsed.port not in (None, 443)):
            raise ValueError()
    except ValueError:
        raise ValueError('Link video phải là URL HTTPS của TikTok.') from None
    return url


def fetch_tiktok_metadata(url: str, proxy_url: str | None = None) -> TikTokMetadata:
    validate_tiktok_url(url)
    try:
        response = tikwm_get(url, proxy_url)
        response.raise_for_status()
        payload = response.json()
    except (requests.RequestException, ValueError):
        raise VideoLookupError('Không kết nối được dịch vụ lấy view hoặc phản hồi không hợp lệ. Hãy thử lại.') from None
    if not isinstance(payload, dict) or payload.get('code') != 0 or isinstance(payload.get('code'), bool):
        raise VideoLookupError('Dịch vụ chưa lấy được video. Kiểm tra link/video công khai và thử lại.')
    data = payload.get('data')
    if not isinstance(data, dict):
        raise VideoLookupError('Dịch vụ không trả thông tin video.')
    views = data.get('play_count')
    if isinstance(views, bool) or not re.fullmatch(r'[0-9]+', str(views)):
        raise VideoLookupError('Dịch vụ không trả lượt xem hợp lệ; chưa lưu video.')
    # A short share URL contains no numeric ID. Resolve it from the provider's
    # metadata, while full URLs are parsed without their query string.
    match = re.search(r'/video/([0-9]+)(?:/|$)', urlsplit(url).path)
    supplied_id = match.group(1) if match else None
    provider_id = data.get('id')
    if isinstance(provider_id, bool):
        provider_id = None
    provider_id = str(provider_id) if provider_id is not None else ''
    if provider_id and not re.fullmatch(r'[0-9]+', provider_id):
        raise VideoLookupError('Dịch vụ trả mã video không hợp lệ.')
    if supplied_id and provider_id and supplied_id != provider_id:
        raise VideoLookupError('Mã video trả về không khớp với link yêu cầu.')
    video_id = supplied_id or provider_id
    if not video_id:
        raise VideoLookupError('Không xác định được mã video từ link rút gọn.')
    return TikTokMetadata(video_id=video_id, current_views=int(views))
