"""Vietnamese descriptions for Swagger and the generated API reference.

Only documentation metadata is changed; request/response validation stays intact.
"""
OPERATIONS = {
    ('post', '/api/v1/tool/check-video-view'): ('Tool lấy view qua proxy trên backend', 'Khóa client/admin. Nhận URL HTTPS TikTok, backend dùng danh sách proxy Settings và bộ giới hạn chung rồi trả video_id/current_views. Không truyền bí mật proxy cho tool. Lỗi 502 giữ view cũ, không coi là 0/BANNED.'),
    ('get', '/api/v1/setting/view-proxies'): ('Thông tin danh sách proxy check view', 'Chỉ quản trị đọc số lượng, địa chỉ host:port và cờ có user/pass; không trả tài khoản hay mật khẩu. Không nằm trong cấu hình gửi Android/client.'),
    ('put', '/api/v1/setting/view-proxies'): ('Lưu danh sách proxy HTTP check view', 'Quản trị thay thế danh sách, mỗi dòng ip:port hoặc ip:port:user:pass; tối đa 200 proxy, bỏ dòng trống/trùng. Chuỗi rỗng xóa danh sách. Lưu file riêng .runtime, dùng chung backend/tool trên cùng máy, chọn lần lượt nhưng vẫn giới hạn một request/giây. Không trả lại bí mật.'),
    ('post', '/api/v1/video/import-jobs'): ('Nhập video và check view chạy nền', 'Quản trị gửi tối đa 500 dòng Link|View cần thêm và proxy_url HTTP(S) tùy chọn; trả 202 với id theo dõi. Bỏ trùng theo video_id, kiểm tra view trước khi lưu; tối đa 8 job chờ/đang chạy. Proxy không trả lại trong job. Giới hạn TikWM ít nhất 1 giây/request, retry tối đa 3 lần khi bị hạn chế.'),
    ('get', '/api/v1/video/import-jobs/{job_id}'): ('Tiến độ nhập video', 'Quản trị đọc QUEUED/RUNNING/SUCCEEDED/FAILED, checked/total/duplicates và result/error. Job ở RAM, restart trả 404; nhập lại sẽ bỏ video đã có. Không chứa cấu hình proxy.'),
    ('delete', '/api/v1/scenario/delete/{scenario_id}'): ('Xóa kịch bản', 'Quản trị xóa sau xác nhận của web; expectedUpdatedAt tùy chọn chống xóa bản đã sửa. Chặn nếu có lượt QUEUED/RUNNING hoặc kịch bản khác gọi tới. Bỏ gán Device và Setting mặc định, giữ snapshot lịch sử. File JSON và bản tên legacy chuyển vào kich_ban/.deleted để không bị đồng bộ nhập lại; một worker đồng bộ thao tác file/DB bằng khóa tiến trình.'),
    ('post', '/api/v1/monitor/{device_id}/input-mode'): ('Bật tắt điều khiển tay', 'Quản trị bật chế độ tay khi đang có hình mới; Android 1.4 tạm dừng kịch bản ở điểm an toàn và giữ trạng thái; tắt để tiếp tục. Đổi phiên xóa lệnh.'),
    ('post', '/api/v1/monitor/{device_id}/input'): ('Gửi thao tác từ xa', 'Quản trị gửi chạm/vuốt/nhập/Back/Home/Recents. Cần máy sẵn sàng và khung mới. Một lệnh mỗi lần, TTL 8 giây, không tự phát lại.'),
    ('get', '/api/v1/monitor/{device_id}/input-next'): ('Android nhận một lệnh', 'Token phát và X-Input-Epoch đúng phiên. Nhận một lần; mất phản hồi không phát lại. Android bật chế độ tay trước khi gọi.'),
    ('post', '/api/v1/monitor/{device_id}/input-result'): ('Android báo kết quả thao tác', 'Token và epoch riêng máy. Chỉ nhận kết quả của lệnh DISPATCHED, không giữ nội dung nhập sau hoàn thành.'),
    ('post', '/api/v1/monitor/{device_id}/watch'): ('Mở trình xem', 'Quản trị cấp vé xem riêng cho máy, hạn 120 giây; trả stream_url và trạng thái.'),
    ('post', '/api/v1/monitor/{device_id}/request'): ('Yêu cầu chia sẻ', 'Quản trị chọn source remote hoặc adb. Remote vẫn cần người dùng đồng ý MediaProjection trên điện thoại.'),
    ('get', '/api/v1/monitor/{device_id}/status'): ('Trạng thái theo dõi', 'Quản trị đọc nguồn phát, độ mới khung hình và trạng thái phiên.'),
    ('get', '/api/v1/monitor/{device_id}/logs'): ('Đọc log realtime', 'Quản trị lấy tối đa bộ đệm 1500 log, after là cursor đã nhận; cursor trả về chỉ tới log đã giao.'),
    ('post', '/api/v1/monitor/{device_id}/stop'): ('Dừng chia sẻ', 'Quản trị thu hồi token và xóa hình hiện tại; không dừng kịch bản tự động.'),
    ('get', '/api/v1/monitor/{device_id}/control'): ('Điện thoại đọc yêu cầu', 'Khóa client; trả requested, source và upload_token riêng cho máy. Chỉ dành nhóm thiết bị tin cậy dùng chung khóa.'),
    ('post', '/api/v1/monitor/{device_id}/bridge'): ('Mở cầu nối ADB', 'Khóa client; cấp token phát ADB cho máy đã đăng ký, từ chối nếu đang chia sẻ remote.'),
    ('post', '/api/v1/monitor/{device_id}/remote'): ('Điện thoại mở chia sẻ', 'Khóa client; cấp token remote trước hộp thoại xin phép hệ điều hành. Không tự cấp quyền quay màn hình.'),
    ('put', '/api/v1/monitor/{device_id}/frame'): ('Gửi khung hình', 'X-Monitor-Token riêng máy; JPEG tối đa 512 KB, lưu bộ nhớ tạm.'),
    ('post', '/api/v1/monitor/{device_id}/events'): ('Gửi log', 'X-Monitor-Token riêng máy; tối đa 100 sự kiện đã che bí mật. deviceId nếu có phải khớp máy.'),
    ('post', '/api/v1/monitor/{device_id}/publisher-stop'): ('Người phát dừng', 'X-Monitor-Token còn hiệu lực; thu hồi phiên hiện tại.'),
    ('get', '/api/v1/monitor/{device_id}/stream'): ('Luồng MJPEG', 'Vé ticket riêng máy từ watch, hạn 120 giây. Trình xem phải gia hạn; không dùng khóa quản trị trong URL.'),
    ('get', '/api/v1/device/list'): ('Danh sách thiết bị', 'Web đọc toàn bộ thiết bị. Trả mảng {id,device_id,device_name,name,status,battery}; name là bí danh của device_name.'),
    ('put', '/api/v1/device/update-name/{device_id}'): ('Đổi tên thiết bị', 'device_id trên đường dẫn này là Device.id số trong database, không phải mã Android. Body name là tên mới, group_name tùy chọn. Trả {status,message,name,group_name}. Header X-Admin-Key được kiểm tra khi server cấu hình khóa.'),
    ('post', '/api/v1/device/batch-group'): ('Gán nhóm cho nhiều thiết bị', 'Quản trị gán tên nhóm mới cho danh sách máy theo device_ids. Trả {status,updated_count,group_name}. Có kiểm tra X-Admin-Key.'),
    ('get', '/api/v1/device/groups'): ('Danh sách nhóm thiết bị', 'Quản trị đọc danh sách các nhóm thiết bị và số lượng máy trong nhóm. Có kiểm tra X-Admin-Key.'),
    ('post', '/api/v1/device/groups'): ('Tạo nhóm thiết bị mới', 'Quản trị tạo nhóm mới để phân loại máy, kiểm tra trùng tên. Trả {status,id,name}. Có kiểm tra X-Admin-Key.'),
    ('delete', '/api/v1/device/groups/{group_id}'): ('Xóa nhóm thiết bị', 'Quản trị xóa nhóm (không cho xóa Mặc định). Các máy thuộc nhóm bị xóa sẽ tự chuyển về Mặc định. Có kiểm tra X-Admin-Key.'),
    ('delete', '/api/v1/device/delete/{device_id}'): ('Xóa bản ghi thiết bị', 'device_id tại đây là Device.id số. Xóa bản ghi server, không gỡ app trên điện thoại. 404 nếu không có máy. Trả {status,message}. Có kiểm tra X-Admin-Key.'),
    ('post', '/api/v1/device/register'): ('Android đăng ký hoặc cập nhật pin', 'device_id là mã định danh Android. Máy mới: status=success,is_new=true; máy cũ: status=exist,is_new=false. data gồm id,device_id,device_name,status,battery. Máy cũ không đổi tên theo body; trạng thái chuyển ACTIVE. Không cập nhật last_active_at ở endpoint này.'),
    ('get', '/api/v1/device/get-config/{device_id}'): ('Android lấy cấu hình và một kịch bản được chọn', 'Tra bằng Device.device_id chuỗi; đồng thời cập nhật last_active_at/ACTIVE. Trả {status,device_info,settings,scenario,total_accounts,accounts}. accounts gồm id,username,password,two_fa,status, lọc theo assigned_device bằng mã hoặc tên máy cũ. scenario là null nếu chưa chọn; -1/use_app_default=true/document=null chạy mã mặc định; ID dương chứa document no-code. Ưu tiên máy rồi cấu hình toàn cục, không tự chọn kịch bản mới nhất. settings lấy bản ghi ID lớn nhất.'),
    ('get', '/api/v1/account/list'): ('Danh sách tài khoản cho web', 'Trả mảng {id,username,password,pass,two_fa,twoFA,assigned_device,assignedDevice,status}. pass=password, twoFA=two_fa, assignedDevice=assigned_device. Phản hồi có thông tin đăng nhập, không phải chỉ username.'),
    ('post', '/api/v1/account/batch-import'): ('Nhập hoặc đồng bộ tài khoản', 'accounts là mảng object tự do: username; pass hoặc password; twoFA hoặc two_fa; assignedDevice hoặc assigned_device; status. Thiếu username bỏ qua. Username có sẵn được cập nhật; pass/2FA rỗng không xóa giá trị cũ; gán máy và trạng thái vẫn cập nhật. status viết hoa, mặc định LIVE; máy mặc định Chưa gán. Trả {status,message}; số trong message là số dòng gửi, không nhất thiết số thêm mới.'),
    ('post', '/api/v1/account/distribute'): ('Chia đều tài khoản đã chọn cho máy', 'account_ids là ID số của tài khoản; device_ids là mã máy chuỗi. Loại trùng giữ thứ tự rồi chia vòng tròn; chỉ cân bằng tập đang chọn, không tính tài khoản đã có sẵn trên máy. Kiểm tra toàn bộ trước khi ghi; thiếu máy/acc trả 404 và không đổi dữ liệu. Trả {status,assigned_count,distribution:[{device_id,count}]}. Có kiểm tra X-Admin-Key.'),
    ('delete', '/api/v1/account/delete/{account_id}'): ('Xóa một tài khoản', 'account_id là Account.id số. 404 nếu không tồn tại. Trả {status,message}. Có kiểm tra X-Admin-Key.'),
    ('post', '/api/v1/account/batch-delete'): ('Xóa nhiều tài khoản', 'ids là mảng Account.id số. Trả {status,message}; số trong message là số ID yêu cầu, không phải số bản ghi thực sự xóa. Có kiểm tra X-Admin-Key.'),
        ('put', '/api/v1/account/update/{account_id}'): ('Cập nhật thông tin hoặc trạng thái tài khoản', 'Quản trị cập nhật thông tin tài khoản theo ID số (username, password, two_fa, platform, assigned_device, status, note). Kiểm tra trùng username nếu đổi username. Trả {status,message,account}. Có kiểm tra X-Admin-Key.'),
    ('post', '/api/v1/account/batch-update'): ('Cập nhật hàng loạt tài khoản', 'Quản trị cập nhật trạng thái, nền tảng, thiết bị gán hoặc ghi chú cho danh sách tài khoản theo account_ids. Trả {status,updated_count,message}. Có kiểm tra X-Admin-Key.'),
    ('post', '/api/v1/account/update-status'): ('Android báo trạng thái tài khoản', 'Tìm tài khoản theo username và lưu status viết hoa. 404 nếu không có. Trạng thái là chuỗi tự do, không phải enum được backend giới hạn. Trả {status,message}.'),
    ('post', '/api/v1/account/record-login'): ('Android báo đăng nhập thành công', 'Cập nhật thời gian last_login cho tài khoản theo username và device_id để luân phiên xoay vòng tài khoản. Trả {status,message,username,last_login,status_account}.'),
    ('get', '/api/v1/setting/list'): ('Đọc cấu hình chạy', 'Trả mảng gồm bản ghi Setting đầu tiên; nếu chưa có tự tạo ID 1 với mặc định. Trường trả về: id,setting_name,open_link_delay,video_load_delay,watch_time_min,watch_time_max,views_before_rest,rest_time_minutes,max_views_per_video,default_scenario_id.'),
    ('put', '/api/v1/setting/update/{setting_id}'): ('Lưu cấu hình chạy', 'Upsert theo ID số. Trường thời gian mặc định dùng giây, riêng nghỉ dùng phút. watch_time_max >= watch_time_min khi cả hai được gửi khác null. Trường bỏ sót có mặc định model và vẫn có thể ghi lại mặc định; không phải PATCH chỉ cập nhật trường gửi. default_scenario_id bỏ sót cũng thành null. Trả {status,message}; có kiểm tra X-Admin-Key.'),
    ('post', '/api/v1/video/batch-import'): ('Nhập video hàng loạt', 'videos_data: mỗi dòng URL HTTPS TikTok|View cần thêm, số nguyên dương. Lưu initial_views lúc nhập và requested_views cần thêm; target_views = initial_views + requested_views. current_views được cập nhật độc lập; đạt target_views thì COMPLETED. setting_id mặc định 1. Gọi TikWM lấy current_views trước khi lưu, xác định video_id từ đường dẫn /video/ hoặc metadata cho link rút gọn; bỏ query khi lấy ID. Video mới bắt đầu PROCESSING. Ghi ViewLog làm mốc ban đầu. Nếu bất kỳ dòng nào không lấy được metadata/view: HTTP 502 kèm số dòng, không lưu cả lô; không thay lỗi bằng 0. Số view 0 hợp lệ vẫn được lưu. Bỏ trùng theo mã video và link trong cùng lô hoặc đã có; không cộng thêm target của video cũ. proxy_url HTTP(S) tùy chọn, điều tiết TikWM tối thiểu 1 giây/request dùng chung trên cùng máy chủ với tool check view. Trả {status,count,skipped_duplicates,duplicates,imported,message}. Web dùng import-jobs để không chờ HTTP lâu.'),
    ('post', '/api/v1/video/partner/add-video'): ('Đối tác thêm video', 'partner_key được kiểm tra nếu server có PARTNER_API_KEY. videos gồm url,current_views>=0,target_views>0. Trả {status,message,data:[{video_id,url,current_views,target_views}]}. ID lấy từ đoạn cuối URL; không loại trùng.'),
    ('get', '/api/v1/video/uncompleted'): ('Android/tool lấy video chưa hoàn thành', 'Trả {status,total,videos}. Lọc current_views < target_views, status khác COMPLETED và BANNED. Mỗi video: id,video_id,url,initial_views,requested_views,target_views,current_views,status,created_at. total là số video trả về, không phải lượt xem.'),
    ('get', '/api/v1/video/list'): ('Web lấy toàn bộ video', 'Trả mảng video, ID database giảm dần. Mỗi item: id,video_id,url,initial_views,requested_views,target_views,current_views,status,created_at,completed_at. Thời gian có thể null; là chuỗi thời gian server không kèm múi giờ.'),
    ('post', '/api/v1/video/update-views'): ('Tool báo số view thực tế', 'Tra bằng Video.video_id chuỗi, không dùng Video.id số. current_views là tổng hiện tại, không phải số cộng thêm. status=BANNED chỉ đổi trạng thái; các status khác không được gán tùy ý: backend tính COMPLETED nếu đủ target, còn lại PROCESSING, đồng thời ghi ViewLog. Trả {status,video_id,current_views,initial_views,requested_views,target_views,video_status}. 404 nếu thiếu video.'),
    ('get', '/api/v1/video/speed-stats'): ('Thống kê tăng view theo thời gian', 'Trả {status,gain_5m,gain_15m,gain_30m,gain_60m}. Mỗi gain là tổng max(0,current_views-mốc lịch sử gần nhất trước thời điểm), không phải view/phút. Không có mốc lịch sử thì video đó không đóng góp.'),
    ('post', '/api/v1/video/batch-status'): ('Android kiểm tra trạng thái nhiều video', 'video_ids có thể là ID hoặc URL; lấy đoạn cuối làm ID. Trả {status,total_requested,data}. Item tìm thấy: video_id,url,current_views,initial_views,requested_views,target_views,progress_percent,status,created_at,completed_at. progress_percent tính phần tăng từ initial_views / requested_views, có thể >100. Không tìm thấy: video_id,status=NOT_FOUND,message. ID trùng trong yêu cầu vẫn có thể tạo kết quả trùng.'),
    ('delete', '/api/v1/video/delete/{video_id}'): ('Xóa video theo ID database', 'video_id tại đường dẫn là Video.id số, khác video_id TikTok trong update-views. Trả {status,message}. Có kiểm tra X-Admin-Key.'),
    ('get', '/api/v1/tool/pending-videos'): ('Tích hợp tool: video PROCESSING', 'Trả mảng {id,video_id,url,target_views,current_views}, chỉ lọc status=PROCESSING. Khác bộ lọc video/uncompleted.'),
    ('post', '/api/v1/tool/update-real-views'): ('Tích hợp tool: cập nhật view theo ID database', 'updates[].video_id là Video.id số dù tên giống ID TikTok; real_views là tổng view hiện tại. Xử lý video tồn tại và cập nhật các đơn cùng mã TikTok. added_views là tổng phần tăng không âm và cộng vào DailyViewsLog; đủ target chuyển COMPLETED. real_views phải là số nguyên không âm. Cả hai API cập nhật view dùng cùng lịch sử và thống kê ngày; cập nhật mọi đơn cùng video. Trả {status,added_views}. Tool tool_check_view.py hiện dùng video/update-views, không dùng endpoint này.'),
    ('get', '/api/v1/scenario/list'): ('Web lấy danh sách kịch bản', 'Trả mảng {id,name,updated_at}, không có document. Đồng bộ file kich_ban vào DB trước khi đọc. id trả chuỗi.'),
    ('get', '/api/v1/scenario/list-full'): ('Developer app tải toàn bộ kịch bản', 'Trả {status:success,data:[{id,name,document,updated_at}]}, không phải mảng trực tiếp. App chỉ gọi khi chế độ Developer được mở. Cần khóa client hoặc admin khi bật bảo mật. Cờ Developer vẫn do app thực thi.'),
    ('get', '/api/v1/scenario/get/{scenario_id}'): ('Đọc chi tiết một kịch bản', 'scenario_id trên đường dẫn là số; trả {id,name,document,updated_at}, id trong response là chuỗi. 404 nếu không có.'),
    ('get', '/api/v1/scenario/export/{scenario_id}'): ('Xuất kịch bản thành file JSON tải về', 'Khóa client hoặc admin. Tải về file JSON kịch bản (document) kèm header attachment để máy khách tự động download.'),
    ('get', '/api/v1/scenario/latest'): ('Đọc kịch bản cập nhật mới nhất', 'Trả {id,name,document,updated_at}; app chế độ thường không dùng API này để tự chọn kịch bản. 404 nếu danh sách rỗng.'),
    ('post', '/api/v1/scenario/create'): ('Tạo kịch bản no-code', 'Body là document schemaVersion=2. Backend cấp id mới, kiểm tra tên không trùng sau chuẩn hóa khoảng trắng/chữ hoa. Lưu DB và kich_ban/{id}.json. Cho lưu bản nháp chưa nối đủ dây. HTTP 201 trả {id,updated_at}; 409 trùng tên, 422 contract sai.'),
    ('put', '/api/v1/scenario/update/{scenario_id}'): ('Lưu toàn bộ kịch bản', 'Body thay thế document. expectedUpdatedAt lấy từ updated_at của bản đọc: khác phiên bản trả 409 để giữ bản nháp. Client cũ bỏ trường này vẫn được chấp nhận. updatedAt trong document không thay thế token này. Trả {status,id,updated_at}. 404 không có; 422 sai contract.'),
    ('put', '/api/v1/scenario/rename/{scenario_id}'): ('Đổi tên kịch bản', 'Body name. Kiểm tra trùng tên, sửa DB và file. Trả {status,id,name,updated_at}; 404 không có, 409 trùng tên.'),
    ('get', '/api/v1/scenario/example/e2e'): ('Tải mẫu E2E', 'Trả document mẫu HTTP, FOR, hàm con từ examples/scenario-e2e.json; không tạo hoặc chạy kịch bản.'),
    ('get', '/api/v1/scenario/example/data'): ('Dữ liệu HTTP giả lập cho mẫu', 'Trả {rounds:4,expected_sum:6}; phục vụ kiểm thử nội bộ, không phải cấu hình chạy thiết bị.'),
    ('post', '/api/v1/runs/start'): ('Web gửi lượt chạy cho thiết bị', 'Kiểm tra graph có thể chạy; lưu snapshot document rồi tạo UUID trạng thái QUEUED, đồng thời gán Device.scenario_id. 409 nếu máy đã có QUEUED/RUNNING. Trả {id,device_id,scenario_id,status,message}. Có kiểm tra X-Admin-Key.'),
    ('get', '/api/v1/runs/next/{device_id}'): ('Android nhận và claim lượt chạy', 'GET có thay đổi trạng thái: QUEUED→RUNNING theo claim nguyên tử, không tự phát lại. Trả {run:null} khi không có; hoặc run gồm id,device_id,scenario_id,status,message,name,document snapshot. Cập nhật last_active_at. App Developer không nhận lượt mới qua API này.'),
    ('post', '/api/v1/runs/{run_id}/report'): ('Android báo kết quả lượt chạy', 'device_id phải khớp máy của lượt. status chỉ SUCCEEDED/FAILED/CANCELLED; message tối đa 2000 ký tự. Chỉ kết thúc RUNNING; gửi lại cùng trạng thái được chấp nhận, trạng thái xung đột trả 409. Lượt đã CANCELLED giữ nguyên. Trả {id,device_id,scenario_id,status,message}.'),
    ('get', '/api/v1/runs/{run_id}'): ('Web/app đọc trạng thái lượt chạy', 'Trả {id,device_id,scenario_id,status,message}; không có log từng card hoặc document. 404 nếu không có.'),
    ('delete', '/api/v1/runs/{run_id}'): ('Yêu cầu hủy lượt chạy', 'QUEUED/RUNNING chuyển CANCELLED; các trạng thái kết thúc khác giữ nguyên. Không xóa bản ghi. App cần poll trạng thái để dừng thực thi; server không điều khiển trực tiếp Accessibility. Trả {id,device_id,scenario_id,status,message}. Có kiểm tra X-Admin-Key.'),
    ('get', '/api/v1/ai-scenarios/providers'): ('Web kiểm tra cấu hình AI', 'Trả {openai:{configured,model},gemini:{configured,model}}. configured=true khi server có cả key và model; không trả khóa. Không bảo đảm khóa còn hạn mức hoặc gọi provider sẽ thành công.'),
    ('post', '/api/v1/ai-scenarios/generate'): ('AI tạo bản nháp kịch bản', 'Trả {message,questions,warnings,document}. document=null khi cần hỏi thêm; nếu có document thì id=null, giới hạn 150 card/400 dây. Không tự lưu/chạy. Tối đa 2 yêu cầu đồng thời, context sau che trường bí mật có tên nhận diện được <=100000 ký tự. Có kiểm tra X-Admin-Key; lỗi 413 context lớn,429 bận,503 chưa cấu hình,502 provider/contract lỗi.'),
}
OPERATIONS[('post', '/api/v1/runs/{run_id}/heartbeat')] = (
    'Thiết bị báo còn đang chạy',
    'Nhận {device_id}; cập nhật thời gian liên lạc cho lượt RUNNING. Trả trạng thái hiện tại, updated_at và needs_attention. CANCELLED không được hồi sinh. Quá 120 giây không heartbeat mặc định, needs_attention=true; không tự chạy lại hoặc mở khóa lượt mới. Cần X-Device-Key hoặc X-Admin-Key khi bật bảo mật.')

