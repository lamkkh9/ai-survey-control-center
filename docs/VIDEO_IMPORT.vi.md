# Nhập video, lọc trùng và proxy check view

Mở Videos → Import Video Mới, nhập mỗi dòng `Link TikTok|View cần thêm`. Tối đa 500 dòng/lần. Proxy dùng danh sách chung trong Settings; không phải nhập lại ở Videos.

## Nhập proxy trong Settings

Mở Settings → Proxy HTTP cho check view. Mỗi dòng một trong hai dạng:

```text
1.2.3.4:8080:user:pass
5.6.7.8:3128
```

Bấm Lưu danh sách proxy để thay thế toàn bộ danh sách. Dòng trống và dòng giống nhau được bỏ qua; tối đa 200 proxy/64 KB. IP/host và port phải hợp lệ, port từ 1 đến 65535. User/pass nhập nguyên văn; hệ thống tự mã hóa ký tự đặc biệt khi tạo URL HTTP, mật khẩu có dấu hai chấm vẫn được giữ. Dạng hai trường không dùng xác thực. Không nhập tiền tố http:// ở ô nhiều dòng này.

Web chỉ hiển thị số lượng, host:port và cờ có user/pass của proxy đã lưu. Ô nhập được xóa sau khi lưu, không trả lại tài khoản/mật khẩu qua API. Muốn thay đổi hãy dán danh sách mới. Muốn bỏ toàn bộ dùng nút Xóa danh sách proxy và xác nhận; bấm Lưu Cấu Hình thông số chạy không thay danh sách proxy.

Proxy lưu riêng trên server tại `.runtime/check-view-proxies.json`, không đưa vào Git hoặc cấu hình gửi Android. File chứa thông tin xác thực nên phải giữ riêng và chỉ cấp quyền đọc cho tài khoản chạy server; POSIX tạo file với quyền 0600, Windows theo quyền thư mục hiện có. Không lưu trong localStorage/sessionStorage của web. Cần giữ volume .runtime nếu triển khai container và muốn cấu hình tồn tại sau tạo lại container.


## Lọc trùng

Import nhận diện theo mã video thực, không chỉ chuỗi URL: link đầy đủ có query và link rút gọn trỏ cùng ID chỉ thêm một lần. Video đã có trong hệ thống được bỏ qua, không cộng target hoặc ghi đè baseline. Nếu nhiều dòng trùng nhau, dòng đầu tiên được dùng. Phản hồi có số video thêm và số dòng trùng bị bỏ qua.

Bật Chỉ video trùng ở danh sách để xem các bản ghi cũ cùng video_id. Chức năng này chỉ lọc hiển thị, không tự xóa các đơn/lịch sử cũ. Có thể dùng nút xóa từng bản ghi sau khi kiểm tra. API đối tác cũng bỏ mã video đã có hoặc lặp trong cùng request; baseline/target từ đối tác giữ quy ước cũ.

## Check view và tiến độ

Mỗi link mới phải lấy được số view hợp lệ trước khi lưu. `initial_views` là view lúc kiểm tra, `requested_views` là số cần thêm, `target_views = initial_views + requested_views`. Lỗi mạng, proxy, dữ liệu rỗng hay bị giới hạn không được biến thành view 0. Số 0 thật từ provider vẫn hợp lệ.

Web tạo job chạy nền, hiển thị số dòng đã kiểm tra/tổng và số trùng. Có thể tải lại trang trong cùng tab để tiếp tục theo dõi; chỉ ID job được lưu trong sessionStorage. Không gửi lại POST khi tải lại. Job ở RAM: backend khởi động lại thì mất tiến độ; kiểm tra danh sách video trước khi nhập lại. Tối đa 8 job chờ/đang chạy, một worker xử lý; giữ tối đa 100 kết quả, hết hạn sau một giờ khi nhận job mới.

Vẫn giữ API batch-import đồng bộ cho client cũ. Cả hai đường nhập đều kiểm tra đủ lô trước khi ghi; nếu có dòng mới không lấy được view thì chưa lưu video nào của lô. Dùng job cho danh sách dài để tránh timeout HTTP.

## Giới hạn và proxy

Các lần gọi TikWM của backend và tool_check_view.py dùng chung khóa SQLite `.runtime/tikwm-rate.sqlite3` trên cùng máy chủ: một request đang thực hiện, cách nhau tối thiểu 1,05 giây tính từ lúc bắt đầu. Không xoay proxy để tăng tổng tốc độ. Khi HTTP 429 hoặc thông báo quá nhanh, tối đa 3 lần thử, chờ 2/4 giây hoặc Retry-After lớn hơn (tối đa 60 giây). Nếu hết lượt thử thì báo lỗi và giữ dữ liệu cũ.

Backend chọn lần lượt proxy trong Settings cho từng lần check view; không tự chuyển sang kết nối trực tiếp khi proxy lỗi. Cấu hình mới có hiệu lực ở lần check tiếp theo, không cần khởi động lại. Khi danh sách trống, dùng TIKWM_PROXY_URL hoặc cấu hình proxy môi trường tiêu chuẩn nếu có; nếu đều trống thì gọi trực tiếp. API batch-import cũ vẫn nhận proxy_url tùy chọn để tương thích, ưu tiên tham số này trước danh sách Settings.

Tool check view phiên bản mới gọi `/api/v1/tool/check-video-view` trên backend. Vì vậy tool chạy ở máy khác vẫn sử dụng danh sách và bộ điều tiết của server, không tải mật khẩu proxy về máy tool. Cần cập nhật cả script tool_check_view.py; nếu backend cũ trả 404, tool ghi log rồi dùng đường tra cứu cục bộ tương thích cũ (chỉ đọc danh sách khi cùng filesystem hoặc proxy môi trường của máy tool). Lỗi 401/502 không chuyển sang gọi trực tiếp, không gán view 0 hoặc đánh dấu BANNED.

Hiện hỗ trợ danh sách HTTP theo hai định dạng trên; SOCKS5 chưa được hỗ trợ.

Nhiều backend độc lập không chia sẻ file giới hạn; nếu triển khai nhiều backend cần bộ điều tiết tập trung. Các tool mới cùng gọi một backend thì dùng chung giới hạn tại backend đó. Các ứng dụng ngoài dự án hoặc công cụ phiên bản cũ không dùng chung khóa này.

Kiểm thử dùng phản hồi provider/proxy giả lập, gồm 429/backoff, link rút gọn, link trùng, view 0, lỗi không lưu dở và Chrome tải lại job. Chưa kiểm tra proxy thật vì chưa có cấu hình proxy của người dùng.
