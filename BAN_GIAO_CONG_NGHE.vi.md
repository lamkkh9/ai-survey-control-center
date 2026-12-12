# Bàn giao công nghệ — No-code Web / Windows / Android

Ngày lập: **24/10/2026**. Mốc mã nguồn được đối chiếu: `b7ac521` trên nhánh `main`, trước khi thêm tài liệu này.

Tài liệu dành cho người tiếp quản phát triển, triển khai và vận hành. Đây là bản đồ dự án và các điểm cần giữ đúng; đặc tả từng trường API/card được dẫn tới các tài liệu chuyên biệt ở cuối. Không có mật khẩu tài khoản, mã 2FA, token hoặc mật khẩu ký APK trong tài liệu này.

## 1. Phạm vi và trạng thái bàn giao

- Repository: <https://github.com/lamkkh9/Nocode_web_app>.
- Mã nguồn ZIP: <https://github.com/lamkkh9/Nocode_web_app/archive/refs/heads/main.zip>.
- Release Android: <https://github.com/lamkkh9/Nocode_web_app/releases/tag/v1.1.0>.
- Server mặc định hiện tại: `http://192.168.100.6/`, HTTP cổng **80**.
- Android: phiên bản **1.1**, `versionCode=2`, package `com.example.xem_video`, Android **9 trở lên**.
- Windows: phiên bản gói **1.0.0**, Electron, bản x64 cài đặt và portable.
- Web, backend, Android và Windows có mã nguồn trong cùng repository, nhưng build riêng.

**GitHub không phải bản sao đầy đủ môi trường vận hành.** Database, kịch bản người dùng, khóa ký, cấu hình bí mật và phần lớn file build bị loại khỏi Git. Người tiếp nhận cần lấy riêng các mục ở phần 17. Không được xem ví dụ trong repository là kịch bản `auto_tiktok` đang chạy thực tế.

Build và unit test đã có kết quả thành công trong các đợt trước. Chưa có biên bản xác nhận toàn bộ luồng TikTok thực tế chạy liên tục, chuyển tài khoản, đăng nhập, xem đủ giới hạn và phục hồi lỗi đều đạt trên mọi thiết bị. Không quảng bá trạng thái hiện tại là đã nghiệm thu toàn bộ.

## 2. Kiến trúc và luồng dữ liệu

1. Người quản trị dùng React trên trình duyệt hoặc ứng dụng Windows để quản lý thiết bị, tài khoản, video, cài đặt và kịch bản no-code.
2. FastAPI cung cấp API `/api/v1/...`, lưu dữ liệu qua SQLAlchemy. Mặc định dùng SQLite.
3. Android đăng ký thiết bị và lấy cấu hình theo `device_id`; nhận tài khoản được gán, settings và kịch bản được chọn trên web.
4. Android thực thi graph trên điện thoại bằng Accessibility, Intent/deeplink, HTTP và các dịch vụ bổ trợ. Backend không trực tiếp bấm màn hình điện thoại.
5. Các lượt chạy từ web có snapshot kịch bản và trạng thái riêng trong hàng đợi `ScenarioRun`.
6. `tool_check_view.py` là tiến trình Python độc lập, lấy số view từ dịch vụ bên ngoài rồi cập nhật backend. Việc Android mở video không đồng nghĩa dịch vụ TikTok sẽ tính thêm một view.

Ứng dụng Windows tải **giao diện web từ server**, không chứa một backend riêng. Đóng Windows app không dừng server hoặc kịch bản đang thực thi trên Android. Web cập nhật trên server thì Windows app nhận giao diện mới khi tải lại.

## 3. Bản đồ mã nguồn

- `main.py`: khởi tạo FastAPI, bảng dữ liệu, migration mục tiêu video, scheduler kiểm tra trạng thái máy và phục vụ `dist`.
- `app/database.py`, `app/models.py`: kết nối DB và mô hình dữ liệu.
- `app/routers/`: API thiết bị, tài khoản, video, settings, kịch bản, lượt chạy và AI.
- `app/scenario_contract.py`: đọc/kiểm tra hợp đồng graph và điều kiện thực thi.
- `app/security.py`: kiểm tra khóa quản trị/đối tác theo biến môi trường.
- `app/video_migrations.py`, `app/tiktok_metadata.py`, `tool_check_view.py`: chuyển đổi mục tiêu video, lấy metadata và kiểm tra view; xem thêm điểm gọi trong router/tool.
- `src/App.jsx`: giao diện chính và phần lớn editor, catalog/config card, nối dây và chuyển đổi tài liệu graph.
- `src/components/`: các màn quản lý; `src/utils/`: API và xử lý bộ lọc.
- `src/scenario.schema.json`, `src/SCENARIO_CONTRACT.md`: schema và đặc tả card sinh từ editor.
- `src/gen-contract.mjs`: công cụ sinh lại hợp đồng card; cần đồng bộ khi sửa editor.
- `app_auto_android/xem_video/`: dự án Android Gradle mở bằng Android Studio.
- Android `engine/ScriptRunner.kt`: điều phối graph; `ScenarioValues.kt`: hợp đồng/giá trị; `AndroidScenarioHost.kt`: nối card với thiết bị.
- Android `engine/AutomationEngine.kt`, `UiSystemActions.kt`, `VisionActions.kt`: thao tác UI, hệ thống và hình ảnh.
- Android `engine/ScenarioSystemVariables.kt`: biến mặc định cho mỗi lượt chạy.
- Android `service/AutoClickService.kt`: Accessibility, điều phối chạy, overlay, log và luồng mặc định tích hợp sẵn.
- Android `network/`: cấu hình thiết bị, hàng đợi chạy, VPN/proxy và HTTP.
- `desktop/`: Electron, màn kết nối server, đóng gói và test Windows.
- `run_all.bat`, `scripts/start-local.ps1`: chuẩn bị môi trường và chạy server/tool trên Windows.
- `tests/`, các thư mục test Android và `desktop/tests/`: kiểm thử; có cả helper lịch sử có thể thay đổi dữ liệu thật.
- `examples/`: mẫu dữ liệu tổng hợp. `kich_ban/` và `.local-backups/` là dữ liệu cục bộ không đưa lên Git.

