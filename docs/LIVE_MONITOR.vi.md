# Theo dõi màn hình và log Android realtime

Mở **Theo_doi_realtime.bat** tại thư mục gốc dự án. Cần điện thoại kết nối USB, chấp nhận USB debugging, ADB trong PATH và môi trường .venv của dự án. Lần đầu công cụ cài thêm imageio-ffmpeg từ requirements-monitor.txt nếu thiếu.

Trang theo dõi mở trên máy tính, gồm video màn hình liên tục và log app cập nhật khoảng 0,7 giây/lần. Không dùng uiautomator dump/UiAutomation, không bấm hoặc khởi chạy kịch bản. Bắt đầu/dừng kịch bản bằng app điện thoại như bình thường. Bản APK debug mới phát log tag ScenarioMonitor; APK cũ chỉ có video, chưa có luồng log này.

## Dùng để kiểm thử

1. Mở bộ theo dõi trước khi mở/chạy app.
2. Kiểm tra dòng Accessibility đã kết nối. Sau cài đè APK, nếu quyền vẫn bật nhưng dịch vụ chưa nối, tắt/bật lại riêng dịch vụ Máy đào tiền trong Cài đặt Hỗ trợ của Android.
3. Bấm Bắt đầu trên app. Video và log ghi lại các bước, kể cả khi chuyển sang TikTok.
4. Có thể tắt Tự cuộn để đọc log hoặc lọc theo node ID, loại card, ERROR. Việc này không dừng kịch bản.
5. Dừng theo dõi chỉ tắt bộ quan sát trên máy tính; không dừng app Android. Bộ quan sát tự dừng sau 30 phút mặc định. Nếu cần dừng automation, dùng Kết thúc trên app hoặc nút đóng overlay.

## Dành cho AI và chẩn đoán

File .runtime/live-monitor/current.json chứa URL có token, số cổng, serial và thư mục phiên đang theo dõi. Không cần mở/đọc cây Accessibility để lấy trạng thái.

Lệnh nhanh dành cho AI: `.venv/Scripts/python.exe scripts/monitor_snapshot.py --after 0 --limit 30`. Kết quả JSON gồm status, events, next_cursor và latest_frame. Các lần đọc sau dùng next_cursor làm --after để chỉ lấy log mới; xem ảnh ở latest_frame khi cần. Lệnh này chỉ đọc bộ theo dõi trên máy tính, không bấm hoặc chụp ảnh trên điện thoại.

- GET /api/status?token=...: số khung hình, trạng thái video/log, trạng thái chạy và sự kiện app gần nhất.
- GET /api/logs?token=...&after=N: chỉ các log mới có cursor lớn hơn N; cursor của bộ theo dõi không bị trùng khi app khởi động lại.
- GET /frame.jpg?token=...: ảnh mới nhất giải mã từ luồng video, không gọi screencap trên điện thoại.
- GET /stream?token=...: luồng MJPEG cho trình duyệt.
- Trong thư mục phiên: latest.jpg cập nhật tối đa mỗi giây; events.jsonl lưu log liên tục; screen-0001.h264... lưu video; video-errors.log/logcat-errors.log lưu lỗi đường truyền.

AI có thể đọc log mới liên tục, chỉ xem khung hình khi có chuyển bước/lỗi, rồi đối chiếu bản ghi video để xem lại thao tác nhanh. Đây là công cụ cung cấp dữ liệu realtime; không bảo đảm AI nhìn được từng khung hình hoặc tự chạy vô hạn khi chat đã kết thúc.

## Cơ chế và giới hạn

Video lấy qua adb exec-out screenrecord ở 540×960, khoảng 1 Mbps, giải mã bằng FFmpeg. screenrecord trên Android có giới hạn mỗi lần ghi; công cụ tự nối lại khoảng 175 giây/lần. Lúc nối lại có thể có khoảng trống hình ngắn; log vẫn được thu riêng. Khi cần nghiên cứu chính xác từng khung hình qua thời điểm nối lại, dùng thêm scrcpy/ghi hình độc lập. Không khẳng định không mất khung hình.

