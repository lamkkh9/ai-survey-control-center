# Chạy kịch bản web → server → Android 9+

Bản này có executor cho 35 loại card, hàng đợi chạy và mẫu E2E có kiểm thử tự động. Đã kiểm tra trên Samsung SM_J730G Android 9, CPU armeabi-v7a: cài/mở app, chạy mẫu HTTP → vòng lặp → hàm con với sum=6, nạp/khởi tạo/dừng thư viện tunnel, chụp màn hình liên tiếp và OCR. Chưa kiểm thử đầy đủ cả 35 card, thao tác xóa dữ liệu/cache của OEM hoặc lưu lượng toàn thiết bị qua proxy thật.

## Chạy mẫu từ đầu đến cuối

1. Khởi động lại backend sau khi cập nhật. `main.py` tạo thêm bảng `scenario_runs`; dữ liệu thiết bị/tài khoản hiện có được giữ lại. Web đã build vào `dist`.
2. Cài `app_auto_android/xem_video/app/build/outputs/apk/debug/app-debug.apk` lên Android 9 trở lên (minSdk 28). Đây là APK debug, không phải bản phát hành đã ký production.
3. Trong app, đặt URL backend mà điện thoại truy cập được, ví dụ `http://192.168.1.10:9999`. Điện thoại không dùng `localhost` của máy tính. Đăng ký thiết bị và bật Accessibility cho app.
4. Trên web mở Kịch bản → **Mẫu E2E** → chọn kho **server** → **Chạy Android**. Nhập chính xác `device_id` đã đăng ký. Bản kịch bản hiện tại được lưu trước khi gửi lượt chạy.
5. App Accessibility kiểm tra hàng đợi mỗi 3 giây khi đang rảnh. Mẫu gọi HTTP tới `/api/v1/scenario/example/data`, lấy `rounds=4`, lặp với chỉ số 0..3, gọi hàm con để cộng chỉ số và kiểm tra `sum=6`.
6. Kết quả đúng: log app có `E2E_OK ... sum=6; HTTP=200`; web nhận **SUCCEEDED**. Nếu request hoặc phép kiểm tra thất bại, nhánh lỗi làm lượt chạy **FAILED**.
7. **Dừng lượt chạy** trên web hủy lệnh chờ hoặc yêu cầu app dừng trong chu kỳ kiểm tra tiếp theo. Nút dừng trong app cũng hủy coroutine.

Mẫu không cần chọn ứng dụng TikTok, không đăng nhập tài khoản, không xóa dữ liệu. File mẫu nằm ở `examples/scenario-e2e.json`.

### Chụp màn hình trên Android 9/10

Nút **Cho phép chụp màn hình Android 9/10** hiện được ẩn theo yêu cầu, chưa mở chức năng này cho người dùng. Phần thực thi MediaProjection vẫn được giữ để mở lại sau; khi mở lại cần người dùng chấp nhận **Bắt đầu ngay** trong hộp thoại Android. Card OCR, Khớp ảnh và Kiểm tra màu trên Android 9/10 cần quyền này. Android 11+ tiếp tục dùng API chụp màn hình Accessibility.

Dịch vụ chụp có thông báo thường trực và nút **Dừng** để thu hồi quyền. Quyền chỉ giữ trong bộ nhớ; sau khi app/dịch vụ chết hoặc Android thu hồi, phải cấp lại. Không thể đọc màn hình có bảo vệ FLAG_SECURE. Quyền Accessibility không tự thay thế quyền chụp màn hình hoặc VPN.

### Bằng chứng tương thích Android 9

18 kiểm thử JVM đạt; 4 kiểm thử trên SM_J730G đạt: graph, mẫu HTTP/vòng lặp/hàm con, JNI tunnel, chụp liên tiếp/OCR sau khi người dùng chấp nhận hộp thoại. Đây là kiểm thử runtime trên máy; mẫu HTTP dùng fixture độc lập qua USB, chưa xác nhận lượt chạy từ web/server production.

AAR tunnel upstream khai báo minSdk 29. Manifest chỉ override `hev.socks5.tunnel` sau khi đối chiếu đủ 110 ký hiệu ELF bắt buộc của armeabi-v7a với libc/libm/libdl trên API 28 và kiểm thử JNI trực tiếp; kết quả ở `tests/android9-native/audit.json`. Không sửa nhị phân upstream. ABI khác chưa được thử trên thiết bị Android 9. Kiểm thử JNI dùng pipe, không chứng minh chuyển tiếp gói tin VPN; cần proxy thật để xác nhận phần đó.

Nếu backend đã đặt `ADMIN_API_KEY`, API gửi/hủy lượt chạy yêu cầu `X-Admin-Key`. Web đọc khóa phiên từ `sessionStorage.admin_api_key`. Các API mới dùng cùng cơ chế quản trị hiện có của dự án.

## Trạng thái lượt chạy

`QUEUED → RUNNING → SUCCEEDED / FAILED / CANCELLED`.

