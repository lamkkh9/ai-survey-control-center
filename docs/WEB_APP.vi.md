# Chức năng web, card no-code và Android

Tài liệu đối chiếu source hiện tại, không coi sự có mặt của một card trên
web là bằng chứng card đã được kiểm thử thành công trên mọi thiết bị.
Tài liệu API đầy đủ: [API.vi.md](API.vi.md). Từng khóa cấu hình, mặc định,
lựa chọn và ý nghĩa: [SCENARIO_CONTRACT.md](../src/SCENARIO_CONTRACT.md).

## Trang tổng quan

- Tổng máy đang ACTIVE, tài khoản LIVE/trống trạng thái, tài khoản lỗi.
- Danh sách video còn thiếu view, tổng view cần bổ sung, tiến độ tổng.
- Danh sách tối đa 5 video COMPLETED từ dữ liệu đang hiển thị.
- View tăng 5/15/30/60 phút từ video/speed-stats. Web gọi mỗi 10 giây khi
  tab đang hiển thị; không phải dữ liệu đẩy qua WebSocket.
- Tiến độ tổng dùng tổng current_views/target_views, làm tròn và chặn
  hiển thị tối đa 100%. Số view là số liệu server lưu, không đếm trực tiếp
  từng giây xem trên điện thoại.

## Trang thiết bị

- Hiển thị ID database, mã máy, tên, pin và ACTIVE/IDLE/OFFLINE.
- Đổi tên và xóa bản ghi máy qua API. Không có nghĩa là gỡ app hoặc xóa
  dữ liệu điện thoại.
- Máy đăng ký từ Android. ACTIVE thể hiện liên hệ gần đây, không phải
  đang thực hiện kịch bản.
- Endpoint đổi tên/xóa dùng ID database số, app lấy cấu hình dùng mã máy
  chuỗi. Tên trùng không phải khóa nhận diện.

## Trang tài khoản

- Nhập nhiều dòng `username|password|2FA`; đồng bộ theo username.
- Hiển thị/sửa thông tin theo ô, gán máy bằng lựa chọn thiết bị.
- Tìm kiếm, lọc trạng thái, lọc theo máy/máy chưa gán/máy không còn tồn
  tại. Nhóm khóa gồm DIE và BANNED; trạng thái khác/trống vẫn có thể lọc.
- Chọn từng tài khoản, chọn tất cả dòng đang hiển thị, bỏ chọn. Đổi bộ
  lọc giữ lựa chọn cũ, gồm cả tài khoản bị ẩn; web báo số đã chọn bị ẩn.
- Xóa tập đã chọn. Chia đều tập đã chọn cho các máy được chọn, xem trước
  số nhận, gán vòng tròn. Không tự cân bằng toàn bộ tài khoản hiện có.
- Import cập nhật mật khẩu/2FA khi giá trị gửi khác rỗng; gửi rỗng không
  xóa secret cũ. Sửa username chưa phải thao tác rename tài khoản theo ID:
  backend import tra username, tên mới có thể tạo bản ghi khác.
- Dữ liệu account/list và get-config chứa thông tin đăng nhập. Mẫu tài
  liệu chỉ dùng dữ liệu giả.

## Trang video

- Nhập nhiều dòng `URL|View cần thêm`, mỗi dòng tạo một video; chưa loại trùng.
- Khi thêm, backend gọi TikWM lấy view hiện tại và mã video (hỗ trợ link rút gọn).
  Lưu `initial_views` (view lúc nhập), `requested_views` (view cần thêm),
  `target_views = initial_views + requested_views` (view cần đạt).
  `current_views` được tool cập nhật; khi >= target_views thì COMPLETED.
  Mốc ban đầu và mục tiêu không thay đổi theo những lần kiểm tra sau.
  Nếu không lấy được view, web báo dòng lỗi và giữ nội dung nhập; cả lô chưa được lưu,
  không thay lỗi bằng 0. View 0 chỉ được lưu khi dịch vụ trả số 0 hợp lệ.
- Tìm theo URL/mã video, lọc trạng thái; xem view hiện tại, mục tiêu,
  tiến độ, thời gian tạo/hoàn thành; xóa video theo ID database.
- Tool check view đọc video/uncompleted → gọi TikWM → báo tổng view về
  video/update-views. App xem video không tự cộng một view vào database.
