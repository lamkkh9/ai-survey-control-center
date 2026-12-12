# API backend — tài liệu tiếng Việt

Sinh từ OpenAPI và đối chiếu mã backend. Chạy lại bằng `python scripts/generate_api_docs.py` khi API đổi.

Có **69 API nghiệp vụ**. Không tính route phục vụ web, `/docs`, `/redoc` và `/openapi.json`.

## Quy ước kết nối

Bảo mật: API quản trị dùng X-Admin-Key (ADMIN_API_KEY); API thiết bị/worker dùng X-Device-Key (DEVICE_API_KEY) hoặc khóa admin. Khi cả hai chưa đặt, server giữ chế độ nội bộ tương thích. Xem SECURITY_AND_RELIABILITY.vi.md để nâng cấp đồng bộ Android/server.

Base URL Android: `http://IP_MAY_CHAY_BACKEND:9999`, không phải localhost của điện thoại. Endpoint nghiệp vụ bắt đầu `/api/v1`. JSON dùng `Content-Type: application/json`. URL phải encode mã máy khi đặt vào path.

Tool Python dùng `BACKEND_BASE_URL=http://127.0.0.1:9999/api/v1`; khác biến `server_ip` của kịch bản (chỉ origin, chưa có `/api/v1`).

Các endpoint có `X-Admin-Key` kiểm tra khóa khi server có `ADMIN_API_KEY`. Khi chưa đặt khóa, chúng cho phép chế độ local. Endpoint không có header đó trong mục tham số không tự được bảo vệ bởi admin. `partner_key` dùng khóa riêng trong body. Không gửi secret thật vào ví dụ/log.

HTTP 422: sai kiểu/ràng buộc, contract/card không hợp lệ. 404: thiếu đối tượng. 409: xung đột tên/phiên bản/lượt chạy. 401: khóa sai. API AI còn có 413/429/502/503. `detail` có thể là chuỗi hoặc mảng lỗi; xử lý cả hai. Những mã nghiệp vụ không phải tất cả đều khai báo trong OpenAPI response schema.

## Danh mục API

### `POST /api/v1/account/batch-delete` — Xóa nhiều tài khoản

ids là mảng Account.id số. Trả {status,message}; số trong message là số ID yêu cầu, không phải số bản ghi thực sự xóa. Có kiểm tra X-Admin-Key.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `BatchDeleteRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/account/batch-import` — Nhập hoặc đồng bộ tài khoản

accounts là mảng object tự do: username; pass hoặc password; twoFA hoặc two_fa; assignedDevice hoặc assigned_device; status. Thiếu username bỏ qua. Username có sẵn được cập nhật; pass/2FA rỗng không xóa giá trị cũ; gán máy và trạng thái vẫn cập nhật. status viết hoa, mặc định LIVE; máy mặc định Chưa gán. Trả {status,message}; số trong message là số dòng gửi, không nhất thiết số thêm mới.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `BatchImportRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/account/batch-update` — Cập nhật hàng loạt tài khoản

Quản trị cập nhật trạng thái, nền tảng, thiết bị gán hoặc ghi chú cho danh sách tài khoản theo account_ids. Trả {status,updated_count,message}. Có kiểm tra X-Admin-Key.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `BatchUpdateAccountsRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `DELETE /api/v1/account/delete/{account_id}` — Xóa một tài khoản

account_id là Account.id số. 404 nếu không tồn tại. Trả {status,message}. Có kiểm tra X-Admin-Key.

Tham số:

- `account_id` (path, bắt buộc): ID số bản ghi trong database. Kiểu: integer.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/account/distribute` — Chia đều tài khoản đã chọn cho máy

account_ids là ID số của tài khoản; device_ids là mã máy chuỗi. Loại trùng giữ thứ tự rồi chia vòng tròn; chỉ cân bằng tập đang chọn, không tính tài khoản đã có sẵn trên máy. Kiểm tra toàn bộ trước khi ghi; thiếu máy/acc trả 404 và không đổi dữ liệu. Trả {status,assigned_count,distribution:[{device_id,count}]}. Có kiểm tra X-Admin-Key.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `DistributeAccountsRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/account/list` — Danh sách tài khoản cho web

Trả mảng {id,username,password,pass,two_fa,twoFA,assigned_device,assignedDevice,status}. pass=password, twoFA=two_fa, assignedDevice=assigned_device. Phản hồi có thông tin đăng nhập, không phải chỉ username.

Tham số:

- `platform` (query, tùy chọn): Mạng xã hội hoặc nền tảng của tài khoản (TIKTOK, FACEBOOK, ZALO, YOUTUBE, INSTAGRAM, OTHER). Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/account/update-status` — Android báo trạng thái tài khoản

Tìm tài khoản theo username và lưu status viết hoa. 404 nếu không có. Trạng thái là chuỗi tự do, không phải enum được backend giới hạn. Trả {status,message}.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `UpdateAccountStatusRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `PUT /api/v1/account/update/{account_id}` — Cập nhật thông tin hoặc trạng thái tài khoản

Quản trị cập nhật thông tin tài khoản theo ID số (username, password, two_fa, platform, assigned_device, status, note). Kiểm tra trùng username nếu đổi username. Trả {status,message,account}. Có kiểm tra X-Admin-Key.

Tham số:

- `account_id` (path, bắt buộc): ID số bản ghi trong database. Kiểu: integer.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `UpdateAccountRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/ai-scenarios/generate` — AI tạo bản nháp kịch bản

Trả {message,questions,warnings,document}. document=null khi cần hỏi thêm; nếu có document thì id=null, giới hạn 150 card/400 dây. Không tự lưu/chạy. Tối đa 2 yêu cầu đồng thời, context sau che trường bí mật có tên nhận diện được <=100000 ký tự. Có kiểm tra X-Admin-Key; lỗi 413 context lớn,429 bận,503 chưa cấu hình,502 provider/contract lỗi.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `GenerateRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/ai-scenarios/providers` — Web kiểm tra cấu hình AI

Trả {openai:{configured,model},gemini:{configured,model}}. configured=true khi server có cả key và model; không trả khóa. Không bảo đảm khóa còn hạn mức hoặc gọi provider sẽ thành công.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.

### `POST /api/v1/device/batch-group` — Gán nhóm cho nhiều thiết bị

Quản trị gán tên nhóm mới cho danh sách máy theo device_ids. Trả {status,updated_count,group_name}. Có kiểm tra X-Admin-Key.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `BatchUpdateGroupRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `DELETE /api/v1/device/delete/{device_id}` — Xóa bản ghi thiết bị

device_id tại đây là Device.id số. Xóa bản ghi server, không gỡ app trên điện thoại. 404 nếu không có máy. Trả {status,message}. Có kiểm tra X-Admin-Key.

Tham số:

- `device_id` (path, bắt buộc): Device.id số trong database; KHÔNG truyền device_id Android chuỗi. Kiểu: integer.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/device/get-config/{device_id}` — Android lấy cấu hình và một kịch bản được chọn

Tra bằng Device.device_id chuỗi; đồng thời cập nhật last_active_at/ACTIVE. Trả {status,device_info,settings,scenario,total_accounts,accounts}. accounts gồm id,username,password,two_fa,status, lọc theo assigned_device bằng mã hoặc tên máy cũ. scenario là null nếu chưa chọn; -1/use_app_default=true/document=null chạy mã mặc định; ID dương chứa document no-code. Ưu tiên máy rồi cấu hình toàn cục, không tự chọn kịch bản mới nhất. settings lấy bản ghi ID lớn nhất.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/device/groups` — Danh sách nhóm thiết bị

Quản trị đọc danh sách các nhóm thiết bị và số lượng máy trong nhóm. Có kiểm tra X-Admin-Key.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/device/groups` — Tạo nhóm thiết bị mới

