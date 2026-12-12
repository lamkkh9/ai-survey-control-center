# Hướng dẫn làm việc với AI Survey Control Center

## Phạm vi

- Làm việc trong bản sao `C:\Users\admin\Downloads\ai-survey-control-center`. Giữ dự án nền trong `C:\Users\admin\Downloads\tiktok-autoview-backend\tiktok-autoview-backend` ở chế độ chỉ đọc khi cần đối chiếu.
- Ứng dụng bàn giao dùng React/Vite và Electron với dữ liệu khảo sát mô phỏng. Các tuyến đang dùng được khai báo trong `src/routes.js` và nối màn hình trong `src/App.jsx`.
- Dùng `src/data/mockStore.js` và `mockService` cho trạng thái và thao tác dùng chung. Khi đổi vòng đời phiên, kiểm tra đồng thời Thiết bị, Hàng đợi, Live Inspector, Tổng quan, Thống kê và Nhật ký.
- Dữ liệu bài thử chỉ dùng hồ sơ demo. Giữ đường chạy bàn giao cục bộ, không gọi API khảo sát hoặc AI, không điều khiển Android thật. Các module nền còn trong mã nguồn là tài liệu tham chiếu cho việc tái sử dụng.

## Kiểm tra thay đổi

- Cài dependency bằng lockfile. Chạy `npm test` và `npm run build` ở thư mục gốc của bản sao.
- Chạy web cục bộ với `npm run dev -- --host 127.0.0.1`. Kiểm tra màn hình thay đổi trên desktop và mobile.
- Khi sửa Electron hoặc đóng gói, làm theo [Hướng dẫn Windows](docs/WINDOWS_11.md). Ghi rõ phiên bản Windows đã thử, kết quả cài/chạy/gỡ và tình trạng chữ ký.
- Cập nhật [tiến độ](docs/PROJECT_STATE.md) và [báo cáo kiểm thử](docs/TEST_REPORT.md) theo kết quả quan sát.
