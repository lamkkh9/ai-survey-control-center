"""Structural validation shared by scenario persistence and execution requests."""
import json
import re
from decimal import Decimal, InvalidOperation
from pathlib import Path
from functools import lru_cache
from fastapi import HTTPException

SCHEMA_PATH = Path(__file__).resolve().parents[1] / 'src/scenario.schema.json'

@lru_cache(maxsize=2)
def _read_schema(path, modified_ns, size):
    schema = json.loads(Path(path).read_text(encoding='utf-8'))
    types = schema['properties']['nodes']['items']['properties']['type']['enum']
    if not isinstance(types, list) or not types or not all(isinstance(t, str) for t in types):
        raise ValueError('Invalid card enum')
    return schema

def get_schema():
    """Refresh the generated contract when it changes, without importing stale types."""
    try:
        stat = SCHEMA_PATH.stat()
        return _read_schema(str(SCHEMA_PATH), stat.st_mtime_ns, stat.st_size)
    except (OSError, ValueError, KeyError, TypeError):
        raise HTTPException(503, detail='Contract kịch bản trên server thiếu hoặc không hợp lệ; hãy sinh lại scenario.schema.json.') from None

# Compatibility for code/tests importing the initial schema. Runtime callers use get_schema.
SCHEMA = get_schema()

PORTS = {
    'START': {'TRUE'}, 'SUB_START': {'TRUE'}, 'END': set(), 'RETURN': set(),
    'BREAK_LOOP': {'ERROR'},
    'ELEMENT_EXISTS': {'TRUE', 'FALSE', 'ERROR'}, 'IF_COMPARE': {'TRUE', 'FALSE', 'ERROR'},
    'LOOP_FOR': {'LAP', 'XONG', 'ERROR'}, 'LOOP_WHILE': {'LAP', 'XONG', 'ERROR'},
    'SPLIT_TEXT': {'TRUE', 'HET_DONG', 'ERROR'}, 'SCROLL_UNTIL': {'THAY', 'KHONG_THAY', 'ERROR'},
    'HTTP_REQUEST': {'THANH_CONG', 'THAT_BAI', 'ERROR'}, 'SET_PROXY': {'THANH_CONG', 'THAT_BAI', 'ERROR'},
    'PARSE_JSON': {'TRUE', 'LOI_JSON', 'ERROR'},
}

def validate_document(doc):
    def fail(message):
        raise HTTPException(422, detail=message)
    if doc.get('schemaVersion') != 2:
        fail('Kịch bản cần schemaVersion 2; mở và lưu lại trên web')
    nodes, edges = doc.get('nodes', []), doc.get('edges', [])
    if not 1 <= len(nodes) <= 10000 or len(edges) > 50000:
        fail('Graph rỗng hoặc vượt giới hạn')
    # Use the generated node union as the authoritative list of card types.
    types = set(get_schema()['properties']['nodes']['items']['properties']['type']['enum'])
    ids = {n.get('id'): n for n in nodes}
    if len(ids) != len(nodes) or any(not key for key in ids):
        fail('Node ID thiếu hoặc trùng')
    if sum(n.get('type') == 'START' for n in nodes) != 1:
        fail('Cần đúng một START')
    unsupported = [n for n in nodes if n.get('type') not in types]
    if unsupported:
        details = ', '.join(f"{str(n.get('type', ''))[:80]} ({str(n.get('id', ''))[:80]})" for n in unsupported[:5])
        fail(f'Card không hỗ trợ: {details}. Kiểm tra phiên bản web và contract server.')
    if any(n.get('type') != 'START' and not isinstance(n.get('config'), dict) for n in nodes):
        fail('Card thiếu config')
    variables = doc.get('variables', [])
    names = [v.get('name', '') for v in variables]
    pattern = r'(?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+'
    if len(set(names)) != len(names) or any(not re.fullmatch(pattern, name) for name in names):
        fail('Tên biến không hợp lệ hoặc trùng')
    if any(v.get('type', 'Static') not in {'Static', 'Dynamic Account', 'Runtime'} for v in variables):
        fail('Loại biến không hỗ trợ')
    subs = [n['config'].get('name', '') for n in nodes if n.get('type') == 'SUB_START']
    if any(not name.strip() for name in subs) or len(set(subs)) != len(subs):
        fail('Tên hàm con thiếu hoặc trùng')
    used = set()
    for edge in edges:
        source, target, port = edge.get('from'), edge.get('to'), edge.get('fromPort', 'TRUE')
        if source not in ids or target not in ids:
            fail('Dây nối node không tồn tại')
        if port not in PORTS.get(ids[source]['type'], {'TRUE', 'ERROR'}):
            fail('Cổng ra không hợp lệ')
        if ids[target]['type'] in {'START', 'SUB_START'} or (source, port) in used:
            fail('Cổng có nhiều dây hoặc dây đi vào điểm bắt đầu')
        used.add((source, port))
    return doc