Quản trị tạo nhóm mới để phân loại máy, kiểm tra trùng tên. Trả {status,id,name}. Có kiểm tra X-Admin-Key.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `CreateDeviceGroupRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `201`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `DELETE /api/v1/device/groups/{group_id}` — Xóa nhóm thiết bị

Quản trị xóa nhóm (không cho xóa Mặc định). Các máy thuộc nhóm bị xóa sẽ tự chuyển về Mặc định. Có kiểm tra X-Admin-Key.

Tham số:

- `group_id` (path, bắt buộc): ID số bản ghi trong database. Kiểu: integer.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/device/list` — Danh sách thiết bị

Web đọc toàn bộ thiết bị. Trả mảng {id,device_id,device_name,name,status,battery}; name là bí danh của device_name.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/device/register` — Android đăng ký hoặc cập nhật pin

device_id là mã định danh Android. Máy mới: status=success,is_new=true; máy cũ: status=exist,is_new=false. data gồm id,device_id,device_name,status,battery. Máy cũ không đổi tên theo body; trạng thái chuyển ACTIVE. Không cập nhật last_active_at ở endpoint này.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `RegisterDeviceRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `PUT /api/v1/device/update-name/{device_id}` — Đổi tên thiết bị

device_id trên đường dẫn này là Device.id số trong database, không phải mã Android. Body name là tên mới, group_name tùy chọn. Trả {status,message,name,group_name}. Header X-Admin-Key được kiểm tra khi server cấu hình khóa.

Tham số:

- `device_id` (path, bắt buộc): Device.id số trong database; KHÔNG truyền device_id Android chuỗi. Kiểu: integer.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `UpdateDeviceNameRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/monitor/{device_id}/bridge` — Mở cầu nối ADB

Khóa client; cấp token phát ADB cho máy đã đăng ký, từ chối nếu đang chia sẻ remote.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/monitor/{device_id}/control` — Điện thoại đọc yêu cầu

Khóa client; trả requested, source và upload_token riêng cho máy. Chỉ dành nhóm thiết bị tin cậy dùng chung khóa.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/monitor/{device_id}/events` — Gửi log

X-Monitor-Token riêng máy; tối đa 100 sự kiện đã che bí mật. deviceId nếu có phải khớp máy.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Monitor-Token` (header, bắt buộc):  Kiểu: string.

Body JSON: `MonitorLogBatch`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `PUT /api/v1/monitor/{device_id}/frame` — Gửi khung hình

X-Monitor-Token riêng máy; JPEG tối đa 512 KB, lưu bộ nhớ tạm.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Monitor-Token` (header, bắt buộc):  Kiểu: string.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/monitor/{device_id}/input` — Gửi thao tác từ xa

Quản trị gửi chạm/vuốt/nhập/Back/Home/Recents. Cần máy sẵn sàng và khung mới. Một lệnh mỗi lần, TTL 8 giây, không tự phát lại.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `InputCommand`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/monitor/{device_id}/input-mode` — Bật tắt điều khiển tay

Quản trị bật chế độ tay khi đang có hình mới; Android 1.4 tạm dừng kịch bản ở điểm an toàn và giữ trạng thái; tắt để tiếp tục. Đổi phiên xóa lệnh.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `InputMode`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/monitor/{device_id}/input-next` — Android nhận một lệnh

Token phát và X-Input-Epoch đúng phiên. Nhận một lần; mất phản hồi không phát lại. Android bật chế độ tay trước khi gọi.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Monitor-Token` (header, bắt buộc):  Kiểu: string.
- `X-Input-Epoch` (header, bắt buộc):  Kiểu: string.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/monitor/{device_id}/input-result` — Android báo kết quả thao tác

Token và epoch riêng máy. Chỉ nhận kết quả của lệnh DISPATCHED, không giữ nội dung nhập sau hoàn thành.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Monitor-Token` (header, bắt buộc):  Kiểu: string.
- `X-Input-Epoch` (header, bắt buộc):  Kiểu: string.

Body JSON: `InputResult`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/monitor/{device_id}/logs` — Đọc log realtime

Quản trị lấy tối đa bộ đệm 1500 log, after là cursor đã nhận; cursor trả về chỉ tới log đã giao.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `after` (query, tùy chọn):  Kiểu: integer; mặc định 0; >= 0.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/monitor/{device_id}/publisher-stop` — Người phát dừng

X-Monitor-Token còn hiệu lực; thu hồi phiên hiện tại.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Monitor-Token` (header, bắt buộc):  Kiểu: string.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/monitor/{device_id}/remote` — Điện thoại mở chia sẻ

Khóa client; cấp token remote trước hộp thoại xin phép hệ điều hành. Không tự cấp quyền quay màn hình.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/monitor/{device_id}/request` — Yêu cầu chia sẻ

Quản trị chọn source remote hoặc adb. Remote vẫn cần người dùng đồng ý MediaProjection trên điện thoại.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `MonitorRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/monitor/{device_id}/status` — Trạng thái theo dõi

Quản trị đọc nguồn phát, độ mới khung hình và trạng thái phiên.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/monitor/{device_id}/stop` — Dừng chia sẻ

Quản trị thu hồi token và xóa hình hiện tại; không dừng kịch bản tự động.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/monitor/{device_id}/stream` — Luồng MJPEG

Vé ticket riêng máy từ watch, hạn 120 giây. Trình xem phải gia hạn; không dùng khóa quản trị trong URL.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `ticket` (query, bắt buộc):  Kiểu: string.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/monitor/{device_id}/watch` — Mở trình xem

Quản trị cấp vé xem riêng cho máy, hạn 120 giây; trả stream_url và trạng thái.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/runs/next/{device_id}` — Android nhận và claim lượt chạy

GET có thay đổi trạng thái: QUEUED→RUNNING theo claim nguyên tử, không tự phát lại. Trả {run:null} khi không có; hoặc run gồm id,device_id,scenario_id,status,message,name,document snapshot. Cập nhật last_active_at. App Developer không nhận lượt mới qua API này.

Tham số:

- `device_id` (path, bắt buộc): Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices. Kiểu: string.
- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/runs/start` — Web gửi lượt chạy cho thiết bị

Kiểm tra graph có thể chạy; lưu snapshot document rồi tạo UUID trạng thái QUEUED, đồng thời gán Device.scenario_id. 409 nếu máy đã có QUEUED/RUNNING. Trả {id,device_id,scenario_id,status,message}. Có kiểm tra X-Admin-Key.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `StartRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `DELETE /api/v1/runs/{run_id}` — Yêu cầu hủy lượt chạy

QUEUED/RUNNING chuyển CANCELLED; các trạng thái kết thúc khác giữ nguyên. Không xóa bản ghi. App cần poll trạng thái để dừng thực thi; server không điều khiển trực tiếp Accessibility. Trả {id,device_id,scenario_id,status,message}. Có kiểm tra X-Admin-Key.

Tham số:

- `run_id` (path, bắt buộc): UUID lượt chạy do runs/start cấp; không phải ID kịch bản. Kiểu: string.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/runs/{run_id}` — Web/app đọc trạng thái lượt chạy

Trả {id,device_id,scenario_id,status,message}; không có log từng card hoặc document. 404 nếu không có.

Tham số:

