# Rà soát auto_tiktok và hướng nối cổng lỗi

Ngày rà soát: 29/10/2026. Nguồn: scenario ID 4 trong cơ sở dữ liệu cục bộ và `kich_ban/4.json`, cùng có 210 card, 253 dây. Không phải bản 222 card trong log trước đây. Rà soát tĩnh đồ thị và mã thực thi Android; chưa chạy lại đăng nhập thật. Chưa thay đổi kịch bản đang dùng.

## Cổng hoạt động thế nào?

- `ELEMENT_EXISTS`: thấy phần tử đi TRUE; hết thời gian không thấy đi FALSE; cấu hình sai hoặc lỗi thực thi đi ERROR. FALSE là kết quả kiểm tra bình thường.
- `TAP`, `TYPE_TEXT`, `LAUNCH_APP`: thực hiện được đi TRUE; lỗi đi ERROR. TAP TRUE chỉ xác nhận thao tác, không xác nhận ứng dụng đã chuyển sang đúng màn hình.
- `HTTP_REQUEST`: phản hồi HTTP 2xx và xử lý thành công đi THANH_CONG; lỗi mạng hoặc HTTP ngoài 2xx đi THAT_BAI; cấu hình, đọc JSON hoặc trích xuất phát sinh ngoại lệ đi ERROR. Cần xử lý cả hai cổng lỗi.
- `PARSE_JSON`: văn bản không phải JSON đi LOI_JSON; JSON hợp lệ nhưng thiếu đường dẫn khi đặt `missingPath=error` đi ERROR. Truy cập tài khoản vượt chỉ số thuộc trường hợp thứ hai.
- `SPLIT_TEXT`: còn nhóm đi TRUE; hết nhóm đi HET_DONG; cấu hình sai đi ERROR. HET_DONG không phải lỗi.
- ERROR chưa nối làm lần chạy thất bại; trong hàm con, lỗi truyền lên ERROR của CALL_SCENARIO nếu không được xử lý bên trong.
- Ngoài vòng lặp, nhánh bình thường không có dây có thể kết thúc thành công; trong hàm con có thể trả thành công dù chưa đạt mục tiêu. Vì vậy phải có biến kết quả nghiệp vụ riêng.
- RETURN chỉ thoát hàm con. END trong hàm con kết thúc toàn bộ lượt chạy, không chỉ hàm đó.

183 card có cổng ERROR chưa nối. Không nên nối tất cả vào một nơi rồi tiếp tục: lỗi dữ liệu, lỗi giao diện và lỗi mạng cần cách xử lý khác nhau.

## Những lỗi cần sửa trước

### 1. Tài khoản vượt chỉ số

`scszq → x0swz` và `qr90y → 8nwhf` tăng `acc_so_server`, rồi đọc `[{{acc_so_server}}]` mà chưa kiểm tra số phần tử. `x0swz` chỉ nối LOI_JSON, nên không bắt được lỗi vượt chỉ số.

Đề xuất thay bằng FOR trên đúng số tài khoản của snapshot lượt chạy, startAt=0; LAP đọc tài khoản; XONG xử lý hết tài khoản. Cần lấy chiều dài thực tế bằng tính năng hỗ trợ độ dài danh sách hoặc bổ sung biến hệ thống `accounts_count`; hiện ScenarioSystemVariables chưa cung cấp biến này. Không tự nhập số 9 vì số được gán cho thiết bị có thể khác tổng trên server. Kiểm tra username rỗng sau PARSE không bảo vệ được lỗi chỉ số xảy ra trước đó.

Trước mỗi tài khoản, xóa username/password/two_fa/OTP cũ; lấy đủ trường của cùng phần tử, kiểm tra thiếu dữ liệu và trạng thái trước đăng nhập. Không dùng điều kiện trích xuất để giữ giá trị cũ khi tài khoản mới thiếu trường.

### 2. Kết quả đăng nhập dễ bị báo thành công nhầm

`bya8o` đặt `login_status=True` trước khi kiểm tra. Hàm Login_acc lại ghi `Status_login`, trong khi luồng cha kiểm tra `login_status` hoặc tiếp tục không kiểm tra kết quả. Hai tên là hai biến khác nhau.