- PROCESSING đang xử lý; COMPLETED đạt mục tiêu; BANNED do báo cáo tool;
  NOT_FOUND chỉ xuất hiện trong batch-status khi không tìm thấy ID.

## Trang cấu hình

- Chờ trước mở link, chờ tải video, thời gian xem min/max dùng **giây**.
- rest_time_minutes dùng **phút**. Chỉ việc lưu cấu hình không bảo đảm
  mọi luồng mặc định thực hiện bước nghỉ; card no-code có timing riêng.
- views_before_rest/max_views_per_video là thông số lưu cho mã mặc định,
  không tự ghi đè giới hạn FOR/WHILE hoặc target_views từng video.
- Chọn kịch bản mặc định toàn cục: null chưa chọn, -1 mã mặc định Kotlin,
  ID dương document no-code. Không phải bản mẫu no-code ID 5.
- Web hiện đọc bản Setting đầu tiên, Android get-config đọc ID lớn nhất;
  khi có nhiều bản ghi cần hiểu sự khác biệt này.

## Trình soạn kịch bản

- Chọn kho lưu server hoặc trình duyệt; tạo mới, mở, đổi tên, lưu bản
  nháp. Kho trình duyệt không tự đồng bộ cho Android.
- Kéo card từ thư viện, di chuyển card, pan/zoom/reset canvas, mở cấu
  hình bằng double click, đặt tên hoạt động, xóa card/dây và nối cổng.
- Mỗi cổng ra tối đa một dây. TRUE/FALSE là nhánh điều kiện; LAP là thân
  vòng, XONG là thoát vòng. ERROR là ngoại lệ, không phải FALSE.
- Tạo/sửa biến, chọn biến trong ô nhập; biến hệ thống luôn có sẵn, không
  cho sửa/xóa trên web. Biến do card tạo được bổ sung khi lưu.
- Kiểm tra cấu hình, tên biến, JSON path và dây thực thi trước khi chạy;
  card có vấn đề được đánh dấu để chọn/focus. Cho phép lưu graph nháp.
- Lưu server có expectedUpdatedAt để phát hiện sửa đồng thời; 409 giữ
  bản nháp. Nút “Lưu & Phát Hành” lưu document, không tự chạy Android.
- “Chạy Android” lưu document → chọn device_id → runs/start → poll kết
  quả mỗi 3 giây, tối đa khoảng 10 phút. Hết thời gian web chờ không tự
  hủy run. “Dừng lượt chạy” gửi CANCELLED, app cần nhận trạng thái để dừng.
- “Mẫu E2E” tải bản ví dụ làm việc. API mới không có thao tác xóa kịch
  bản; không nên suy ra chức năng xóa từ chức năng xóa card.
- Log trong web là log editor/gửi chạy/kết quả server. Log từng card
  thật hiện ở app; API run không stream toàn bộ log máy.
- AI OpenAI/Gemini: mô tả yêu cầu, gửi lịch sử và tùy chọn ngữ cảnh, xem
  câu hỏi/cảnh báo, áp dụng bản nháp rồi chỉnh/lưu. AI chưa thao tác card
  dần theo thời gian thực như người kéo thả; bản graph được áp dụng sau
  khi phản hồi hoàn tất. Không tự lưu/chạy bản AI.

## Ý nghĩa cấu trúc document

- schemaVersion=2; id là ID server hoặc null khi bản mới; name là tên.
- nodes[].id là khóa card; type là lệnh; title là tên hoạt động trong
  log. category/desc/extra phục vụ giao diện; x/y là vị trí canvas web.
- nodes[].config là thông số lệnh, khác vị trí canvas.
- edges[].from/to là ID card; fromPort là cổng ra; edges[].id là khóa dây.
- variables[].name tên biến, type loại biến, value chuỗi giá trị ban đầu.
- Static có giá trị đầu vào; Runtime nhận giá trị lúc chạy; Dynamic
  Account là loại có trong contract. Danh sách tài khoản thật do app nạp,
  không dựa vào nhãn loại biến để tự lặp qua từng account.
- updatedAt là metadata graph; updated_at của API là phiên bản server
  dùng gửi lại ở expectedUpdatedAt khi update.

## Biến mặc định luôn có

- selected_tiktok_apps/selected_apps/tiktok_apps: JSON array package
  Android được người dùng chọn trên app, không phải tất cả app đã cài.
- accounts/accounts_json: JSON array toàn bộ tài khoản được giao cho
  máy, gồm id,username,password,twoFa,two_fa,status; không chỉ LIVE.