- `run_id` (path, bắt buộc): UUID lượt chạy do runs/start cấp; không phải ID kịch bản. Kiểu: string.
- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/runs/{run_id}/heartbeat` — Thiết bị báo còn đang chạy

Nhận {device_id}; cập nhật thời gian liên lạc cho lượt RUNNING. Trả trạng thái hiện tại, updated_at và needs_attention. CANCELLED không được hồi sinh. Quá 120 giây không heartbeat mặc định, needs_attention=true; không tự chạy lại hoặc mở khóa lượt mới. Cần X-Device-Key hoặc X-Admin-Key khi bật bảo mật.

Tham số:

- `run_id` (path, bắt buộc): UUID lượt chạy do runs/start cấp; không phải ID kịch bản. Kiểu: string.
- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `HeartbeatRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/runs/{run_id}/report` — Android báo kết quả lượt chạy

device_id phải khớp máy của lượt. status chỉ SUCCEEDED/FAILED/CANCELLED; message tối đa 2000 ký tự. Chỉ kết thúc RUNNING; gửi lại cùng trạng thái được chấp nhận, trạng thái xung đột trả 409. Lượt đã CANCELLED giữ nguyên. Trả {id,device_id,scenario_id,status,message}.

Tham số:

- `run_id` (path, bắt buộc): UUID lượt chạy do runs/start cấp; không phải ID kịch bản. Kiểu: string.
- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `ReportRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/scenario/create` — Tạo kịch bản no-code

Body là document schemaVersion=2. Backend cấp id mới, kiểm tra tên không trùng sau chuẩn hóa khoảng trắng/chữ hoa. Lưu DB và kich_ban/{id}.json. Cho lưu bản nháp chưa nối đủ dây. HTTP 201 trả {id,updated_at}; 409 trùng tên, 422 contract sai.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `ScenarioCreateRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `201`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `DELETE /api/v1/scenario/delete/{scenario_id}` — Xóa kịch bản

Quản trị xóa sau xác nhận của web; expectedUpdatedAt tùy chọn chống xóa bản đã sửa. Chặn nếu có lượt QUEUED/RUNNING hoặc kịch bản khác gọi tới. Bỏ gán Device và Setting mặc định, giữ snapshot lịch sử. File JSON và bản tên legacy chuyển vào kich_ban/.deleted để không bị đồng bộ nhập lại; một worker đồng bộ thao tác file/DB bằng khóa tiến trình.

Tham số:

- `scenario_id` (path, bắt buộc): ID số kịch bản no-code lưu trên server; runs/start yêu cầu kịch bản tồn tại, không nhận sentinel -1. Kiểu: integer.
- `expectedUpdatedAt` (query, tùy chọn): Phiên bản server từ updated_at của lần đọc. Gửi khi update để phát hiện thay đổi đồng thời (409). Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/scenario/example/data` — Dữ liệu HTTP giả lập cho mẫu

Trả {rounds:4,expected_sum:6}; phục vụ kiểm thử nội bộ, không phải cấu hình chạy thiết bị.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.

### `GET /api/v1/scenario/example/e2e` — Tải mẫu E2E

Trả document mẫu HTTP, FOR, hàm con từ examples/scenario-e2e.json; không tạo hoặc chạy kịch bản.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.

### `GET /api/v1/scenario/export/{scenario_id}` — Xuất kịch bản thành file JSON tải về

Khóa client hoặc admin. Tải về file JSON kịch bản (document) kèm header attachment để máy khách tự động download.

Tham số:

- `scenario_id` (path, bắt buộc): ID số kịch bản no-code lưu trên server; runs/start yêu cầu kịch bản tồn tại, không nhận sentinel -1. Kiểu: integer.
- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/scenario/get/{scenario_id}` — Đọc chi tiết một kịch bản

scenario_id trên đường dẫn là số; trả {id,name,document,updated_at}, id trong response là chuỗi. 404 nếu không có.

Tham số:

- `scenario_id` (path, bắt buộc): ID số kịch bản no-code lưu trên server; runs/start yêu cầu kịch bản tồn tại, không nhận sentinel -1. Kiểu: integer.
- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/scenario/latest` — Đọc kịch bản cập nhật mới nhất

Trả {id,name,document,updated_at}; app chế độ thường không dùng API này để tự chọn kịch bản. 404 nếu danh sách rỗng.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/scenario/list` — Web lấy danh sách kịch bản

Trả mảng {id,name,updated_at}, không có document. Đồng bộ file kich_ban vào DB trước khi đọc. id trả chuỗi.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: array; phần tử: ScenarioSummaryResponse.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/scenario/list-full` — Developer app tải toàn bộ kịch bản

Trả {status:success,data:[{id,name,document,updated_at}]}, không phải mảng trực tiếp. App chỉ gọi khi chế độ Developer được mở. Cần khóa client hoặc admin khi bật bảo mật. Cờ Developer vẫn do app thực thi.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `PUT /api/v1/scenario/rename/{scenario_id}` — Đổi tên kịch bản

Body name. Kiểm tra trùng tên, sửa DB và file. Trả {status,id,name,updated_at}; 404 không có, 409 trùng tên.

Tham số:

- `scenario_id` (path, bắt buộc): ID số kịch bản no-code lưu trên server; runs/start yêu cầu kịch bản tồn tại, không nhận sentinel -1. Kiểu: integer.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `ScenarioRenameRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `PUT /api/v1/scenario/update/{scenario_id}` — Lưu toàn bộ kịch bản

Body thay thế document. expectedUpdatedAt lấy từ updated_at của bản đọc: khác phiên bản trả 409 để giữ bản nháp. Client cũ bỏ trường này vẫn được chấp nhận. updatedAt trong document không thay thế token này. Trả {status,id,updated_at}. 404 không có; 422 sai contract.

Tham số:

- `scenario_id` (path, bắt buộc): ID số kịch bản no-code lưu trên server; runs/start yêu cầu kịch bản tồn tại, không nhận sentinel -1. Kiểu: integer.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `ScenarioUpdateRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/setting/list` — Đọc cấu hình chạy

Trả mảng gồm bản ghi Setting đầu tiên; nếu chưa có tự tạo ID 1 với mặc định. Trường trả về: id,setting_name,open_link_delay,video_load_delay,watch_time_min,watch_time_max,views_before_rest,rest_time_minutes,max_views_per_video,default_scenario_id.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `PUT /api/v1/setting/update/{setting_id}` — Lưu cấu hình chạy

Upsert theo ID số. Trường thời gian mặc định dùng giây, riêng nghỉ dùng phút. watch_time_max >= watch_time_min khi cả hai được gửi khác null. Trường bỏ sót có mặc định model và vẫn có thể ghi lại mặc định; không phải PATCH chỉ cập nhật trường gửi. default_scenario_id bỏ sót cũng thành null. Trả {status,message}; có kiểm tra X-Admin-Key.

Tham số:

- `setting_id` (path, bắt buộc): ID số bản ghi trong database. Kiểu: integer.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `UpdateSettingRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/setting/view-proxies` — Thông tin danh sách proxy check view

Chỉ quản trị đọc số lượng, địa chỉ host:port và cờ có user/pass; không trả tài khoản hay mật khẩu. Không nằm trong cấu hình gửi Android/client.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `PUT /api/v1/setting/view-proxies` — Lưu danh sách proxy HTTP check view