Đường dẫn Android nói trên tính từ `app_auto_android/xem_video/app/src/main/java/com/example/xem_video/`.

## 4. Cài đặt và chạy server

### Cách khuyến nghị trên Windows x64

Giải nén/clone vào thư mục có quyền ghi, kết nối Internet rồi chạy `run_all.bat`. Script gọi PowerShell với thư mục làm việc là gốc dự án.

Script có các chức năng: tìm Python phù hợp, tạo/khôi phục `.venv`, cài requirements còn thiếu, chuẩn bị Node nếu thiếu, cài npm dependencies, build web, kiểm tra cổng 80, chạy backend và tool check view. Runtime tải về nằm trong `.runtime/`; môi trường ảo hỏng có thể được đổi tên để giữ lại.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/start-local.ps1 -CheckOnly
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/start-local.ps1 -PrepareOnly
```

`-CheckOnly` kiểm tra; `-PrepareOnly` chuẩn bị/build nhưng không chạy dịch vụ. Đọc [hướng dẫn cài máy khách](docs/CAI_DAT_MAY_KHACH.vi.md) trước khi thay script.

Script chấp nhận Python 3.11 đến trước 3.15 và Node từ 22.12; tự chuẩn bị Python 3.13/Node 24 khi cần. Nhánh tự cài trên Windows sạch chưa được nghiệm thu bằng một máy ảo mới hoàn toàn. Chạy thành công trên máy phát triển không chứng minh mọi máy khách đều không cần hỗ trợ.

### Chạy thủ công

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
npm ci
npm run build
.venv/Scripts/python.exe -m uvicorn main:app --host 0.0.0.0 --port 80
```

Ở terminal khác, nếu cần cập nhật view:

```powershell
$env:BACKEND_BASE_URL='http://192.168.100.6/api/v1'
.venv/Scripts/python.exe tool_check_view.py
```

Mở `/`, `/docs`, `/openapi.json` trên server. Dev web dùng `npm run dev`, cổng 5173, proxy `/api` về `127.0.0.1:80`. Không dùng Vite dev server làm quy trình phát hành mặc định.

**Lưu ý cổng:** một số chú thích/đoạn README cũ còn ghi 9999; cấu hình launcher và Vite hiện tại dùng 80. Uvicorn chạy tay trên cổng khác phải sửa proxy và địa chỉ client tương ứng. `main.py` không tự quyết định cổng lắng nghe.

Script không tự cấu hình NAT/router, firewall, tên miền hay TLS. Nếu cổng 80 đang thuộc dịch vụ khác, xác định chủ sở hữu cổng; không tự kết thúc tiến trình lạ. Git push không tự triển khai máy server public: phải cập nhật và khởi động lại dịch vụ trên đúng máy.

Khuyến nghị vận hành một tiến trình Uvicorn theo thiết kế hiện tại: scheduler được tạo trong từng process khi import `main.py`. Chưa có cơ chế điều phối scheduler giữa nhiều worker.

## 5. Cấu hình môi trường và bí mật

- `DATABASE_URL`: mặc định `sqlite:///./tiktok_auto.db`, phụ thuộc thư mục làm việc. PostgreSQL cần URL/driver và kiểm thử migration thực tế.
- `DB_POOL_SIZE`, `DB_MAX_OVERFLOW`: pool cho cấu hình không dùng SQLite.
- `CORS_ORIGINS`: danh sách origin phân cách dấu phẩy; mặc định `*`.
- `ADMIN_API_KEY`: so với header `X-Admin-Key` ở **những endpoint có áp dụng** kiểm tra.
- `PARTNER_API_KEY`: khóa cho API đối tác theo hợp đồng endpoint.
- `OPENAI_API_KEY`, `OPENAI_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL`: AI tạo bản nháp kịch bản; không đưa vào frontend hoặc APK.
- `BACKEND_BASE_URL`: backend của tool check view; mặc định public hiện tại, có hậu tố `/api/v1`.
- `DELAY_BETWEEN_VIDEOS`, `CHECK_INTERVAL_EMPTY`: nhịp tool check view; đối chiếu cách đọc trong tool trước khi thay.

