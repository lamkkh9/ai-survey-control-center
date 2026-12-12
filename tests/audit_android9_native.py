"""Check VPN ELF imports against libraries pulled from the connected API 28 phone."""
import json
import struct
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def symbols(data):
    assert data[:4] == b'\x7fELF'
    bits = data[4]
    header = struct.unpack_from('<16sHHIIIIIHHHHHH' if bits == 1 else '<16sHHIQQQIHHHHHH', data)
    offset, size, count = header[6], header[11], header[12]
    fmt = '<IIIIIIIIII' if bits == 1 else '<IIQQQQIIQQ'
    sections = [struct.unpack_from(fmt, data, offset + i * size) for i in range(count)]
    imports, exports = set(), set()
    for section in sections:
        if section[1] != 11:
            continue
        strings = sections[section[6]]
        table = data[strings[4]:strings[4] + strings[5]]
        for pos in range(section[4], section[4] + section[5], section[9]):
            sym = struct.unpack_from('<IIIBBH' if bits == 1 else '<IBBHQQ', data, pos)
            name, info, index = (sym[0], sym[3], sym[5]) if bits == 1 else (sym[0], sym[1], sym[3])
            if not name:
                continue
            name = table[name:table.index(b'\0', name)].decode()
            # Unresolved weak imports are optional at runtime.
            if index == 0 and info >> 4 != 2:
                imports.add(name)
            elif index != 0:
                exports.add(name)
    return imports, exports

if __name__ == '__main__':
    available = set()
    for path in (ROOT / 'tests/android9-native').glob('*.so'):
        available |= symbols(path.read_bytes())[1]
    aar = ROOT / 'app_auto_android/xem_video/app/libs/hev-socks5-tunnel-2.18.0.aar'
    with zipfile.ZipFile(aar) as z:
        imports, _ = symbols(z.read('jni/armeabi-v7a/libhev-socks5-tunnel.so'))
    missing = sorted(imports - available)
    report = {'device': 'SM_J730G', 'sdk': 28, 'abi': 'armeabi-v7a', 'requiredImports': sorted(imports), 'missing': missing}
    (ROOT / 'tests/android9-native/audit.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'requiredImports': len(imports), 'missing': missing}))
    assert not missing, 'Native dependency requires symbols absent on Android 9'
