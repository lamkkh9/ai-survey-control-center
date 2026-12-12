# Báo cáo kiểm thử Phase 12

Kiểm tra bản sao `C:\Users\admin\Downloads\ai-survey-control-center` ngày 12/12/2026. Chạy production build Vite trên loopback Windows và kiểm tra bằng Chromium headless. Mobile được mô phỏng, gồm thao tác chạm và bàn phím.

| Hạng mục | Kiểm tra | Kết quả |
|---|---|---|
| Build và bộ test hiện có | Vite production. Node web contract, API, bộ lọc, remote input và desktop server. | Build đạt. 30 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture TikTok riêng. |
| Điều hướng và bố cục | Toàn bộ 14 màn hình ở 1440 × 960 và 390 × 844. Kiểm tra thêm 5 màn hình ở 320 × 640. | Đạt. Cột rộng và canvas cuộn trong vùng riêng. |
| Menu mobile | Đóng bằng Escape, Tab từ mục cuối, trả focus, đổi breakpoint desktop rồi quay lại mobile. | Đạt sau sửa. |
| Thiết bị và phiên | Thêm, sửa, lọc, xóa, mở Live Inspector; Start/Pause/Resume/Stop từ các màn hình khác nhau và 12 câu đến Hoàn thành. | Đạt. Hàng đợi, Dashboard, Nhật ký, Thống kê và bộ nhớ cập nhật theo cùng phiên. |
| Hồ sơ và khảo sát | Tìm kiếm/lọc, thêm/sửa, JSON hợp lệ và lô nhập lỗi, sắp xếp khảo sát và xem phiên liên kết. | Đạt. Hộp thoại và thao tác chính được kiểm tra ở chiều rộng mobile. |
| Kịch bản | Kéo và nối node, sửa thuộc tính, nhập/xuất, Validate, Dry Run, User Review và dừng. | Đạt. Có chạy lại Validate và dừng Dry Run trên mobile. |
| AI Engine và Memory Engine | Cấu hình, định tuyến, retry/timeout, bốn loại bộ nhớ, đánh dấu kiểm tra và nhận câu trả lời mới từ Live Inspector. | Đạt. |
| Nhật ký, Thống kê, Cài đặt | Lọc và xem chi tiết sự kiện, tổng hợp số liệu sau Start Test, áp dụng giao diện và giá trị mặc định. | Đạt. |
| Mock Store | Kiểm tra cập nhật cùng lúc của phiên, tác vụ, nhật ký và số liệu AI; từ chối thao tác trùng hoặc nhắm vào phiên cũ. | Đạt. |

## Lỗi đã sửa

Khi menu mobile mở, Tab ở liên kết cuối có thể đưa focus vào nút phía sau lớp phủ. App Shell giữ vòng focus trong menu, khóa vùng chính khi menu mở, trả focus về nút mở khi đóng và đóng menu khi chuyển sang breakpoint desktop. Đã tái kiểm tra bằng phím thật qua Chromium.

## Phạm vi

- 10 lượt kiểm thử trình duyệt đã qua, gồm bao phủ màn hình, thao tác mobile và 8 bộ hồi quy theo chức năng. Không thấy ngoại lệ JavaScript hay yêu cầu API trong các lượt này.
- Dự án gốc có cùng Git status trước và sau phase. Chưa kiểm tra trên thiết bị mobile vật lý hay gói cài Windows. Giao diện vẫn tải Tailwind từ CDN.
- Ảnh tham chiếu được lưu cùng báo cáo trong bản sao dự án.

## Phase 13 · Đóng gói Windows x64

| Kiểm tra | Kết quả |
|---|---|
| Build và đóng gói | Vite và electron-builder tạo thành công gói NSIS Setup và Portable x64. JavaScript và Tailwind CSS đều được đóng gói cục bộ. |
| Cài và gỡ | Setup chạy cài im lặng vào thư mục kiểm thử riêng. Đã chạy bản cài, sau đó gỡ và xác minh không còn file thực thi hoặc mục đăng ký gỡ cài trong tài khoản kiểm thử. |
| Smoke test Electron | Bản chưa cài, bản đã cài, và bản Portable đều mở đúng Dashboard và hiển thị 14 mục. Kiểm tra Start Test → Hàng đợi → Live Inspector → chuyển câu → Nhật ký. Không thấy yêu cầu HTTP(S) hoặc WebSocket từ renderer. |
| Hồi quy frontend | Bộ Node có 30 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture riêng. Chromium kiểm tra lại đủ 14 route ở desktop/mobile sau khi chuyển Tailwind sang bản đóng gói. |
| Môi trường và ký số | Windows 10 Pro x64 10.0.19045. Chưa chạy trực tiếp trên Windows 11. Cả hai tệp .exe kiểm tra là chưa ký Authenticode. |

Mã nguồn gốc có cùng Git status trước và sau phase. Hai tệp bàn giao đã được đối chiếu SHA-256 với kết quả build. Xem hướng dẫn chạy và build lại trong `WINDOWS_11.md`.


## Hồi quy Canvas 1.1.0

Chromium đã thử nhập và Validate kịch bản 1.000/2.000 node, từ chối 2.001 node, bật toàn màn hình, vừa khung, tìm, kéo node gần cuối, kéo vùng nhìn và mở canvas ở chiều rộng 390 px. Kịch bản mẫu 13 node vẫn kéo/nối, nhập/xuất và Dry Run bình thường. Bộ Node có 32 đạt, 0 lỗi, 1 bỏ qua vì thiếu fixture riêng.

Gói Setup 1.1.0 đã được cài, chạy và gỡ trên Windows 10 Pro x64. Cả bản đã cài và Portable 1.1.0 đều nhập và Validate 2.000 node, đồng thời vượt qua luồng phiên mô phỏng. Chưa chạy trên Windows 11.

## Canvas 1.1.1

Đã kiểm tra lại bố cục thư viện/vùng vẽ/thuộc tính/nhật ký, thả node từ thư viện, kéo dây nối, Dry Run và các bảng mở lần lượt trên mobile. Kịch bản 2.000 node tiếp tục nhập và Validate thành công. Setup đã cài, chạy và gỡ trên Windows 10 Pro x64. Portable đã chạy và nhập kịch bản 2.000 node ở cùng môi trường. Bộ Node có 32 đạt, 0 lỗi, 1 bỏ qua.