FIELDS = {
    'device_id': 'Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices.',
    'device_name': 'Tên hiển thị/gợi nhớ của máy; không dùng làm khóa duy nhất.',
    'group_name': 'Tên nhóm của thiết bị (ví dụ Box 01, Dàn 1, Mặc định) để phân loại và quản lý theo cụm phone farm.',
    'note': 'Ghi chú bổ sung tùy chọn cho đối tượng.',
    'battery': 'Phần trăm pin 0–100. register bỏ sót mặc định 100; gửi null không cập nhật pin máy cũ.',
    'name': 'Tên hiển thị. Kiểm tra thêm quy tắc cụ thể ở mô tả endpoint.',
        'platform': 'Mạng xã hội hoặc nền tảng của tài khoản (TIKTOK, FACEBOOK, ZALO, YOUTUBE, INSTAGRAM, OTHER).',
    'assigned_device': 'Mã hoặc tên thiết bị gán cho tài khoản, ví dụ DEV_001 hoặc Chưa gán.',
    'username': 'Tên đăng nhập TikTok; dùng để tra/cập nhật tài khoản trên server.',
    'password': 'Mật khẩu đăng nhập. Không đưa giá trị thật vào tài liệu hoặc log.',
    'two_fa': 'Secret 2FA, không phải mã OTP 6 chữ số. Biến app có bí danh twoFa/two_fa.',
    'accounts': 'Mảng tài khoản; body import chấp nhận object với các bí danh được mô tả tại endpoint.',
    'ids': 'Danh sách ID số của tài khoản trong database cần xóa.',
    'account_ids': 'ID số tài khoản cần chia; 1–20000 phần tử, ID dương, loại trùng trước chia.',
    'device_ids': 'Mã thiết bị chuỗi cần nhận tài khoản; 1–500 phần tử, mã phải tồn tại.',
    'open_link_delay': 'Giây chờ trước khi mở link video. Mặc định 5; số nguyên >0.',
    'video_load_delay': 'Giây chờ video tải sau khi mở. Mặc định 3; số nguyên >0.',
    'watch_time_min': 'Thời gian xem tối thiểu tính bằng giây; mặc định 15, số nguyên >0.',
    'watch_time_max': 'Thời gian xem tối đa tính bằng giây; mặc định 30, không nhỏ hơn watch_time_min.',
    'views_before_rest': 'Ngưỡng/lượt làm việc của mã mặc định, mặc định 10. Luồng hiện tại còn dùng làm giới hạn vòng luân phiên và số video của phiên một tài khoản; không phải mọi no-code tự áp dụng.',
    'rest_time_minutes': 'Phút nghỉ được lưu trong cấu hình, mặc định 5. Không bảo đảm mỗi luồng hiện tại có bước nghỉ; no-code phải cấu hình thời gian chờ riêng.',
    'max_views_per_video': 'Ngưỡng view cấu hình, mặc định 1000; không tự thay target_views của video hay count của card.',
    'default_scenario_id': 'Kịch bản toàn cục: null chưa chọn; -1 chạy mã mặc định app; ID dương chạy document đó nếu tồn tại.',
    'target_platform': 'Mạng xã hội mục tiêu (TIKTOK, FACEBOOK, ZALO, YOUTUBE, INSTAGRAM, OTHER, hoặc ALL). Khi Android lấy cấu hình thì chỉ cấp tài khoản thuộc nền tảng này.',
    'setting_id': 'ID số cấu hình liên kết video, mặc định 1 khi import; không phải ID kịch bản.',
    'proxy_url': 'Proxy HTTP(S) tùy chọn cho dịch vụ check view; hỗ trợ tài khoản trong URL, không trả lại giá trị trong tiến độ.',
    'videos_data': 'Mảng chuỗi URL|View cần thêm, ví dụ https://www.tiktok.com/@demo/video/123|1000.',
    'videos': 'Mảng video nhập từ đối tác: url,current_views,target_views.',
    'url': 'URL video/đường dẫn nguồn; việc tách video ID hiện dựa trên đoạn cuối URL.',
    'current_views': 'Tổng view thực tế hiện tại, không phải delta cộng thêm; số nguyên không âm trong request video.',
    'target_views': 'Mục tiêu tổng view của video, số nguyên >0.',
    'partner_key': 'Khóa đối tác so với PARTNER_API_KEY nếu server cấu hình; đây là trường body, không phải X-Admin-Key.',
    'video_ids': 'Danh sách mã video TikTok hoặc URL để kiểm tra trạng thái hàng loạt.',
    'updates': 'Danh sách {video_id,real_views} dành riêng API tool/update-real-views.',
    'real_views': 'Tổng view thực tế thay thế current_views. Model hiện không có ràng buộc >=0.',
    'schemaVersion': 'Phiên bản contract, chỉ 2 được chấp nhận.',
    'nodes': 'Mảng card gồm id,type,category,title,desc,x,y,config,extra. Cần đúng một START.',
    'edges': 'Mảng dây gồm id,from,fromPort,to; mỗi cổng ra tối đa một dây.',
    'variables': 'Mảng biến name,type,value. Tên chứa chữ/số/_, không được toàn số, không trùng.',
    'category': 'Nhóm giao diện của card; không quyết định lệnh Android.',
    'title': 'Tên hoạt động/card trên web; app ghi thêm tên này vào log bước chạy.',
    'desc': 'Mô tả giao diện để người dùng hiểu card.',
    'x': 'Tọa độ ngang card trên canvas web, không phải tọa độ TAP trên điện thoại.',
    'y': 'Tọa độ dọc card trên canvas web, không phải tọa độ TAP trên điện thoại.',
    'config': 'Thông số thực thi riêng từng loại card. Xem src/SCENARIO_CONTRACT.md và docs/WEB_APP.vi.md.',
    'extra': 'Trường hiển thị bổ sung/legacy; runner dùng type và config để thực thi.',
    'from': 'ID card nguồn của dây.',
    'fromPort': 'Tên cổng ra: TRUE/FALSE/LAP/XONG/ERROR hoặc cổng riêng của loại card.',
    'to': 'ID card đích của dây; không nối vào START/SUB_START.',
    'value': 'Giá trị biến dạng chuỗi. Mảng/object JSON dùng JSON string; tham chiếu bằng {{TEN_BIEN}}.',
    'updatedAt': 'Metadata thời gian trong document; không dùng làm khóa chống ghi đè.',
    'updated_at': 'Thời gian cập nhật trên server; gửi nguyên chuỗi vào expectedUpdatedAt khi lưu để phát hiện thay đổi đồng thời.',
    'expectedUpdatedAt': 'Phiên bản server từ updated_at của lần đọc. Gửi khi update để phát hiện thay đổi đồng thời (409).',
    'scenario_id': 'ID số kịch bản no-code lưu trên server; runs/start yêu cầu kịch bản tồn tại, không nhận sentinel -1.',
    'message': 'Thông báo/kết quả dạng chuỗi; report mặc định rỗng và tối đa 2000 ký tự.',
    'provider': 'Nhà cung cấp AI: openai hoặc gemini; server giữ khóa và model.',
    'prompt': 'Yêu cầu người dùng cho AI, 1–12000 ký tự, không được chỉ có khoảng trắng.',
    'history': 'Tối đa 12 lượt hội thoại {role,content}; gửi lịch sử cần thiết để AI sửa mẫu.',
    'current_document': 'Document kịch bản làm ngữ cảnh hoặc null. Chỉ gửi khi người dùng chọn; che dữ liệu có tên bí mật là best effort.',
    'role': 'Vai trò hội thoại AI, chỉ user hoặc assistant.',
    'content': 'Nội dung lượt hội thoại AI, 1–12000 ký tự.',
    'loc': 'Vị trí dữ liệu sai trong lỗi validation, ví dụ body/watch_time_min.',
    'msg': 'Thông báo lỗi validation của Pydantic.',
    'detail': 'Chuỗi lỗi HTTP hoặc danh sách HTTPValidationError; client phải xử lý cả hai dạng.',
    'input': 'Giá trị đầu vào bị từ chối trong phản hồi validation. Có thể chứa dữ liệu nhạy cảm, tránh ghi nguyên response lỗi vào log.',
    'ctx': 'Ngữ cảnh/ràng buộc gây lỗi validation, ví dụ giới hạn độ dài hoặc miền giá trị.',
}