Server lưu nguyên bản kịch bản tại thời điểm gửi. App nhận lệnh bằng phép claim nguyên tử và không tự nhận lại lệnh đã claim. Nếu Android chết giữa lượt chạy, trạng thái có thể còn RUNNING: hủy lượt đó trước khi gửi lượt mới. Không tự chạy lại thao tác gây tác dụng phụ.

Nếu mất mạng lúc báo kết quả, app giữ một xác nhận trong SharedPreferences và gửi lại trước khi nhận lệnh mới. Log chi tiết vẫn nằm trong app; web hiện trạng thái cuối và thông báo, chưa truyền toàn bộ log từng bước về web.

Tra cứu: `GET /api/v1/runs/{run_id}`. Hủy: `DELETE /api/v1/runs/{run_id}`. Backend cũ cần khởi động lại để có các route mới.

## 35 card và giới hạn thực thi

### Đối chiếu ngày 13/10/2026

35/35 loại card có form web, schema và nhánh xử lý Android. Fixture `tests/fixtures/all-card-configs.json` đã qua kiểm tra web lưu/tải, backend lưu/gửi lượt chạy và parser Android đọc lại nguyên cấu hình mặc định của từng card. Các test này không chạy thao tác thực của 35 card, không bao phủ mọi giá trị người dùng có thể nhập và không xác nhận đã triển khai bản web/backend mới lên server production.

Trạng thái riêng từng card:

