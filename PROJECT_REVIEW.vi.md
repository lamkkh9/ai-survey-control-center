# Nhận xét dự án TikTok Auto View Control Center

Ngày rà soát: 13/10/2026. Phạm vi: mã nguồn backend, frontend, Android, cấu hình chạy/build, hợp đồng kịch bản, dữ liệu kịch bản mẫu và các test hiện có. Không đọc nội dung tài khoản trong database, không chạy automation trên TikTok, không coi APK hay thư viện phụ thuộc là mã nguồn cần review.

Đánh giá: dự án đã có một MVP gồm nhiều thành phần thật sự kết nối với nhau. Giá trị nổi bật là trình soạn kịch bản dạng đồ thị và việc đưa đồ thị đó xuống thiết bị. Khoảng cách lớn nhất hiện tại nằm ở sự tương thích giữa trình soạn và bộ chạy, tính đúng của dữ liệu và bảo vệ tài khoản. Chưa đủ bằng chứng để kết luận hệ thống hoạt động ổn định trên nhiều thiết bị hoặc phù hợp để mở công khai.

## Những gì đã xây dựng

- Backend FastAPI gồm API thiết bị, tài khoản, video, cấu hình, kịch bản và công cụ cập nhật view. SQLAlchemy quản lý dữ liệu; mặc định SQLite, có nhánh cấu hình URL database khác. Backend phục vụ bản build React và có scheduler đánh dấu thiết bị IDLE/OFFLINE.
- Dashboard React có màn tổng quan, thiết bị, tài khoản, video, cấu hình và kịch bản. Có import hàng loạt, lọc/tìm kiếm, đổi tên thiết bị, gán tài khoản và thống kê view theo các khoảng thời gian.
- Trình soạn kịch bản có 35 loại action, node/edge, các cổng điều kiện/lỗi, pan/zoom, cấu hình card, biến, lấy dữ liệu JSON, kiểm tra trước khi lưu, chuyển đổi định dạng cũ và cơ chế nhận biết thay đổi chưa lưu.
- Android dùng Kotlin/Compose, ViewModel/StateFlow, OkHttp và Accessibility Service. Có overlay, log giới hạn 500 dòng, nhận cấu hình/tài khoản, cache kịch bản và bộ chạy đồ thị. Ngoài kịch bản động còn có các luồng mặc định cho xem video, lướt feed, dọn RAM và kiểm tra tài khoản.
- Worker Python đọc số view từ TikWM và gửi về backend; có timeout, xử lý lỗi và nghỉ khi lỗi liên tiếp.
- Có công cụ sinh contract, JSON Schema và test vectors từ App.jsx; 3 file JSON kịch bản hiện có đều ở schemaVersion 2.

## Điểm tốt

1. **Có tư duy về hệ thống và người vận hành.** Bạn đã nối giao diện quản trị, server và thiết bị, đồng thời xử lý nhiều tình huống sử dụng như chọn app, đăng ký thiết bị, cache offline, log và overlay.
2. **Thiết kế kịch bản có cấu trúc.** Config tách khỏi mô tả, có schemaVersion, quy tắc biến, cổng rẽ nhánh và đường lỗi. Đây là nền tảng để mở rộng một cách có kiểm soát.
3. **Editor có nhiều chi tiết hữu ích.** Các trường cấu hình được mô tả bằng schema; có migration, cảnh báo biến chưa gán, kiểm tra vòng lặp, biến trùng và tên kịch bản trùng. Trạng thái chưa lưu được theo dõi bằng snapshot.
4. **Có ý thức về độ ổn định.** Session database được đóng, SQLite có WAL/busy timeout, worker có timeout và xử lý lỗi; frontend có memoization và tránh gọi thống kê khi tab bị ẩn.
5. **Hợp đồng được sinh từ mã nguồn.** JSON Schema và test vectors hiện tại khớp dữ liệu sinh lại. Điểm còn thiếu là dùng chúng để kiểm chứng bộ chạy Android độc lập.

## Vấn đề ưu tiên cao

### 1. Tài khoản và quyền điều khiển chưa được bảo vệ đầy đủ

