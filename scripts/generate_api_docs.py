"""Export public API schemas; never query device/account runtime data."""
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.api_documentation import annotate_openapi, OPERATIONS

def describe(field):
    parts = []
    if '$ref' in field:
        parts.append(field['$ref'].split('/')[-1])
    if 'type' in field: parts.append(field['type'])
    if field.get('type') == 'array': parts.append('phần tử: '+describe(field.get('items', {})))
    if 'anyOf' in field: parts.append(' hoặc '.join(describe(v) for v in field['anyOf']))
    if 'enum' in field: parts.append('chọn '+json.dumps(field['enum'], ensure_ascii=False))
    for key, label in {'default':'mặc định', 'minimum':'>=', 'maximum':'<=', 'exclusiveMinimum':'>', 'minLength':'ký tự tối thiểu', 'maxLength':'ký tự tối đa', 'minItems':'phần tử tối thiểu', 'maxItems':'phần tử tối đa'}.items():
        if key in field: parts.append(label+' '+json.dumps(field[key],ensure_ascii=False))
    return '; '.join(parts) or 'object/dữ liệu tự do'

def generate(schema):
    annotate_openapi(schema)
    present = {(method,path) for path,item in schema['paths'].items() for method in item if method in {'get','post','put','delete','patch'} and path.startswith('/api/v1/')}
    missing = present - OPERATIONS.keys()
    if missing: raise ValueError(f'Chưa chú thích endpoint: {missing}')
    out = ROOT / 'docs'
    out.mkdir(exist_ok=True)
    (out / 'openapi.json').write_text(json.dumps(schema,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
    lines = ['# API backend — tài liệu tiếng Việt', '', 'Sinh từ OpenAPI và đối chiếu mã backend. Chạy lại bằng `python scripts/generate_api_docs.py` khi API đổi.', '',
        f'Có **{len(present)} API nghiệp vụ**. Không tính route phục vụ web, `/docs`, `/redoc` và `/openapi.json`.', '',
        '## Quy ước kết nối', '', 'Bảo mật: API quản trị dùng X-Admin-Key (ADMIN_API_KEY); API thiết bị/worker dùng X-Device-Key (DEVICE_API_KEY) hoặc khóa admin. Khi cả hai chưa đặt, server giữ chế độ nội bộ tương thích. Xem SECURITY_AND_RELIABILITY.vi.md để nâng cấp đồng bộ Android/server.', '',
        'Base URL Android: `http://IP_MAY_CHAY_BACKEND:9999`, không phải localhost của điện thoại. Endpoint nghiệp vụ bắt đầu `/api/v1`. JSON dùng `Content-Type: application/json`. URL phải encode mã máy khi đặt vào path.', '',
        'Tool Python dùng `BACKEND_BASE_URL=http://127.0.0.1:9999/api/v1`; khác biến `server_ip` của kịch bản (chỉ origin, chưa có `/api/v1`).', '',
        'Các endpoint có `X-Admin-Key` kiểm tra khóa khi server có `ADMIN_API_KEY`. Khi chưa đặt khóa, chúng cho phép chế độ local. Endpoint không có header đó trong mục tham số không tự được bảo vệ bởi admin. `partner_key` dùng khóa riêng trong body. Không gửi secret thật vào ví dụ/log.', '',
        'HTTP 422: sai kiểu/ràng buộc, contract/card không hợp lệ. 404: thiếu đối tượng. 409: xung đột tên/phiên bản/lượt chạy. 401: khóa sai. API AI còn có 413/429/502/503. `detail` có thể là chuỗi hoặc mảng lỗi; xử lý cả hai. Những mã nghiệp vụ không phải tất cả đều khai báo trong OpenAPI response schema.', '',
        '## Danh mục API', '']
    for method,path in sorted(present, key=lambda key:(key[1],key[0])):
        op=schema['paths'][path][method]
        lines += [f'### `{method.upper()} {path}` — {op["summary"]}', '', op['description'], '']
        if op.get('parameters'):
            lines += ['Tham số:', '']
            for p in op['parameters']:
                lines.append(f'- `{p["name"]}` ({p["in"]}, '+('bắt buộc' if p.get('required') else 'tùy chọn')+'): '+p.get('description','')+' Kiểu: '+describe(p['schema'])+'.')
            lines.append('')
        body=op.get('requestBody',{}).get('content',{}).get('application/json',{}).get('schema')
        if body: lines += ['Body JSON: `'+describe(body)+'`. Các trường được giải thích tại mục model bên dưới.', '']
        for code,response in op.get('responses',{}).items():
            rs=response.get('content',{}).get('application/json',{}).get('schema',{})
            lines.append(f'- HTTP `{code}`: {response.get("description", "")}; schema: {describe(rs)}.')
        lines.append('')
    lines += ['## Trường dữ liệu request và model', '', 'Bắt buộc/tùy chọn và ràng buộc bên dưới phản ánh model hiện tại. Những quy tắc liên trường hoặc xác thực còn được giải thích ở từng endpoint. `null` khác chuỗi rỗng `""`, mảng rỗng `[]` và trường bỏ sót.', '']
    for name,model in sorted(schema.get('components',{}).get('schemas',{}).items()):
        lines += [f'### `{name}`', '']
        required=model.get('required',[])
        for key,field in model.get('properties',{}).items():
            lines.append(f'- `{key}` — '+('bắt buộc' if key in required else 'tùy chọn')+'; '+describe(field)+'. '+field.get('description','Thông tin cấu trúc/validation theo kiểu khai báo.'))
        lines.append('')
    lines += ['## Trường response và giá trị trạng thái', '',
        '- `status` ngoài cùng: kết quả API (`success`, hoặc `exist` ở register). `status` trong tài khoản/video/device/run là trạng thái đối tượng, không phải kết quả HTTP.',
        '- `id`: khóa database số ở tài khoản/thiết bị/video; chuỗi số ở kịch bản; UUID ở run. `scenario_id`: ID kịch bản; `device_info.scenario_id=null` cho phép lấy lựa chọn toàn cục.',
        '- `device_name`, `name`: tên máy và bí danh tương đương trong device/list. `ACTIVE` đang liên hệ; `IDLE` quá 10 phút, `OFFLINE` quá 20 phút từ last_active_at, scheduler kiểm tra mỗi phút. Đây không phải bằng chứng card đang chạy.',
        '- `is_new`: máy mới được đăng ký hay đã tồn tại; `data` ở register là object thiết bị. `device_info` trong get-config là thiết bị hiện tại, gồm id/device_id/device_name/status/battery/scenario_id.',
        '- `settings`: cấu hình timing, ID mặc định. `setting_name`: tên cấu hình, hệ thống hiện tạo DEFAULT_SETTING. Không phải tất cả setting đều tự áp dụng cho no-code.',
        '- `total_accounts`: số tài khoản trong accounts trả cho máy. Tài khoản có đủ trạng thái, không chỉ LIVE. `password`/`pass` là cùng mật khẩu; `two_fa`/`twoFA` là cùng secret; `assigned_device`/`assignedDevice` là cùng cách gán.',
        '- Account: `LIVE` dùng được; `WRONG_USER` sai/không tồn tại username; `WRONG_PASS` sai mật khẩu; `WRONG_2FA` lỗi 2FA; `TOO_FREQUENT` giới hạn đăng nhập; `DIE`/`BANNED` bị khóa/cấm. Backend nhận chuỗi trạng thái khác; bộ lọc web gom DIE/BANNED vào nhóm khóa.',
        '- `assigned_count`: số tài khoản duy nhất được chia. `distribution[].device_id`: máy nhận; `distribution[].count`: số tài khoản thuộc tập được chọn được gán cho máy này.',
        '- `total`, `count`, `total_requested`: số item trả về, số video import, số ID yêu cầu đã lọc rỗng; không phải view. `data` có thể là mảng kết quả video đối tác/batch-status, không dùng cố định một kiểu cho mọi API.',
        '- Video `PROCESSING`: đang thực hiện; `COMPLETED`: đạt target; `BANNED`: gỡ/cấm/ẩn theo báo cáo tool; `NOT_FOUND`: chỉ kết quả batch-status không tìm thấy. Đây là trạng thái được lưu/báo cáo, không tự chứng minh nguyên nhân trên TikTok.',
        '- `created_at`, `completed_at`: thời gian tạo/hoàn thành video; có thể null; chuỗi định dạng YYYY-MM-DD HH:MM:SS. `updated_at`: thời gian server cập nhật kịch bản, dùng token chống ghi đè. Múi giờ các endpoint hiện không thống nhất rõ ràng: có datetime.now và datetime.utcnow; client không tự gán Z nếu chuỗi không có timezone.',
        '- `progress_percent`: current_views/target_views ×100, làm tròn 2 số, có thể vượt 100. `video_status`: trạng thái video sau update-views; khác status=success ngoài cùng.',
        '- `gain_5m`, `gain_15m`, `gain_30m`, `gain_60m`: tổng view tăng so mốc lịch sử trước cửa sổ đó; không phải tốc độ trung bình mỗi phút. `added_views`: tổng delta dương được ghi bởi API tool/update-real-views.',
        '- `scenario`: object lựa chọn hoặc null. `document`: graph object; `use_app_default=true` kèm id=-1/document=null chọn mã Kotlin mặc định, không phải graph mẫu ID 5.',
        '- `run`: null khi hàng đợi rỗng; object snapshot sau claim. `updated_at` là mốc liên lạc; `needs_attention=true` khi lượt RUNNING quá hạn heartbeat, không tự chạy lại. `QUEUED` chờ nhận, `RUNNING` đã claim, `SUCCEEDED` xong, `FAILED` lỗi, `CANCELLED` hủy. `message` là mô tả kết quả, không phải toàn bộ log thiết bị.',
        '- AI `configured`: server có key và model. `model`: tên model server cấu hình. `message`: phản hồi hội thoại; `questions`: thông tin còn thiếu; `warnings`: hạn chế/cảnh báo bản nháp; `document`: bản nháp hoặc null. `document_json` là định dạng trao đổi nội bộ với provider, client nhận document object.', '',
        '## Ví dụ gọi và vòng đời Android', '',
        'Dữ liệu dưới đây hoàn toàn giả. Dùng origin thực tế của server; không gọi create/start/update để thử nếu không muốn thay đổi dữ liệu.', '',
        '```http', 'POST /api/v1/device/register', 'Content-Type: application/json', '', '{"device_id":"DEMO_DEVICE_01","device_name":"Máy thử nghiệm","battery":80}', '```', '',
        '```http', 'GET /api/v1/device/get-config/DEMO_DEVICE_01', '```', '',
        '```json', '{"status":"success","device_info":{"id":1,"device_id":"DEMO_DEVICE_01","device_name":"Máy thử nghiệm","status":"ACTIVE","battery":80,"scenario_id":5},"settings":{"open_link_delay":5,"video_load_delay":3,"watch_time_min":15,"watch_time_max":30,"views_before_rest":10,"rest_time_minutes":5,"max_views_per_video":1000,"default_scenario_id":null},"scenario":{"id":"5","name":"Mẫu","document":{"schemaVersion":2,"nodes":[],"edges":[],"variables":[]},"updated_at":"2026-01-01T00:00:00","use_app_default":false},"total_accounts":1,"accounts":[{"id":1,"username":"demo_user","password":"DEMO_PASSWORD","two_fa":"","status":"LIVE"}]}', '```', '',
        'Đoạn document rỗng trong response minh họa envelope, không phải graph chạy được. Graph hoàn chỉnh dùng examples/scenario-e2e.json.', '',
        '```http', 'POST /api/v1/runs/start', 'Content-Type: application/json', 'X-Admin-Key: YOUR_ADMIN_KEY_IF_CONFIGURED', '', '{"device_id":"DEMO_DEVICE_01","scenario_id":5}', '```', '',
        '```http', 'GET /api/v1/runs/next/DEMO_DEVICE_01', '```', '',
        '```http', 'POST /api/v1/runs/UUID_FROM_START/report', 'Content-Type: application/json', '', '{"device_id":"DEMO_DEVICE_01","status":"SUCCEEDED","message":"Đã hoàn thành"}', '```', '',
        'App bình thường đăng ký → get-config → lấy một kịch bản → nạp biến mặc định → chạy. Lượt web: start → next (claim) → chạy snapshot → report; web đọc GET run để thấy kết quả. Claim không tự phát lại nếu app mất kết nối. Developer mở sau 9 lần chạm ô trạng thái; chỉ lúc mở app mới gọi list-full, chọn bản riêng và không nhận lượt web mới. Khóa Developer quay lại kịch bản web và cần Start lại.', '',
        '## Nguồn kiểm chứng', '',
        'app/routers/*.py, app/schemas.py, app/security.py, app/models.py, main.py; Android DeviceRepository.kt, ScenarioRunClient.kt, ScenarioSystemVariables.kt, ScriptRunner.kt. Mã 2FA được tạo ngay trên Android bằng TOTP, không gọi dịch vụ ngoài; tool Python: TikWM; AI: OpenAI/Gemini. Đây không phải API do backend dự án cung cấp.', '']
    (out/'API.vi.md').write_text('\n'.join(lines),encoding='utf-8',newline='\n')
    print(f'Documented {len(present)} endpoints and {len(schema["components"]["schemas"])} models.')

if __name__ == '__main__':
    url = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:9999/openapi.json'
    with urllib.request.urlopen(url,timeout=15) as response:
        generate(json.load(response))