Không mặc định rằng tạo `.env` sẽ tự có hiệu lực: code chủ yếu đọc `os.getenv`; cấu hình môi trường phải được nạp vào tiến trình khởi chạy. Giữ khóa API trong cấu hình riêng của máy/dịch vụ.

**Giới hạn bảo vệ hiện tại:** khóa quản trị không được cấu hình thì hàm xác thực cho qua. Chỉ một phần route dùng kiểm tra khóa; các API danh sách/cấu hình có dữ liệu nhạy cảm chưa có cơ chế phân quyền toàn diện. Hàm `src/utils/api.js` không tự gắn `X-Admin-Key`; bật khóa server cần đồng bộ các client liên quan. Chế độ developer ẩn trên Android là giới hạn UI/client, không phải xác thực API server.

Server mặc định đang dùng HTTP; dữ liệu tài khoản/2FA có thể được truyền trong response. Trước khi bàn giao vận hành Internet rộng, cần xử lý đồng bộ HTTPS, xác thực thiết bị/người dùng, phân quyền các route và cách client gửi thông tin xác thực. Không chỉ đặt `ADMIN_API_KEY` rồi kết luận hệ thống đã được bảo vệ đầy đủ.

## 6. Dữ liệu, sao lưu và phục hồi

Các nhóm dữ liệu chính là thiết bị, tài khoản gán máy, settings, video, log view, kịch bản và snapshot lượt chạy. Xem `app/models.py` để xác định đúng tên bảng/cột hiện hành; `schema.sql` không thay thế được mô hình và migration trong code.

- `device_id` dạng chuỗi nhận diện máy ở API khác với `id` số của dòng DB. Không trao đổi nhầm hai giá trị.
- Tài khoản có username/password/2FA và máy được gán; cần bảo vệ toàn bộ bản backup.
- Kịch bản được lưu trong DB dạng document; snapshot lượt chạy giữ bản tại thời điểm tạo lệnh, sửa graph sau đó không có nghĩa snapshot cũ thay đổi.
- SQLite bật WAL, busy timeout 30 giây và synchronous NORMAL. WAL giảm xung đột nhưng không loại bỏ giới hạn ghi đồng thời.
- Khởi động backend có `create_all` và migration mục tiêu video. Đây chưa phải hệ thống migration tổng quát như Alembic; thay cấu trúc bảng phải có kế hoạch riêng.

Sao lưu nhất quán bằng SQLite backup API hoặc dừng các tiến trình ghi trước khi sao chép. **Không chỉ copy file `.db` đang chạy và bỏ qua WAL**. Ví dụ tạo backup bằng Python, chạy tại gốc dự án:

```powershell
New-Item -ItemType Directory -Force .local-backups
.venv/Scripts/python.exe -c "import sqlite3; s=sqlite3.connect('tiktok_auto.db'); d=sqlite3.connect('.local-backups/handover.db'); s.backup(d); d.close(); s.close()"
```

Dùng tên backup mới ở các lần sau. Kiểm tra `PRAGMA integrity_check` trên bản sao và thử phục hồi vào môi trường riêng. Trước phục hồi production: dừng backend/checker, giữ bản hiện tại, phục hồi đúng DB/config/phiên bản code; xử lý file WAL/SHM theo quy trình SQLite khi mọi kết nối đã đóng, không chép đè nóng.

Backup thêm kịch bản xuất JSON, file cấu hình máy, khóa ký APK và cấu hình dịch vụ. Không chỉ backup repository. Không đưa backup tài khoản vào GitHub Releases.

## 7. Bản đồ API và hợp đồng app

Tài liệu chi tiết trường, kiểu dữ liệu, request/response nằm ở [docs/API.vi.md](docs/API.vi.md). Nguồn kiểm chứng cuối cùng là router/Pydantic model trong code và `/openapi.json` của **đúng phiên bản server đang chạy**.

- `/api/v1/device`: danh sách, đổi tên/xóa, đăng ký, `get-config/{device_id}`.
- `/api/v1/account`: danh sách, import hàng loạt, chia đều tài khoản được chọn, cập nhật trạng thái và xóa.
- `/api/v1/setting`: danh sách và cập nhật settings.
- `/api/v1/video`: import, thêm từ đối tác, danh sách, `uncompleted`, cập nhật view, thống kê, đổi trạng thái và xóa.
- `/api/v1/tool`: `pending-videos`, `update-real-views` phục vụ checker.
- `/api/v1/scenario`: ví dụ, danh sách tóm tắt, `list-full`, lấy một kịch bản, latest, tạo/cập nhật/đổi tên.
- `/api/v1/runs`: start, next theo thiết bị, report, truy vấn và hủy lượt chạy.
- `/api/v1/ai-scenarios`: providers và generate.

