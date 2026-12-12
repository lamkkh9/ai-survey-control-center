# Đặc tả giao diện

## Điều hướng và bố cục

App Shell giữ sidebar, header, màu slate/cyan và các mẫu bảng của dự án nền. Sidebar có ba nhóm, dùng route hash để mở thẳng hoặc quay lại bằng lịch sử trình duyệt. Desktop có thể thu gọn sidebar. Mobile mở menu dạng drawer, đóng bằng Escape và trả focus về nút mở. Chế độ sáng/tối áp dụng cho khung ứng dụng.

| Nhóm | Trang | Nội dung và thao tác |
|---|---|---|
| Workspace | Tổng quan | 11 chỉ số, biểu đồ phiên 7 ngày, tỷ lệ hoàn thành, 5 phiên gần đây. |
| Workspace | Thiết bị | Thẻ thiết bị, tìm và lọc, thêm/sửa/xóa demo, xem chi tiết, mở Live Inspector, Start/Pause/Resume/Stop. |
| Workspace | Hồ sơ | Tìm và lọc, thêm/sửa/xem chi tiết, ghi lịch sử cập nhật, nhập và xuất JSON demo. |
| Workspace | Nền tảng khảo sát | Danh mục nền tảng demo, môi trường và số khảo sát có liên kết. |
| Workspace | Danh sách khảo sát | Bảng chín cột, tìm kiếm, lọc, sắp xếp và xem phiên liên quan. |
| Workspace | Phiên khảo sát | Tìm và lọc theo trạng thái, xem tiến độ, mở Live Inspector và điều khiển phiên mô phỏng. |
| Workspace | Live Inspector | Chọn thiết bị, Android mô phỏng 12 câu, zoom/Fit Screen, khung UI/OCR, chẩn đoán và nhật ký. Ba cột trên desktop, xếp dọc trên mobile. |
| Automation | Kịch bản | Canvas 13 loại node, tối đa 2.000 node. Hỗ trợ toàn màn hình, ẩn bảng thuộc tính, zoom/vừa khung, kéo canvas, tìm theo tên hoặc ID, chỉnh sửa, nối, nhập/xuất JSON và Dry Run có User Review. |
| Automation | Hàng đợi | Mã tác vụ riêng gắn với phiên, tìm và lọc, cập nhật tiến độ và điều khiển phiên demo. |
| Automation | AI Engine | Cấu hình bốn provider demo, thử trực tiếp hoặc theo ưu tiên, số lượt, token, thời gian và timeout/retry mô phỏng. |
| Automation | Memory Engine | Profile, Session, Semantic và Knowledge Memory. Tìm, lọc, xem nguồn, đánh dấu đã kiểm tra. |
| System | Thống kê | Lọc thời gian, nền tảng và trạng thái. Cho xem số liệu phiên, phân bố và bảng theo khảo sát. |
| System | Nhật ký | Tìm và lọc mức/nguồn, xem chi tiết và mã liên kết phiên/tác vụ. |
| System | Cài đặt | Giao diện khung, khảo sát mặc định khi Start Test và bộ lọc Nhật ký mặc định. |

## Vòng đời dữ liệu mô phỏng

Start Test tạo một phiên, một tác vụ liên kết và một sự kiện nhật ký trong cùng lượt cập nhật. Pause/Resume/Stop chuyển trạng thái phiên dùng chung. Câu trả lời hợp lệ từ Live Inspector cập nhật tiến độ, Session Memory và số liệu theo phiên. AI Engine dùng cấu hình đã lưu để mô phỏng định tuyến. Dry Run chạy trên dữ liệu mẫu và ghi nhật ký riêng, không thay đổi phiên đang chạy.

Mock Store sống trong bộ nhớ của tab hoặc cửa sổ. Tải lại ứng dụng đưa dữ liệu về mẫu ban đầu. Tệp JSON xuất ra có thể dùng lại cho hồ sơ hoặc kịch bản. Hàng đợi và Phiên khảo sát có vùng cuộn bảng riêng trên màn hình hẹp.

## Làm việc với kịch bản lớn

Chọn **Toàn màn hình** để mở rộng vùng vẽ, **Thuộc tính** để ẩn/hiện bảng bên và **Vừa khung** để xem toàn bộ sơ đồ. Khi zoom dưới 30%, canvas hiển thị bản đồ rút gọn. Tìm theo tên hoặc ID, chọn kết quả và dùng nút định vị để mở node ở 100%. Ở mức chỉnh sửa, canvas chỉ vẽ các thẻ trong và sát vùng nhìn. Giới hạn JSON là 2.000 node, 2.000 đường nối và 8 MB. Dry Run tiếp tục kiểm tra luồng một đường từ Start đến Stop.

## Bố cục Canvas 1.1.1

Thanh công cụ kịch bản ở trên, thư viện node ở trái, canvas ở giữa, thuộc tính ở phải và nhật ký Dry Run ở đáy. Có thể kéo thẻ từ thư viện vào canvas, kéo dây từ cổng xanh đến thẻ đích hoặc chọn đích bằng bảng thuộc tính. Trên mobile, thư viện và thuộc tính mở lần lượt đè lên mép vùng vẽ và có nút đóng riêng.