`zl7ns → 96cnz`: không thấy thông báo mã sai là đặt thành công. `bvkmk → 96cnz` cũng coi không thấy “Người dùng không tồn tại” là thành công. Đây chưa phải bằng chứng đăng nhập: có thể đang tải, ở màn hình khác hoặc có captcha.

Đề xuất thống nhất `LOGIN_RESULT` với Unknown/Success/Failed/NeedsAttention. Đặt Unknown lúc vào hàm; chỉ Success khi xác nhận hồ sơ/tài khoản mong đợi. Sai mật khẩu, thiếu dữ liệu → Failed; captcha/khóa/xác minh bổ sung → NeedsAttention và dừng tài khoản để xử lý tay. Sau CALL_SCENARIO phải IF kết quả rồi mới tiếp tục.

### 3. Nhánh FALSE đang bỏ trống

Card `node-1792012605885-xepw2` kiểm tra nút “Tiếp tục” thiếu dây FALSE. Khi không thấy cả “Đăng nhập” lẫn “Tiếp tục”, hàm có thể kết thúc thành công dù chưa đăng nhập.

Nối FALSE vào nhánh ghi nhận giao diện chưa xác định → LOGIN_RESULT=Failed → RETURN, hoặc kiểm tra lại màn hình có giới hạn trước khi thất bại.

### 4. Chuyển tài khoản báo thành công dù không mở được màn hình

Trong OPEN_TAB_SWITCH, `tpprz`, `u9ov2`, `kwr43` ghi không tìm thấy nút nhưng đều đi `xwi37`, đặt `switch_status=True`.

Đặt switch_status=False ở đầu hàm. Ba nhánh lỗi trên phải về kết quả False → RETURN. Chỉ đặt True sau khi xác nhận màn hình chuyển tài khoản đã xuất hiện. Sau TAP chọn tài khoản, xác nhận đúng username trước khi chạy phần việc tiếp theo.

### 5. Thời gian đang dùng sai đơn vị

`bhz6r` lấy `open_link_delay`, `watch_time_min`, `watch_time_max` cho waitBefore/waitAfter. Bộ thực thi đọc các trường chờ bằng mili giây; các biến này chứa giây.

Dùng `open_link_delay_ms`, `watch_time_min_ms`, `watch_time_max_ms`; dùng `video_load_delay_ms` khi chờ tải, `rest_time_ms` khi nghỉ. Nếu đặt 30 giây mà dùng biến gốc, thời gian chỉ là 30 ms. Trong run_view, `5zgsw` tính phần dư theo views_before_rest rồi `1nwo3` chỉ đổi video_status; chưa thấy bước chờ rest_time_ms khi tới ngưỡng nghỉ.

### 6. Khôi phục giao diện chưa có giới hạn riêng

Các đường `8aloa FALSE → nnphy`, `us6ma FALSE → nnphy`, `5wocq FALSE → bg7hr`, `9v81j FALSE → bg7hr`, `e2v1l FALSE → nwlha` có thể đóng/mở ứng dụng lặp lại. maxLoops của vòng bao ngoài không đảm bảo giới hạn những chu trình chỉ đi bên trong thân vòng.

Dùng bộ đếm riêng: khởi tạo retry=0 trước một lần xử lý; lỗi → retry+1 → IF retry<=2 → chờ ngắn/kiểm tra lại; quá giới hạn → ghi giai đoạn thất bại rồi bỏ app/tài khoản hoặc dừng. Chỉ reset khi bắt đầu tác vụ mới hoặc xác nhận phục hồi thành công.

### 7. OTP

Nhánh `fw69e → d1pce → r3hrg → m1cjs → z7yta` đã dùng XPath có chỉ số 1-based, đúng hướng cho nhiều ô. Tuy nhiên cần kiểm tra mã có đúng 6 chữ số và trường hợp UI thực sự có 6 ô. Nhánh `e3tpv` vẫn dùng XPath tất cả EditText, chỉ phù hợp khi xác định có một ô OTP.