`get-config` trả `status`, `device_info`, `settings`, `scenario`, `total_accounts`, `accounts`. Scenario theo lựa chọn máy hoặc mặc định settings; không tự lấy kịch bản mới nhất khi chưa được gán. Giá trị đặc biệt `-1` đại diện luồng mặc định tích hợp app; document khi đó có thể null.

Lượt chạy có trạng thái `QUEUED` → `RUNNING` → `SUCCEEDED`/`FAILED`/`CANCELLED`. Nhận lượt chạy dùng cập nhật claim có điều kiện để hạn chế nhận trùng; không tự phát lại lượt đã claim khi app chết. Máy đã có lượt chờ/đang chạy có thể nhận 409 khi tạo mới. Không tự sửa trạng thái DB để chạy lại khi chưa xác định điện thoại có đang thực thi hay không.

Các lỗi thường gặp: 404 sai ID/chưa đăng ký; 409 xung đột lượt chạy; 422 document/card/tham số không hợp lệ; 502 không lấy được dữ liệu view bên ngoài. Đọc `detail` response trước khi kết luận lỗi mạng.

## 8. Video và cách tính mục tiêu

Import `https://.../video/ID|10000` nghĩa là **thêm 10.000 view**, không phải tổng cuối cùng bằng 10.000.

- `initial_views`: số view lấy được lúc nhập.
- `requested_views`: số view cần thêm.
- `target_views = initial_views + requested_views`.
- `current_views`: số hiện tại do checker cập nhật.
- Hoàn thành khi `current_views >= target_views`; không dịch chuyển mục tiêu theo mỗi lần cập nhật.

Lỗi lấy view lúc import phải báo lỗi, không âm thầm xem là 0. Import hàng loạt có kiểm tra trước khi ghi để tránh ghi một phần không rõ ràng. API đối tác có hợp đồng riêng, không tự áp dụng ý nghĩa “view cần thêm” nếu endpoint nhận mục tiêu tuyệt đối.

Video `BANNED` không được trả như công việc chưa hoàn thành. Checker phụ thuộc dịch vụ TikWM; một số mã lỗi đang được quy về BANNED, nên cần phân biệt video thật sự không tồn tại với lỗi/rate limit dịch vụ. Không tự đổi hàng loạt về PROCESSING chỉ để làm danh sách có dữ liệu.

Migration legacy chỉ chuyển các dòng chưa có `requested_views`; phải backup trước khi chạy trên DB cũ và kiểm tra baseline/mục tiêu sau chuyển đổi. Không chạy lặp một migration tự viết thiếu điều kiện nhận diện dữ liệu cũ.

## 9. Hợp đồng no-code và các card

Schema hiện có **37 loại node tính cả START**; cách gọi “36 card” trong tài liệu cũ thường không tính START. Danh sách dưới đây là loại có trong schema, **không phải chứng nhận mọi card đã đạt trên mọi máy**.

- Giao diện: `TAP`, `SWIPE`, `TYPE_TEXT`, `ELEMENT_EXISTS`, `GET_ELEMENT_TEXT`, `SCROLL_UNTIL`.
- Hình ảnh: `AI_OCR`, `TEMPLATE_MATCH`, `CHECK_PIXEL`.
- Hệ thống: `KEY_BACK`, `KEY_HOME`, `KEY_APP_SWITCH`, `LAUNCH_APP`, `GET_FOREGROUND_PACKAGE`, `CLEAR_APP_DATA`, `CLEAR_APP_CACHE`, `KILL_ALL_APPS`, `KILL_APP`, `ADB_COMMAND`.
- Hiển thị/biến: `OVERLAY`, `LOG`, `COUNTER`, `IF_COMPARE`, `SPLIT_TEXT`, `FILTER_LIST`.
- Điều khiển luồng: `START`, `LOOP_FOR`, `LOOP_WHILE`, `BREAK_LOOP`, `CALL_SCENARIO`, `SUB_START`, `RETURN`, `END`.
- Mạng/dữ liệu: `SET_PROXY`, `CLEAR_PROXY`, `HTTP_REQUEST`, `PARSE_JSON`.

Document dùng `schemaVersion: 2`, `nodes`, `edges`, `variables`; node ID phải ổn định/duy nhất. Editor chuyển đổi giữa biểu diễn dây UI và document, Android parse vào FlowDocument. Không tự đổi tên cổng hoặc cấu trúc wire mà chỉ sửa một phía.

Điểm bắt buộc khi phát triển:

