"""Server-only HTTP proxy list. Public/client settings never receive credentials."""
import json
import os
import sqlite3
import threading
import uuid
from pathlib import Path
from urllib.parse import quote,urlsplit

PROXY_FILE = Path(__file__).resolve().parents[1] / '.runtime' / 'check-view-proxies.json'
LOCK = threading.RLock()

def parse_proxy_lines(text):
    if len(text)>65536:
        raise ValueError('Danh sách proxy quá dài, tối đa 64 KB.')
    proxies = []
    seen = set()
    for index, raw in enumerate(text.splitlines(),1):
        line = raw.strip()
        if not line:
            continue
        parts = line.split(':',3)
        if len(parts) not in (2,4):
            raise ValueError(f'Dòng {index}: dùng ip:port hoặc ip:port:user:pass.')
        host, port = parts[0].strip(), parts[1].strip()
        if not host or any(c in host for c in '/@?# \t') or not port.isdigit() or not 1 <= int(port) <= 65535:
            raise ValueError(f'Dòng {index}: IP/host hoặc port không hợp lệ (1–65535).')
        auth = ''
        if len(parts) == 4:
            if not parts[2] or not parts[3]:
                raise ValueError(f'Dòng {index}: user và pass không được rỗng.')
            auth = quote(parts[2],safe='')+':'+quote(parts[3],safe='')+'@'
        proxy = 'http://'+auth+host.lower()+':'+str(int(port))
        try:
            if not urlsplit(proxy).hostname:
                raise ValueError()
        except ValueError:
            raise ValueError(f'Dòng {index}: địa chỉ proxy không hợp lệ.') from None
        if proxy not in seen:
            seen.add(proxy);proxies.append(proxy)
        if len(proxies)>200:
            raise ValueError('Tối đa 200 proxy trong danh sách.')
    return proxies

def load_proxies():
    with LOCK:
        try:
            value=json.loads(PROXY_FILE.read_text(encoding='utf-8'))['proxies']
            if not isinstance(value,list) or len(value)>200:
                raise ValueError()
            for item in value:
                p=urlsplit(item) if isinstance(item,str) else None
                if p is None or p.scheme!='http' or not p.hostname or not p.port or not 1<=p.port<=65535:
                    raise ValueError()
            return value
        except FileNotFoundError:
            return []
        except (OSError,ValueError,KeyError,TypeError):
            raise ValueError('Không đọc được danh sách proxy đã lưu; lưu lại trong Settings.') from None

def save_proxies(text):
    proxies=parse_proxy_lines(text)
    with LOCK:
        PROXY_FILE.parent.mkdir(parents=True,exist_ok=True)
        temporary=PROXY_FILE.with_name(PROXY_FILE.name+'.'+uuid.uuid4().hex+'.tmp')
        try:
            with temporary.open('x',encoding='utf-8') as output:
                os.chmod(temporary,0o600)
                json.dump({'proxies':proxies},output)
            temporary.replace(PROXY_FILE)
        finally:
            temporary.unlink(missing_ok=True)
    return proxy_summary()

def proxy_summary():
    proxies=load_proxies()
    return {'count':len(proxies),'entries':[{'address':f'{urlsplit(p).hostname}:{urlsplit(p).port}','authenticated':urlsplit(p).username is not None} for p in proxies],
            'environment_proxy':any(os.getenv(key) for key in ('TIKWM_PROXY_URL','HTTPS_PROXY','https_proxy','HTTP_PROXY','http_proxy','ALL_PROXY','all_proxy'))}

def next_proxy(rate_path):
    proxies=load_proxies()
    if not proxies:
        return None
    path=Path(rate_path);path.parent.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(str(path),timeout=300)
    try:
        db.execute('CREATE TABLE IF NOT EXISTS proxy_cursor (id INTEGER PRIMARY KEY, position INTEGER NOT NULL)')
        db.execute('BEGIN IMMEDIATE')
        row=db.execute('SELECT position FROM proxy_cursor WHERE id=1').fetchone()
        position=row[0] if row else 0
        db.execute('INSERT OR REPLACE INTO proxy_cursor VALUES (1,?)',((position+1)%len(proxies),))
        db.commit()
        return proxies[position%len(proxies)]
    finally:db.close()
