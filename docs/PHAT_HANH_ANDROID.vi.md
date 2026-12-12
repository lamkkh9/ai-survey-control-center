# Phát hành Android

Bản release 1.1 (versionCode 2) dùng server mặc định `http://192.168.100.6/`, cổng HTTP 80. Địa chỉ mặc định cũ `http://116.98.71.174/` được đổi sang địa chỉ mới khi app đọc cấu hình; địa chỉ tùy chỉnh khác được giữ nguyên.

Mở dự án `app_auto_android/xem_video` trong Android Studio. Cấu hình ký đọc từ file cục bộ `keystore.properties`; mẫu nằm tại `keystore.properties.example`. Khóa và mật khẩu không nằm trong Git. Giữ bản sao khóa release, alias và mật khẩu ở nơi riêng để ký những bản nâng cấp sau này bằng cùng chứng chỉ.

Build từ thư mục dự án Android:

```powershell
./gradlew.bat :app:assembleRelease
```

APK được tạo tại `app_auto_android/xem_video/app/build/outputs/apk/release/app-release.apk`. Chỉ gửi APK đã có cấu hình ký và xác minh bằng `apksigner verify --verbose --print-certs`. Không gửi keystore hoặc mật khẩu cho khách.

Khóa phát hành mới khác khóa ký bản debug/bản cũ. Nếu máy đã cài cùng package bằng khóa khác, Android yêu cầu gỡ bản cũ trước; việc gỡ app làm mất dữ liệu cục bộ. Dữ liệu tài khoản/kịch bản lưu trên server vẫn được giữ. Các bản cập nhật sau phải tiếp tục dùng đúng khóa phát hành này.

Web: chạy `run_all.bat` trên server để lắng nghe `0.0.0.0:80`. Tool check view mặc định gọi `http://192.168.100.6/api/v1`; có thể ghi đè bằng `BACKEND_BASE_URL`. Nếu server public là máy khác, cần cập nhật mã nguồn và chạy lại trên máy đó; cập nhật GitHub không tự triển khai server.
