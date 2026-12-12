"""Manual browser regression: python tests/check_ai_builder_ui.py (no paid AI calls)."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

def main():
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT / 'dist'))
    server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
    Thread(target=server.serve_forever, daemon=True).start()
    wait = {'min': '0', 'max': '0', 'random': False}
    doc = {'schemaVersion': 2, 'name': 'AI Browser Draft', 'id': None, 'variables': [],
           'nodes': [
               {'id': 'start', 'type': 'START', 'category': 'START', 'title': 'START', 'x': 80, 'y': 160},
               {'id': 'home', 'type': 'KEY_HOME', 'category': 'SYSTEM', 'title': 'HOME', 'x': 420, 'y': 160, 'config': {'waitBefore': wait, 'waitAfter': wait}},
               {'id': 'end', 'type': 'END', 'category': 'FLOW', 'title': 'END', 'x': 760, 'y': 160, 'config': {'waitBefore': wait, 'waitAfter': wait}},
           ], 'edges': [{'id': 'e1', 'from': 'start', 'fromPort': 'TRUE', 'to': 'home'}, {'id': 'e2', 'from': 'home', 'fromPort': 'TRUE', 'to': 'end'}]}
    received = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, channel='chrome')
            page = browser.new_page(viewport={'width': 1440, 'height': 1000})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            def route_api(route):
                path = route.request.url.split('/api/', 1)[1]
                if path == 'v1/ai-scenarios/providers':
                    payload = {'openai': {'configured': True, 'model': 'test-model'}, 'gemini': {'configured': True, 'model': 'test-model'}}
                elif path == 'v1/ai-scenarios/generate':
                    received.append(route.request.post_data_json)
                    payload = {'message': 'Package nào?' if len(received) == 1 else 'Đã tạo bản nháp', 'questions': ['Hãy nhập package'] if len(received) == 1 else [], 'warnings': [], 'document': None if len(received) == 1 else doc}
                else:
                    payload = []
                route.fulfill(status=200, content_type='application/json', body=json.dumps(payload))
            page.route('**/api/**', route_api)
            page.goto(f'http://127.0.0.1:{server.server_port}')
            page.get_by_text('Kịch bản', exact=True).first.click()
            page.get_by_text('1 vấn đề cần sửa — card được đánh dấu đỏ', exact=True).wait_for()
            prompt = page.get_by_placeholder('Yêu cầu AI vẽ kịch bản...')
            prompt.fill('Mở Home và kết thúc')
            page.get_by_role('button', name='Gửi yêu cầu AI').click()
            page.get_by_text('Hãy nhập package', exact=False).wait_for()
            assert received[0]['current_document'] is None
            prompt.fill('Chỉ dùng Home, không mở package')
            page.get_by_role('button', name='Gửi yêu cầu AI').click()
            apply = page.get_by_role('button', name='Đưa vào bản soạn mới')
            apply.wait_for()
            assert received[1]['history'][-1]['role'] == 'assistant'
            page.on('dialog', lambda dialog: dialog.accept())
            apply.click()
            page.get_by_text('[AI] Đã đưa bản nháp vào trình soạn. Chưa lưu hoặc chạy.', exact=False).wait_for()
            assert page.get_by_text('1 vấn đề cần sửa — card được đánh dấu đỏ', exact=True).count() == 0
            page.get_by_label('Nhà cung cấp AI').select_option('gemini')
            assert not errors, errors
            assert len(received) == 2  # Applying a draft does not dispatch or call AI again.
            browser.close()
            print('PASS: chat clarification, draft preview, apply, provider switch; no JavaScript errors.')
    finally:
        server.shutdown()
        server.server_close()

if __name__ == '__main__': main()