- raw_accounts/account_usernames: JSON array username, giữ dòng trùng.
- username/password/twoFa/two_fa: thông tin tài khoản đầu tiên hoặc rỗng.
  Card lấy JSON có thể ghi đè chúng trong lần chạy.
- server_ip: origin đã thêm http/https, bỏ slash cuối; ghép thêm /api/v1.
- device_id/device_name: mã và tên máy; battery: pin dạng giá trị dùng
  được trong biến. Biến không cần dùng vẫn được app nạp.
- settings/settings_json: JSON snapshot cấu hình get-config đã được app
  parse; gồm open_link_delay,video_load_delay,watch_time_min,watch_time_max,
  rest_time_minutes,views_before_rest,max_views_per_video,default_scenario_id.
  default_scenario_id null/thiếu trong API hiện được model app parse thành
  -1; biến này không giữ nguyên null của response.
- Các khóa settings trên cũng có biến cùng tên. Thời gian gốc giữ đơn vị
  server: open_link_delay/video_load_delay/watch_time_min/watch_time_max
  là giây; rest_time_minutes là phút; hai ngưỡng view là số đếm.
- open_link_delay_ms/video_load_delay_ms/watch_time_min_ms/watch_time_max_ms
  là giây ×1000; rest_time_ms là phút ×60000. Dùng biến *_ms trong ô chờ
  của card, không đưa trực tiếp giá trị giây/phút vào ô mili giây.

Ví dụ card Mở app: chờ trước min=`{{open_link_delay_ms}}`, chờ sau
min=`{{video_load_delay_ms}}`. Card LOG sau khi mở video có waitAfter
random=true, min=`{{watch_time_min_ms}}`, max=`{{watch_time_max_ms}}` để
chờ xem theo cấu hình server. App lấy cấu hình mới trước mỗi lần chạy và
nạp lại các biến dù document không khai báo/dùng. Việc nạp biến không tự
thêm bước nghỉ hoặc tự thay timing card đã được người dùng nhập.

Tham chiếu bằng `{{TEN_BIEN}}`, phân biệt chữ hoa/thường. Ô “Gắn biến”
nhập tên như `PASSWORD`, không nhập cả `{{PASSWORD}}`. Mảng/object là
JSON string. Biến khai báo nhưng chưa có giá trị có thể làm card lỗi.

## Trường cấu hình chung và kiểu giá trị

- waitBefore/waitAfter là {min,max,random}. min/max là **mili giây**,
  có thể chứa biến; random=false dùng min, true chọn trong khoảng. Chờ
  trước/sau không phải timeout tìm phần tử. Runner chờ sau khi thành công.
- locator={kind,value}; kind trên web mới có xpath,text,resourceId,
  resourceIdPattern. Accessibility ID đã bỏ khỏi bộ chọn; bản cũ vẫn
  có thể được migration giữ để đọc. value phải khớp phần tử app thực tế.
- XPath là tập cú pháp app hỗ trợ, không phải toàn bộ chuẩn XPath trình
  duyệt: tag, @text/@content-desc/@resource-id, equals/contains/starts-with/
  ends-with, điều kiện and. Cách xử lý index chưa đồng nhất giữa các hàm
  tìm phần tử; cần thử locator có index trên app. Không suy ra DOM web
  giống cây Android.
- point={x,y}; area={x1,y1,x2,y2}: tọa độ màn hình Android trong lệnh TAP,
  không dùng vị trí card trên canvas. Màn hình/rotation ảnh hưởng tọa độ.
- range={min,max}: đơn vị tùy card, thường ms. typeTime là delay gõ/dán;
  durationMs/holdMs/timeoutMs lần lượt vuốt/giữ/chờ tối đa.
- conditions=[{left,op,right}], joinOp=AND/OR. op gồm ==,!=,>,<,>=,<=,
  contains,startsWith,endsWith. Hai vế đều là số thì so số, còn lại so
  chuỗi. AND cần tất cả; OR cần ít nhất một điều kiện đúng.
- Kiểm tra rỗng: left=`{{PASSWORD}}`, op=`==`, right để trống hoàn toàn.
  Khác rỗng dùng `!=`. Không gõ hai ký tự dấu nháy `""` vào vế phải.
- extract=[{path,targetVar,condition?}]: đường dẫn JSON → biến đích;
  condition dùng các biến vừa lấy, không tự đọc JSON nếu left là path.
  Ví dụ left=`{{username}}`, không phải `[0].username`.