1. **TAP — chưa kiểm thử chức năng trên máy.** Có xử lý đơn/đôi/giữ, phần tử/điểm/vùng và callback gesture; chưa xác nhận toàn bộ lựa chọn trên J7.
2. **SWIPE — kiểm thử một phần.** Test tọa độ vuốt ngẫu nhiên đạt; chưa thử gesture thật theo cả bốn hướng và ba chế độ.
3. **TYPE_TEXT — chưa kiểm thử chức năng trên máy.** Có xóa/nhập/dán/từng ký tự và thời gian chờ; chưa xác nhận các ô nhập cụ thể của ứng dụng đích.
4. **ELEMENT_EXISTS — chưa kiểm thử chức năng trên máy.** Có tìm locator và timeout; XPath chỉ hỗ trợ một tập con, không phải toàn bộ XPath.
5. **GET_ELEMENT_TEXT — đã sửa và kiểm thử UI thật trên Android 9.** Lấy tất cả giữ một kết quả cho mỗi phần tử khớp, kể cả text trùng và rỗng, theo thứ tự tìm thấy; không tự quét ngoài locator. Test dùng cây UI thật qua UiAutomation và cùng hàm tìm/lấy text của card: wildcard Resource ID + class TextView trả ["same","same","other",""]; bỏ phần tử ngoài locator/sai class; chế độ first trả "same"; locator không tồn tại báo lỗi. Test chưa kiểm chứng provider service.windows trong lượt này. Kết quả là các phần tử trong cây Accessibility lúc đọc, không tự cuộn lấy những hàng chưa được tải.
6. **SCROLL_UNTIL — chưa kiểm thử chức năng trên máy.** Có kiểm tra trước/sau vuốt và giới hạn số lần; chưa thử danh sách thực của app đích.
7. **AI_OCR — engine đã thử trên máy, chưa mở cho người dùng Android 9/10.** Test chụp màn hình/ML Kit đọc chữ đạt; test này không gọi toàn bộ card VisionActions. Nút cấp quyền đang ẩn; chạy mới chưa có quyền sẽ lỗi.
8. **TEMPLATE_MATCH — chưa mở nhập ảnh, chưa thử khớp ảnh thực.** Nút nhập ảnh đang ẩn; chỉ dùng được ảnh đã có sẵn. Chưa xác nhận phát hiện đúng ảnh mẫu trên J7.
9. **CHECK_PIXEL — kiểm thử hàm so màu đạt.** Chưa chạy card lấy màu từ tọa độ màn hình thật; Android 9/10 vẫn cần quyền chụp đang ẩn.
10. **KEY_BACK — chưa thử card trên máy.** Có nhánh Accessibility global action và kiểm tra Android chấp nhận.
11. **KEY_HOME — chưa thử card trên máy.** Có nhánh Accessibility global action và kiểm tra Android chấp nhận.
12. **KEY_APP_SWITCH — chưa thử card trên máy.** Có nhánh mở Recents; chưa xác nhận hành vi Samsung trong kịch bản.
13. **LAUNCH_APP — kiểm thử một phần.** Test giữ cấu hình cũ, thay biến URL, bỏ activity không dùng, từ chối URL sai đạt. Intent ACTION_VIEW/package/data/flags và app không tồn tại đã thử trên Android 9; chưa thử link thành công vào ứng dụng đích cụ thể.
14. **GET_FOREGROUND_PACKAGE — chưa thử card trên máy.** Có đọc cửa sổ Accessibility; nhiều cửa sổ/overlay có thể ảnh hưởng lựa chọn package.
15. **CLEAR_APP_DATA — chưa thử, có tác động mất dữ liệu.** Chỉ đi qua Settings bằng Accessibility; chưa xác nhận nhãn/nút Samsung và kết quả thực. Không dùng để thử trên tài khoản thật.
16. **CLEAR_APP_CACHE — chưa thử trên Samsung.** Có thao tác Settings; thành công hiện là Android chấp nhận thao tác, không đo số byte cache đã xóa.
17. **KILL_ALL_APPS — chỉ đóng các cửa sổ Recents.** Chưa thử card trên máy; không có quyền force-stop toàn bộ tiến trình/dịch vụ nền.
18. **KILL_APP — chưa thử trên Samsung.** Có thao tác Force stop trong Settings và kiểm tra nút bị vô hiệu hóa; chưa xác nhận toàn bộ luồng OEM.
19. **ADB_COMMAND — bị giới hạn quyền.** Chạy shell dưới UID app; không phải ADB hệ thống. Lệnh đặc quyền bị từ chối. Không đáp ứng yêu cầu ADB tùy ý với chỉ Accessibility.
20. **OVERLAY — có mã xử lý, chưa thử card riêng.** Có cập nhật ba dòng/giữ dòng trống/dọn khi kết thúc; chưa kiểm chứng từng tùy chọn và nhiều cửa sổ.
21. **LOG — log runtime trong mẫu E2E đạt.** Theo yêu cầu đã xác nhận, LOG ghi vào log của thiết bị Android, không yêu cầu truyền log từng bước lên web. Đã sửa gợi ý trên form cho đúng yêu cầu này.
22. **COUNTER — có kiểm thử logic và mẫu chạy trên máy.** Gán/cộng/trừ/nhân/chia, chuỗi, số thập phân và chia 0 đã có test; mẫu Android 9 cộng ra 6.
23. **IF_COMPARE — có kiểm thử logic và mẫu chạy trên máy.** Điều kiện/AND/OR/so sánh đã có test; nhánh sum=6 đã chạy thực.
24. **LOOP_FOR — có kiểm thử và mẫu chạy trên máy.** Mẫu lặp 0..3 và gọi hàm con đạt; chưa bao phủ mọi vòng lặp lồng nhau/đường thoát.
25. **LOOP_WHILE — kiểm thử một phần.** Bộ so điều kiện đã có test; chưa có test riêng thực thi đầy đủ While với lặp/lồng/thoát trên máy.
26. **SPLIT_TEXT — test trạng thái con trỏ đạt.** Bỏ dòng trống/tách cột/lặp đến HET_DONG có test JVM; chưa thử card trên máy.
27. **FILTER_LIST — kiểm thử một phần, có quy tắc cần sửa.** Blacklist/tách dòng có test. Code hiện đưa điều kiện chiều dài < minLength vào tập khớp rồi đảo khi whitelist, khiến chuỗi quá ngắn có thể được giữ; trái với gợi ý độ dài tối thiểu trên web. Chưa đạt đầy đủ whitelist.
28. **CALL_SCENARIO — hàm con nội bộ đạt.** Đã thử trong mẫu Android 9; chưa kiểm thử chức năng gọi kịch bản khác tải từ server, kế thừa/cách ly và params với mọi trường hợp.
29. **SUB_START — hàm con trong mẫu đạt.** Có kiểm tra tên trùng/thiếu; chưa thử mọi cấu trúc nhánh.
30. **RETURN — quay về điểm gọi trong mẫu đạt.** Có từ chối RETURN ngoài hàm; chưa kiểm thử đủ gọi lồng sâu.
31. **END — kết thúc mẫu đạt.** Có mã kết thúc toàn cục kể cả từ hàm con; trường hợp END trong hàm con chưa có test riêng trên máy.
32. **SET_PROXY — chưa xác nhận proxy toàn thiết bị.** Cầu nối HTTP CONNECT/SOCKS5 có test socket; JNI nạp/khởi tạo/dừng trên Android 9 đạt. Chưa chứng minh IP/DNS/UDP/IPv6 của app khác đi qua proxy.
33. **CLEAR_PROXY — chưa thử phục hồi mạng thật.** Có dừng tunnel/service và đóng socket; chưa thử sau một SET_PROXY thành công trên máy.
34. **HTTP_REQUEST — GET trong mẫu Android 9 đạt.** POST/body/extract và HTTP 503 có test JVM; chưa thử riêng PUT/DELETE, mọi header/timeout/hủy với server thực. Chưa chứng minh chạy qua VPN toàn thiết bị.
35. **PARSE_JSON — test vector JVM đạt.** Có JSON nghiêm ngặt/path/extract/nhánh lỗi; chưa chạy card này riêng trên máy.

Kết luận: đồng bộ định dạng và truyền cấu hình mặc định đã được kiểm tra; chưa thể tuyên bố 35 card đều đáp ứng đầy đủ chức năng. GET_ELEMENT_TEXT đã được sửa giữ kết quả trùng và chỉ đọc đúng locator; LOG được xác nhận chỉ cần ghi trên thiết bị. FILTER_LIST ở whitelist vẫn còn quy tắc minLength cần sửa. Các chức năng bị giới hạn quyền hoặc bị ẩn không được tính là sẵn sàng cho người dùng.