- `{{ten_bien}}` là nội suy; tên biến phân biệt hoa/thường. Không coi chữ `login_status` là giá trị của `{{login_status}}`.
- `COUNTER` có phép toán; `%` ghi phần dư trở lại biến đích. Muốn kiểm tra chu kỳ mà giữ số công việc tổng, dùng biến phụ. `IF_COMPARE` không phải trình tính biểu thức JavaScript tùy ý.
- FOR/WHILE cần dây quay lại đúng node vòng lặp; thân chạy hết dây không tự tạo vòng lặp. `LAP` là thân, `XONG` là thoát. `BREAK_LOOP` thoát vòng lặp gần nhất theo runtime.
- `SUB_START`/`CALL_SCENARIO` cho hàm con; `RETURN` khác `END`. Chế độ thường giới hạn gọi kịch bản khác với kịch bản được web gán, nên ưu tiên hàm con nội bộ.
- Có giới hạn bước/độ sâu gọi để chặn vòng chạy không kiểm soát. Không tăng giới hạn chỉ để che một vòng lặp sai.
- Các cổng lỗi khác nhau: `ERROR`, `THAT_BAI`, `LOI_JSON`... cần xem đúng card. Thiếu nhánh lỗi có thể kết thúc lượt chạy.
- PARSE_JSON hỗ trợ đường dẫn như `[0].username` và dạng tương thích `[0].[username]`. Phân biệt JSON nguồn hỏng với đường dẫn thiếu; xác định rõ chính sách giá trị rỗng ở cấu hình hiện hành, không nuốt mọi lỗi parse.
- GET_ELEMENT_TEXT có chế độ lấy tất cả phần tử phù hợp (`resultMode=all`); chọn đúng chế độ và định dạng kết quả theo contract, không mặc định chỉ nhận một text.
- Các lựa chọn locator phải theo contract hiện tại; Accessibility ID đã được yêu cầu bỏ khỏi lựa chọn web. Đối chiếu text/resource ID/điều kiện thực tế trên phiên bản ứng dụng đích.
- Deeplink dùng `LAUNCH_APP` với chế độ deeplink, không cần ADB. Mẫu từng dùng: `tiktok://aweme/detail/{{video_id}}`; app đích phải hỗ trợ và package phải đúng.
- HTTP_REQUEST cần URL sau nội suy bắt đầu http/https. `server_ip` đã có giao thức, dùng `{{server_ip}}/api/v1/...`, không thêm `http://` phía trước.

Khi thêm/sửa card: sửa editor/config → sinh contract/schema → cập nhật backend validation → parser/runner/host Android → test tổng hợp → build APK → thử máy thật. Schema hợp lệ không chứng minh card có quyền thực hiện trên Android.

## 10. Biến hệ thống và đơn vị thời gian

Mỗi lần chạy có biến mặc định dù graph không khai báo dùng: danh sách app, tài khoản, thông tin máy và settings. Nguồn chuẩn: `ScenarioSystemVariables.kt`.

- `selected_tiktok_apps`, `selected_apps`, `tiktok_apps`: JSON danh sách package đã chọn.
- `accounts`, `accounts_json`: JSON tài khoản; có cả alias `twoFa`/`two_fa`.
- `raw_accounts`, `account_usernames`: JSON danh sách username.
- `username`, `password`, `twoFa`, `two_fa`, `2fa`: giá trị tài khoản đầu tiên hoặc rỗng.
- `server_ip`: URL server có giao thức, bỏ dấu `/` cuối.
- `device_id`, `device_name`, `battery`: thông tin máy.
- `settings`, `settings_json` và từng trường settings riêng.

Các trường `open_link_delay`, `video_load_delay`, `watch_time_min`, `watch_time_max` trong settings có ý nghĩa **giây**; `rest_time_minutes` là phút. Alias `_ms` nhân 1000, `rest_time_ms` nhân 60000. Các ô chờ card ghi `(ms)` nhận mili giây. `views_before_rest` và `max_views_per_video` là số lượng, không phải thời gian.

Đã từng có cấu hình nhập 15000–30000 để bù việc dùng giá trị giây vào ô ms. Phải kiểm tra cả dữ liệu settings lẫn graph trước khi chuyển sang `_ms`, nếu không sẽ biến 15–30 giây thành hàng giờ. Không sửa đại trà hoặc tự sửa graph người dùng khi chưa được chấp thuận.

## 11. Android: quyền, chế độ chạy và giới hạn

Mở `app_auto_android/xem_video` bằng Android Studio. UI viết Kotlin/Compose; compile/target SDK 36, min SDK 28. Thư viện chính: OkHttp, ML Kit và AAR tunnel SOCKS5 đi kèm.

Sau cài mới: cấu hình server, kiểm tra đăng ký máy, chọn đúng package cần chạy, cấp Accessibility và quyền hiển thị/notification/VPN/chụp màn hình khi tính năng yêu cầu. Tùy Android/OEM có thêm hạn chế pin/chạy nền. Không giả định bản cài mới đã giữ quyền của bản trước.

Chế độ developer mặc định tắt. Chạm **9 lần vào ô trạng thái kịch bản** để mở. Chế độ thường dùng lựa chọn web; developer cho chọn kịch bản trong app và tải danh sách đầy đủ. Đây không phải cơ chế bảo mật server chống client khác gọi `list-full`.