- Path mảng `[{{acc_so}}].password`, chỉ số từ 0; không dùng
  `[{{acc_so}}].[password]`. missingPath=empty gán rỗng nếu không tồn
  tại; error ném ERROR. Giá trị JSON null chuyển rỗng. sampleJson chỉ
  giúp chọn đường dẫn, không thay JSON nguồn thực thi.
- headers=[{name,value}] là header request; body chuỗi payload; không
  nhập object lồng làm header. targetVar/responseVar/statusVar/countVar/
  indexVar là tên biến đầu ra, không phải giá trị của biến.
- Cấu hình không áp dụng trong chế độ được chọn có thể được runner bỏ
  qua, ví dụ point/area khi TAP element, body khi GET/DELETE.

## Toàn bộ 36 loại card

Các trường cụ thể, mặc định, lựa chọn enum, cổng ra và ý nghĩa từng ô
được tự sinh từ App.jsx tại [contract](../src/SCENARIO_CONTRACT.md).
START là card hệ thống bổ sung, không nằm trong 36 loại thư viện.

- TAP: bấm element/điểm/vùng; single/double/hold. Element chỉ chọn phần
  tử hiện/enable ở cửa sổ hiện tại; không mượn vùng cha để bấm.
- SWIPE: vuốt hướng mặc định, tùy chỉnh điểm hoặc ngẫu nhiên.
- TYPE_TEXT: doClear/doType chọn xóa/nhập/cả hai; paste hoặc char.
- ELEMENT_EXISTS: phần tử hiện → TRUE, hết timeout → FALSE.
- GET_ELEMENT_TEXT: resultMode=first lấy một; all lấy tất cả phần tử
  thỏa locator, giữ text trùng và chuỗi rỗng, không thay bằng cả màn hình.
  first trả chuỗi; all ghi JSON array string vào targetVar. Có thể lấy
  text con bên trong node; không phải object thuộc tính đầy đủ của node.
  Không có phần tử đến timeout → ERROR, không phải mảng rỗng thành công.
- SCROLL_UNTIL: tìm và cuộn đến maxScrolls; THAY/KHONG_THAY/ERROR.
- AI_OCR: đọc chữ từ ảnh màn hình bằng OCR của app, không phải API chat AI.
- TEMPLATE_MATCH: ảnh mẫu cùng tỷ lệ, ngưỡng khớp; Android 9/10 đã ẩn
  chức năng nhập ảnh mẫu/cấp chụp màn hình theo lựa chọn sản phẩm.
- CHECK_PIXEL: đọc màu tại điểm và kiểm tra HEX/sai số.
- KEY_BACK/KEY_HOME/KEY_APP_SWITCH: phím hệ thống Back/Home/đa nhiệm.
- LAUNCH_APP: launchMode=app hoặc deeplink; package chỉ rõ app đích;
  deeplink URL tuyệt đối, không cần ADB_COMMAND.
- GET_FOREGROUND_PACKAGE: ghi package đang hiển thị vào targetVar.
- CLEAR_APP_DATA: qua UI Cài đặt, có thể mất phiên đăng nhập; phụ thuộc máy.
- CLEAR_APP_CACHE: qua UI Cài đặt, xóa cache theo điều khiển máy hỗ trợ.
- KILL_ALL_APPS: đóng qua đa nhiệm, không bảo đảm dừng dịch vụ nền.
- KILL_APP: thao tác force-stop qua UI Cài đặt, phụ thuộc Android/OEM.
- ADB_COMMAND: shell ở UID app, không có quyền ADB/root từ Accessibility.
- OVERLAY: cập nhật linePackage/lineVideoCount/lineStatus của khung nổi.
- LOG: ghi text vào log Android; từng bước còn có ID/type/title card,
  che giá trị bí mật được nhận diện. Hiện giữ 500 dòng cuối trong RAM,
  chưa lưu file bền vững hoặc tự upload log. Formatter chỉ tự gắn giờ,
  chưa tự gắn tên máy như mô tả thư viện card.
- COUNTER: targetVar, op gán/= hoặc +,-,*,/,% (chia dư); gán được chuỗi; + có thể nối
  chuỗi nếu một vế không phải số. Chia 0 hoặc phép số không hợp lệ → ERROR.
  Để kiểm tra chia hết mà giữ bộ đếm: COUNTER gán remainder={{job_number}},
  COUNTER remainder %= {{views_before_rest}}, IF {{remainder}} == 0.
  IF không tính biểu thức `%` viết trực tiếp trong vế trái. Giá trị chia
  phải khác 0; khởi tạo job_number trước vòng, không reset trước mỗi video.