def annotate_openapi(schema):
    """Annotate an OpenAPI dict in place, retaining all original constraints."""
    for path, item in schema.get('paths', {}).items():
        for method, operation in item.items():
            if not isinstance(operation, dict) or (method, path) not in OPERATIONS:
                continue
            summary, description = OPERATIONS[method, path]
            operation['summary'] = summary
            operation['description'] = description
            for param in operation.get('parameters', []):
                name = param['name']
                meaning = FIELDS.get(name, '')
                if name == 'X-Admin-Key':
                    meaning = 'Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional.'
                elif name == 'X-Device-Key':
                    meaning = 'Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ.'
                elif name in {'account_id', 'setting_id', 'group_id'}:
                    meaning = 'ID số bản ghi trong database.'
                elif name == 'run_id':
                    meaning = 'UUID lượt chạy do runs/start cấp; không phải ID kịch bản.'
                elif name == 'device_id' and path in {'/api/v1/device/update-name/{device_id}', '/api/v1/device/delete/{device_id}'}:
                    meaning = 'Device.id số trong database; KHÔNG truyền device_id Android chuỗi.'
                elif name == 'video_id' and path == '/api/v1/video/delete/{video_id}':
                    meaning = 'Video.id số trong database; KHÔNG truyền mã video TikTok.'
                param['description'] = meaning or param.get('description', '')
    for name, model in schema.get('components', {}).get('schemas', {}).items():
        for key, field in model.get('properties', {}).items():
            meaning = FIELDS.get(key)
            if key == 'id':
                meaning = 'ID đối tượng; xem loại đối tượng/endpoint. Kịch bản trả id chuỗi, lượt chạy UUID, tài khoản/thiết bị/video là số database.'
            elif key == 'type':
                meaning = ('Mã lỗi validation của Pydantic.' if name == 'ValidationError' else 'Loại biến: Static, Dynamic Account, Runtime. Runtime được app nạp/ghi lúc chạy.' if name == 'ScenarioVariableSchema' else 'Mã loại card, ví dụ TAP, IF_COMPARE, LOOP_FOR; START là điểm đầu.')
            elif key == 'status':
                meaning = ('Chỉ SUCCEEDED, FAILED hoặc CANCELLED.' if name == 'ReportRequest' else 'Trạng thái đối tượng. Với tài khoản là chuỗi tự do viết hoa; với update video chỉ BANNED được gán trực tiếp, còn lại backend tính theo target.')
            elif key == 'video_id':
                meaning = ('Video.id số của database (API tool), không phải ID TikTok.' if name == 'RealViewItem' else 'Mã video TikTok dạng chuỗi, dùng tra Video.video_id.')
            if meaning:
                field['description'] = meaning
    schema['info']['description'] = ('Web quản lý thiết bị, tài khoản, video và kịch bản no-code; Android lấy cấu hình, nhận snapshot lượt chạy và báo kết quả. '
        'Tài liệu đầy đủ trong docs/API.vi.md và docs/WEB_APP.vi.md. Khi bật bảo mật, API quản trị dùng X-Admin-Key; API thiết bị/worker dùng X-Device-Key hoặc X-Admin-Key. Hai khóa chưa cấu hình là chế độ nội bộ tương thích. Xem docs/SECURITY_AND_RELIABILITY.vi.md. '
        'Ví dụ dùng dữ liệu giả; không gửi tài khoản thật trong tài liệu.')
    return schema
