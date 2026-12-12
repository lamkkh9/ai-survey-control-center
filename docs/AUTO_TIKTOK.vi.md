# Tải và nhập kịch bản auto_tiktok

Tải file **auto_tiktok.json** tại [bản phát hành Android 1.2](https://github.com/lamkkh9/Nocode_web_app/releases/tag/v1.2.0), hoặc lấy mã nguồn tại [examples/auto_tiktok.json](../examples/auto_tiktok.json).

Đây là bản xuất từ kịch bản hiện tại ngày 28/10/2026: 210 card, 253 dây nối. Bản chia sẻ đã xóa ID database, thời gian sửa, các JSON mẫu và giá trị runtime. Tài khoản, mật khẩu, secret 2FA và dữ liệu máy phải được cấu hình ở hệ thống của người sử dụng.

## Sử dụng

1. Tải file JSON về máy.
2. Mở phần Kịch bản trên web, dùng chức năng nhập JSON và chọn file vừa tải.
3. Lưu thành kịch bản trên backend của bạn rồi chọn/gán kịch bản cho thiết bị.
4. Nhập và gán tài khoản cho đúng máy trong Accounts; cấu hình backend và bật Accessibility trên Android.
5. Kiểm tra package TikTok, XPath, tọa độ và thời gian chờ theo phiên bản TikTok, ngôn ngữ và màn hình của máy. Biến APP_PACKAGE hiện là com.ss.android.ugc.trill.
6. Chạy thử trên một máy và theo dõi bằng Devices → Realtime trước khi áp dụng rộng hơn.

## Những điểm cần biết

Kịch bản hiện có HTTP request tới 2fa.live để lấy OTP bằng biến two_fa; khi chạy nhánh này, secret được gửi tới dịch vụ đó. Tính năng TOTP nội bộ trong app không tự thay thế các card HTTP của JSON nhập vào.

Kiểm tra cấu trúc đạt không đồng nghĩa đã nghiệm thu toàn bộ đăng nhập/xem video. Đã quan sát nhập OTP vào các ô riêng; chưa xác nhận tất cả tài khoản đăng nhập và chạy trọn luồng thành công. Cổng HET_DONG của card tách ký tự cần được kiểm tra theo ý định xử lý hết OTP; luồng hiện tại có thể chuyển bước quá sớm nếu không chờ xác nhận đăng nhập.

Bản phát hành là ảnh chụp kịch bản tại thời điểm xuất. Sửa kịch bản trong database sau này không tự cập nhật file trên GitHub.