UiAutomation có thể tạm ngắt các Accessibility Service khác nếu phiên điều khiển không dùng FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES. Trong lần kiểm thử đã quan sát log onUnbind trùng với thao tác uiautomator dump. Chỉ nên dùng một công cụ điều khiển giao diện tại một thời điểm, không chạy uiautodev/uiautomator dump trong khi kiểm thử automation.

Log ứng dụng chỉ được phát ở APK debuggable. Những giá trị bí mật có tên nhận diện được trong context được che trước khi phát; log dài trên kênh theo dõi bị rút gọn, log trong app vẫn giữ bản đã che đầy đủ. Video có thể hiển thị thông tin đăng nhập/OTP trên màn hình thật. Dữ liệu phiên nằm trong .runtime, bị loại khỏi Git. Trang chỉ bind 127.0.0.1 và yêu cầu token phiên, không mở ra LAN.

Tùy chọn: Theo_doi_realtime.bat --serial SERIAL --port 8765 --duration 1800 --no-record. --no-record bỏ lưu video, vẫn truyền video và lưu log. Nhiều điện thoại phải chọn --serial rõ ràng.

## Theo dõi ngay trong Devices

Bấm thẻ thiết bị hoặc nút Realtime trong Devices để mở màn hình, trạng thái Accessibility và log riêng của máy. Có lọc log, tự cuộn và dừng chia sẻ. Đóng cửa sổ chỉ ngừng xem; Dừng chia sẻ không dừng automation.

### USB/ADB

Cài APK mới, mở app để phát log định danh. Trên máy tính nối USB, mở lối tắt Theo doi Android realtime. Cầu nối nhận đúng device_id app và backend từ log Android debug rồi gửi hình/log lên web. Nếu cần chỉ định tường minh:

```powershell
.venv\Scripts\python.exe scripts/live_monitor.py --serial SERIAL --backend http://SERVER --device-id APP_DEVICE_ID
```

Nếu bộ theo dõi cũ đang chạy, dừng rồi mở lại để nạp cầu nối mới. device_id của ứng dụng không nhất thiết bằng android_id đọc từ adb shell trên Android 8 trở lên. Bản release không phát logcat chẩn đoán mặc định; dùng tham số tường minh cho cầu nối.

### Android truyền trực tiếp qua mạng

Trong web chọn Yêu cầu chia sẻ Internet. Trên điện thoại mở app và bấm Cho phép chia sẻ màn hình (hoặc chạm thông báo yêu cầu), sau đó đồng ý hộp thoại Android. Dịch vụ foreground hiện thông báo Dừng. Luồng JPEG và log đi trực tiếp từ Android tới backend, không cần ADB. Quyền chỉ tồn tại trong phiên; khởi động lại hoặc bị Android thu hồi phải đồng ý lại. Dừng dịch vụ cũng thu hồi quyền chụp màn hình dùng cho OCR/ảnh/màu.

Hai bên phải truy cập được cùng backend. Kiểm tra qua LAN chỉ chứng minh đường truyền không dùng ADB; Internet khác mạng cần backend HTTPS công khai hợp lệ, cấu hình mạng/firewall và khóa ADMIN_API_KEY, DEVICE_API_KEY. Không mở server LAN không khóa ra Internet. DEVICE_API_KEY hiện là khóa dùng chung nhóm thiết bị tin cậy, chưa phải phân quyền đa khách hàng.

### Vòng đời và giới hạn

Chạy backend một worker vì phiên nằm trong RAM. Restart xóa phiên, khung hình và log tạm. Tối đa 64 phiên, 1500 log/thiết bị, 100 log/lô, JPEG 512 KB. Vé xem riêng máy hạn 120 giây, web tự gia hạn; phiên không có người xem hết hạn sau 15 phút. Khung cũ hơn 10 giây không coi là realtime. Nguồn USB và remote thay thế nhau; token cũ bị thu hồi khi đổi nguồn. Android kiểm tra yêu cầu mỗi 3 giây khi đang phát.

