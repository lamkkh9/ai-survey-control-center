# Nâng cấp bảo mật và độ tin cậy — 28/10/2026

## Thay đổi

- API đọc tài khoản và các thao tác quản trị yêu cầu khóa admin khi bật bảo mật.
- API Android/worker yêu cầu khóa client hoặc admin. So sánh khóa bằng constant-time comparison.
- Web dùng chung API helper, gửi khóa trong session trình duyệt, hiển thị lỗi backend và hỗ trợ nhập lại khóa trong Cấu hình.
- Android có ô DEVICE_API_KEY trong hộp cấu hình server. Khóa chỉ đi qua client backend, không đi qua card HTTP của kịch bản; client backend không theo redirect.
- Android tạo TOTP SHA-1, 6 số, chu kỳ 30 giây tại máy. Không gửi secret tới 2fa.live, không ghi secret/token ở các log 2FA của luồng mặc định. Cần bật đồng bộ giờ trên điện thoại.
- Heartbeat mỗi vòng poll khi chạy từ web; sau 120 giây không nhận heartbeat, API trả needs_attention=true. Có thể đổi RUN_HEARTBEAT_TIMEOUT_SECONDS (tối thiểu 30 giây).
- Mất liên lạc không tự phát lại thao tác hoặc giải phóng máy. Kiểm tra điện thoại, dừng thực thi tại máy rồi hủy lượt cũ trước khi gửi lại. Kết quả cuối vẫn được app lưu chờ gửi khi mạng phục hồi; trường hợp app bị kill trước khi lưu kết quả cần xử lý thủ công.
- Chặn hai yêu cầu start đồng thời qua khóa transaction theo thiết bị. Nhánh kết thúc kịch bản từ web không tự hủy coroutine trước khi báo kết quả.
- Cả hai API cập nhật view cùng ghi lịch sử và thống kê ngày. Các đơn có chung mã video cùng nhận số view công khai; mỗi quan sát chỉ ghi một mốc lịch sử. Thống kê tốc độ tính mỗi video một lần, dùng một statement và index theo video/thời gian.
- Giữ các đơn video hiện có, không xóa hoặc gộp dữ liệu hoạt động. Thống kê cũ không được tự tính lại từ lịch sử không đầy đủ.
- Cấu hình cập nhật một phần giữ các trường bị bỏ qua và kiểm tra khoảng xem sau khi ghép.
- Web giữ dữ liệu nhập khi import thất bại; đổi tên/xóa thiết bị chỉ cập nhật giao diện sau khi server xác nhận.
- Backend giới hạn đường dẫn file trong dist, trả 404 cho API không tồn tại và quản lý scheduler theo lifespan.

## Bật bảo mật mà không làm gián đoạn client

1. Sao lưu database SQLite cùng các file WAL/SHM theo quy trình sao lưu nhất quán, thư mục kich_ban và cấu hình server hiện tại.
2. Build/cài APK mới. Trong hộp sửa địa chỉ server, nhập khóa thiết bị do người quản trị chọn. Giữ server ở chế độ hiện tại đến khi các client đã cập nhật.
3. Đặt hai biến môi trường riêng biệt trên tiến trình backend: ADMIN_API_KEY và DEVICE_API_KEY. Dùng hai chuỗi ngẫu nhiên khác nhau, tối thiểu 32 byte entropy. Không commit khóa vào Git.
4. Đặt cùng DEVICE_API_KEY cho tiến trình tool_check_view.py. Worker chỉ gửi khóa tới backend, không gửi sang TikWM.
5. Khởi động lại backend để nạp biến môi trường. Web sẽ yêu cầu khóa admin khi gặp 401; có thể sửa khóa trong màn Cấu hình. Đóng tab/phiên để xóa khóa phiên.
6. Nếu dùng tích hợp đối tác, cấu hình PARTNER_API_KEY riêng. Trong chế độ bảo mật, tích hợp chưa đặt khóa sẽ trả 503 thay vì nhận dữ liệu không xác thực.
7. Dùng HTTPS khi đi qua mạng không tin cậy; đặt CORS_ORIGINS thành các origin web được phép. CORS không thay thế xác thực. Reverse proxy phải cho phép header X-Admin-Key và X-Device-Key.

Các biến được đọc khi tiến trình khởi động. Dự án không tự nạp file .env; cần export biến hoặc dùng trình quản lý dịch vụ đang triển khai. Chưa đặt cả ADMIN_API_KEY lẫn DEVICE_API_KEY thì hệ thống giữ chế độ nội bộ cũ để tránh khóa các máy đang hoạt động. Chỉ đặt DEVICE_API_KEY mà thiếu ADMIN_API_KEY sẽ chặn quản trị với lỗi cấu hình 503.

## Giới hạn còn lại

DEVICE_API_KEY hiện là khóa chung của nhóm thiết bị tin cậy, chưa phải token riêng theo từng thiết bị. Người có khóa này có thể gọi API client cho mã máy khác; không cấp khóa cho khách hàng hoặc thiết bị không tin cậy. Cần cơ chế đăng ký/thu hồi token từng máy và phân quyền đối tượng nếu triển khai nhiều khách hàng.

Mật khẩu/2FA trong database và khóa thiết bị trong vùng dữ liệu riêng của Android chưa có mã hóa tầng ứng dụng. Không tự chuyển đổi dữ liệu đang hoạt động khi chưa có thiết kế quản lý khóa và phục hồi. Cần bảo vệ bản sao lưu và máy chủ.

Database vẫn là nơi đọc kịch bản chính; cơ chế lưu thêm file JSON chưa phải transaction phân tán. Scheduler vẫn có một instance mỗi worker backend; vận hành một worker cho tác vụ giám sát hiện tại. Chưa có kiểm chứng tải lớn, chạy dài hạn hoặc kiểm thử điện thoại thật cho bản nâng cấp này.

## Kiểm thử

```powershell
.venv/Scripts/python.exe -m unittest discover -s tests
node --test tests/web-contract.test.mjs tests/account-filters.test.mjs tests/api.test.mjs desktop/tests/server.test.cjs
npm run build
```

Trong thư mục app_auto_android/xem_video:

```powershell
./gradlew.bat :app:testDebugUnitTest :app:assembleDebug
```

Các test mới kiểm tra xác thực ở tầng HTTP, chặn traversal, cấu hình một phần, cập nhật các đơn cùng video, thống kê không đếm trùng, heartbeat, tái đăng ký thiết bị, truyền khóa trên web và vector chuẩn TOTP RFC 6238.
