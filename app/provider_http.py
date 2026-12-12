"""One in-flight TikWM request per host, at least one second between starts."""
import os
import sqlite3
import time
from pathlib import Path
from urllib.parse import urlsplit
import requests
from app.proxy_pool import next_proxy


def validate_proxy_url(value):
    if not value:
        return None
    value = value.strip()
    try:
        p = urlsplit(value)
        if p.scheme not in ('http', 'https') or not p.hostname or p.port == 0 or p.query or p.fragment or p.path not in ('', '/'):
            raise ValueError()
        p.port
    except ValueError:
        raise ValueError('Proxy phải là http://[user:pass@]host:port hoặc https://[user:pass@]host:port, không kèm path/query.') from None
    return value


class ProviderGate:
    def __init__(self, path=None, clock=time.time, sleep=time.sleep):
        self.path = Path(path) if path else Path(__file__).resolve().parents[1] / '.runtime' / 'tikwm-rate.sqlite3'
        self.clock, self.sleep = clock, sleep
    def call(self, request):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(str(self.path), timeout=300)
        try:
            db.execute('CREATE TABLE IF NOT EXISTS rate (id INTEGER PRIMARY KEY, next_at REAL NOT NULL)')
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT next_at FROM rate WHERE id=1').fetchone()
            self.sleep(max(0, (row[0] if row else 0) - self.clock()))
            db.execute('INSERT OR REPLACE INTO rate VALUES (1,?)', (self.clock()+1.05,))
            try:
                return request()
            finally:
                db.commit()
        finally:
            db.close()
    def defer(self, seconds):
        db = sqlite3.connect(str(self.path), timeout=300)
        try:
            with db:
                db.execute('UPDATE rate SET next_at=MAX(next_at,?) WHERE id=1', (self.clock()+seconds,))
        finally:
            db.close()


class ProviderRateLimited(requests.RequestException):
    pass

gate = ProviderGate()

def tikwm_get(url, proxy_url=None):
    proxy = validate_proxy_url(proxy_url or next_proxy(gate.path) or os.getenv('TIKWM_PROXY_URL'))
    proxies = {'http':proxy, 'https':proxy} if proxy else None
    for attempt in range(3):
        response = gate.call(lambda: requests.get('https://www.tikwm.com/api/', params={'url':url},
            headers={'User-Agent':'Mozilla/5.0', 'Accept':'application/json'}, proxies=proxies,
            allow_redirects=False, timeout=12))
        limited = response.status_code == 429
        if response.status_code == 200:
            try:
                payload = response.json()
                message = str(payload.get('msg', '')).lower() if isinstance(payload,dict) else ''
                limited = any(word in message for word in ['too frequent','too fast','rate limit','1 request/second'])
            except ValueError:
                pass
        if not limited:
            return response
        if attempt == 2:
            raise ProviderRateLimited('Dịch vụ giới hạn request; vui lòng thử lại sau')
        try:
            wait = min(60, max(2 ** (attempt+1), float(response.headers.get('Retry-After',0))))
        except (ValueError, TypeError):
            wait = 2 ** (attempt+1)
        gate.defer(wait)
    return response