`/account/list` trả mật khẩu và khóa 2FA mà chỉ phụ thuộc get_db. `/device/get-config/{device_id}` cũng trả các thông tin này cho người biết ID thiết bị. Các API import tài khoản, cập nhật view, cập nhật trạng thái tài khoản và tạo/sửa kịch bản thiếu xác thực tương ứng. Đặt ADMIN_API_KEY chỉ bảo vệ các route đã gắn verify_admin_key, không bảo vệ các route còn lại. Web cũng chưa gửi X-Admin-Key trong helper request.

Mật khẩu/2FA đang lưu dạng văn bản. Android gửi secret 2FA đến URL của 2fa.live và có chế độ log toàn bộ response get-config. Manifest cho phép HTTP; URL server mặc định cũng là HTTP.

Hệ quả: người truy cập được API có thể lấy thông tin đăng nhập hoặc thay đổi dữ liệu; bật khóa admin hiện tại còn làm một số thao tác web lỗi vì web chưa có luồng cung cấp khóa. Nên có xác thực cho admin, định danh/token riêng cho thiết bị, quyền truy cập theo thiết bị, mã hóa bí mật cần sử dụng lại, che bí mật trong log và tạo TOTP tại máy thay vì gửi secret ra dịch vụ ngoài. Không dùng hash một chiều cho mật khẩu bên thứ ba nếu ứng dụng cần lấy lại để đăng nhập.

Nguồn: [security.py](C:/Users/admin/Desktop/tiktok-autoview-backend/app/security.py:14), [accounts.py](C:/Users/admin/Desktop/tiktok-autoview-backend/app/routers/accounts.py:31), [devices.py](C:/Users/admin/Desktop/tiktok-autoview-backend/app/routers/devices.py:138), [DeviceRepository.kt](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/network/DeviceRepository.kt:409), [api.js](C:/Users/admin/Desktop/tiktok-autoview-backend/src/utils/api.js:1).

### 2. 11/35 loại card trên web chưa có nhánh thực thi Android

Các loại thiếu: AI_OCR, TEMPLATE_MATCH, CHECK_PIXEL, GET_FOREGROUND_PACKAGE, CLEAR_APP_CACHE, KILL_ALL_APPS, LOOP_FOR, SPLIT_TEXT, SET_PROXY, CLEAR_PROXY, PARSE_JSON.

ScriptRunner gặp kiểu không nhận diện thì ghi log bỏ qua và đặt actionSuccess = true. Như vậy người dùng có thể lưu một kịch bản hợp lệ trên web nhưng trên máy các bước quan trọng bị bỏ qua. 24 loại còn lại có nhánh xử lý rõ ràng; con số này không có nghĩa cả 24 đã chạy đúng hợp đồng.

Nên công bố danh sách khả năng thực thi của app cho web, chặn chạy loại không hỗ trợ và đi nhánh lỗi thay vì báo thành công. Ưu tiên hoàn thiện các card dữ liệu/logic trước khi tăng thêm số tính năng.

Nguồn: [ACTION_LIBRARY](C:/Users/admin/Desktop/tiktok-autoview-backend/src/App.jsx:59), [ScriptRunner.kt](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/engine/ScriptRunner.kt:632).

### 3. HTTP_REQUEST chưa khớp hợp đồng

Web lưu headers thành danh sách {name, value}; Android ép sang Map nên bỏ các header đó. Web dùng responseVar, statusVar, extract và timeoutMs; engine hiện chỉ gán saveToVar và dùng timeout cố định. Runner bỏ qua kết quả HttpResponse và đánh dấu thành công kể cả HTTP 4xx/5xx. Nó cũng chưa ánh xạ kết quả thành THANH_CONG/THAT_BAI như editor.

Hệ quả: request có thể thiếu Authorization/header, không lấy được dữ liệu phản hồi và tiếp tục nhánh thành công khi server từ chối. Đây là điểm nghẽn cho các kịch bản lấy account/video từ API.

