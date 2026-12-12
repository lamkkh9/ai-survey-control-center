# Chạy trên máy khách Windows

Giải nén toàn bộ dự án vào thư mục có quyền ghi, rồi mở **run_all.bat**. Giữ nguyên thư mục `scripts` đi kèm; không chỉ gửi riêng file BAT.

Lần đầu cần Internet. Bộ khởi động tự kiểm tra Python và Node.js, tải phần còn thiếu từ python.org/nodejs.org, tạo `.venv`, cài thư viện Python, cài thư viện web theo `package-lock.json`, build web rồi chạy server và tool check view. Python được kiểm tra chữ ký số, gói Node.js được kiểm tra SHA-256. Runtime tải thêm nằm trong `.runtime`; không cần tự thêm PATH hoặc cài npm toàn máy.

Hỗ trợ Windows x64 có Windows PowerShell 5.1. Python hiện có từ 3.11 đến 3.14 được sử dụng lại; nếu thiếu sẽ cài Python 3.13 cho người dùng hiện tại. Node.js cần tối thiểu 22.12; nếu thiếu sẽ tải Node.js 24 LTS. Máy bị tổ chức chặn cài phần mềm hoặc tải Internet cần quản trị viên xử lý chính sách đó.

Mở web tại http://localhost. Địa chỉ LAN được in trong cửa sổ để nhập vào app Android; điện thoại và máy tính cần cùng mạng. Nếu Windows hỏi quyền mạng, cho phép mạng riêng để điện thoại truy cập được. Script không tự tắt firewall.

Server chỉ chạy sau khi build thành công và được kiểm tra bằng OpenAPI. Nếu cổng 80 có ứng dụng khác, script báo lỗi thay vì tự đóng ứng dụng đó. Nếu server của hệ thống đã sẵn sàng, script sử dụng lại. Không tự tạo thêm checker của cùng dự án khi đã nhận diện được tiến trình đang chạy.

Giữ cửa sổ mở; Ctrl+C để dừng các tiến trình do cửa sổ đó tạo. Các dịch vụ được sử dụng lại không bị script dừng. Khi cửa sổ bị buộc đóng, có thể còn tiến trình nền; lần mở tiếp theo sẽ kiểm tra và dùng lại dịch vụ nếu phù hợp.

Nhật ký: `backend.log`, `backend-error.log`, `check-view.log`, `check-view-error.log`. Khi lỗi cài đặt, thông báo hiện ngay trong cửa sổ và BAT giữ cửa sổ để đọc lỗi. Đóng ứng dụng đang dùng `.venv` nếu cần thay môi trường Python bị hỏng. Môi trường cũ được đổi tên thành `.venv-backup-...`, không xóa.

Lệnh phụ:

- `run_all.bat -CheckOnly`: kiểm tra runtime/thư viện và trạng thái server, không cài hay chạy dịch vụ.
- `run_all.bat -PrepareOnly`: cài phụ thuộc và build web, chưa chạy server/checker.

Không mang `.venv`, `node_modules`, `.runtime` từ máy khác sang; để bộ khởi động chuẩn bị trên từng máy. Sao lưu riêng dữ liệu cần chuyển. Script không xóa tài khoản, kịch bản hay cơ sở dữ liệu. Không cài Android SDK/ADB/Android Studio vì đây là bộ chạy web và check view, không phải bộ build ứng dụng Android. Playwright có trong requirements, nhưng luồng server/check view hiện tại không dùng trình duyệt Playwright nên không tải Chromium.

Việc khởi động thành công không bảo đảm TikTok hoặc dịch vụ lấy view bên ngoài luôn phản hồi, cũng không sửa lỗi logic trong kịch bản người dùng.

Server mặc định cho Android và tool check view: `http://192.168.100.6` (cổng 80). Chạy `run_all.bat` trên máy server để backend lắng nghe `0.0.0.0:80`. Router/firewall cần cho phép kết nối cổng 80; script không cấu hình router từ xa. Biến `BACKEND_BASE_URL` có thể dùng để ghi đè endpoint của tool.