Các card thường đi cổng TRUE khi thành công, ERROR khi thao tác lỗi. Không nối cổng lỗi thì lượt chạy thất bại; không tự rẽ sang cổng thành công. Các card có cổng riêng được ghi dưới đây.

1. **TAP**: bấm đơn/đôi/giữ theo phần tử hoặc tọa độ; chờ callback Android hoàn thành, thao tác bị hủy đi ERROR.
2. **SWIPE**: đơn giản/tùy chọn/ngẫu nhiên; chờ callback. Vuốt ngẫu nhiên dùng vùng an toàn và khoảng dài 2/3 màn hình.
3. **TYPE_TEXT**: xóa, nhập một lần hoặc từng ký tự; tôn trọng `doType`, `doClear`. Ô nhập phải hỗ trợ Accessibility SET_TEXT.
4. **ELEMENT_EXISTS**: TRUE nếu thấy, FALSE nếu hết thời gian. Locator phải nhìn thấy trong cây Accessibility.
5. **GET_ELEMENT_TEXT**: lấy một kết quả hoặc mảng JSON vào biến; giữ text trùng, giữ kết quả rỗng cho phần tử khớp và thứ tự tìm thấy. Không quét ngoài locator; không có phần tử khớp trong thời gian chờ đi ERROR. Không tự cuộn lấy dữ liệu chưa được tải.
6. **SCROLL_UNTIL**: kiểm tra trước lần vuốt đầu, tối đa N lần; THAY / KHONG_THAY. Dùng cùng thuật toán vuốt ngẫu nhiên.
7. **AI_OCR**: chụp màn hình và tìm chuỗi bằng ML Kit Latin; tìm thấy đi TRUE, không thấy đi ERROR. Màn hình bảo vệ không chụp được.
8. **TEMPLATE_MATCH**: nút **Nhập ảnh mẫu** hiện được ẩn, chưa mở nhập ảnh cho người dùng. Executor vẫn đọc ảnh mẫu đã có trong thư mục templates bằng `imageName`. Khớp tương quan ảnh, cùng tỷ lệ với màn hình, không hỗ trợ tự đổi tỷ lệ ảnh. Không khớp đi ERROR.
9. **CHECK_PIXEL**: so mã `#RRGGBB` đúng tại tọa độ ảnh màn hình. Màu/độ phân giải thay đổi có thể làm kiểm tra thất bại.
10. **KEY_BACK**: phím Back toàn hệ thống.
11. **KEY_HOME**: về Home.
12. **KEY_APP_SWITCH**: mở Recents.
13. **LAUNCH_APP**: chọn **Mở ứng dụng** để mở package/activity, hoặc **Mở Deeplink/URL** để tự nhập package đích và đường dẫn. URL hỗ trợ biến `{{video_url}}`; activity được bỏ qua ở chế độ deeplink. Dùng Intent ACTION_VIEW, không cần ADB/root. App phải được cài và hỗ trợ link; URL thiếu/sai hoặc Android từ chối mở đi ERROR. Sau card nên chờ phần tử xuất hiện bằng ELEMENT_EXISTS trước khi thao tác tiếp.
14. **GET_FOREGROUND_PACKAGE**: lấy package từ cửa sổ Accessibility hiện tại, bỏ cửa sổ app điều khiển.
15. **CLEAR_APP_DATA**: thao tác qua trang Cài đặt; mất dữ liệu và đăng nhập. Nhãn tiếng Việt/Anh được hỗ trợ nhưng giao diện OEM khác cần thử trên máy thật.
16. **CLEAR_APP_CACHE**: thao tác qua trang Cài đặt, cùng giới hạn nhãn/giao diện. Thành công phản ánh việc Android chấp nhận thao tác UI, không đo trực tiếp số byte đã xóa.
17. **KILL_ALL_APPS**: bấm đóng tất cả trong Recents; không bảo đảm force-stop tất cả tiến trình/dịch vụ nền.
18. **KILL_APP**: force-stop qua Cài đặt và kiểm tra nút dừng đã bị vô hiệu hóa. Không dùng cho chính app điều khiển.
19. **ADB_COMMAND**: shell chạy dưới UID ứng dụng, giới hạn 15 giây và output 1MB. Chỉ Accessibility không có quyền ADB/shell hệ thống: các lệnh `am`, `pm`, `settings`, `input`, `adb`, `su`, `svc`, `cmd` bị từ chối rõ ràng. Ví dụ hợp lệ: `echo "{{device_id}}"`. Không thể làm card ADB đặc quyền chạy đầy đủ với quyền hiện tại.
20. **OVERLAY**: cập nhật các dòng có nội dung; ô trống giữ dòng cũ, khung được dọn khi dừng/kết thúc.
21. **LOG**: ghi log có thời gian trên app; đừng đưa mật khẩu/2FA vào nội dung log.
22. **COUNTER**: gán, cộng/nối chuỗi, trừ/nhân/chia; số thập phân, chia 0 đi ERROR.
23. **IF_COMPARE**: điều kiện AND/OR; TRUE / FALSE; so sánh số khi hai bên là số.
24. **LOOP_FOR**: LAP / XONG, chỉ số theo `startAt`; reset khi vào lại từ ngoài thân vòng lặp.
25. **LOOP_WHILE**: LAP / XONG, kiểm tra điều kiện mỗi vòng và giới hạn `maxLoops`.
26. **SPLIT_TEXT**: giữ con trỏ từng dòng, bỏ dòng trống, gán các cột; HET_DONG khi hết dữ liệu.
27. **FILTER_LIST**: lọc blacklist/whitelist, trim, bỏ dòng rỗng/trùng; xuất JSON hoặc các dòng và số lượng.
28. **CALL_SCENARIO**: gọi kịch bản tải từ server/cache hoặc hàm con; kế thừa/cách ly biến, truyền params; lỗi con truyền về ERROR. Giới hạn 50 cấp gọi.
29. **SUB_START**: điểm bắt đầu hàm con có tên duy nhất; không nối dây từ luồng chính vào card này.
30. **RETURN**: quay lại điểm gọi; ngoài hàm con là lỗi.
31. **END**: kết thúc toàn bộ lượt chạy, kể cả END trong hàm con.
32. **SET_PROXY**: VPN không root, HTTP CONNECT hoặc SOCKS5; THANH_CONG / THAT_BAI. Lần đầu cần chấp nhận hộp thoại VPN rồi chạy lại. Android chỉ cho một VPN hoạt động.
33. **CLEAR_PROXY**: dừng tunnel và trả về mạng thường. VPN được giữ sau khi kịch bản kết thúc cho tới khi dùng card này, tắt thông báo hoặc Android thu hồi VPN.
34. **HTTP_REQUEST**: GET/POST/PUT/DELETE, body/header, timeout, response/status và lấy JSON ra biến; THANH_CONG / THAT_BAI, giới hạn phản hồi 4MB. Hủy kịch bản hủy request.
35. **PARSE_JSON**: JSON nghiêm ngặt, đường dẫn object/mảng, điều kiện lấy dữ liệu tuần tự; TRUE / LOI_JSON. JSON thiếu đường dẫn cho giá trị rỗng.

