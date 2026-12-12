# Danh mục công việc

| Phase | Hạng mục | Kết quả |
|---|---|---|
| 00 | Audit dự án nền | Hoàn tất. |
| 01 | Tạo bản sao và lọc dữ liệu | Hoàn tất. |
| 02–03 | App Shell, giao diện, sidebar và routing | Hoàn tất 14 route. |
| 04–06 | Dashboard, Thiết bị, Hồ sơ và Khảo sát | Hoàn tất bằng Mock Store. |
| 07–08 | Live Inspector và Scenario Builder | Hoàn tất luồng câu hỏi và Dry Run mô phỏng. |
| 09–10 | AI, Memory, Nhật ký, Thống kê và Cài đặt | Hoàn tất. |
| 11 | Đồng bộ mô phỏng | Hoàn tất liên kết tác vụ, phiên, câu trả lời, tiến độ và nhật ký. |
| 12 | Kiểm thử giao diện | Hoàn tất hồi quy Chromium trên desktop và mobile mô phỏng. Đã sửa lỗi focus menu. |
| 13 | Đóng gói Windows | Build Setup/Portable x64, cài/chạy/gỡ Setup và chạy Portable đạt trên Windows 10 Pro x64. |
| Bàn giao | Đặc tả, tài liệu dự án và đối chiếu nghiệm thu | Hoàn tất. Xem [Hồ sơ bàn giao](HANDOVER.md). |

## Xác minh còn mở trên Windows 11

Khi có máy Windows 11 x64, kiểm tra đúng hai tệp đã đối chiếu SHA-256. Chạy Setup qua giao diện cài đặt, thử mở ứng dụng từ Start Menu, tạo phiên và chuyển câu trong Live Inspector, xác nhận kết quả trong Nhật ký/Hàng đợi rồi gỡ cài đặt. Chạy lại luồng cơ bản bằng Portable. Ghi phiên bản/build Windows 11 và mọi cảnh báo ký số quan sát được vào [báo cáo kiểm thử](TEST_REPORT.md).

Việc kiểm chứng trên Windows 11 còn mở. Kết quả Windows 10 và Chromium mô phỏng là phạm vi đã xác minh. Cả hai gói bàn giao chưa ký Authenticode.