- IF_COMPARE: điều kiện → TRUE/FALSE, không tự đọc trang Android.
- LOOP_FOR: count số vòng, indexVar tùy chọn, startAt 0/1. Nối card cuối
  thân quay về FOR; LAP chạy thân, XONG khi đủ vòng. count 0–100000.
- LOOP_WHILE: kiểm tra trước mỗi vòng; maxLoops 1–100000 trên web. Sai
  ngay từ đầu chạy 0 vòng; đạt giới hạn đi XONG. Tổng runner 100000 bước.
- SPLIT_TEXT: tách dòng và delimiter, gán fields[].varName theo vị trí;
  TRUE khi có dòng, HET_DONG khi hết. Giữ cursor riêng từng card/lần chạy.
- FILTER_LIST: source dòng/JSON array, blacklist/whitelist, excludeExact/
  excludeContains, trim/rỗng/minLength/unique; outputFormat jsonArray/lines,
  ghi targetVar và countVar nếu chọn.
- CALL_SCENARIO: hàm con cùng document hoặc kịch bản ngoài, truyền params,
  inheritVariables. Chế độ app thường không tự tải kịch bản ngoài chưa chọn.
- SUB_START: khai báo name hàm con duy nhất, không phải đầu luồng chính.
- RETURN: trở về caller; nằm ngoài hàm con thì lỗi.
- BREAK_LOOP: thoát vòng FOR/WHILE gần nhất đang chạy, xóa đếm vòng đó,
  tự theo XONG. Không nối cổng thành công; chỉ có ERROR. Không thoát vòng
  caller từ trong hàm con.
- END: kết thúc toàn bộ tiến trình, kể cả trong hàm con/vòng lặp.
- SET_PROXY: VPN toàn thiết bị không root, host/port/user/pass/proxyType.
  Cần người dùng đồng ý quyền VPN; HTTP tunnel chủ yếu TCP, SOCKS5 UDP
  còn tùy server. Không khẳng định VPN thực tế hoạt động chỉ vì card có mặt.
- CLEAR_PROXY: dừng VPN/proxy do app tạo.
- HTTP_REQUEST: GET/POST/PUT/DELETE; timeout 1–120000ms; giới hạn response
  4MB. 2xx → THANH_CONG, non-2xx/lỗi mạng → THAT_BAI; lỗi cấu hình hoặc
  extract strict → ERROR. responseVar toàn body, statusVar mã HTTP.
- PARSE_JSON: source JSON; TRUE khi parse/lấy thành công, LOI_JSON khi
  nguồn không phải JSON hợp lệ; lỗi path/strict missing → ERROR.

## Điều kiện Android và giới hạn xác minh

Android 9 trở lên, Accessibility cần bật. Bản cài mới Developer tắt;
9 lần chạm liên tiếp vào ô trạng thái kịch bản mới mở. Khi mở chọn kịch
bản trong app; khi khóa chạy theo web. Chuyển chế độ dừng lượt đang chạy.

Trong bảng Logs của Developer có công tắc **Ghi log phản hồi server**, mặc định tắt
và lưu theo máy. Tắt sẽ bỏ các dòng Response Server đang có, vẫn giữ log bước/lỗi.
Khi bật, nội dung được che thông tin nhạy cảm và rút gọn tối đa 8.000 ký tự mỗi dòng.

Android 9/10 chụp màn hình cần MediaProjection consent; UI xin quyền và
nhập ảnh mẫu hiện được ẩn, nên không coi card ảnh/OCR luôn dùng được ở
hai phiên bản này. Android mới có đường chụp qua Accessibility tùy API.
Các card dữ liệu, HTTP và vòng lặp có kiểm thử; trạng thái kiểm thử máy
thật và những nhánh chưa kiểm tra nằm trong SCENARIO_RUN_GUIDE.vi.md.

## Tài liệu/API và source

Swagger: `/docs`; ReDoc: `/redoc`; schema máy đọc: `/openapi.json`.
Bản schema được lưu trong [openapi.json](openapi.json), chỉ chứa mô tả
và cấu trúc API, không chứa tài khoản/thiết bị thật.
