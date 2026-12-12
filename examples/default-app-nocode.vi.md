# Mẫu app mặc định — No-code cơ bản

Kịch bản mới trên server: ID 5. Nguồn tham khảo là `runDefaultScript`,
`checkAndHandleTikTokLogin`, `performTikTokLogin` và
`executeWatchScriptForAccount` trong `AutoClickService.kt`.

Đây là bản mẫu cơ bản bằng card, không gọi ngầm các hàm kịch bản mặc định.
Không thay thế `auto_tiktok` và không tự gán kịch bản mới cho thiết bị.

Luồng: đếm app đã chọn → duyệt app → mở app → dọn popup cơ bản →
nhận diện đăng nhập/đăng ký/hồ sơ → nếu chưa đăng nhập thì chọn tài khoản
LIVE hoặc trạng thái trống, đủ username/password → nhập liệu → xác nhận
đăng nhập bằng dấu hiệu `Sửa hồ sơ` → GET video chưa hoàn thành → mở
deeplink, dự phòng URL → chờ → Back → chuyển video/app → kết thúc.

Các biến chỉnh trên web:

- `MAX_VIDEOS_PER_APP`: 2.
- `OPEN_LINK_DELAY_MS`: 2000.
- `VIDEO_LOAD_DELAY_MS`: 5000.
- `WATCH_TIME_MS`: 15000.

Danh sách app, tài khoản và địa chỉ server lấy từ biến mặc định của app.
Không đưa tài khoản thật vào JSON mẫu. Locator dùng giao diện TikTok tiếng
Việt; cần đối chiếu trên phiên bản TikTok của thiết bị. Các nhánh ERROR
đi tới log lỗi rồi END; API video thất bại chuyển app kế tiếp.

Chưa chuyển đổi: nhận diện toàn bộ popup, chọn/luân phiên tài khoản đang
đăng nhập, đối chiếu username đang đăng nhập với danh sách server, chống
dùng trùng tài khoản giữa các app, thêm tài khoản, nghỉ theo cài đặt thiết
bị, thử lại/xóa dữ liệu, báo trạng thái tài khoản, và nhập 2FA/captcha.
Nếu không xác nhận đăng nhập, mẫu dừng để kiểm tra thủ công; không coi
việc thiếu thông báo lỗi là đăng nhập thành công. App đã đăng nhập chạy
video bằng phiên hiện tại, chưa bảo đảm đó là tài khoản server được giao.

Đã kiểm tra cấu trúc thực thi trên backend và mở/lưu/cấu hình/biến trên
editor web. Chưa chạy luồng đăng nhập và video thật trên điện thoại.

JSON mẫu: `default-app-nocode.json`.
Tạo lại JSON bằng `python scripts/build_default_nocode.py` từ thư mục gốc.
Lệnh này chỉ tạo file mẫu, không cập nhật bản ID 5 người dùng đang chỉnh.
