# AI Survey Control Center trên Windows

## Chạy bản đã đóng gói

- **Setup x64** · Chạy `AI-Survey-Control-Center-1.1.1-x64-Setup.exe`, chọn thư mục cài và mở **AI Survey Control Center** từ Start Menu.
- **Portable x64** · Chạy trực tiếp `AI-Survey-Control-Center-1.1.1-x64-Portable.exe`.
- Cả hai gói đều chưa ký Authenticode. Có thể đối chiếu tệp với `SHA256SUMS.txt` bằng `Get-FileHash -Algorithm SHA256`.
- Ứng dụng mở trực tiếp trang Tổng quan. JavaScript, CSS và dữ liệu mô phỏng nằm trong gói. Các thay đổi Mock Store đặt lại khi tải lại hoặc đóng ứng dụng.

## Build lại từ mã nguồn

Trong PowerShell, mở thư mục bản sao. Cần Node.js và npm tương thích với các phiên bản trong lockfile. Cần mạng khi cài dependency hoặc tải các công cụ đóng gói chưa có trong cache.

```powershell
Set-Location 'C:\Users\admin\Downloads\ai-survey-control-center'
npm ci
npm --prefix desktop ci
npm --prefix desktop run dist
```

`desktop/release` chứa Setup và Portable. Electron chỉ nạp bản build frontend cục bộ. Dùng `npm test` để chạy lại bộ kiểm thử Node.

## Môi trường đã kiểm chứng

Setup, bản đã cài và Portable chạy được trên Windows 10 Pro x64, build 19045. Máy kiểm thử không có Windows 11, nên kết quả chưa xác nhận chạy thực tế trên Windows 11.