Không root, chỉ Accessibility không có quyền ADB shell. `ADB_COMMAND` không thể dùng để vượt quyền hệ thống; lệnh cần quyền shell có thể bị từ chối. Force-stop/xóa data/cache dùng luồng UI Settings nên phụ thuộc hãng, ngôn ngữ, trạng thái màn hình; không đảm bảo như chạy `adb shell`.

Proxy toàn thiết bị dùng VPNService/tunnel, cần người dùng cấp quyền VPN. Không đồng nhất nó với proxy riêng HTTP_REQUEST; phải kiểm tra traffic ứng dụng đích, DNS, IP ra ngoài và xung đột VPN khác. Chưa có nghiệm thu đầy đủ mọi loại proxy/mọi mạng.

Android 9/10 chụp màn hình cần MediaProjection với hộp thoại người dùng chấp thuận; Accessibility không tự cấp quyền này. Các chức năng ảnh mẫu/chụp màn hình đã có yêu cầu ẩn khỏi luồng khách hàng; code xử lý hình ảnh vẫn tồn tại. Trước phát hành tiếp phải kiểm tra cờ/UI thực tế, không suy ra việc có executor là tính năng đã mở cho khách.

Log thực thi có tên node/hoạt động. Hiện buffer hiển thị giữ **500 dòng gần nhất trong bộ nhớ**, không nên coi là nhật ký file bền vững sau khi app chết. Tùy chọn log response cấu hình server dùng để chẩn đoán, mặc định tắt; tránh xuất thông tin tài khoản/2FA khi chia sẻ log.

Có cả luồng mặc định tích hợp trong AutoClickService và engine graph động. Khi sửa lỗi phải xác định đúng luồng đang chạy, tránh sửa native mà tưởng đã sửa graph hoặc ngược lại.

## 12. Build, ký và phát hành APK

```powershell
Set-Location app_auto_android/xem_video
$env:JAVA_HOME='C:/Program Files/Android/Android Studio/jbr'
./gradlew.bat --no-daemon :app:assembleRelease :app:testDebugUnitTest --console=plain
```

Máy phát triển dùng JBR của Android Studio. Java source/target trong module là 11; không có nghĩa Gradle plugin hiện tại phải chạy bằng JDK 11. Dùng JDK tương thích với Gradle/Android plugin trong repository.

- File build: `app_auto_android/xem_video/app/build/outputs/apk/release/app-release.apk`.
- Tải APK đã phát hành: <https://github.com/lamkkh9/Nocode_web_app/releases/download/v1.1.0/NoCode-Control-Android-1.1.apk>.
- SHA256 APK 1.1: `39b463656c0592eabe039dda7a1c0e92f5e1e1467675e6531eb269cc9001f631`.
- SHA256 chứng chỉ ký: `7520d80c690cdff3204a3ce6b5127a5c3cf1f6e70b40b887166d9a2dd2ec811d`.

Cấu hình ký đọc từ `app_auto_android/xem_video/keystore.properties`; mẫu công khai là `keystore.properties.example`. Khóa đang dùng nằm riêng ở `.local-signing/nocode-release.p12`, alias `nocode-release`, kiểu PKCS12. Bàn giao mật khẩu qua kênh riêng cùng chủ dự án; không ghi vào tài liệu công khai. Khóa cũ trong Documents không phải khóa đã dùng cho APK 1.1 này.

Phải dùng `apksigner verify --verbose --print-certs` từ Android SDK để xác minh sau build; không chỉ nhìn tên `release`. Khi thiếu file cấu hình ký, Gradle hiện có thể build release chưa ký. APK đã kiểm tra dùng chữ ký v2.

Khác chứng chỉ ký thì không cập nhật đè được package cũ: phải gỡ, làm mất dữ liệu/quyền cục bộ. Các bản sau giữ **cùng khóa** và tăng `versionCode`. Sao lưu khóa ở nơi riêng; mất khóa có thể làm mất khả năng nâng cấp trực tiếp cho khách đang cài.

Default server nằm trong `util/AppUtils.kt`. Chỉ địa chỉ mặc định cũ `116.98.78.190` được tự chuyển; cấu hình tùy chỉnh khác vẫn giữ. Đổi IP sau này phải đồng bộ APK/default, tool checker, launcher và hướng dẫn triển khai; xác định cả các máy đã lưu địa chỉ riêng.

## 13. Build và phân phối Windows

```powershell
Set-Location desktop
npm ci
npm test
npm run test:desktop
npm start
npm run dist
```

Các file đầu ra hiện có tại `desktop/release/`:

- `No-code-Control-1.0.0-x64-Setup.exe`.
- `No-code-Control-1.0.0-x64-Portable.exe`.

Hai file này bị Git ignore và **chưa được đưa lên GitHub Release Android 1.1.0**. Không hứa có link tải Windows nếu chưa upload artifact riêng. Hiện chưa có chứng chỉ ký mã Windows được xác nhận.

