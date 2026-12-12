# Hồ sơ bàn giao AI Survey Control Center

Bản bàn giao nằm tại `C:\Users\admin\Downloads\ai-survey-control-center`. Gói Windows phát hành theo hai dạng Setup và Portable x64. Hai tệp đã được đối chiếu SHA-256 và chưa ký Authenticode.

## Đối chiếu nghiệm thu

| Tiêu chí | Kết quả | Căn cứ |
|---|---|---|
| Dự án gốc không bị thay đổi | Đạt | Các thay đổi thực hiện trên bản sao. Git status của dự án nền khớp trước và sau kiểm tra bàn giao. |
| Bản nâng cấp khởi động được | Đạt trên môi trường đã thử | Vite chạy được. Setup đã cài/chạy/gỡ và Portable đã khởi chạy trên Windows 10 Pro x64. |
| Giữ phong cách giao diện dự án nền | Đạt | Tái sử dụng App Shell, bảng, thẻ, màu slate/cyan và các phần của canvas. [Bản đồ tái sử dụng](REUSE_MAP.md). |
| Tất cả màn hình điều hướng được | Đạt | Đã kiểm tra 14 route trên Chromium desktop và mobile mô phỏng. Gói Electron hiển thị 14 mục menu. |
| Chức năng quản lý demo hoạt động | Đạt trong phạm vi mô phỏng | Đã kiểm tra CRUD thiết bị, hồ sơ và JSON, danh sách khảo sát, điều khiển phiên, Dry Run, AI và Memory. |
| Dữ liệu Mock Store đồng bộ | Đạt | Đã kiểm tra ID tác vụ/phiên, Start/Pause/Resume/Stop, tiến độ, câu trả lời, nhật ký và tổng hợp số liệu xuyên màn hình. |
| Build không có lỗi nghiêm trọng | Đạt | Vite production và Electron NSIS/Portable x64 thành công. Node có 30 bài đạt, 0 lỗi, 1 bỏ qua vì thiếu fixture riêng. |
| Không gọi API khảo sát thật | Đạt trong luồng đã thử | Mock Store cục bộ. Smoke test gói Electron ghi nhận 0 yêu cầu HTTP(S)/WebSocket từ renderer. |
| Không điều khiển thiết bị thật | Đạt trong luồng đã thử | Live Inspector mô phỏng Android. Dry Run ghi nhật ký mô phỏng, không phát lệnh đến thiết bị. |
| Có kết quả kiểm thử và ảnh | Đạt | [Báo cáo kiểm thử](TEST_REPORT.md) và ảnh các phase trong thư mục `docs` của bản sao. |
| Có hướng dẫn chạy Windows 11 | Đạt về tài liệu. Kiểm chứng hệ điều hành còn mở | [Hướng dẫn Windows](WINDOWS_11.md). Host kiểm thử là Windows 10 Pro x64, build 19045. Chưa chạy Setup hoặc Portable trên Windows 11. |

## Tài liệu

- [Audit dự án nền](BASE_PROJECT_AUDIT.md) và [bản đồ tái sử dụng](REUSE_MAP.md)
- [Đặc tả giao diện](UI_SPEC.md) và [tiến độ](PROJECT_STATE.md)
- [Danh mục công việc và mục xác minh còn mở](TASKS.md)
- [Hướng dẫn Windows](WINDOWS_11.md) và [báo cáo kiểm thử](TEST_REPORT.md)

`AGENTS.md` nằm ở thư mục gốc bản sao. README trỏ tới hồ sơ bàn giao. Dữ liệu demo đặt lại khi tải lại ứng dụng.