Hai HTTP lấy mã `g3fbh`, `fw69e` chưa nối THAT_BAI và ERROR. Nên dùng biến riêng OTP_CODE, giữ secret two_fa riêng, xóa OTP trước lần lấy mới, xóa nội dung ô khi nhập lại. Khi một ô lỗi, dừng vòng nhập để không dịch các chữ số sang sai ô. Không tự đăng nhập lại vô hạn khi mã sai. Dịch vụ 2fa.live hiện nhận secret; nếu chuyển sang sinh TOTP cục bộ cần hỗ trợ rõ trong engine hoặc luồng chuyên dụng, không tự đặt tên card chưa tồn tại.

## Các nhóm dây ERROR nên tạo trên web

### Nhóm nhập đăng nhập

Áp dụng cho TAP/TYPE_TEXT username, mật khẩu và OTP:

`ERROR → LOG("Không thao tác được màn hình đăng nhập, giai đoạn ...") → COUNTER LOGIN_RESULT=Failed → RETURN`.

Tại CALL Login_acc: TRUE → IF LOGIN_RESULT==Success; FALSE → nhánh bỏ tài khoản. ERROR của CALL → LOG → nhánh bỏ tài khoản hoặc dừng nếu Accessibility mất. Không nối vào bước nhập tiếp theo. Không ghi mật khẩu/secret/OTP vào LOG.

### Nhóm HTTP

`THAT_BAI → bộ đếm retry → IF còn lượt → chờ → cùng HTTP`.

Đặt giới hạn 2 lần thử lại; khi hết lượt → LOG → đặt kết quả thất bại → RETURN. ERROR do cấu hình/trích xuất nên ghi lỗi và thoát để sửa, không lặp vô hạn. Khi nhận 401/403 phải kiểm tra cấu hình quyền truy cập thay vì thử dồn dập. Hai cổng có thể cùng đi nhánh thất bại nếu chưa cần phân loại retry.

### Nhóm dữ liệu

PARSE_JSON: `LOI_JSON` và ERROR → LOG giai đoạn dữ liệu → dừng tác vụ hoặc trả thất bại. Hết tài khoản là XONG của FOR, không dùng lỗi PARSE để phát hiện kết thúc danh sách. Dữ liệu hỏng không được tiếp tục với biến cũ.

### Nhóm popup tùy chọn

ELEMENT_EXISTS.FALSE → kiểm tra popup tiếp theo. TAP.ERROR sau khi vừa thấy popup → kiểm tra lại popup một lần; nếu đã biến mất thì tiếp tục. Nếu vẫn còn hoặc Accessibility lỗi thì trả thất bại cho hàm gọi xử lý. Hai nút “Đóng tất cả” đã nối ERROR sang bước tiếp có thể chấp nhận nếu bước đó chỉ là dọn dẹp tùy chọn; vẫn nên có LOG để phân biệt bỏ qua với thực hiện thành công.

### Nhóm lỗi hệ thống

Sai cấu hình, mất Accessibility, dữ liệu đầu vào không hợp lệ: LOG → END tại luồng chính. Nếu chọn dừng có kiểm soát bằng END, engine có thể ghi lượt chạy là thành công; cần phân biệt với trạng thái nghiệp vụ thất bại. Khi cần trạng thái run FAILED, giữ lỗi chưa xử lý truyền về engine, thay vì nuốt lỗi bằng END/RETURN.

## Thứ tự cải tiến đề xuất

1. Sửa ranh giới tài khoản và biến kết quả đăng nhập/chuyển tài khoản.
2. Nối FALSE còn thiếu, sửa các nhánh báo thành công giả.
3. Chuẩn hóa thời gian sang biến _ms, thêm bước nghỉ thực tế.
4. Nối ERROR theo nhóm tác vụ, thêm giới hạn phục hồi/HTTP.
5. Tách xác nhận màn hình, nhập thông tin, xác minh kết quả thành các hàm rõ ràng.
6. Kiểm thử một tài khoản: thiếu dữ liệu, sai mật khẩu, mạng lỗi, không tìm thấy nút, OTP một ô/nhiều ô, hết tài khoản. Sau đó mới tăng số máy và số tài khoản.

Các hậu tố ID trong tài liệu dùng để tìm đúng card trong JSON. Không coi đây là xác nhận bản đang chạy trên server 192.168.100.6 giống bản cục bộ; nếu server đã có 222 card thì cần xuất bản đó để nối dây chính xác theo phiên bản.
