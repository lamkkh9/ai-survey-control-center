# Bản sửa auto_tiktok (ID 4)

Bản gốc được sao lưu trong `.local-backups/auto_tiktok-before-*.json`.
Graph riêng của người dùng không được đưa lên GitHub. Script sửa và
kiểm thử chỉ chứa cấu trúc/mã cùng dữ liệu giả.

Các thay đổi:

- GET video dùng `{{server_ip}}/api/v1/video/uncompleted`, có biến mã HTTP
  và phản hồi, có nhánh thất bại/không có video.
- Mỗi vòng video lấy ID/URL, mở deeplink theo APP_PACKAGE, dự phòng URL,
  chờ tải/chờ xem rồi Back và quay về FOR. Kết thúc hàm dùng RETURN.
- END sau 2FA chuyển RETURN; đăng nhập có/không 2FA đều phải xác nhận lại
  hồ sơ. LOGIN_RESULT không tự thành True khi thiếu thông báo lỗi.
- login_status bắt đầu Unknown; nhận diện trang đăng nhập trước; chỉ
  xác nhận True với dấu hiệu hồ sơ sở hữu (Menu hồ sơ).
- Account parse lấy username/password/twoFa/two_fa/status cho đúng acc_so.
  Thiếu giá trị trả rỗng; kiểm tra biến username/password thay vì chuỗi
  path. Chỉ thử login với trạng thái LIVE/trống, thông tin đủ.
- Secret 2FA tách khỏi TWO_FA_CODE là OTP trả về. Không dùng secret của
  tài khoản đầu tiên cho tài khoản tiếp theo.
- Chuyển tài khoản reset switch_status mỗi lần, bấm theo phần tử thay
  cho vùng tọa độ cố định. Các nhánh không tìm thấy có đường phục hồi.
- Username lấy từ UI được whitelist theo tài khoản server giao, hỗ trợ
  tiền tố @/#, loại nhãn không thuộc account; giữ giới hạn vòng bằng
  count. FILTER_LIST chỉ dùng đếm accounts; PARSE_JSON vẫn đọc mảng
  object accounts gốc, vì FILTER_LIST xuất danh sách chuỗi.
- FOR duyệt tài khoản có XONG để chuyển app; nhánh lỗi card/giao diện
  không tự kết thúc ở một card còn thiếu dây. Dừng cả tiến trình chỉ ở
  END chính hoặc lỗi nhánh phục hồi.
- sampleJson có thông tin account thật được xóa trong bản mới; bản gốc
  vẫn có trong sao lưu riêng, dữ liệu tài khoản server không bị xóa.

Biến thời gian chỉnh trên web (mili giây): OPEN_LINK_DELAY_MS=2000,
VIDEO_LOAD_DELAY_MS=5000, WATCH_TIME_MIN_MS=15000,
WATCH_TIME_MAX_MS=30000. Video chờ ngẫu nhiên giữa min/max. Những biến
này độc lập với trang Setting; không tự tính một lượt view trên server.
Tool check view báo số thực tế riêng.

Kiểm tra thực hiện: JSON Schema, backend execution preflight, web editor
config/graph và Android ScriptRunner với UI/HTTP/tài khoản giả. Bao gồm
đăng nhập có/không 2FA, unknown, accounts rỗng, video rỗng, API lỗi,
deeplink lỗi→URL, whitelist và trở về caller. Không gửi secret thật ra
2fa.live trong kiểm thử. Chưa xác minh toàn bộ locator, chuyển tài khoản,
clear cache và video trên TikTok thật của mỗi phiên bản/OEM.

Script `scripts/repair_auto_tiktok.py` chuẩn bị graph cùng bản sao; chỉ
`--save` mới ghi đúng bản chuẩn bị qua token expectedUpdatedAt. Nếu
server có sửa mới thì từ chối ghi đè. Script không chạy lại trên graph
đã sửa để tránh ghi đè thay đổi sau đó.

Sau khi lưu: mở lại auto_tiktok từ kho Server trên web, dừng lượt cũ trên
app rồi tải cấu hình/chạy lại. Snapshot của lượt chạy đã được tạo trước
khi sửa vẫn là bản cũ.