Quản trị thay thế danh sách, mỗi dòng ip:port hoặc ip:port:user:pass; tối đa 200 proxy, bỏ dòng trống/trùng. Chuỗi rỗng xóa danh sách. Lưu file riêng .runtime, dùng chung backend/tool trên cùng máy, chọn lần lượt nhưng vẫn giới hạn một request/giây. Không trả lại bí mật.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `ViewProxyRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/tool/check-video-view` — Tool lấy view qua proxy trên backend

Khóa client/admin. Nhận URL HTTPS TikTok, backend dùng danh sách proxy Settings và bộ giới hạn chung rồi trả video_id/current_views. Không truyền bí mật proxy cho tool. Lỗi 502 giữ view cũ, không coi là 0/BANNED.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `CheckVideoViewRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/tool/pending-videos` — Tích hợp tool: video PROCESSING

Trả mảng {id,video_id,url,target_views,current_views}, chỉ lọc status=PROCESSING. Khác bộ lọc video/uncompleted.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/tool/update-real-views` — Tích hợp tool: cập nhật view theo ID database

updates[].video_id là Video.id số dù tên giống ID TikTok; real_views là tổng view hiện tại. Xử lý video tồn tại và cập nhật các đơn cùng mã TikTok. added_views là tổng phần tăng không âm và cộng vào DailyViewsLog; đủ target chuyển COMPLETED. real_views phải là số nguyên không âm. Cả hai API cập nhật view dùng cùng lịch sử và thống kê ngày; cập nhật mọi đơn cùng video. Trả {status,added_views}. Tool tool_check_view.py hiện dùng video/update-views, không dùng endpoint này.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `UpdateRealViewsReq`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/video/batch-import` — Nhập video hàng loạt

videos_data: mỗi dòng URL HTTPS TikTok|View cần thêm, số nguyên dương. Lưu initial_views lúc nhập và requested_views cần thêm; target_views = initial_views + requested_views. current_views được cập nhật độc lập; đạt target_views thì COMPLETED. setting_id mặc định 1. Gọi TikWM lấy current_views trước khi lưu, xác định video_id từ đường dẫn /video/ hoặc metadata cho link rút gọn; bỏ query khi lấy ID. Video mới bắt đầu PROCESSING. Ghi ViewLog làm mốc ban đầu. Nếu bất kỳ dòng nào không lấy được metadata/view: HTTP 502 kèm số dòng, không lưu cả lô; không thay lỗi bằng 0. Số view 0 hợp lệ vẫn được lưu. Bỏ trùng theo mã video và link trong cùng lô hoặc đã có; không cộng thêm target của video cũ. proxy_url HTTP(S) tùy chọn, điều tiết TikWM tối thiểu 1 giây/request dùng chung trên cùng máy chủ với tool check view. Trả {status,count,skipped_duplicates,duplicates,imported,message}. Web dùng import-jobs để không chờ HTTP lâu.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `VideoBatchImportRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/video/batch-status` — Android kiểm tra trạng thái nhiều video

video_ids có thể là ID hoặc URL; lấy đoạn cuối làm ID. Trả {status,total_requested,data}. Item tìm thấy: video_id,url,current_views,initial_views,requested_views,target_views,progress_percent,status,created_at,completed_at. progress_percent tính phần tăng từ initial_views / requested_views, có thể >100. Không tìm thấy: video_id,status=NOT_FOUND,message. ID trùng trong yêu cầu vẫn có thể tạo kết quả trùng.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `BatchStatusCheckRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `DELETE /api/v1/video/delete/{video_id}` — Xóa video theo ID database

video_id tại đường dẫn là Video.id số, khác video_id TikTok trong update-views. Trả {status,message}. Có kiểm tra X-Admin-Key.

Tham số:

- `video_id` (path, bắt buộc): Video.id số trong database; KHÔNG truyền mã video TikTok. Kiểu: integer.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/video/import-jobs` — Nhập video và check view chạy nền

Quản trị gửi tối đa 500 dòng Link|View cần thêm và proxy_url HTTP(S) tùy chọn; trả 202 với id theo dõi. Bỏ trùng theo video_id, kiểm tra view trước khi lưu; tối đa 8 job chờ/đang chạy. Proxy không trả lại trong job. Giới hạn TikWM ít nhất 1 giây/request, retry tối đa 3 lần khi bị hạn chế.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `VideoBatchImportRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `202`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/video/import-jobs/{job_id}` — Tiến độ nhập video

Quản trị đọc QUEUED/RUNNING/SUCCEEDED/FAILED, checked/total/duplicates và result/error. Job ở RAM, restart trả 404; nhập lại sẽ bỏ video đã có. Không chứa cấu hình proxy.

Tham số:

- `job_id` (path, bắt buộc):  Kiểu: string.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/video/list` — Web lấy toàn bộ video

Trả mảng video, ID database giảm dần. Mỗi item: id,video_id,url,initial_views,requested_views,target_views,current_views,status,created_at,completed_at. Thời gian có thể null; là chuỗi thời gian server không kèm múi giờ.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/video/partner/add-video` — Đối tác thêm video

partner_key được kiểm tra nếu server có PARTNER_API_KEY. videos gồm url,current_views>=0,target_views>0. Trả {status,message,data:[{video_id,url,current_views,target_views}]}. ID lấy từ đoạn cuối URL; không loại trùng.

Body JSON: `PartnerAddVideoRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/video/speed-stats` — Thống kê tăng view theo thời gian

Trả {status,gain_5m,gain_15m,gain_30m,gain_60m}. Mỗi gain là tổng max(0,current_views-mốc lịch sử gần nhất trước thời điểm), không phải view/phút. Không có mốc lịch sử thì video đó không đóng góp.

Tham số:

- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `GET /api/v1/video/uncompleted` — Android/tool lấy video chưa hoàn thành

Trả {status,total,videos}. Lọc current_views < target_views, status khác COMPLETED và BANNED. Mỗi video: id,video_id,url,initial_views,requested_views,target_views,current_views,status,created_at. total là số video trả về, không phải lượt xem.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

### `POST /api/v1/video/update-views` — Tool báo số view thực tế

Tra bằng Video.video_id chuỗi, không dùng Video.id số. current_views là tổng hiện tại, không phải số cộng thêm. status=BANNED chỉ đổi trạng thái; các status khác không được gán tùy ý: backend tính COMPLETED nếu đủ target, còn lại PROCESSING, đồng thời ghi ViewLog. Trả {status,video_id,current_views,initial_views,requested_views,target_views,video_status}. 404 nếu thiếu video.

Tham số:

- `X-Device-Key` (header, tùy chọn): Khóa client thiết bị/worker cấu hình bằng DEVICE_API_KEY; bắt buộc khi server bật bảo mật và không cung cấp khóa admin hợp lệ. Kiểu: string hoặc null.
- `X-Admin-Key` (header, tùy chọn): Khóa admin gửi qua header. Chỉ bắt buộc về mặt thực thi nếu server cấu hình ADMIN_API_KEY; OpenAPI có thể hiển thị optional. Kiểu: string hoặc null.

Body JSON: `UpdateVideoViewsRequest`. Các trường được giải thích tại mục model bên dưới.

- HTTP `200`: Successful Response; schema: object/dữ liệu tự do.
- HTTP `422`: Validation Error; schema: HTTPValidationError.

## Trường dữ liệu request và model

Bắt buộc/tùy chọn và ràng buộc bên dưới phản ánh model hiện tại. Những quy tắc liên trường hoặc xác thực còn được giải thích ở từng endpoint. `null` khác chuỗi rỗng `""`, mảng rỗng `[]` và trường bỏ sót.

### `BatchDeleteRequest`

