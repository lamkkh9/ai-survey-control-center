"""Build an editable card-only sample from AutoClickService's default flow."""
import copy
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.scenario_contract import validate_execution

fixture = json.loads((ROOT / 'tests/fixtures/all-card-configs.json').read_text(encoding='utf-8'))
defaults = {n['type']: n.get('config', {}) for n in fixture['nodes']}
nodes, edges = [], []
sections = {}

def node(id, type, title, section=0, **config):
    cfg = copy.deepcopy(defaults.get(type, {}))
    cfg.update(config)
    cfg['waitBefore'] = {'min': '300', 'max': '300', 'random': False}
    cfg['waitAfter'] = {'min': '500', 'max': '500', 'random': False}
    idx = sections.get(section, 0)
    sections[section] = idx + 1
    item = {'id': id, 'type': type, 'title': title, 'x': section * 1000 + (idx % 3) * 300, 'y': 100 + (idx // 3) * 180}
    if type != 'START': item['config'] = cfg
    nodes.append(item)
    return item

def wire(source, target, port='TRUE'):
    edges.append({'id': f'{source}-{port}-{target}', 'from': source, 'to': target, 'fromPort': port})

def chain(*ids):
    for a, b in zip(ids, ids[1:]): wire(a, b)

def locator(text, cls='*', attr='text'):
    return {'kind': 'xpath', 'value': f'//{cls}[@{attr}="{text}"]'}

def check(id, title, text, section=1, cls='*', attr='text'):
    node(id, 'ELEMENT_EXISTS', title, section, locator=locator(text, cls, attr), timeoutMs='5000')

def tap(id, title, text, section=1, cls='*', attr='text'):
    n = node(id, 'TAP', title, section, target='element', locator=locator(text, cls, attr), tapKind='single')
    n['config']['waitAfter'] = {'min': '2000', 'max': '2000', 'random': False}

def compare(id, title, left, op, right, section=0):
    node(id, 'IF_COMPARE', title, section, conditions=[{'left': left, 'op': op, 'right': right}], joinOp='AND')

def parse(id, title, source, fields, section=0):
    node(id, 'PARSE_JSON', title, section, source=source, extract=[{'path': path, 'targetVar': var} for path, var in fields], missingPath='empty', sampleJson='')

def count(id, title, source, output, section=0):
    node(id, 'FILTER_LIST', title, section, source=source, mode='blacklist', excludeExact='', excludeContains='', cleanTrim=False, unique=False, removeEmpty=True, minLength='0', outputFormat='json', targetVar=output, countVar=output+'_COUNT')

node('start', 'START', 'Bắt đầu mẫu từ app mặc định')
node('intro', 'LOG', 'Phạm vi bản mẫu', text='Mẫu cơ bản: duyệt app, đăng nhập và mở video. Chưa chuyển đổi luân phiên tài khoản/2FA/captcha; không cập nhật trạng thái tài khoản tự động.')
count('apps', 'Đếm danh sách app đã chọn', '{{selected_tiktok_apps}}', 'APPS')
node('app_loop', 'LOOP_FOR', 'Duyệt từng app', count='{{APPS_COUNT}}', indexVar='APP_INDEX', startAt='0')
parse('app_value', 'Lấy package của app', '{{APPS}}', [('[{{APP_INDEX}}]', 'APP_PACKAGE')])
node('app_log', 'LOG', 'Bắt đầu app', text='Bắt đầu app {{APP_PACKAGE}}')
node('launch', 'LAUNCH_APP', 'Mở app đã chọn', launchMode='app', package='{{APP_PACKAGE}}', activity='', deeplink='')
nodes[-1]['config']['waitAfter'] = {'min': '10000', 'max': '10000', 'random': False}
node('popup_call', 'CALL_SCENARIO', 'Dọn popup cơ bản', targetType='subroutine', subroutine='POPUP_CO_BAN', scenarioId='', inheritVariables=True, passParams='')
check('profile_check', 'Tìm nút Hồ sơ', 'Hồ sơ', attr='content-desc')
tap('profile_tap', 'Mở Hồ sơ', 'Hồ sơ', attr='content-desc')
check('login_check', 'Ưu tiên nhận diện trang đăng nhập', 'Đăng nhập vào TikTok')
check('signup_check', 'Nhận diện trang đăng ký', 'Đăng ký TikTok')
tap('signup_login', 'Chuyển đăng ký sang đăng nhập', 'Bạn đã có tài khoản? Đăng nhập', cls='android.widget.Button')
check('profile_empty', 'Nhận diện hồ sơ chưa đăng nhập', 'Tạo hồ sơ, follow các tài khoản khác, quay video của chính bạn, v.v.')
tap('profile_login', 'Mở đăng nhập từ hồ sơ', 'Đăng nhập')
check('logged_in', 'Xác nhận hồ sơ đã đăng nhập', 'Sửa hồ sơ')
node('unknown_page', 'LOG', 'Không tự đoán trạng thái đăng nhập', 1, text='Không nhận diện được trạng thái app {{APP_PACKAGE}}; chuyển app kế tiếp. Kiểm tra locator trên máy.')
count('accounts_count', 'Đếm tài khoản máy được giao', '{{accounts}}', 'ACCOUNTS_LIST', 2)
node('account_loop', 'LOOP_FOR', 'Tìm tài khoản LIVE đủ thông tin', 2, count='{{ACCOUNTS_LIST_COUNT}}', indexVar='ACC_INDEX', startAt='0')
parse('account_value', 'Lấy thông tin tài khoản', '{{ACCOUNTS_LIST}}', [('[{{ACC_INDEX}}].username', 'username'), ('[{{ACC_INDEX}}].password', 'password'), ('[{{ACC_INDEX}}].twoFa', 'twoFa'), ('[{{ACC_INDEX}}].status', 'ACCOUNT_STATUS')], 2)
compare('account_live', 'Chỉ chọn tài khoản LIVE', '{{ACCOUNT_STATUS}}', '==', 'LIVE', 2)
compare('account_status_empty', 'Cho phép trạng thái chưa đặt như app mặc định', '{{ACCOUNT_STATUS}}', '==', '', 2)
compare('username_ok', 'Username khác rỗng', '{{username}}', '!=', '', 2)
compare('password_ok', 'Password khác rỗng', '{{password}}', '!=', '', 2)
tap('method', 'Chọn đăng nhập điện thoại/email/username', 'Số điện thoại/email/tên người dùng', 2, attr='content-desc')
tap('email_tab', 'Chọn tab Email/tên người dùng', 'Email/tên người dùng', 2)
node('username_input', 'TYPE_TEXT', 'Nhập username được giao', 2, locator=locator('Email hoặc TikTok ID', 'android.widget.EditText'), doClear=True, doType=True, text='{{username}}', inputMode='paste')
tap('user_continue', 'Tiếp tục sau username', 'Tiếp tục', 2)
check('password_page', 'Xác nhận trang nhập mật khẩu', 'Nhập mật khẩu', 2)
node('password_input', 'TYPE_TEXT', 'Nhập password được giao', 2, locator=locator('Mật khẩu', 'android.widget.EditText'), doClear=True, doType=True, text='{{password}}', inputMode='paste')
tap('pass_continue', 'Tiếp tục sau password', 'Tiếp tục', 2)
check('rate_limit', 'Kiểm tra giới hạn đăng nhập', 'Bạn truy cập dịch vụ của chúng tôi quá thường xuyên.', 2)
node('rate_log', 'LOG', 'Dừng thử khi bị giới hạn', 2, text='App {{APP_PACKAGE}} bị giới hạn đăng nhập; không tiếp tục thử tài khoản.')
check('post_login', 'Xác nhận đăng nhập bằng Sửa hồ sơ', 'Sửa hồ sơ', 2)
check('post_home', 'Tìm Hồ sơ sau đăng nhập', 'Hồ sơ', 2, attr='content-desc')
tap('post_profile', 'Vào hồ sơ để xác nhận', 'Hồ sơ', 2, attr='content-desc')
check('post_profile_ok', 'Xác nhận hồ sơ của phiên đăng nhập', 'Sửa hồ sơ', 2)
node('challenge_log', 'LOG', 'Cần xử lý 2FA/captcha hoặc lỗi đăng nhập', 2, text='Chưa xác nhận đăng nhập. Kiểm tra 2FA/captcha/mật khẩu trên máy; mẫu dừng tại đây, không tự báo LIVE.')
node('login_break', 'BREAK_LOOP', 'Đã đăng nhập: thoát duyệt tài khoản', 2)
node('no_account', 'LOG', 'Không còn tài khoản hợp lệ', 2, text='Không có tài khoản đủ điều kiện; chuyển app tiếp theo.')
node('videos_fetch', 'HTTP_REQUEST', 'Lấy video chưa hoàn thành từ server', 3, method='GET', url='{{server_ip}}/api/v1/video/uncompleted', headers=[], body='', timeoutMs='15000', responseVar='VIDEO_RESPONSE', statusVar='VIDEO_HTTP_STATUS', extract=[{'path': 'videos', 'targetVar': 'VIDEOS'}], missingPath='error')
count('video_count', 'Đếm video trả về', '{{VIDEOS}}', 'VIDEO_LIST', 3)
node('video_loop', 'LOOP_FOR', 'Duyệt video trong phiên', 3, count='{{VIDEO_LIST_COUNT}}', indexVar='VIDEO_INDEX', startAt='0')
compare('video_limit', 'Giới hạn số video mỗi app', '{{VIDEO_INDEX}}', '<', '{{MAX_VIDEOS_PER_APP}}', 3)
node('video_break', 'BREAK_LOOP', 'Đủ số video mẫu: thoát vòng', 3)
parse('video_value', 'Lấy ID và URL video', '{{VIDEO_LIST}}', [('[{{VIDEO_INDEX}}].video_id', 'VIDEO_ID'), ('[{{VIDEO_INDEX}}].url', 'VIDEO_URL')], 3)
compare('video_id_ok', 'Video có ID để mở deeplink', '{{VIDEO_ID}}', '!=', '', 3)
node('video_deeplink', 'LAUNCH_APP', 'Mở video bằng deeplink', 3, launchMode='deeplink', package='{{APP_PACKAGE}}', activity='', deeplink='tiktok://aweme/detail/{{VIDEO_ID}}')
node('video_url', 'LAUNCH_APP', 'Mở URL video dự phòng', 3, launchMode='deeplink', package='{{APP_PACKAGE}}', activity='', deeplink='{{VIDEO_URL}}')
for item in nodes[-2:]:
    item['config']['waitBefore'] = {'min': '{{OPEN_LINK_DELAY_MS}}', 'max': '{{OPEN_LINK_DELAY_MS}}', 'random': False}
    item['config']['waitAfter'] = {'min': '{{VIDEO_LOAD_DELAY_MS}}', 'max': '{{VIDEO_LOAD_DELAY_MS}}', 'random': False}
node('watch_wait', 'LOG', 'Chờ xem video theo thời gian mẫu', 3, text='Đã mở video {{VIDEO_ID}} trên {{APP_PACKAGE}}; bắt đầu chờ {{WATCH_TIME_MS}} ms.')
nodes[-1]['config']['waitAfter'] = {'min': '{{WATCH_TIME_MS}}', 'max': '{{WATCH_TIME_MS}}', 'random': False}
node('video_back', 'KEY_BACK', 'Quay lại sau video', 3)
node('api_fail', 'LOG', 'API video thất bại', 3, text='Không lấy được video, HTTP {{VIDEO_HTTP_STATUS}}; chuyển app tiếp theo.')
node('done', 'LOG', 'Hoàn thành mẫu', text='Đã hoàn thành mẫu no-code cho danh sách app đã chọn.')
node('end', 'END', 'Kết thúc')
node('error', 'LOG', 'Dừng khi card lỗi', 4, text='Card trước gặp lỗi. Xem dòng ERROR để biết locator/biến cần sửa. Không tự bỏ qua lỗi đăng nhập.')
node('error_end', 'END', 'Kết thúc do lỗi', 4)
node('popup_start', 'SUB_START', 'Hàm dọn popup cơ bản', 4, name='POPUP_CO_BAN', desc='Mẫu xử lý thông báo và nút bỏ qua; bổ sung popup của phiên bản TikTok thực tế.')
check('popup_notify', 'Có popup bật thông báo?', 'Bật thông báo', 4)
tap('popup_later', 'Để sau cho thông báo', 'Để sau', 4)
check('popup_skip', 'Có nút Bỏ qua?', 'Bỏ qua', 4)
tap('popup_skip_tap', 'Bỏ qua popup', 'Bỏ qua', 4)
node('popup_return', 'RETURN', 'Trở về luồng chính', 4)

chain('start', 'intro', 'apps', 'app_loop')
wire('app_loop', 'app_value', 'LAP'); wire('app_loop', 'done', 'XONG')
chain('app_value', 'app_log', 'launch', 'popup_call', 'profile_check')
wire('profile_check', 'profile_tap'); wire('profile_check', 'login_check', 'FALSE'); wire('profile_tap', 'login_check')
wire('login_check', 'accounts_count'); wire('login_check', 'signup_check', 'FALSE')
wire('signup_check', 'signup_login'); wire('signup_check', 'profile_empty', 'FALSE'); wire('signup_login', 'accounts_count')
wire('profile_empty', 'profile_login'); wire('profile_empty', 'logged_in', 'FALSE'); wire('profile_login', 'signup_check')
wire('logged_in', 'videos_fetch'); wire('logged_in', 'unknown_page', 'FALSE'); wire('unknown_page', 'app_loop')
wire('accounts_count', 'account_loop'); wire('account_loop', 'account_value', 'LAP'); wire('account_loop', 'no_account', 'XONG'); wire('no_account', 'app_loop')
chain('account_value', 'account_live')
wire('account_live', 'username_ok'); wire('account_live', 'account_status_empty', 'FALSE')
wire('account_status_empty', 'username_ok'); wire('account_status_empty', 'account_loop', 'FALSE')
wire('username_ok', 'password_ok'); wire('username_ok', 'account_loop', 'FALSE')
wire('password_ok', 'method'); wire('password_ok', 'account_loop', 'FALSE')
chain('method', 'email_tab', 'username_input', 'user_continue', 'password_page')
wire('password_page', 'password_input'); wire('password_page', 'challenge_log', 'FALSE')
chain('password_input', 'pass_continue', 'rate_limit')
wire('rate_limit', 'rate_log'); wire('rate_limit', 'post_login', 'FALSE'); wire('rate_log', 'error_end')
wire('post_login', 'login_break'); wire('post_login', 'post_home', 'FALSE')
wire('post_home', 'post_profile'); wire('post_home', 'challenge_log', 'FALSE'); wire('post_profile', 'post_profile_ok')
wire('post_profile_ok', 'login_break'); wire('post_profile_ok', 'challenge_log', 'FALSE'); wire('challenge_log', 'error_end')
# BREAK follows account_loop.XONG. Route it through an explicit success flag.
node('login_init', 'COUNTER', 'Khởi tạo kết quả đăng nhập', 2, targetVar='LOGIN_OK', op='=', value='0')
node('login_set', 'COUNTER', 'Đã xác nhận đăng nhập', 2, targetVar='LOGIN_OK', op='=', value='1')
compare('login_done', 'Thoát vòng do đăng nhập thành công?', '{{LOGIN_OK}}', '==', '1', 2)
edges = [e for e in edges if not ((e['from']=='accounts_count' and e['to']=='account_loop') or (e['from']=='account_loop' and e['fromPort']=='XONG'))]
chain('accounts_count', 'login_init', 'account_loop')
wire('account_loop', 'login_done', 'XONG'); wire('login_done', 'videos_fetch'); wire('login_done', 'no_account', 'FALSE')
for e in edges:
    if e['to']=='login_break': e['to']='login_set'; e['id'] += '-success'
wire('login_set', 'login_break')
wire('videos_fetch', 'video_count', 'THANH_CONG'); wire('videos_fetch', 'api_fail', 'THAT_BAI'); wire('api_fail', 'app_loop')
wire('video_count', 'video_loop'); wire('video_loop', 'video_limit', 'LAP'); wire('video_loop', 'app_loop', 'XONG')
wire('video_limit', 'video_value'); wire('video_limit', 'video_break', 'FALSE'); wire('video_value', 'video_id_ok')
wire('video_id_ok', 'video_deeplink'); wire('video_id_ok', 'video_url', 'FALSE')
wire('video_deeplink', 'watch_wait'); wire('video_deeplink', 'video_url', 'ERROR'); wire('video_url', 'watch_wait')
chain('watch_wait', 'video_back', 'video_loop'); chain('done', 'end'); chain('error', 'error_end')
chain('popup_start', 'popup_notify')
wire('popup_notify', 'popup_later'); wire('popup_notify', 'popup_skip', 'FALSE'); wire('popup_later', 'popup_skip')
wire('popup_skip', 'popup_skip_tap'); wire('popup_skip', 'popup_return', 'FALSE'); wire('popup_skip_tap', 'popup_return')
for item in nodes:
    if item['type'] not in {'START', 'END', 'RETURN', 'SUB_START'} and not any(e['from']==item['id'] and e['fromPort']=='ERROR' for e in edges):
        wire(item['id'], 'error', 'ERROR')
runtime = ['selected_tiktok_apps', 'selected_apps', 'tiktok_apps', 'accounts', 'accounts_json', 'raw_accounts', 'account_usernames', 'username', 'password', 'twoFa', 'two_fa', 'server_ip', 'device_id', 'device_name', 'battery']
variables = [{'name': k, 'type': 'Runtime', 'value': '[]' if k in runtime[:7] else ''} for k in runtime]
variables += [{'name': k, 'type': 'Static', 'value': v} for k,v in {'MAX_VIDEOS_PER_APP':'2', 'OPEN_LINK_DELAY_MS':'2000', 'VIDEO_LOAD_DELAY_MS':'5000', 'WATCH_TIME_MS':'15000'}.items()]
doc = {'schemaVersion': 2, 'id': None, 'name': 'Mẫu app mặc định — No-code cơ bản', 'nodes': nodes, 'edges': edges, 'variables': variables}
validate_execution(doc)
path = ROOT / 'examples/default-app-nocode.json'
path.write_text(json.dumps(doc, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(f'Validated {len(nodes)} cards, {len(edges)} wires: {path}')