Locator hỗ trợ resource ID, text, Accessibility ID/content-description và một tập con XPath hiện có; không phải toàn bộ chuẩn XPath. Canvas/game có thể không có cây Accessibility; khi đó dùng tọa độ hoặc các card hình ảnh.

## Proxy toàn thiết bị

VPN bắt tuyến IPv4 và IPv6 cho các ứng dụng khác. App điều khiển được loại khỏi tunnel để socket kết nối proxy không tự quay vào VPN; HTTP_REQUEST của kịch bản được đưa qua cầu SOCKS loopback khi VPN đang bật. Kênh điều khiển backend dùng kết nối trực tiếp để vẫn nhận lệnh/dừng khi proxy gặp sự cố.

SOCKS5 dùng TCP và UDP ASSOCIATE nếu upstream hỗ trợ. HTTP CONNECT chỉ vận chuyển TCP: UDP/QUIC không được vận chuyển và không được cố ý cho thoát trực tiếp. Ứng dụng không có TCP fallback có thể không hoạt động với HTTP proxy. Muốn phủ cả TCP/UDP, chọn SOCKS5 có hỗ trợ UDP.

Việc cầu nối HTTP/SOCKS5 vượt unit test chưa chứng minh tunnel/DNS/IPv6 hoạt động trên điện thoại. Kiểm tra máy thật cần mở một app khác trước/sau SET_PROXY, xác minh IP public, DNS, UDP/IPv6 và khả năng CLEAR_PROXY phục hồi mạng. Không coi phản hồi HTTP_REQUEST là bằng chứng tất cả ứng dụng đã đổi IP.

Native tunnel: official `heiher/hev-socks5-tunnel`, release 2.18.0, MIT. AAR và LICENSE nằm trong `app/libs`. SHA-256 AAR: `15EC8ED121663B562C99CAA5BB602D1009F24E5B09E733438B81988F12FEAAAB`.

## Kiểm thử đã bổ sung

Lượt đối chiếu gần nhất: **34 test đạt** (22 Android JVM, 8 backend, 4 web). Khi sửa GET_ELEMENT_TEXT, 22 JVM và 4 web được chạy lại đạt, cùng 1 test đọc UI thật trên Android 9. Các lượt trước có 4 test tương thích/chụp/OCR Android 9 và 1 test Intent deeplink. Không cộng các test logic hoặc test đăng ký type thành bằng chứng 35 chức năng hoạt động trên máy. Test Android có một test mẫu có sẵn; các vector chứa nhiều trường hợp trong từng test.