Luồng Android trực tiếp không lưu video trên backend; công cụ USB vẫn có thể ghi video cục bộ để chẩn đoán, dùng --no-record nếu không cần. Không dùng uiautomator dump khi automation đang chạy vì có thể làm gián đoạn Accessibility.

## Kiểm chứng bản tích hợp (28/10/2026)

- 73 kiểm thử Python, 28 kiểm thử JavaScript và 70 kiểm thử Android JVM đạt; APK debug build và cài thành công trên Samsung SM-J730G.
- Chrome kiểm tra hai máy giả lập: modal/log tách theo mã máy, đổi nguồn, dừng và đóng đúng; không có lỗi JavaScript.
- Samsung thật: luồng USB gửi được JPEG và log lấy cấu hình lên đúng phiên máy; chuyển nguồn sang remote ngăn cầu nối USB ghi đè.
- Android đã được đồng ý MediaProjection, truyền trực tiếp qua Wi-Fi LAN; dừng hoàn toàn công cụ ADB mà khung hình vẫn tăng và Chrome hiển thị hình/log thật. Chuyển lại USB thu hồi phiên remote và ScreenCaptureService dừng, Accessibility vẫn kết nối.
- Chưa kiểm chứng kết nối khác mạng Internet/WAN, nhiều máy vật lý đồng thời hoặc Android 14+ trên thiết bị thật.

## Điều khiển từ xa trên web (Android 1.4)

Trong Devices → Realtime, chờ có hình mới rồi bấm Bật điều khiển tay. Android cần APK 1.4 trở lên và Accessibility đang kết nối, kể cả khi nguồn hình là USB/ADB. Chỉ khi Android tới điểm tạm dừng an toàn, web mới cho gửi lệnh. Giữ nguyên coroutine, biến, vòng lặp, con trỏ tách ký tự và ngăn xếp hàm con. Tắt điều khiển tay hoặc đóng trình xem sẽ tiếp tục chính lượt đang tạm dừng. Bản 1.3 cũ hủy lượt; cần cập nhật APK 1.4 để có hành vi này.

- Chạm hình để bấm; kéo trong hình để vuốt. Vùng đen ngoài hình không nhận tọa độ.
- Back, Home và Gần đây là các phím hệ thống.
- Chạm vào ô nhập trước, nhập nội dung trên web rồi bấm Nhập. Nội dung thay toàn bộ ô đang focus, hỗ trợ Unicode, tối đa 2000 ký tự; trường không hỗ trợ Accessibility có thể từ chối.
- Tắt điều khiển tay hoặc đóng cửa sổ để ngừng điều khiển. Đóng cửa sổ gửi yêu cầu tắt; mất mạng có thể khiến yêu cầu không tới server, phiên sẽ hết hạn nếu không còn người xem.

Lệnh có TTL 8 giây, chỉ một lệnh đang chờ/thực thi mỗi thiết bị, không tự phát lại sau mất mạng hay mất phản hồi. Web hiển thị thất bại/chưa xác nhận nếu không nhận kết quả. Lệnh chạm/vuốt bị từ chối nếu tỷ lệ màn hình thay đổi; không gửi lệnh khi hình đã cũ hoặc Android chưa sẵn sàng. Máy offline không nhận lệnh điều khiển lưu lâu để chạy sau.

Quyền xem màn hình Android 9 vẫn cần hộp thoại MediaProjection. Điều khiển dùng Accessibility và chế độ tay riêng, không bỏ qua quyền chia sẻ màn hình. Đổi nguồn hình, dừng chia sẻ hoặc hết phiên sẽ thu hồi chế độ điều khiển. Khi mạng lỗi, Android giữ chặn automation cho đến khi liên hệ server lại để tránh thao tác chồng nhau.

