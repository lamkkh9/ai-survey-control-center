# AI Survey Control Center

Bản ứng dụng khảo sát mô phỏng bằng React/Vite và Electron. Hồ sơ bàn giao mô tả chức năng, kết quả kiểm thử, cách chạy trên Windows và phạm vi chưa kiểm chứng trên Windows 11.

- [Hồ sơ bàn giao và tiêu chí nghiệm thu](docs/HANDOVER.md)
- [Hướng dẫn chạy và build Windows](docs/WINDOWS_11.md)
- [Kết quả kiểm thử](docs/TEST_REPORT.md)
- [Hướng dẫn làm việc trong bản sao](AGENTS.md)

---

Tài liệu AutoPhone bên dưới mô tả dự án nền được dùng khi tái sử dụng mã nguồn.

# AutoPhone — Nền Tảng Tự Động Hóa Điện Thoại Android Đa Năng (Web, API & Android)

Dự án gồm trình soạn kịch bản no-code React, backend FastAPI và app
Android chạy kịch bản qua Accessibility. App hỗ trợ Android 9 trở lên. APK 1.5 dùng server mặc định `http://192.168.100.6/`.

APK release mới: [NoCode Control Android 1.5](https://github.com/lamkkh9/Nocode_web_app/releases/tag/v1.5.0), hỗ trợ theo dõi màn hình/log và điều khiển chạm, vuốt, nhập chữ từ Devices qua USB hoặc mạng.

Kịch bản dùng chung: [auto_tiktok.json](examples/auto_tiktok.json) · [Hướng dẫn nhập và cấu hình](docs/AUTO_TIKTOK.vi.md). File tải về cũng được đính kèm trong Releases v1.2.0.

## Quản lý kịch bản và thiết bị

- Trong Kịch bản, chọn bản cần xóa rồi bấm biểu tượng thùng rác cạnh nút đổi tên và xác nhận. Xóa bỏ gán trên máy/cấu hình mặc định, giữ lịch sử lượt chạy; phải hủy/hoàn tất lượt chờ hoặc đang chạy và gỡ các card gọi tới trước khi xóa. Đây không phải nút dừng script đang chạy cục bộ trên Android.
- File JSON đã xóa được lưu vào `kich_ban/.deleted/` và không tự nhập lại vào danh sách.
- Trong Devices, tìm theo tên hoặc device_id (không phân biệt dấu/hoa thường), kết hợp bộ lọc ACTIVE/IDLE/OFFLINE; Xóa bộ lọc để hiện lại tất cả.

Nhập video có lọc trùng, check view chạy nền và proxy HTTP(S): [Hướng dẫn](docs/VIDEO_IMPORT.vi.md).

## Chạy backend và web

Nâng cấp bảo mật, khóa Android/worker và heartbeat: [Hướng dẫn triển khai](docs/SECURITY_AND_RELIABILITY.vi.md).

Theo dõi video màn hình và log Android realtime: mở `Theo_doi_realtime.bat` hoặc xem [hướng dẫn](docs/LIVE_MONITOR.vi.md). Không dùng UiAutomation khi quan sát kịch bản đang chạy.

Yêu cầu Python, Node.js/npm. Từ thư mục gốc:

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
npm ci
npm run build
.venv/Scripts/python.exe -m uvicorn main:app --host 0.0.0.0 --port 9999
```

Mở `http://localhost:9999`. Backend tạo SQLite cục bộ khi khởi động.
API: `http://localhost:9999/docs`.

Tài liệu tiếng Việt:

- [Bàn giao công nghệ, triển khai, phát hành và các lưu ý tiếp quản](BAN_GIAO_CONG_NGHE.vi.md).
- [Toàn bộ chức năng web, 36 card và Android](docs/WEB_APP.vi.md).
- [40 API, request/response và ý nghĩa các trường](docs/API.vi.md).
- [Từng thông số card và lựa chọn hợp lệ](src/SCENARIO_CONTRACT.md).
- [OpenAPI máy đọc](docs/openapi.json).

Swagger có chú thích tiếng Việt. Sinh lại tài liệu API bằng
`.venv/Scripts/python.exe scripts/generate_api_docs.py` khi backend đang chạy.

Khóa được cấu hình bằng biến môi trường: `ADMIN_API_KEY`,
`PARTNER_API_KEY`, `OPENAI_API_KEY`/`OPENAI_MODEL`,
`GEMINI_API_KEY`/`GEMINI_MODEL`. Có thể đặt `DATABASE_URL` để dùng cơ sở
dữ liệu khác. Không lưu khóa thật vào source hoặc Git.

## Build app

Mở `app_auto_android/xem_video` trong Android Studio, cấu hình Android
SDK cục bộ rồi chạy:

```powershell
cd app_auto_android/xem_video
./gradlew.bat :app:assembleDebug
```

APK nằm tại `app/build/outputs/apk/debug/app-debug.apk`.
Trên điện thoại cần bật Accessibility của app và cấu hình địa chỉ backend.

## Kiểm thử và mẫu kịch bản

```powershell
.venv/Scripts/python.exe -m unittest discover -s tests
node --test tests/web-contract.test.mjs tests/account-filters.test.mjs
```

Kiểm thử Android JVM: `./gradlew.bat :app:testDebugUnitTest` từ thư mục
Android. Kiểm thử thiết bị cần điện thoại kết nối qua ADB.

- `examples/scenario-e2e.json`: mẫu HTTP/vòng lặp/hàm con.
- `examples/split-characters.json`: mẫu tách 1, 2, 3… ký tự mỗi lần; [hướng dẫn](docs/SPLIT_CHARACTERS.vi.md).
- `examples/default-app-nocode.json`: mẫu cơ bản từ luồng app mặc định.
- `examples/default-app-nocode.vi.md`: phạm vi và hạn chế của mẫu.
- `SCENARIO_RUN_GUIDE.vi.md`: hướng dẫn chạy, bằng chứng kiểm thử.
- `AI_SCENARIO_GUIDE.vi.md`: cấu hình AI tạo kịch bản.

Tool kiểm tra view riêng: `.venv/Scripts/python.exe tool_check_view.py`.
Cấu hình `BACKEND_BASE_URL`, mặc định `http://127.0.0.1:9999/api/v1`.

## Phạm vi lưu trữ

Git lưu source, dependency lockfile, Gradle wrapper, thư viện Android cần
build, tests và mẫu không chứa tài khoản thật. Database, kịch bản người
dùng trong `kich_ban/`, khóa, APK, log và ảnh/cây phần tử thiết bị được
loại khỏi Git. Dữ liệu hoạt động cần sao lưu riêng ở nơi riêng tư.