- Web: đủ 35 form, type duy nhất; mẫu E2E nhập/xuất và validate không lỗi.
- Backend: lưu/đọc document, API gửi/claim/báo kết quả, hủy không replay, gán tài khoản chính xác DEV_1 không lấy DEV_10, sentinel kịch bản mặc định.
- Android JVM: vector biến/counter/compare/conditions/path/extract/parse JSON; vòng lặp/hàm con; không fallback success khi lỗi; split/filter; hủy coroutine; mẫu E2E HTTP thật qua MockWebServer; hình học vuốt/màu điểm ảnh; bridge HTTP CONNECT và SOCKS5 truyền dữ liệu hai chiều.
- Build: React production và APK Android debug.

Chạy lại:

```powershell
node --test tests/web-contract.test.mjs
.venv/Scripts/python.exe -m unittest discover -s tests -v
npm run build
```

Trong `app_auto_android/xem_video`:

```powershell
$env:JAVA_HOME = 'C:/Program Files/Android/Android Studio/jbr'
$env:PATH = $env:PATH.Replace('"', '')
./gradlew.bat --no-daemon :app:testDebugUnitTest :app:assembleDebug --console=plain
```

Lệnh bỏ dấu nháy lỗi trong PATH chỉ tác động phiên terminal; không thay PATH hệ thống. Android test report nằm trong `app/build/reports/tests/testDebugUnitTest/index.html`.

## Phần chưa nghiệm thu trên máy thật

Bấm/vuốt/nhập trên ứng dụng đích, locator và ô nhập; Back/Home/Recents; mở và đọc package; nút Cài đặt từng hãng; ba card ảnh; overlay thực; quyền VPN và tunnel TCP/UDP/DNS/IPv6; hủy/reconnect khi Android kill service. Card ADB đặc quyền không thể nghiệm thu thành công dưới quyền chỉ Accessibility.
# Biến mặc định luôn được nạp

Mỗi kịch bản mới, nhập từ file, mở lại hoặc do AI tạo đều có đủ biến hệ thống, kể cả khi không card nào dùng. Web đánh dấu các biến này là Runtime, không cho xóa/đổi tên/sửa giá trị; Android gán dữ liệu thật trước bước đầu tiên mỗi lần chạy.

- `selected_tiktok_apps`, `selected_apps`, `tiktok_apps`: cùng danh sách JSON toàn bộ package được chọn trên Android.
- `accounts`, `accounts_json`: cùng danh sách JSON tất cả tài khoản app nhận từ cấu hình của thiết bị, giữ cả trạng thái khác LIVE. Mỗi phần tử có `id`, `username`, `password`, `twoFa`, `two_fa`, `status`.
- `raw_accounts`, `account_usernames`: danh sách JSON username tương ứng, không loại trùng.
- `username`, `password`, `twoFa`, `two_fa`: tài khoản đầu tiên; rỗng khi không có tài khoản. Đây không phải biến đại diện toàn bộ danh sách.
- `server_ip`, `device_id`, `device_name`, `battery`: thông tin máy đang chạy.

Không chọn app hoặc không có tài khoản vẫn nạp `[]` vào biến danh sách và chuỗi rỗng vào các trường tài khoản đơn; không giữ dữ liệu mẫu/cũ. Cấu hình thiết bị phải lấy thành công mới chạy kịch bản; lỗi server không được coi là danh sách rỗng. Dữ liệu tài khoản thật không được chép vào bản kịch bản lưu trên web. Để chỉ xử lý tài khoản LIVE, kịch bản cần lọc theo `status`.

# Card Thoát vòng lặp (BREAK_LOOP)

Đã bổ sung card thứ 36 trong nhóm Logic Engine. Nối nhánh cần dừng FOR/WHILE vào **Thoát vòng lặp**. Khi chạy, card tự thoát vòng gần nhất đang hoạt động và chuyển tới card nối với cổng **XONG** của vòng đó. Không nối dây TRUE từ card thoát; chỉ có cổng ERROR để xử lý lỗi.

Vòng lồng nhau chỉ thoát vòng trong cùng, vòng ngoài tiếp tục với bộ đếm hiện tại. Card không được thoát vòng thuộc hàm/kịch bản gọi phía ngoài. Nếu nằm ngoài vòng hoặc vòng thiếu dây XONG, card đi ERROR (không nối ERROR thì kịch bản báo thất bại).

Đã kiểm thử bộ chạy Android: FOR, WHILE, bỏ qua phần còn lại của thân vòng, vòng lồng nhau, ngoài vòng, thiếu dây XONG và phạm vi hàm con. Hợp đồng lưu/nhận card mới đã đồng bộ web–backend–Android.

# FOR chạy một lượt rồi dừng

Số vòng không tự tạo dây quay lại. Luồng lấy tài khoản phải nối `FOR (LẶP) → Phân tích JSON → LOG → FOR`, còn `FOR (XONG) → END`. Ví dụ count=3, startAt=0, indexVar=acc_so và đường dẫn `[{{acc_so}}].username` lấy phần tử 0, 1, 2.