Nguồn: [HTTP_REQUEST trên web](C:/Users/admin/Desktop/tiktok-autoview-backend/src/App.jsx:682), [engine HTTP](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/engine/AutomationEngine.kt:991), [runner HTTP](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/engine/ScriptRunner.kt:417).

### 4. CALL_SCENARIO/RETURN có lỗi chuyển luồng

Nhánh gọi subroutine và RETURN gán currentNode mới rồi dùng continue. Nhưng continue đang áp dụng cho vòng retry bên trong. Khi thoát vòng retry, dòng chuyển node cuối bước lại ghi đè currentNode dựa trên node cũ. Vì vậy gọi hàm con có thể đi luôn nhánh sau lời gọi và RETURN có thể không quay lại đúng chỗ.

Gọi kịch bản ngoài tăng stackDepth nhưng chưa dùng nó để chặn đệ quy; giới hạn callStack.size không đếm các lời gọi ngoài này. Runner con trả Unit, nên lỗi dừng trong kịch bản con có thể bị lời gọi cha ghi nhận là hoàn thành.

Đây là kết luận từ đọc luồng điều khiển; chưa chạy tái hiện trên Android. Nên tách kết quả thực thi thành chuyển node, gọi, trả về, lỗi hoặc kết thúc, rồi dùng một chỗ duy nhất để chuyển luồng.

Nguồn: [RETURN](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/engine/ScriptRunner.kt:474), [gọi subroutine](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/engine/ScriptRunner.kt:548), [chuyển node cuối bước](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/engine/ScriptRunner.kt:683).

### 5. Biến và kiểu dữ liệu giữa web/app còn lệch

FlowParser chỉ lấy nodes/edges, không nạp variables của document và không kiểm tra schemaVersion. Service chỉ nạp các biến hệ thống được viết sẵn; alias two_fa có trên web nhưng service nạp twoFa và 2fa. Các action như TAP/LAUNCH_APP/ADB/OVERLAY chưa thay biến một cách thống nhất.

Web lưu nhiều số dưới dạng chuỗi; engine ở nhiều chỗ ép Number nên timeout, duration hay thời gian gõ nhập trên web bị thay bằng mặc định. Thời gian wait ngẫu nhiên được chọn lúc parse, nên một node lặp lại dùng cùng thời gian đã chọn. Biến chưa có giá trị trên Android thành chuỗi rỗng, trong khi hàm tham chiếu web báo lỗi. IF và While còn khác cách xử lý các toán tử chuỗi startsWith/endsWith.

Nên có một bước resolve config theo context tại thời điểm chạy từng node, kiểm tra kiểu/giới hạn sau resolve, đồng thời nạp đầy đủ variables và từ chối version không hỗ trợ.

Nguồn: [FlowParser](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/engine/ScriptRunner.kt:48), [nạp biến hệ thống](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/service/AutoClickService.kt:281), [TYPE_TEXT](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/engine/AutomationEngine.kt:296), [resolve/compare](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/engine/AutomationEngine.kt:1919).

### 6. Gán tài khoản cho thiết bị có thể giao nhầm

Backend dùng LIKE %device_id% và cả tên thiết bị để lấy tài khoản. Với dữ liệu giả, tài khoản gán DEV_10 được trả cho DEV_1. Tên trùng hoặc ID chứa ký tự wildcard làm việc khớp dữ liệu càng khó kiểm soát.

Nên lưu khóa ngoại tới bản ghi Device, dùng quan hệ rõ ràng; nếu một tài khoản được giao nhiều máy thì dùng bảng liên kết.

Nguồn: [điều kiện gán tài khoản](C:/Users/admin/Desktop/tiktok-autoview-backend/app/routers/devices.py:160).

### 7. Handler SPA không giới hạn đường dẫn trong dist

Handler ghép full_path trực tiếp vào DIST_DIR rồi trả FileResponse nếu file tồn tại. Kiểm tra hàm tách biệt với ../main.py cho thấy nó chọn main.py nằm ngoài dist. Trên Windows còn phải xử lý dấu phân cách backslash.