def validate_execution(doc):
    """Execution-only checks: drafts may still be saved while being wired."""
    validate_document(doc)
    by_id = {n['id']: n for n in doc['nodes']}
    outgoing = {node_id: {} for node_id in by_id}
    for edge in doc['edges']:
        outgoing[edge['from']][edge.get('fromPort', 'TRUE')] = edge['to']
    optional = {'ERROR', 'THAT_BAI', 'LOI_JSON'}
    seen, pending = set(), [n['id'] for n in doc['nodes'] if n['type'] == 'START']
    while pending:
        node_id = pending.pop()
        if node_id in seen:
            continue
        seen.add(node_id)
        pending.extend(outgoing[node_id].values())
        node = by_id[node_id]
        if node['type'] == 'CALL_SCENARIO' and node.get('config', {}).get('targetType') == 'subroutine':
            sub = next((n for n in doc['nodes'] if n['type'] == 'SUB_START' and n['config'].get('name') == node['config'].get('subroutine')), None)
            if not sub:
                raise HTTPException(422, f"[{node_id}] Không tìm thấy hàm con được gọi")
            pending.append(sub['id'])
    def require(node_id, port):
        if port not in outgoing[node_id]:
            raise HTTPException(422, f'[{node_id}] Thiếu dây {port}; nối card cuối quay lại FOR/WHILE hoặc dùng Thoát vòng lặp')
    for node_id in seen:
        node = by_id[node_id]
        config = node.get('config', {})
        if node['type'] == 'SPLIT_TEXT':
            mode = config.get('mode', 'lines')
            if mode not in ('lines', 'characters'):
                raise HTTPException(422, f'[{node_id}] Chế độ tách không hợp lệ')
            if mode == 'characters':
                raw = config.get('chunkSize', '')
                if '{{' not in str(raw):
                    try:
                        size = Decimal(str(raw).strip())
                        valid = size.is_finite() and 1 <= size <= 100000 and size == size.to_integral_value()
                    except InvalidOperation:
                        valid = False
                    if not valid:
                        raise HTTPException(422, f'[{node_id}] Số ký tự mỗi lần phải là số nguyên từ 1 đến 100000')
                target = config.get('targetVar', '')
                count = config.get('countVar') or ''
                if not isinstance(target, str) or not isinstance(count, str):
                    raise HTTPException(422, f'[{node_id}] Tên biến nhận phải là chuỗi')
                target, count = target.strip(), count.strip()
                pattern = r'(?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+'
                if not re.fullmatch(pattern, target) or (count and (not re.fullmatch(pattern, count) or count == target)):
                    raise HTTPException(422, f'[{node_id}] Biến nhận nhóm ký tự/số nhóm thiếu, sai hoặc trùng tên')
        if node['type'] in {'PARSE_JSON', 'HTTP_REQUEST'}:
            if config.get('missingPath', 'empty') not in {'empty', 'error'}:
                raise HTTPException(422, f'[{node_id}] Cách xử lý đường dẫn JSON không hợp lệ')
            for row in config.get('extract', []):
                if not row.get('targetVar'):
                    continue
                path = re.sub(r'\{\{(?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+\}\}', '0', str(row.get('path', '')).strip())
                if not re.fullmatch(r'(?:[^.\[\]\s]+|\[\d+\])(?:\.[^.\[\]\s]+|\[\d+\])*', path):
                    raise HTTPException(422, f'[{node_id}] Đường dẫn JSON sai cú pháp; dùng [{{{{acc_so}}}}].username, không dùng [{{{{acc_so}}}}].[username]')
        if node['type'] == 'START':
            require(node_id, 'TRUE')
        if node['type'] not in {'LOOP_FOR', 'LOOP_WHILE'}:
            continue
        key = 'count' if node['type'] == 'LOOP_FOR' else 'maxLoops'
        raw = config.get(key)
        if raw is not None and '{{' not in str(raw):
            minimum = 0 if key == 'count' else 1
            try:
                value = Decimal(str(raw))
                valid = value.is_finite() and minimum <= value <= 100000 and value == value.to_integral_value()
            except InvalidOperation:
                valid = False
            if not valid:
                raise HTTPException(422, f'[{node_id}] {key} phải là số nguyên trong [{minimum},100000]')
        require(node_id, 'LAP'); require(node_id, 'XONG')
        exits = {target for port, target in outgoing[node_id].items() if port != 'LAP'}
        body, pending, finished = set(), [outgoing[node_id]['LAP']], False
        while pending:
            current = pending.pop()
            if current == node_id or current in exits:
                finished = True
                continue
            if current in body:
                continue
            body.add(current)
            kind = by_id[current]['type']
            if kind in {'BREAK_LOOP', 'RETURN', 'END'}:
                finished = True
                continue
            for port in PORTS.get(kind, {'TRUE', 'ERROR'}) - optional:
                require(current, port)
            pending.extend(target for port, target in outgoing[current].items() if port not in optional)
        if body and not finished:
            raise HTTPException(422, f'[{node_id}] Thân vòng không có đường quay lại hoặc thoát hợp lệ')
    return doc
