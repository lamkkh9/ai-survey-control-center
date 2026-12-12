"""Read the active live monitor for AI/debugging without touching the phone UI."""
import argparse
import json
from pathlib import Path
import sys
import urllib.request


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='backslashreplace')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--after', type=int, default=0, help='Only read events after this cursor')
    parser.add_argument('--limit', type=int, default=30)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    try:
        current = json.loads((root / '.runtime/live-monitor/current.json').read_text(encoding='utf-8'))
        base = f"http://127.0.0.1:{int(current['port'])}"
        def read(path):
            separator = '&' if '?' in path else '?'
            return json.load(urllib.request.urlopen(base + path + separator + 'token=' + current['token'], timeout=5))
        status = read('/api/status')
        events = read('/api/logs?after=' + str(args.after))
        print(json.dumps({'status': status, 'events': events[-max(1, min(args.limit, 3000)):],
                          'next_cursor': events[-1]['cursor'] if events else args.after,
                          'latest_frame': str(Path(status['session']) / 'latest.jpg')}, ensure_ascii=False, indent=2))
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, 'Chưa đọc được bộ theo dõi. Mở Theo_doi_realtime.bat trước. ' + str(error) + '\n')


if __name__ == '__main__':
    main()