Windows app kiểm tra server qua `/openapi.json`, các API cần thiết và trang HTML. Chỉ chấp nhận http/https, không nhận URL có credentials/query/hash. Reverse proxy yêu cầu đăng nhập/chuyển hướng có thể làm bước kiểm tra thất bại; cần kiểm thử cấu hình thực tế.

Địa chỉ được lưu trong userData, thường `%APPDATA%/No-code Control/connection.json` ở bản đóng gói. Remote web chạy sandbox/context isolation, không có Node/preload bridge. Đừng thêm quyền Node cho trang server để giải quyết lỗi giao diện. Hiện không có chức năng system tray hoặc tự khởi chạy backend.

## 14. AI tạo kịch bản

Backend hỗ trợ nhà cung cấp OpenAI/Gemini khi có cả API key và model. AI tạo bản nháp JSON để kiểm tra và đưa vào editor; không trực tiếp thực thi shell hay tự chạy thiết bị. Không coi hiệu ứng card xuất hiện/nối dây trên UI là từng thao tác AI đang được thực hiện trên điện thoại.

AI có xử lý che một số trường bí mật theo tên nhưng không thể nhận biết hết bí mật trong văn bản tự do. Dùng dữ liệu tổng hợp khi gửi prompt; xem lại JSON, nhánh lỗi, vòng lặp và đơn vị trước khi lưu/chạy. Test bằng fixture không xác nhận model bên ngoài đang khả dụng hoặc trả đúng mọi lần.

## 15. Kiểm thử và mức độ xác nhận

Các lệnh kiểm tra nên chạy trong môi trường riêng, dùng database test; xem thiết lập từng test trước khi chạy. `main.py` tạo bảng/migrate khi import. Những helper repair/audit cũ có thể kết nối DB hoặc điện thoại thật, không chạy hàng loạt chỉ vì nằm trong thư mục tests.

```powershell
.venv/Scripts/python.exe -m unittest discover -s tests -p "test_*.py"
node --test tests/web-contract.test.mjs tests/account-filters.test.mjs
npm run build
```

Đối chiếu thêm lệnh test Android và Windows ở phần tương ứng. Sinh lại tài liệu API bằng `scripts/generate_api_docs.py` theo hướng dẫn của script, trên đúng server/môi trường cần ghi nhận.

Kết quả đã ghi nhận trong các đợt làm việc trước: build web thành công; unit test Android và assembleRelease thành công; xác minh chữ ký APK; 4 test Node của desktop và Electron smoke thành công; các test checker/import/migration/contract đã được chạy theo từng thay đổi. **Không coi đây là kết quả chạy lại toàn bộ test suite tại ngày bàn giao.** Việc soạn tài liệu này không chạy lại kiểm thử thiết bị hoặc tác vụ ghi dữ liệu.

Đã kiểm tra HTTP 200 của web local cổng 80 và OpenAPI public. HTTP 200 public không chứng minh máy public đã triển khai đúng commit mới nhất. APK release ký mới chưa có xác nhận cài và nghiệm thu trọn luồng trên máy khách trong lần phát hành này.

Máy từng dùng thử: Samsung SM-J730G, Android 9. Kết quả máy này không đại diện mọi Android 9–16. Đã từng mô phỏng một nhánh xem video của graph riêng bằng host giả; không phải mô phỏng toàn bộ đăng nhập/TikTok, và không chứng minh view thật được tính.

Test graph riêng có thể phụ thuộc `.local-backups/auto_tiktok-repaired.json` và bỏ qua khi file không tồn tại. Người mới clone cần nhận fixture tổng hợp hoặc bản riêng được phép chia sẻ; không được hiểu test bị skip là đạt cho graph production.

## 16. Lỗi, rủi ro kỹ thuật và ưu tiên tiếp quản