- `ids` — bắt buộc; array; phần tử: integer. Danh sách ID số của tài khoản trong database cần xóa.

### `BatchImportRequest`

- `accounts` — bắt buộc; array; phần tử: object. Mảng tài khoản; body import chấp nhận object với các bí danh được mô tả tại endpoint.

### `BatchStatusCheckRequest`

- `video_ids` — bắt buộc; array; phần tử: string. Danh sách mã video TikTok hoặc URL để kiểm tra trạng thái hàng loạt.

### `BatchUpdateAccountsRequest`

- `account_ids` — bắt buộc; array; phần tử: integer; phần tử tối thiểu 1; phần tử tối đa 20000. ID số tài khoản cần chia; 1–20000 phần tử, ID dương, loại trùng trước chia.
- `status` — tùy chọn; string hoặc null. Trạng thái đối tượng. Với tài khoản là chuỗi tự do viết hoa; với update video chỉ BANNED được gán trực tiếp, còn lại backend tính theo target.
- `platform` — tùy chọn; string hoặc null. Mạng xã hội hoặc nền tảng của tài khoản (TIKTOK, FACEBOOK, ZALO, YOUTUBE, INSTAGRAM, OTHER).
- `assigned_device` — tùy chọn; string hoặc null. Mã hoặc tên thiết bị gán cho tài khoản, ví dụ DEV_001 hoặc Chưa gán.
- `note` — tùy chọn; string hoặc null. Ghi chú bổ sung tùy chọn cho đối tượng.

### `BatchUpdateGroupRequest`

- `device_ids` — bắt buộc; array; phần tử: string. Mã thiết bị chuỗi cần nhận tài khoản; 1–500 phần tử, mã phải tồn tại.
- `group_name` — bắt buộc; string. Tên nhóm của thiết bị (ví dụ Box 01, Dàn 1, Mặc định) để phân loại và quản lý theo cụm phone farm.

### `CheckVideoViewRequest`

- `url` — bắt buộc; string; ký tự tối thiểu 1; ký tự tối đa 8192. URL video/đường dẫn nguồn; việc tách video ID hiện dựa trên đoạn cuối URL.

### `CreateDeviceGroupRequest`

- `name` — bắt buộc; string; ký tự tối thiểu 1; ký tự tối đa 100. Tên hiển thị. Kiểm tra thêm quy tắc cụ thể ở mô tả endpoint.
- `note` — tùy chọn; string hoặc null. Ghi chú bổ sung tùy chọn cho đối tượng.

### `DistributeAccountsRequest`

- `account_ids` — bắt buộc; array; phần tử: integer; phần tử tối thiểu 1; phần tử tối đa 20000. ID số tài khoản cần chia; 1–20000 phần tử, ID dương, loại trùng trước chia.
- `device_ids` — bắt buộc; array; phần tử: string; phần tử tối thiểu 1; phần tử tối đa 500. Mã thiết bị chuỗi cần nhận tài khoản; 1–500 phần tử, mã phải tồn tại.

### `GenerateRequest`

- `provider` — bắt buộc; string; chọn ["openai", "gemini"]. Nhà cung cấp AI: openai hoặc gemini; server giữ khóa và model.
- `prompt` — bắt buộc; string; ký tự tối thiểu 1; ký tự tối đa 12000. Yêu cầu người dùng cho AI, 1–12000 ký tự, không được chỉ có khoảng trắng.
- `history` — tùy chọn; array; phần tử: Turn; phần tử tối đa 12. Tối đa 12 lượt hội thoại {role,content}; gửi lịch sử cần thiết để AI sửa mẫu.
- `current_document` — tùy chọn; object hoặc null. Document kịch bản làm ngữ cảnh hoặc null. Chỉ gửi khi người dùng chọn; che dữ liệu có tên bí mật là best effort.

### `HTTPValidationError`

- `detail` — tùy chọn; array; phần tử: ValidationError. Chuỗi lỗi HTTP hoặc danh sách HTTPValidationError; client phải xử lý cả hai dạng.

### `HeartbeatRequest`

- `device_id` — bắt buộc; string; ký tự tối thiểu 1; ký tự tối đa 100. Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices.

### `InputCommand`

- `action` — bắt buộc; string; chọn ["tap", "swipe", "text", "back", "home", "recents"]. Thao tác được phép, không nhận shell command.
- `x` — tùy chọn; number; >= 0.0; <= 1.0 hoặc null. Tọa độ ngang card trên canvas web, không phải tọa độ TAP trên điện thoại.
- `y` — tùy chọn; number; >= 0.0; <= 1.0 hoặc null. Tọa độ dọc card trên canvas web, không phải tọa độ TAP trên điện thoại.
- `end_x` — tùy chọn; number; >= 0.0; <= 1.0 hoặc null. Hoành độ cuối vuốt.
- `end_y` — tùy chọn; number; >= 0.0; <= 1.0 hoặc null. Tung độ cuối vuốt.
- `duration` — tùy chọn; integer; mặc định 350; >= 50.0; <= 2000.0. Thời gian vuốt mili giây.
- `aspect` — tùy chọn; number; <= 10.0; > 0.0 hoặc null. Tỷ lệ rộng/cao để phát hiện xoay màn hình.
- `text` — tùy chọn; string; ký tự tối thiểu 1; ký tự tối đa 2000 hoặc null. Thay nội dung ô đang focus, không ghi log nội dung.

### `InputMode`

- `enabled` — bắt buộc; boolean. Bật điều khiển tay; Android 1.4 tạm dừng kịch bản ở điểm an toàn trước khi nhận lệnh, tắt để tiếp tục.

### `InputResult`

- `id` — bắt buộc; string; ký tự tối đa 100. ID đối tượng; xem loại đối tượng/endpoint. Kịch bản trả id chuỗi, lượt chạy UUID, tài khoản/thiết bị/video là số database.
- `status` — bắt buộc; string; chọn ["SUCCEEDED", "FAILED"]. Trạng thái đối tượng. Với tài khoản là chuỗi tự do viết hoa; với update video chỉ BANNED được gán trực tiếp, còn lại backend tính theo target.
- `message` — tùy chọn; string; mặc định ""; ký tự tối đa 200. Thông báo/kết quả dạng chuỗi; report mặc định rỗng và tối đa 2000 ký tự.

### `MonitorEvent`

- `message` — bắt buộc; string; ký tự tối đa 2000. Thông báo/kết quả dạng chuỗi; report mặc định rỗng và tối đa 2000 ký tự.
- `time` — tùy chọn; integer hoặc null. Thời điểm sự kiện tại điện thoại, mili giây Unix.
- `seq` — tùy chọn; integer hoặc null. Số thứ tự trong tiến trình Android; có thể bắt đầu lại sau khi app khởi động.
- `running` — tùy chọn; boolean hoặc null. Kịch bản có đang chạy hay không.
- `serviceConnected` — tùy chọn; boolean hoặc null. Dịch vụ Accessibility có đang kết nối thật hay không.
- `deviceId` — tùy chọn; string; ký tự tối đa 100 hoặc null. Mã Android của thiết bị phát; nếu có phải khớp đường dẫn.
- `truncated` — tùy chọn; boolean; mặc định false. Thông báo dài đã được rút gọn ở Android.

### `MonitorLogBatch`

- `events` — bắt buộc; array; phần tử: MonitorEvent; phần tử tối đa 100. Tối đa 100 log mỗi lô, theo thứ tự phát sinh.

### `MonitorRequest`