Đã xác nhận hành vi chọn đường dẫn của handler; chưa kiểm tra chuỗi request xuyên proxy/server triển khai thực tế. Nên resolve đường dẫn và kiểm tra nó nằm trong thư mục dist trước khi phục vụ file, hoặc giới hạn rõ tài nguyên tĩnh.

Nguồn: [serve_react_app](C:/Users/admin/Desktop/tiktok-autoview-backend/main.py:74).

## Vấn đề dữ liệu và trải nghiệm

### 8. Video trùng và thống kê chưa có định nghĩa thống nhất

- Video.video_id không unique; import cùng link hai lần tạo hai row. Update theo video_id dùng first() chỉ cập nhật row đầu. Kiểm tra giả cho kết quả [20, 0]. Log chung video_id có thể còn làm thống kê đếm trùng.
- Worker gọi update-views, route này tạo ViewLog nhưng không cập nhật DailyViewsLog. Route update-real-views tạo DailyViewsLog nhưng không tạo ViewLog. Hai đường cập nhật dẫn tới hai nguồn thống kê không nhất quán.
- target_views đang được so với tổng play_count công khai. Nếu mục tiêu nghiệp vụ là tăng thêm N view, cần lưu baseline riêng; nếu mục tiêu là đạt tổng N thì cách so hiện tại phù hợp. Số tăng công khai không chứng minh đó là số view do hệ thống tạo ra.
- Các URL có query/short link chưa có bước chuẩn hóa ID đáng tin cậy; backend hiện lấy đoạn cuối sau dấu /.
- API speed-stats chạy 4 truy vấn log cho mỗi video, tức 4N+1 truy vấn mỗi lần gọi; thiếu snapshot trước mốc thời gian thì bỏ đóng góp video đó.

Nguồn: [model video](C:/Users/admin/Desktop/tiktok-autoview-backend/app/models.py:60), [update-views](C:/Users/admin/Desktop/tiktok-autoview-backend/app/routers/videos.py:187), [speed-stats](C:/Users/admin/Desktop/tiktok-autoview-backend/app/routers/videos.py:226), [update-real-views](C:/Users/admin/Desktop/tiktok-autoview-backend/app/routers/tools.py:24).

### 9. Cập nhật cấu hình một phần ghi đè dữ liệu không gửi lên

UpdateSettingRequest đặt default cho các trường. Chỉ gửi video_load_delay = 9 vẫn đặt lại open_link_delay từ 99 thành 5 và xóa default_scenario_id thành None. UI hiện gửi đầy đủ nên không phải mọi lần lưu web đều gây lỗi này, nhưng API không giữ đúng các trường bị bỏ qua.

Nên phân biệt trường không gửi với null được gửi rõ ràng, dùng model_fields_set hoặc model_dump(exclude_unset=True), rồi validate cấu hình cuối cùng sau khi ghép.

Nguồn: [UpdateSettingRequest](C:/Users/admin/Desktop/tiktok-autoview-backend/app/routers/settings.py:11), [update_setting](C:/Users/admin/Desktop/tiktok-autoview-backend/app/routers/settings.py:56).

### 10. Giao diện có thể báo sai trạng thái

- Import account bắt lỗi bên trong syncSaveAccounts nhưng không ném lại. handleImport vẫn xóa nội dung và hiện thông báo thành công dù request thất bại.
- Đổi tên/xóa thiết bị cập nhật UI trước; khi server lỗi chỉ console.error, không hoàn tác. Tên trong localStorage còn ưu tiên hơn tên server nên có thể che việc lưu thất bại.
- Devices/accounts/videos tải lúc mount App hoặc sau thao tác, chưa tự làm mới theo thay đổi từ Android/worker. Chỉ thống kê tốc độ có polling 10 giây, nên các ô tổng quan và danh sách vẫn có thể cũ.
- Nút Chạy Thử chưa có onClick. Chat AI chỉ setTimeout rồi trả câu nói đã cập nhật, không gọi model hay sửa graph.