Bộ chạy Android báo thất bại nếu luồng hết dây trong lúc còn ở thân FOR/WHILE, thay vì báo hoàn thành thành công sau lượt đầu. Dùng END để kết thúc cả kịch bản hoặc BREAK_LOOP để thoát vòng có chủ đích. Đã có kiểm thử tái hiện thiếu dây LOG→FOR và kiểm thử 3 lượt lấy username.

# Lỗi 422 “Card không hỗ trợ” sau khi thêm card

Backend trước đây nạp danh sách card một lần khi khởi động, nên web/contract mới có BREAK_LOOP nhưng tiến trình server cũ vẫn từ chối. Đã đổi bộ kiểm tra lưu/chạy và AI sang nạp lại contract khi `src/scenario.schema.json` thay đổi. Lỗi card không hợp lệ nay chỉ rõ type và node ID. Sau lần cập nhật mã backend này cần khởi động lại server; các lần thay file contract sau đó được nhận tự động. Kiểm thử xác nhận validator đang chạy nhận card mới sau cập nhật file và vẫn từ chối card không tồn tại.

# Cập nhật kiểm tra trước khi chạy và xử lý JSON

Web đánh dấu đỏ card có lỗi cấu hình/dây nối và có danh sách vấn đề trên canvas; bấm từng vấn đề để đưa card vào vùng nhìn. Chạy kịch bản bị chặn nếu START thiếu dây, FOR/WHILE thiếu LẶP/XONG, thân vòng thiếu dây hoặc gọi hàm con không tồn tại. Backend kiểm tra lại trước khi tạo lượt chạy, tránh bỏ qua kiểm tra từ web. Bản nháp chưa nối hoàn chỉnh vẫn có thể lưu nếu cấu hình các card hợp lệ.

Đường dẫn có biến được kiểm tra cú pháp ngay lúc soạn: `[{{acc_so}}].username` đúng; `[{{acc_so}}].[username]` sai. Card Phân tích JSON/Gửi request mới mặc định báo ERROR nếu không có đường dẫn; có thể chọn Gán chuỗi rỗng. Kịch bản cũ thiếu tùy chọn `missingPath` tiếp tục dùng chuỗi rỗng. Trường JSON có giá trị null vẫn trả chuỗi rỗng, khác với trường không tồn tại. Nếu một dòng lấy dữ liệu lỗi, các biến đích của lần lấy đó không được gán dở dang.

Đã sửa whitelist trong FILTER_LIST: mục khớp điều kiện vẫn phải đạt độ dài tối thiểu. Web mới lưu kịch bản kèm phiên bản thời điểm đọc; nếu server đã đổi, trả 409 và giữ bản soạn để xuất JSON/sao lưu trước khi mở lại. Client API cũ không gửi expectedUpdatedAt vẫn được hỗ trợ; bảo vệ này không phải thay thế xác thực.

Log của bộ chạy Android che giá trị mật khẩu/2FA/token nhận diện được trong biến và JSON tài khoản; username vẫn hiển thị để kiểm tra vòng lặp. Đây không phải bộ nhận diện mọi bí mật tùy ý trong văn bản. AI được che thêm các trường bí mật trong JSON ngữ cảnh, không nên nhập thông tin đăng nhập trực tiếp vào chat.

Nhật ký dưới canvas ghi trạng thái trình soạn/lượt chạy; log chi tiết từng bước vẫn nằm trong Android. Không còn hiển thị thông báo giả rằng WebSocket log Android đã kết nối.

# Chế độ thường và Developer trên Android

App mới cài mặc định khóa Developer (`is_dev_mode=false`, không phục hồi qua Android backup). Không còn công tắc bật Developer trực tiếp trên màn hình khi bị khóa. Chạm liên tiếp **9 lần vào ô Trạng thái kịch bản** để mở; nghỉ quá 2 giây giữa các lần chạm sẽ bắt đầu đếm lại. Chạm 9 lần nữa hoặc tắt công tắc trong Developer để khóa lại.

Chế độ thường chỉ lấy cấu hình `/api/v1/device/get-config/{device_id}` chứa **một kịch bản được web gán cho máy**, không gọi `scenario/list-full` và không chọn từ cache Developer. Khi chưa gán kịch bản, app báo chưa chọn và không tự chạy kịch bản mới nhất. Nếu web chọn rõ “Kịch bản mặc định của App” (-1), chạy đúng kịch bản dựng sẵn đó. Kịch bản mặc định toàn hệ thống trên web vẫn được dùng khi máy không có gán riêng.

Developer mở mới được tải toàn bộ danh sách và chọn kịch bản trên app; kịch bản chọn trong Developer ưu tiên hơn lựa chọn web. Nếu mục đã chọn mất khỏi cache, app báo tải/chọn lại, không tự đổi sang kịch bản khác. API danh sách toàn bộ vẫn phục vụ web; khóa ở đây là chính sách gọi API/thực thi của app, không thay thế xác thực server.