- `source` — bắt buộc; string; chọn ["remote", "adb"]. remote: điện thoại tự chia sẻ sau khi đồng ý; adb: cầu nối USB/ADB trên máy tính.

### `PartnerAddVideoRequest`

- `partner_key` — tùy chọn; string hoặc null. Khóa đối tác so với PARTNER_API_KEY nếu server cấu hình; đây là trường body, không phải X-Admin-Key.
- `videos` — bắt buộc; array; phần tử: PartnerVideoItem. Mảng video nhập từ đối tác: url,current_views,target_views.

### `PartnerVideoItem`

- `url` — bắt buộc; string; ký tự tối thiểu 1. URL video/đường dẫn nguồn; việc tách video ID hiện dựa trên đoạn cuối URL.
- `current_views` — tùy chọn; integer; mặc định 0; >= 0.0. Tổng view thực tế hiện tại, không phải delta cộng thêm; số nguyên không âm trong request video.
- `target_views` — tùy chọn; integer; mặc định 1000; > 0.0. Mục tiêu tổng view của video, số nguyên >0.

### `RealViewItem`

- `video_id` — bắt buộc; integer. Video.id số của database (API tool), không phải ID TikTok.
- `real_views` — bắt buộc; integer; >= 0.0. Tổng view thực tế thay thế current_views. Model hiện không có ràng buộc >=0.

### `RegisterDeviceRequest`

- `device_id` — bắt buộc; string; ký tự tối thiểu 1; ký tự tối đa 100. Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices.
- `device_name` — tùy chọn; string hoặc null. Tên hiển thị/gợi nhớ của máy; không dùng làm khóa duy nhất.
- `battery` — tùy chọn; integer; >= 0.0; <= 100.0 hoặc null; mặc định 100. Phần trăm pin 0–100. register bỏ sót mặc định 100; gửi null không cập nhật pin máy cũ.

### `ReportRequest`

- `device_id` — bắt buộc; string. Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices.
- `status` — bắt buộc; string. Chỉ SUCCEEDED, FAILED hoặc CANCELLED.
- `message` — tùy chọn; string; mặc định ""; ký tự tối đa 2000. Thông báo/kết quả dạng chuỗi; report mặc định rỗng và tối đa 2000 ký tự.

### `ScenarioCreateRequest`

- `schemaVersion` — tùy chọn; integer; mặc định 2; >= 2.0; <= 2.0. Phiên bản contract, chỉ 2 được chấp nhận.
- `id` — tùy chọn; string hoặc integer hoặc null. ID đối tượng; xem loại đối tượng/endpoint. Kịch bản trả id chuỗi, lượt chạy UUID, tài khoản/thiết bị/video là số database.
- `name` — bắt buộc; string; ký tự tối thiểu 1; ký tự tối đa 255. Tên hiển thị. Kiểm tra thêm quy tắc cụ thể ở mô tả endpoint.
- `nodes` — bắt buộc; array; phần tử: ScenarioNodeSchema. Mảng card gồm id,type,category,title,desc,x,y,config,extra. Cần đúng một START.
- `edges` — bắt buộc; array; phần tử: ScenarioEdgeSchema. Mảng dây gồm id,from,fromPort,to; mỗi cổng ra tối đa một dây.
- `variables` — tùy chọn; array; phần tử: ScenarioVariableSchema. Mảng biến name,type,value. Tên chứa chữ/số/_, không được toàn số, không trùng.
- `updatedAt` — tùy chọn; string hoặc null. Metadata thời gian trong document; không dùng làm khóa chống ghi đè.

### `ScenarioEdgeSchema`

- `id` — bắt buộc; string. ID đối tượng; xem loại đối tượng/endpoint. Kịch bản trả id chuỗi, lượt chạy UUID, tài khoản/thiết bị/video là số database.
- `from` — bắt buộc; string. ID card nguồn của dây.
- `fromPort` — bắt buộc; string. Tên cổng ra: TRUE/FALSE/LAP/XONG/ERROR hoặc cổng riêng của loại card.
- `to` — bắt buộc; string. ID card đích của dây; không nối vào START/SUB_START.

### `ScenarioNodeSchema`

- `id` — bắt buộc; string. ID đối tượng; xem loại đối tượng/endpoint. Kịch bản trả id chuỗi, lượt chạy UUID, tài khoản/thiết bị/video là số database.
- `type` — bắt buộc; string. Mã loại card, ví dụ TAP, IF_COMPARE, LOOP_FOR; START là điểm đầu.
- `category` — tùy chọn; string hoặc null. Nhóm giao diện của card; không quyết định lệnh Android.
- `title` — tùy chọn; string hoặc null. Tên hoạt động/card trên web; app ghi thêm tên này vào log bước chạy.
- `desc` — tùy chọn; string hoặc null. Mô tả giao diện để người dùng hiểu card.
- `x` — tùy chọn; number hoặc null. Tọa độ ngang card trên canvas web, không phải tọa độ TAP trên điện thoại.
- `y` — tùy chọn; number hoặc null. Tọa độ dọc card trên canvas web, không phải tọa độ TAP trên điện thoại.
- `config` — tùy chọn; object hoặc null. Thông số thực thi riêng từng loại card. Xem src/SCENARIO_CONTRACT.md và docs/WEB_APP.vi.md.
- `extra` — tùy chọn; string hoặc null. Trường hiển thị bổ sung/legacy; runner dùng type và config để thực thi.

### `ScenarioRenameRequest`

- `name` — bắt buộc; string; ký tự tối thiểu 1; ký tự tối đa 255. Tên hiển thị. Kiểm tra thêm quy tắc cụ thể ở mô tả endpoint.

### `ScenarioSummaryResponse`

- `id` — bắt buộc; string. ID đối tượng; xem loại đối tượng/endpoint. Kịch bản trả id chuỗi, lượt chạy UUID, tài khoản/thiết bị/video là số database.
- `name` — bắt buộc; string. Tên hiển thị. Kiểm tra thêm quy tắc cụ thể ở mô tả endpoint.
- `updated_at` — tùy chọn; string hoặc null. Thời gian cập nhật trên server; gửi nguyên chuỗi vào expectedUpdatedAt khi lưu để phát hiện thay đổi đồng thời.

### `ScenarioUpdateRequest`

- `schemaVersion` — tùy chọn; integer; mặc định 2; >= 2.0; <= 2.0. Phiên bản contract, chỉ 2 được chấp nhận.
- `id` — tùy chọn; string hoặc integer hoặc null. ID đối tượng; xem loại đối tượng/endpoint. Kịch bản trả id chuỗi, lượt chạy UUID, tài khoản/thiết bị/video là số database.
- `name` — bắt buộc; string; ký tự tối thiểu 1; ký tự tối đa 255. Tên hiển thị. Kiểm tra thêm quy tắc cụ thể ở mô tả endpoint.
- `nodes` — bắt buộc; array; phần tử: ScenarioNodeSchema. Mảng card gồm id,type,category,title,desc,x,y,config,extra. Cần đúng một START.
- `edges` — bắt buộc; array; phần tử: ScenarioEdgeSchema. Mảng dây gồm id,from,fromPort,to; mỗi cổng ra tối đa một dây.
- `variables` — tùy chọn; array; phần tử: ScenarioVariableSchema. Mảng biến name,type,value. Tên chứa chữ/số/_, không được toàn số, không trùng.
- `updatedAt` — tùy chọn; string hoặc null. Metadata thời gian trong document; không dùng làm khóa chống ghi đè.
- `expectedUpdatedAt` — tùy chọn; string hoặc null. Phiên bản server từ updated_at của lần đọc. Gửi khi update để phát hiện thay đổi đồng thời (409).

