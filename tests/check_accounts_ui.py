"""Browser regression with local fixtures; never assigns real accounts."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

def main():
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT / 'dist')))
    Thread(target=server.serve_forever, daemon=True).start()
    devices = [{'id': i, 'device_id': f'DEV_{i}', 'device_name': f'Phone {i}'} for i in range(1, 4)]
    accounts = [{'id': i, 'username': f'user{i}', 'pass': 'fixture-only', 'twoFA': '', 'status': status, 'assignedDevice': device} for i, status, device in [(1, 'LIVE', 'DEV_1'), (2, 'BANNED', 'Phone 1'), (3, 'DIE', 'DEV_2'), (4, 'LIVE', 'Chưa gán'), (5, 'CUSTOM', 'DEV_3')]]
    distributed = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, channel='chrome')
            page = browser.new_page(viewport={'width': 1440, 'height': 1000})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            def route_api(route):
                path = route.request.url.split('/api/', 1)[1]
                if path == 'v1/device/list': payload = devices
                elif path == 'v1/account/list': payload = accounts
                elif path == 'v1/account/distribute':
                    request = route.request.post_data_json
                    distributed.append(request)
                    counts = dict.fromkeys(request['device_ids'], 0)
                    for index, account_id in enumerate(request['account_ids']):
                        device = request['device_ids'][index % len(request['device_ids'])]
                        next(a for a in accounts if a['id'] == account_id)['assignedDevice'] = device
                        counts[device] += 1
                    payload = {'status': 'success', 'assigned_count': len(request['account_ids']), 'distribution': [{'device_id': device, 'count': count} for device, count in counts.items()]}
                else: payload = []
                route.fulfill(status=200, content_type='application/json', body=json.dumps(payload))
            page.route('**/api/**', route_api)
            page.goto(f'http://127.0.0.1:{server.server_port}')
            page.get_by_text('Accounts', exact=True).first.click()
            page.get_by_label('Lọc trạng thái tài khoản').select_option('LOCKED')
            page.get_by_label('Lọc máy được gán').select_option('DEV_1')
            assert page.get_by_label('Chọn tài khoản user2').count() == 1
            assert page.get_by_label('Chọn tài khoản user3').count() == 0
            page.get_by_label('Chọn tất cả tài khoản đang hiển thị').check()
            page.get_by_label('Lọc trạng thái tài khoản').select_option('LIVE')
            assert page.get_by_text('Có 1 tài khoản đã chọn nằm ngoài bộ lọc hiện tại.').count() == 1
            page.get_by_label('Chọn tất cả tài khoản đang hiển thị').check()
            page.get_by_label('Lọc máy được gán').select_option('UNASSIGNED')
            page.get_by_label('Chọn tài khoản user4').check()
            page.get_by_role('button', name='Chia đều 3 Acc').click()
            dialog = page.get_by_role('dialog', name='Chia đều tài khoản')
            dialog.locator('input[type=checkbox]').nth(0).check()
            dialog.locator('input[type=checkbox]').nth(1).check()
            assert dialog.get_by_text('2 acc', exact=True).count() == 1
            assert dialog.get_by_text('1 acc', exact=True).count() == 1
            dialog.get_by_role('button', name='Xác nhận chia đều').click()
            page.get_by_role('status').filter(has_text='Đã chia đều 3 tài khoản cho 2 máy.').wait_for()
            assert set(distributed[0]['account_ids']) == {1, 2, 4}
            assert distributed[0]['device_ids'] == ['DEV_1', 'DEV_2']
            assert accounts[2]['assignedDevice'] == 'DEV_2'
            assert accounts[4]['assignedDevice'] == 'DEV_3'
            assert not errors, errors
            browser.close()
            print('PASS: combined filters, hidden selections, visible select-all, balanced preview and assignment.')
    finally:
        server.shutdown(); server.server_close()

if __name__ == '__main__': main()