Khi Developer bật, app không nhận lượt chạy mới từ hàng chờ web. Đổi chế độ khi đang chạy sẽ dừng lượt hiện tại; bấm Bắt đầu để chạy theo chế độ mới. Tắt Developer lại nhận kịch bản web. Chế độ thường không được gọi kịch bản ngoài khác thông qua CALL_SCENARIO; các hàm con nội bộ trong tài liệu vẫn chạy bình thường. Ô trạng thái hiển thị tên kịch bản theo nguồn Web/Developer.

Kiểm thử: thao tác đúng 9 lần/reset khi nghỉ; repository khóa không phát HTTP tải danh sách; Developer mở mới phát request list-full; config trả đúng kịch bản được gán và null không biến thành mặc định; backend không tự chọn kịch bản mới nhất.

# Kiểm tra card Gửi request

Đã bổ sung 8 kiểm thử trong `HttpRequestCardTest.kt`, gửi HTTP thật qua server kiểm thử nội bộ từ mã thực thi Android: GET/POST/PUT/DELETE và header/body; lưu status/body + lấy JSON; HTTP 401 đi THAT_BAI; timeout xóa response/status cũ và đi THAT_BAI; JSON sai/đường dẫn thiếu ở chế độ nghiêm ngặt đi ERROR; 204 không có dòng lấy dữ liệu vẫn thành công; hủy request không báo thành công; phản hồi quá 4MB bị chặn; thay biến URL/header/body/path qua ScriptRunner.

Các kiểm thử này chạy trên JVM với mã bộ chạy Android, không phải phiên kiểm thử mới trên điện thoại. Lúc kiểm tra hiện không có thiết bị ADB kết nối. HTTPS/TLS trên thiết bị đích, request qua proxy/VPN thật và API riêng người dùng vẫn cần kiểm tra thực tế. GET/DELETE hiện không gửi body; POST/PUT gửi body. Lỗi mạng/timeout và HTTP ngoài 2xx đi THAT_BAI; lỗi cấu hình/lấy dữ liệu đi ERROR.

# Kiểm thử trên máy thật ngày 15/10/2026

Đã cài APK cập nhật bằng install -r (giữ dữ liệu) trên Samsung SM-J730G, Android 9. Bộ kiểm thử cuối đạt **28/28**; log tại `tests/device-run-20261015.log`. Bài chạm 9 lần ban đầu không tìm được node bằng API tìm text của Compose; đã sửa bộ kiểm thử sang duyệt cây accessibility, không đổi logic ứng dụng, và chạy lại toàn bộ đạt.

Đã xác nhận trên thiết bị: 8 tình huống HTTP thực, URL/header/body/đường dẫn có biến, HTTP lỗi/timeout/hủy/4MB; tải tài liệu được web gán qua API giả lập rồi chạy HTTP→FOR→hàm con→IF→END (sum=6) và báo SUCCEEDED; FOR 3 lượt lấy JSON; thoát FOR/WHILE và vòng lồng nhau; JSON strict/legacy/atomic và whitelist; che thông tin nhạy cảm trong log; khóa Developer không gọi list-full; 8 lần chạm chưa mở, lần thứ 9 mở/tải danh sách, chọn Developer và khóa lại quay về Web; deeplink thực mở activity fixture; OCR nhận chữ từ bitmap mẫu; Lấy text giữ các kết quả trùng và rỗng, không lấy ngoài locator.

Dữ liệu HTTP/kịch bản đều là fixture, không gọi API tài khoản thật hoặc thực hiện hành động trên tài khoản. Kiểm thử UI lưu/khôi phục đầy đủ SharedPreferences của app trong finally. OCR dùng ảnh dựng sẵn, không xác nhận lại việc chụp màn hình Android 9/10; tính năng quyền chụp và nhập ảnh mẫu vẫn bị ẩn. Deeplink được kiểm tra với activity nội bộ dành riêng cho debug, không chứng minh mọi link/app đích đều mở được.

Chưa xác nhận trong lần này: proxy/VPN toàn thiết bị với upstream thật, khớp ảnh màn hình thực, TAP/SWIPE/TYPE_TEXT trên app đích, xóa dữ liệu/cache và force-stop ứng dụng thật. Không xóa dữ liệu hoặc đóng các app chứa tài khoản để làm kiểm thử.

# Biến settings server trong kịch bản no-code

App nạp các khóa `open_link_delay`, `video_load_delay`, `watch_time_min`,
`watch_time_max`, `rest_time_minutes`, `views_before_rest`,
`max_views_per_video`, `default_scenario_id` và JSON `settings`/`settings_json`
trước mỗi lần chạy, kể cả khi không được dùng trong graph. Giá trị gốc
giữ giây/phút như server; model app parse default_scenario_id null/thiếu
thành -1. Ô chờ card dùng mili giây: chọn `open_link_delay_ms`,
`video_load_delay_ms`, `watch_time_min_ms`, `watch_time_max_ms`, `rest_time_ms`.
Nạp biến không tự thay nội dung/timing hay dây của kịch bản đang lưu.