### `ScenarioVariableSchema`

- `name` — bắt buộc; string. Tên hiển thị. Kiểm tra thêm quy tắc cụ thể ở mô tả endpoint.
- `type` — bắt buộc; string. Loại biến: Static, Dynamic Account, Runtime. Runtime được app nạp/ghi lúc chạy.
- `value` — bắt buộc; string. Giá trị biến dạng chuỗi. Mảng/object JSON dùng JSON string; tham chiếu bằng {{TEN_BIEN}}.

### `StartRequest`

- `device_id` — bắt buộc; string; ký tự tối thiểu 1; ký tự tối đa 100. Mã thiết bị Android dạng chuỗi; khác id số trong bảng devices.
- `scenario_id` — bắt buộc; integer. ID số kịch bản no-code lưu trên server; runs/start yêu cầu kịch bản tồn tại, không nhận sentinel -1.

### `Turn`

- `role` — bắt buộc; string; chọn ["user", "assistant"]. Vai trò hội thoại AI, chỉ user hoặc assistant.
- `content` — bắt buộc; string; ký tự tối thiểu 1; ký tự tối đa 12000. Nội dung lượt hội thoại AI, 1–12000 ký tự.

### `UpdateAccountRequest`

- `username` — tùy chọn; string hoặc null. Tên đăng nhập TikTok; dùng để tra/cập nhật tài khoản trên server.
- `password` — tùy chọn; string hoặc null. Mật khẩu đăng nhập. Không đưa giá trị thật vào tài liệu hoặc log.
- `two_fa` — tùy chọn; string hoặc null. Secret 2FA, không phải mã OTP 6 chữ số. Biến app có bí danh twoFa/two_fa.
- `platform` — tùy chọn; string hoặc null. Mạng xã hội hoặc nền tảng của tài khoản (TIKTOK, FACEBOOK, ZALO, YOUTUBE, INSTAGRAM, OTHER).
- `assigned_device` — tùy chọn; string hoặc null. Mã hoặc tên thiết bị gán cho tài khoản, ví dụ DEV_001 hoặc Chưa gán.
- `status` — tùy chọn; string hoặc null. Trạng thái đối tượng. Với tài khoản là chuỗi tự do viết hoa; với update video chỉ BANNED được gán trực tiếp, còn lại backend tính theo target.
- `note` — tùy chọn; string hoặc null. Ghi chú bổ sung tùy chọn cho đối tượng.

### `UpdateAccountStatusRequest`

- `username` — bắt buộc; string. Tên đăng nhập TikTok; dùng để tra/cập nhật tài khoản trên server.
- `status` — bắt buộc; string. Trạng thái đối tượng. Với tài khoản là chuỗi tự do viết hoa; với update video chỉ BANNED được gán trực tiếp, còn lại backend tính theo target.

### `UpdateDeviceNameRequest`

- `name` — bắt buộc; string. Tên hiển thị. Kiểm tra thêm quy tắc cụ thể ở mô tả endpoint.
- `group_name` — tùy chọn; string hoặc null. Tên nhóm của thiết bị (ví dụ Box 01, Dàn 1, Mặc định) để phân loại và quản lý theo cụm phone farm.

### `UpdateRealViewsReq`

- `updates` — bắt buộc; array; phần tử: RealViewItem. Danh sách {video_id,real_views} dành riêng API tool/update-real-views.

### `UpdateSettingRequest`

- `open_link_delay` — tùy chọn; integer; > 0.0 hoặc null; mặc định 5. Giây chờ trước khi mở link video. Mặc định 5; số nguyên >0.
- `video_load_delay` — tùy chọn; integer; > 0.0 hoặc null; mặc định 3. Giây chờ video tải sau khi mở. Mặc định 3; số nguyên >0.
- `watch_time_min` — tùy chọn; integer; > 0.0 hoặc null; mặc định 15. Thời gian xem tối thiểu tính bằng giây; mặc định 15, số nguyên >0.
- `watch_time_max` — tùy chọn; integer; > 0.0 hoặc null; mặc định 30. Thời gian xem tối đa tính bằng giây; mặc định 30, không nhỏ hơn watch_time_min.
- `views_before_rest` — tùy chọn; integer; > 0.0 hoặc null; mặc định 10. Ngưỡng/lượt làm việc của mã mặc định, mặc định 10. Luồng hiện tại còn dùng làm giới hạn vòng luân phiên và số video của phiên một tài khoản; không phải mọi no-code tự áp dụng.
- `rest_time_minutes` — tùy chọn; integer; > 0.0 hoặc null; mặc định 5. Phút nghỉ được lưu trong cấu hình, mặc định 5. Không bảo đảm mỗi luồng hiện tại có bước nghỉ; no-code phải cấu hình thời gian chờ riêng.
- `max_views_per_video` — tùy chọn; integer; > 0.0 hoặc null; mặc định 1000. Ngưỡng view cấu hình, mặc định 1000; không tự thay target_views của video hay count của card.
- `target_platform` — tùy chọn; string hoặc null; mặc định "ALL". Mạng xã hội mục tiêu (TIKTOK, FACEBOOK, ZALO, YOUTUBE, INSTAGRAM, OTHER, hoặc ALL). Khi Android lấy cấu hình thì chỉ cấp tài khoản thuộc nền tảng này.
- `default_scenario_id` — tùy chọn; integer hoặc null. Kịch bản toàn cục: null chưa chọn; -1 chạy mã mặc định app; ID dương chạy document đó nếu tồn tại.

### `UpdateVideoViewsRequest`

- `video_id` — bắt buộc; string. Mã video TikTok dạng chuỗi, dùng tra Video.video_id.
- `current_views` — bắt buộc; integer; >= 0.0. Tổng view thực tế hiện tại, không phải delta cộng thêm; số nguyên không âm trong request video.
- `status` — tùy chọn; string hoặc null. Trạng thái đối tượng. Với tài khoản là chuỗi tự do viết hoa; với update video chỉ BANNED được gán trực tiếp, còn lại backend tính theo target.

### `ValidationError`

- `loc` — bắt buộc; array; phần tử: string hoặc integer. Vị trí dữ liệu sai trong lỗi validation, ví dụ body/watch_time_min.
- `msg` — bắt buộc; string. Thông báo lỗi validation của Pydantic.
- `type` — bắt buộc; string. Mã lỗi validation của Pydantic.
- `input` — tùy chọn; object/dữ liệu tự do. Giá trị đầu vào bị từ chối trong phản hồi validation. Có thể chứa dữ liệu nhạy cảm, tránh ghi nguyên response lỗi vào log.
- `ctx` — tùy chọn; object. Ngữ cảnh/ràng buộc gây lỗi validation, ví dụ giới hạn độ dài hoặc miền giá trị.

### `VideoBatchImportRequest`

- `videos_data` — bắt buộc; array; phần tử: string; phần tử tối thiểu 1; phần tử tối đa 500. Mảng chuỗi URL|View cần thêm, ví dụ https://www.tiktok.com/@demo/video/123|1000.
- `proxy_url` — tùy chọn; string hoặc null. Proxy HTTP(S) tùy chọn cho dịch vụ check view; hỗ trợ tài khoản trong URL, không trả lại giá trị trong tiến độ.
- `setting_id` — tùy chọn; integer; mặc định 1; >= 1.0. ID số cấu hình liên kết video, mặc định 1 khi import; không phải ID kịch bản.

### `ViewProxyRequest`

