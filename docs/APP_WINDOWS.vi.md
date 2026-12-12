# No-code Control cho Windows

App Windows kết nối với server đang public của bạn. App mở chính giao diện web trên server, nên quản lý thiết bị, tài khoản, video, cài đặt, AI và kéo thả kịch bản giống web; dữ liệu được lưu trên server và dùng chung với trình duyệt. Không chạy backend hay check view trên máy khách. Điện thoại tiếp tục kết nối trực tiếp với server đã cấu hình trên Android.

## Sử dụng

1. Cài `No-code-Control-...-nsis.exe`, hoặc mở bản `...-portable.exe` không cần cài.
2. Nhập địa chỉ web quản lý, ví dụ `https://ten-mien-cua-ban` hoặc `http://IP-SERVER:9999`. Không nhập `/api/v1`.
3. Chọn **Kết nối server**. App kiểm tra API và trang web trước khi mở giao diện.

Địa chỉ được lưu trong thư mục dữ liệu ứng dụng dưới `%APPDATA%` (`No-code Control` ở bản đóng gói), file `connection.json`. Lần mở sau được điền lại. Dùng menu **Kết nối → Đổi server…** để đổi địa chỉ; cửa sổ đang dùng được giữ nguyên cho tới khi kết nối server mới thành công. **Mở web trong trình duyệt** mở cùng server ngoài trình duyệt.

Menu **Hiển thị** có tải lại, phóng to, thu nhỏ và toàn màn hình. Phiên đăng nhập của app được lưu riêng với trình duyệt. Đóng app Windows không tắt server hay các điện thoại đang chạy kịch bản.

Server phải phục vụ cả giao diện web và API cùng địa chỉ; các đường `/openapi.json`, `/api/v1/device/list`, `/api/v1/scenario/list` cần tồn tại. Nếu có reverse proxy, chuyển tiếp cả web, API và kết nối streaming của AI. Kết nối HTTP/HTTPS thông thường được hỗ trợ; không bỏ qua chứng chỉ HTTPS lỗi. Nếu server đặt lớp xác thực ở reverse proxy chặn OpenAPI, cần cho phép phép kiểm tra này hoặc điều chỉnh cơ chế kết nối tương ứng.

## Chạy và đóng gói từ mã nguồn

Máy phát triển cần Node.js và npm. Từ thư mục dự án:

```powershell
cd desktop
npm ci
npm test
npm run test:desktop
npm start
npm run dist
```

Các file Windows x64 được tạo trong `desktop/release/`. Máy khách chạy bản đóng gói không cần Python, Node.js, Android SDK hoặc mã nguồn. Lần build cần Internet để tải Electron và công cụ đóng gói. Bộ cài hiện chưa ký bằng chứng thư phát hành Windows; SmartScreen có thể hiện cảnh báo nhà phát hành chưa xác định.

Gói phát hành chỉ chứa các file ứng dụng trong `desktop`, không chứa database, tài khoản, kịch bản riêng tư, Android APK hoặc backend. Trang kết nối cục bộ có cầu nối tối thiểu để lưu địa chỉ; cửa sổ web từ xa không có Node.js hay cầu nối điều khiển hệ điều hành. Thiết lập theo [hướng dẫn bảo mật Electron](https://www.electronjs.org/docs/latest/tutorial/security/); bộ cài dùng [NSIS và portable của electron-builder](https://www.electron.build/docs/nsis/).