1. **Xác thực/phân quyền public chưa toàn diện.** Hoàn thiện cùng TLS và client; kiểm tra API đọc tài khoản, cấu hình, tạo/sửa kịch bản và lệnh điều khiển.
2. **Chưa nghiệm thu E2E auto_tiktok hiện hành.** Graph do người dùng sửa nhiều lần; cần export đúng bản mới, chụp settings, test nhánh có/không có tài khoản, hết video, mất mạng, đăng nhập thất bại và giới hạn chuyển acc. Không sửa graph tự động khi chưa được chủ dự án đồng ý.
3. **Đơn vị giây/ms và thứ tự tăng bộ đếm.** Đã từng làm vượt giới hạn một lượt, nghỉ sai nhịp hoặc chờ sai thời gian. Xác minh trước/sau phép tăng, modulo, nghỉ và reset, không chỉ nhìn điều kiện `>=`.
4. **Locator/UI TikTok biến động.** Đăng nhập/đăng ký/popup có thể đổi text/cấu trúc; tap tọa độ có thể bấm nhầm giữa màn hình. Ưu tiên đọc đúng phần tử và xác nhận hậu điều kiện.
5. **Tự chọn app theo nhãn chứa TikTok có thể chọn nhầm app điều khiển khác.** Kiểm tra danh sách package sau cài mới; không chỉ nhìn tên hiển thị.
6. **Nhánh tài khoản server và tài khoản đã đăng nhập khác nhau.** Danh sách đã đăng nhập rỗng không đồng nghĩa không còn tài khoản server để đăng nhập. Kiểm tra chỉ số bắt đầu, phạm vi mảng, biến chỉ số riêng và dữ liệu thiếu.
7. **Checker phụ thuộc dịch vụ ngoài và có thể phân loại BANNED quá rộng.** Cần retry/phân loại lỗi rõ ràng và giám sát nhịp cập nhật trước khi kết luận video bị khóa.
8. **Log Android chưa bền vững.** Cần thu log trước khi tiến trình chết; cân nhắc ghi vòng có giới hạn và che dữ liệu nếu cần chẩn đoán khách hàng.
9. **Accessibility phụ thuộc OEM và trạng thái hệ thống.** Trên máy thử từng kẹt dịch vụ khi dùng công cụ đọc UI; tránh chạy uiautomator/instrumentation song song với buổi kiểm thử Accessibility nếu chưa đánh giá tác động. ADB screenshot dùng cho quan sát không thay thế kiểm tra cây phần tử.
10. **Phát hành/triển khai còn thủ công.** Chưa có bằng chứng pipeline CI/CD và rollback tự động đủ cho production. Requirements Python chưa khóa toàn bộ phiên bản; giữ môi trường đã kiểm chứng và bổ sung reproducibility khi tiếp quản.

Các lỗi từng gặp như JSON path, FOR thiếu dây quay, so sánh tên biến dạng chữ, biến chưa khởi tạo và nhánh xóa cache sai đã được sửa ở những thời điểm khác nhau. Không mặc định mọi graph mới của người dùng đã nhận các sửa đó. Tài liệu repair cũ là lịch sử/tham khảo, không phải bản production được phép ghi đè.

## 17. Danh sách bàn giao riêng và quy trình nhận dự án

Chủ dự án/người vận hành cần giao riêng:

- Quyền repository, branch/tag phát hành và quyền GitHub Releases.
- Bản sao DB nhất quán và thời điểm backup; bản export graph production mới nhất, gồm `auto_tiktok` nếu cần.
- Settings thực tế, ánh xạ `device_id` với máy và danh sách package được phép chạy.
- Quyền truy cập server public, cách chạy dịch vụ, router/NAT/firewall, tên miền/TLS nếu có. Tài liệu không chứa thông tin đăng nhập hạ tầng.
- Biến môi trường bí mật, khóa AI, khóa API quản trị/đối tác nếu đã cấu hình.
- Keystore release, alias, mật khẩu qua kênh riêng, cấu hình ký và bản sao dự phòng.
- APK/exe được phát hành, checksum và danh sách máy khách đang dùng phiên bản nào.
- Log lỗi đã che thông tin nhạy cảm và các trường hợp chưa đạt nghiệm thu.

Quy trình nhận nên theo thứ tự: clone đúng commit → dựng môi trường riêng → phục hồi **bản sao** DB → kiểm tra schema/API/web → build/test Android và Windows → test dữ liệu tổng hợp → chạy điện thoại thử → nghiệm thu graph đúng bản → backup production → triển khai có phương án quay lui.

Quay lui phải xem cả tương thích DB: chỉ checkout code cũ không đảo ngược migration. Giữ code, DB, cấu hình và artifact thành một bộ có thời điểm rõ ràng. Không thử nghiệm sửa dữ liệu hoặc đăng nhập trên tài khoản khách để thay thế test riêng.

## 18. Tài liệu liên quan và quy tắc cập nhật

- [Chức năng web và app](docs/WEB_APP.vi.md).
- [API và ý nghĩa các trường](docs/API.vi.md), [OpenAPI lưu trong repository](docs/openapi.json).
- [Thông số card](src/SCENARIO_CONTRACT.md), [JSON Schema](src/scenario.schema.json).
- [Hướng dẫn chạy kịch bản](SCENARIO_RUN_GUIDE.vi.md).
- [Hướng dẫn AI](AI_SCENARIO_GUIDE.vi.md).
- [Cài đặt máy khách](docs/CAI_DAT_MAY_KHACH.vi.md).
- [Ứng dụng Windows](docs/APP_WINDOWS.vi.md).
- [Phát hành Android](docs/PHAT_HANH_ANDROID.vi.md).
- [Nhận xét dự án lịch sử](PROJECT_REVIEW.vi.md), [ghi chú sửa auto_tiktok lịch sử](docs/AUTO_TIKTOK_REPAIR.vi.md).

Khi các tài liệu mâu thuẫn: đối chiếu code/config ở commit được triển khai và OpenAPI đang chạy, sau đó sửa lại tài liệu; không dùng ngày sửa file để kết luận một graph là bản được chấp thuận. Mỗi lần bàn giao tiếp theo ghi commit, phiên bản APK/exe, migration, kết quả test thực tế và việc còn chưa xác nhận.