- `proxies_text` — bắt buộc; string. Mỗi dòng ip:port hoặc ip:port:user:pass. Chuỗi rỗng để xóa danh sách. Không trả lại mật khẩu.

## Trường response và giá trị trạng thái

- `status` ngoài cùng: kết quả API (`success`, hoặc `exist` ở register). `status` trong tài khoản/video/device/run là trạng thái đối tượng, không phải kết quả HTTP.
- `id`: khóa database số ở tài khoản/thiết bị/video; chuỗi số ở kịch bản; UUID ở run. `scenario_id`: ID kịch bản; `device_info.scenario_id=null` cho phép lấy lựa chọn toàn cục.
- `device_name`, `name`: tên máy và bí danh tương đương trong device/list. `ACTIVE` đang liên hệ; `IDLE` quá 10 phút, `OFFLINE` quá 20 phút từ last_active_at, scheduler kiểm tra mỗi phút. Đây không phải bằng chứng card đang chạy.
- `is_new`: máy mới được đăng ký hay đã tồn tại; `data` ở register là object thiết bị. `device_info` trong get-config là thiết bị hiện tại, gồm id/device_id/device_name/status/battery/scenario_id.
- `settings`: cấu hình timing, ID mặc định. `setting_name`: tên cấu hình, hệ thống hiện tạo DEFAULT_SETTING. Không phải tất cả setting đều tự áp dụng cho no-code.
- `total_accounts`: số tài khoản trong accounts trả cho máy. Tài khoản có đủ trạng thái, không chỉ LIVE. `password`/`pass` là cùng mật khẩu; `two_fa`/`twoFA` là cùng secret; `assigned_device`/`assignedDevice` là cùng cách gán.
- Account: `LIVE` dùng được; `WRONG_USER` sai/không tồn tại username; `WRONG_PASS` sai mật khẩu; `WRONG_2FA` lỗi 2FA; `TOO_FREQUENT` giới hạn đăng nhập; `DIE`/`BANNED` bị khóa/cấm. Backend nhận chuỗi trạng thái khác; bộ lọc web gom DIE/BANNED vào nhóm khóa.
- `assigned_count`: số tài khoản duy nhất được chia. `distribution[].device_id`: máy nhận; `distribution[].count`: số tài khoản thuộc tập được chọn được gán cho máy này.
- `total`, `count`, `total_requested`: số item trả về, số video import, số ID yêu cầu đã lọc rỗng; không phải view. `data` có thể là mảng kết quả video đối tác/batch-status, không dùng cố định một kiểu cho mọi API.
- Video `PROCESSING`: đang thực hiện; `COMPLETED`: đạt target; `BANNED`: gỡ/cấm/ẩn theo báo cáo tool; `NOT_FOUND`: chỉ kết quả batch-status không tìm thấy. Đây là trạng thái được lưu/báo cáo, không tự chứng minh nguyên nhân trên TikTok.
- `created_at`, `completed_at`: thời gian tạo/hoàn thành video; có thể null; chuỗi định dạng YYYY-MM-DD HH:MM:SS. `updated_at`: thời gian server cập nhật kịch bản, dùng token chống ghi đè. Múi giờ các endpoint hiện không thống nhất rõ ràng: có datetime.now và datetime.utcnow; client không tự gán Z nếu chuỗi không có timezone.
- `progress_percent`: current_views/target_views ×100, làm tròn 2 số, có thể vượt 100. `video_status`: trạng thái video sau update-views; khác status=success ngoài cùng.
- `gain_5m`, `gain_15m`, `gain_30m`, `gain_60m`: tổng view tăng so mốc lịch sử trước cửa sổ đó; không phải tốc độ trung bình mỗi phút. `added_views`: tổng delta dương được ghi bởi API tool/update-real-views.
- `scenario`: object lựa chọn hoặc null. `document`: graph object; `use_app_default=true` kèm id=-1/document=null chọn mã Kotlin mặc định, không phải graph mẫu ID 5.
- `run`: null khi hàng đợi rỗng; object snapshot sau claim. `updated_at` là mốc liên lạc; `needs_attention=true` khi lượt RUNNING quá hạn heartbeat, không tự chạy lại. `QUEUED` chờ nhận, `RUNNING` đã claim, `SUCCEEDED` xong, `FAILED` lỗi, `CANCELLED` hủy. `message` là mô tả kết quả, không phải toàn bộ log thiết bị.
- AI `configured`: server có key và model. `model`: tên model server cấu hình. `message`: phản hồi hội thoại; `questions`: thông tin còn thiếu; `warnings`: hạn chế/cảnh báo bản nháp; `document`: bản nháp hoặc null. `document_json` là định dạng trao đổi nội bộ với provider, client nhận document object.

## Ví dụ gọi và vòng đời Android

Dữ liệu dưới đây hoàn toàn giả. Dùng origin thực tế của server; không gọi create/start/update để thử nếu không muốn thay đổi dữ liệu.

```http
POST /api/v1/device/register
Content-Type: application/json

{"device_id":"DEMO_DEVICE_01","device_name":"Máy thử nghiệm","battery":80}
```

```http
GET /api/v1/device/get-config/DEMO_DEVICE_01
```

```json
{"status":"success","device_info":{"id":1,"device_id":"DEMO_DEVICE_01","device_name":"Máy thử nghiệm","status":"ACTIVE","battery":80,"scenario_id":5},"settings":{"open_link_delay":5,"video_load_delay":3,"watch_time_min":15,"watch_time_max":30,"views_before_rest":10,"rest_time_minutes":5,"max_views_per_video":1000,"default_scenario_id":null},"scenario":{"id":"5","name":"Mẫu","document":{"schemaVersion":2,"nodes":[],"edges":[],"variables":[]},"updated_at":"2026-01-01T00:00:00","use_app_default":false},"total_accounts":1,"accounts":[{"id":1,"username":"demo_user","password":"DEMO_PASSWORD","two_fa":"","status":"LIVE"}]}
```

Đoạn document rỗng trong response minh họa envelope, không phải graph chạy được. Graph hoàn chỉnh dùng examples/scenario-e2e.json.

```http
POST /api/v1/runs/start
Content-Type: application/json
X-Admin-Key: YOUR_ADMIN_KEY_IF_CONFIGURED

{"device_id":"DEMO_DEVICE_01","scenario_id":5}
```

```http
GET /api/v1/runs/next/DEMO_DEVICE_01
```

```http
POST /api/v1/runs/UUID_FROM_START/report
Content-Type: application/json

{"device_id":"DEMO_DEVICE_01","status":"SUCCEEDED","message":"Đã hoàn thành"}
```

App bình thường đăng ký → get-config → lấy một kịch bản → nạp biến mặc định → chạy. Lượt web: start → next (claim) → chạy snapshot → report; web đọc GET run để thấy kết quả. Claim không tự phát lại nếu app mất kết nối. Developer mở sau 9 lần chạm ô trạng thái; chỉ lúc mở app mới gọi list-full, chọn bản riêng và không nhận lượt web mới. Khóa Developer quay lại kịch bản web và cần Start lại.

## Nguồn kiểm chứng

app/routers/*.py, app/schemas.py, app/security.py, app/models.py, main.py; Android DeviceRepository.kt, ScenarioRunClient.kt, ScenarioSystemVariables.kt, ScriptRunner.kt. Mã 2FA được tạo ngay trên Android bằng TOTP, không gọi dịch vụ ngoài; tool Python: TikWM; AI: OpenAI/Gemini. Đây không phải API do backend dự án cung cấp.