Nguồn: [import accounts](C:/Users/admin/Desktop/tiktok-autoview-backend/src/components/AccountsScreen.jsx:16), [DevicesScreen](C:/Users/admin/Desktop/tiktok-autoview-backend/src/components/DevicesScreen.jsx:14), [tải dữ liệu](C:/Users/admin/Desktop/tiktok-autoview-backend/src/App.jsx:2079), [AI chat](C:/Users/admin/Desktop/tiktok-autoview-backend/src/App.jsx:2556), [Chạy Thử](C:/Users/admin/Desktop/tiktok-autoview-backend/src/App.jsx:2909).

### 11. Theo dõi thiết bị và cấu hình chạy còn chưa hoàn chỉnh

Register thiết bị đã tồn tại đổi ACTIVE nhưng không làm mới last_active_at; scheduler có thể đánh dấu lại theo timestamp cũ. Không thấy heartbeat định kỳ riêng trong client. Backend lấy setting mới nhất trong get-config, nhưng UI đọc bản đầu tiên và cập nhật ID 1. Hai phía có thể dùng cấu hình khác nhau nếu có nhiều bản ghi.

runDefaultScript nhận scenario từ server rồi chỉ ghi log, vẫn chạy luồng mặc định. Kịch bản động được chạy qua chọn kịch bản cache trong Dev Mode. Vì thế chọn default_scenario_id ở web chưa đủ để app mặc định thực thi document đó. Không thấy API gán scenario_id cho từng thiết bị hoặc giao lệnh start/stop từ dashboard.

rest_time_minutes và max_views_per_video có trong cấu hình nhưng không thấy sử dụng trong service; viewsBeforeRest được dùng làm số vòng. Cần làm rõ và thực thi đúng ý nghĩa các trường trước khi coi cấu hình là cam kết hành vi.

Nguồn: [register](C:/Users/admin/Desktop/tiktok-autoview-backend/app/routers/devices.py:115), [setting lấy cho máy](C:/Users/admin/Desktop/tiktok-autoview-backend/app/routers/devices.py:167), [scenario mặc định](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/service/AutoClickService.kt:412), [vòng chạy](C:/Users/admin/Desktop/tiktok-autoview-backend/app_auto_android/xem_video/app/src/main/java/com/example/xem_video/service/AutoClickService.kt:573).

## Kiến trúc và bảo trì

- App.jsx 3.298 dòng; AutoClickService.kt 2.910 dòng; AutomationEngine.kt 1.956 dòng; ScriptRunner.kt 772 dòng. UI, dữ liệu, luật runtime và logic nghiệp vụ tập trung ở vài file rất lớn. Nên tách core scenario/validator/contract khỏi UI; tách từng action handler và giữ service tập trung vào lifecycle/overlay.
- Backend lưu kịch bản ở cả DB và file. Commit DB trước ghi file nên lỗi file tạo trạng thái lệch; sync file chỉ thêm bản chưa có, không cập nhật bản đã tồn tại. Catch lỗi sync không rollback session, có thể ảnh hưởng các file sau. Nên xác định một nguồn chính, file là export/backup hoặc dùng quy trình đồng bộ có phục hồi.
- Validation server nhận type/config/port khá tự do. Kiểm tra giả đã nhận UNKNOWN cùng edge trỏ tới node không tồn tại. Cần validate graph ở server, không chỉ trên UI.
- SQLite chưa bật foreign_keys; giá trị -1 đang được dùng trong trường khai báo ForeignKey tới Scenario. Cần biểu diễn chế độ dùng mặc định bằng field riêng nếu triển khai database có kiểm tra FK.
- create_all không thay thế migration. schema.sql còn thiếu scenario_id/default_scenario_id và enum video thiếu BANNED so với runtime. Có hai model Account/TikTokAccount dễ gây nhầm.
- Scheduler được start khi import main.py: reload hoặc nhiều worker có thể tạo nhiều scheduler. Nên quản lý vòng đời rõ ràng và bảo đảm chỉ một tiến trình làm việc định kỳ.
- Lệnh shell Android chạy bằng quyền process app; không thấy tích hợp executor có quyền ADB/root/Shizuku. Không thể suy từ tên ADB_COMMAND rằng các lệnh quản trị thiết bị thực sự có quyền chạy. Chưa có timeout tiến trình shell; việc đọc stdout/stderr nối tiếp cũng có nguy cơ treo khi lượng output lớn.
- requirements.txt chưa khóa phiên bản; chưa có README vận hành, migration và test nghiệp vụ/CI trong tập file rà soát. Test Android chuẩn hiện tại vẫn là bài 2+2=4 và kiểm tra package mẫu. Các file Patch.kt/Patch2.kt/RegexTest.java/test.js là thử nghiệm rời, chưa thành bộ regression test.
- Hướng dẫn contract vẫn nhắc tools/gen-contract.mjs trong khi file nằm ở src; tài liệu còn nói server chưa có API scenario dù router đã triển khai. Các phần tự sinh khớp, phần giải thích thủ công cần cập nhật.
- Tailwind được nạp từ CDN ở index.html nên giao diện còn phụ thuộc mạng ngoài khi mở trang; build CSS nội bộ sẽ giúp bản triển khai tự chủ hơn.