Nội dung nhập không được ghi vào log điều khiển hoặc trả về status và được xóa khỏi lệnh khi báo kết quả/hết hạn. API quản trị dùng cùng cơ chế ADMIN_API_KEY của web; kênh nhận lệnh dùng token phiên và epoch riêng máy. Backend chưa phân quyền đa khách hàng; chỉ dùng trong nhóm thiết bị tin cậy.

Kiểm thử tự động: 77 Python, 29 JavaScript; Chrome thử chạm/vuốt/nhập Unicode/Home và đóng cửa sổ thu hồi chế độ. Sau khi kết nối lại Samsung SM-J730G Android 9, đã cài bản debug 1.3 và kiểm chứng chạm mở hộp thoại, vuốt cuộn màn hình, Back/Home/Gần đây và nhập tiếng Việt vào ô tìm kiếm native Android qua web. Ô cấu hình IP viết bằng Compose trong app từ chối nhập qua Accessibility; không tự chuyển sang ô khác hoặc dùng clipboard. Lúc kiểm tra này nguồn hình là USB, còn lệnh được Android nhận qua HTTP mạng LAN. Sau đó đã kiểm chứng cả hình và điều khiển qua Wi-Fi LAN khi ADB không có thiết bị: Home/Gần đây, chạm chọn ứng dụng, vuốt, Back và nhập Wi-Fi vào ô tìm kiếm Android đều SUCCEEDED; quan sát chữ đã hiện đúng trên hình truyền trực tiếp. Đóng trình xem tắt điều khiển tay, vẫn giữ chia sẻ hình. Chưa kiểm chứng WAN/Internet khác mạng.

### Tạm dừng và tiếp tục trong 1.4

Card đang thực hiện được chạy xong trước khi nhường quyền tay; không hủy rồi chạy lại card (đặc biệt HTTP/nhập/click). Các khoảng chờ trước/sau card và delay trong script Kotlin được chia nhỏ để tạm dừng, giữ lại phần thời gian chưa chờ. Heartbeat và nhận lệnh điều khiển vẫn hoạt động khi kịch bản tạm dừng. Không nhận lượt tự động mới trong chế độ tay.

Bấm Kết thúc/Hủy lượt trong lúc tạm dừng vẫn dừng thật; tắt điều khiển tay sau đó không làm lượt đã hủy sống lại. Không có lượt đang chạy thì tắt điều khiển tay không tự tạo lượt mới. Trạng thái tạm dừng nằm trong RAM: app bị đóng hoặc dịch vụ bị Android hủy thì không thể tiếp tục từ RAM đã mất.

Thao tác tay có thể đổi màn hình ứng dụng; khi trả quyền cho kịch bản cần đưa máy về màn hình phù hợp với bước tiếp theo. Thời hạn bên ngoài (OTP, phiên đăng nhập, timeout của dịch vụ ngoài) vẫn trôi theo thời gian thật.

Kiểm chứng 1.4: 74 Android JVM tests đạt, gồm bốn ca giữ con trỏ/biến, giữ thời gian chờ và hủy thật, chờ card đang thực hiện, tạm dừng trong kịch bản con và trở lại cha đúng một lần; 77 Python và 29 JavaScript tests đạt. Chưa kiểm tra tạm dừng/tiếp tục vật lý trên điện thoại vì USB chưa kết nối lại để cài APK 1.4.

### Lối tắt báo không thấy thiết bị

Lối tắt Theo_doi_realtime.bat chỉ dùng cho USB/ADB. Khi app đang chia sẻ trực tiếp qua Wi-Fi, mở Devices → Realtime; không cần chạy live_monitor.py trên máy tính.

Bản lối tắt mới cho bấm Enter để kiểm tra kết nối lại, chọn số/serial khi có nhiều máy, hoặc Q để thoát. Thông báo phân biệt không có máy, offline và unauthorized. Unauthorized cần mở khóa điện thoại rồi bấm Allow USB debugging; không phải lỗi thiếu thư viện Python. Chỉ lỗi import thư viện mới hướng dẫn cài requirements-monitor.txt.
