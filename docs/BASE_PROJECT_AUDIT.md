# Audit dự án gốc

Phase 00 · 11/12/2026

Nguồn: `C:\Users\admin\Downloads\tiktok-autoview-backend\tiktok-autoview-backend`. Nhánh `main` theo dõi `origin/main`. Working tree có thay đổi từ trước, gồm ba file đã sửa, các file Flutter đã xóa và ba file chưa được theo dõi. Audit đọc working tree hiện tại. Build ghi vào thư mục làm việc bên ngoài repo.

## Kiến trúc và phương án theo module

| Phân loại | Module và bằng chứng | Phương án |
|---|---|---|
| KEEP | React 19, Vite 8, `src/main.jsx`, manifest và lockfile. | Tiếp tục dùng frontend hiện tại. |
| REUSE | `src/App.jsx` có sidebar responsive, nút thu gọn, header, toolbar và chế độ sáng/tối. `index.html` tải Tailwind qua CDN. Icon dùng Lucide và thư viện biểu đồ Recharts có trong manifest. | Giữ bố cục, màu slate/cyan, mẫu thẻ, bảng và hộp thoại. Kiểm tra phụ thuộc CDN khi đóng gói. |
| REFACTOR | Routing hiện là `activeTab` trong `App.jsx`, điều kiện render chuyển giữa sáu màn hình. | Mở rộng điều hướng theo ba nhóm menu. |
| REUSE | `src/components/DashboardOverview.jsx` có thẻ chỉ số, thanh tiến độ, lưới tình trạng và bảng gần đây. | Dùng lại bố cục và thay chỉ số bằng dữ liệu khảo sát. |
| REFACTOR | `DevicesScreen.jsx`, `device-filters.js` và `DeviceMonitor.jsx` có bảng, bộ lọc, trạng thái, xem thiết bị và tương tác từ xa. | Tái sử dụng giao diện. Đưa thao tác thiết bị demo và mô phỏng Android qua service mock. |
| REFACTOR | `AccountsScreen.jsx`, `accountFilters.js` và `VideosScreen.jsx` quản lý tài khoản và video. | Tái sử dụng mẫu bảng và bộ lọc cho hồ sơ và khảo sát. |
| REFACTOR | `ScenariosScreen` trong `src/App.jsx` có canvas, kéo thả, pan/zoom, nối node, form thuộc tính, lưu cục bộ, import/export và vùng log. `src/scenario.schema.json` mô tả hợp đồng node hiện tại. | Tách phần editor trực quan để dùng với node khảo sát và dry run. |
| REPLACE | `src/utils/api.js` phục vụ HTTP và xác thực admin. `App.jsx` quản lý devices/accounts/videos qua React state. Sidebar và một số dữ liệu kịch bản dùng localStorage. | Dùng một store mô phỏng và interface service chung cho toàn bộ luồng kiểm thử. |
| REPLACE | `main.py` đăng ký các router FastAPI. `app/database.py` dùng SQLAlchemy và SQLite mặc định, có biến cấu hình URL database. `app/models.py` có thiết bị, tài khoản, video, kịch bản, run và câu hỏi khảo sát. | Chạy bản demo bằng frontend và dữ liệu mô phỏng. |
| NEW | `app/routers/runs.py` có vòng đời run máy chủ và cấp run cho thiết bị. Log hiện diện trong editor, router monitor và các model log lượt xem. Chưa xác nhận màn hình hàng đợi hoặc nhật ký tổng hợp độc lập. | Xây hàng đợi, phiên và nhật ký dùng chung sự kiện mock. |
| REUSE | `SettingsScreen.jsx` có màn hình cấu hình. | Giữ mẫu form và thay cấu hình bằng thiết lập demo. |
| NEW | `ai_scenarios.py` và router khảo sát chưa được Git theo dõi cung cấp logic backend. Chưa xác nhận UI riêng cho AI Engine hoặc Memory Engine. | Xây UI cấu hình provider và kiểm tra dữ kiện mô phỏng. |
| REMOVE | Bộ thực thi Android Kotlin/Gradle trong `app_auto_android/xem_video`, bộ tăng/kiểm tra lượt xem và nghiệp vụ TikTok. | Loại khỏi bản demo khảo sát. |
| REFACTOR | `desktop/package.json`, `desktop/main.cjs`, `desktop/server.cjs` dùng Electron và electron-builder cho Windows x64 NSIS/portable. Cửa sổ hiện kết nối tới server. | Dùng lại cấu hình đóng gói khi đến phase Windows, thay điểm khởi động bằng frontend cục bộ. |

## Kiểm chứng

- Vite production build thành công vào thư mục tạm ngoài repo. Chạy đúng danh sách test trong script package qua Node vì npm không có trong PATH. Kết quả 31/31 bài kiểm thử.
- Chạy bản build qua máy chủ tĩnh loopback và kiểm tra dashboard Chromium ở 1440 × 960. Sidebar, header và các thẻ hiển thị đầy đủ trong ảnh đã kiểm tra. Bộ đếm ở mức 0 với bản chạy tĩnh. Chưa xác minh giao diện hẹp, backend, thiết bị Android hoặc gói Electron.
- Ảnh tham chiếu: [Dashboard gốc](BASE_PROJECT_DASHBOARD.png).