## Kiểm chứng đã làm

1. Build frontend bằng npm run build -- --outDir .review-build: thành công, 1.889 module; bundle JS 372,93 kB, gzip 111,78 kB.
2. Parse cú pháp Python: 12 file main/worker/app đều hợp lệ.
3. Thực thi các hàm backend với SQLite in-memory và dữ liệu giả: xác nhận giao nhầm account DEV_10 sang DEV_1, reset cấu hình bị bỏ qua, video trùng chỉ update row đầu, hai đường thống kê ghi log không thống nhất và schema nhận graph sai.
4. Kiểm tra dependency route: các endpoint account list/import, device config và update view không có dependency xác thực.
5. Đối chiếu thư viện web với when(nodeType) của runner: 35 loại, 24 có case và 11 thiếu. Đây là kiểm tra cấu trúc mã, không phải test chạy Android.
6. Tách handler SPA khỏi main để kiểm tra chọn đường dẫn: ../main.py được chọn ngoài dist. Không khởi động scheduler hay server của dự án.
7. Sinh lại contract vào thư mục tạm: hoàn thành, 35 loại card/18 nhóm test vectors; JSON Schema và test vectors khớp bản trong src. Lần đầu sandbox chặn quyền đọc; lần chạy được cấp quyền đã thành công.

Chưa build/test Android, chưa chạy trên thiết bị thật, chưa kiểm thử tải/đồng thời, chưa xác minh hành vi TikWM/2fa.live hay số view thực tế. Build thành công chỉ xác nhận frontend đóng gói được. Database thật không bị mở để đọc dữ liệu nhạy cảm; không sửa mã ứng dụng trong lần review này. Các file build/check tạm được dọn sau rà soát.

## Thứ tự nên làm tiếp

1. Bảo vệ API và bí mật tài khoản; sửa phục vụ đường dẫn tĩnh, gán account và thao tác cập nhật sai dữ liệu.
2. Chốt danh sách card thực sự hỗ trợ; sửa CALL/RETURN, biến, kiểu số và HTTP_REQUEST. Card chưa làm phải bị chặn hoặc báo lỗi rõ.
3. Tạo regression test Android từ test vectors và các graph tối thiểu: START → LOG → END; LOOP_FOR; HTTP thành công/thất bại; SUB_START → RETURN; gọi kịch bản con lỗi; biến thiếu; timeout; stop/cancel.
4. Thống nhất định nghĩa view/baseline và hai đường cập nhật; chuẩn hóa video ID, unique/index, trạng thái, heartbeat và việc giao kịch bản.
5. Làm giao diện báo đúng kết quả, refresh dữ liệu, rồi tách file, bổ sung migration, README, dependency lock và CI.

Nhận xét về phần bạn đã làm: bạn đã thể hiện khả năng ghép nhiều công nghệ và chuyển quy trình vận hành thành công cụ có giao diện. Điểm cần nâng lên là kiểm chứng tính đúng xuyên suốt giữa các thành phần. Hoàn thiện luồng từ lưu một kịch bản đến chạy đúng trên thiết bị và trả về kết quả sẽ tạo nhiều giá trị hơn việc tiếp tục thêm card vào thư viện.
