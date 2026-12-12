# Tiến độ AI Survey Control Center

- Phase 00 · Hoàn tất audit, build, 31 bài kiểm thử và ảnh tham chiếu dashboard.
- Phase 01 · Hoàn tất tạo bản sao tại `C:\Users\admin\Downloads\ai-survey-control-center`. Đối chiếu SHA-256 cho 261 tệp nguồn, trong đó có lockfile frontend và Electron. Git status dự án gốc khớp trước và sau khi sao chép.
- Phạm vi sao chép lấy từ danh sách Git và working tree hiện tại. Bản sao loại trừ lịch sử Git, database, dữ liệu tài khoản và kịch bản cục bộ, thông tin xác thực, cấu hình máy, vật liệu ký, log, dependency đã cài, cache và build artifacts. Mẫu `examples/auto_tiktok.json` có chuỗi khớp mẫu thông tin xác thực nên được loại trừ. Gói Android AAR cũng được loại trừ vì bản demo chỉ dùng frontend.
- Xác minh trên bản kiểm chứng trong thư mục làm việc, sử dụng dependency đã có qua junction đặt ngoài thư mục bàn giao. Vite build thành công, bundle JS có SHA-256 trùng bản Phase 00. 30 bài kiểm thử qua, 0 lỗi, 1 bài được bỏ qua do phụ thuộc mẫu kịch bản TikTok đã loại trừ. Dùng ảnh dashboard Phase 00 làm tham chiếu cho cùng bundle. Backend, Android và Electron chưa chạy trong Phase 01.
- Phase 02 · Hoàn tất.

## Phase 02 · App Shell và hệ thống giao diện

- Tách sidebar, header, drawer mobile và nút đổi giao diện từ `src/App.jsx` vào `src/components/AppShell.jsx`. Giữ React, Tailwind, Lucide, bố cục dashboard và toolbar riêng của kịch bản.
- Đổi tên hiển thị thành AI Survey Control Center. `src/app-shell.css` dùng các biến chung cho nền, viền, chữ, màu cyan, trạng thái menu và focus. Nút sáng/tối đổi khung ứng dụng và nền ngoài. Nội dung nghiệp vụ cũ dùng giao diện tối hiện có.
- Build Vite đạt. Bộ test Node có 30 đạt, 0 lỗi, 1 bỏ qua do cần fixture cục bộ đã loại trừ ở Phase 01. Chromium dùng phản hồi API giả tại loopback. Đã kiểm tra điều hướng sáu tab, sidebar thu gọn, lưu tuỳ chọn, nút đổi giao diện, menu mobile và phím Escape ở 1440 × 960 và 390 × 844.
## Phase 03 · Sidebar và điều hướng

- Hoàn tất 14 route trong ba nhóm Workspace, Automation và System. Route hash hỗ trợ mở thẳng, lịch sử trình duyệt và trả về Tổng quan nếu đường dẫn không tồn tại.
- Tổng quan dùng bố cục hiện có với fetch tắt. 13 route còn lại dùng bảng xem trước từ một tệp dữ liệu mẫu tập trung. Các màn nghiệp vụ cũ được giữ trong mã nguồn để tái sử dụng khi triển khai từng phase.
- Build Vite đạt. Kiểm thử Node có 30 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture riêng. Chromium kiểm tra đủ 14 route, deep link, Back/Forward, route sai và menu mobile. Không phát sinh yêu cầu API. Đã xem ảnh ở 1440 × 960 và 390 × 844.
## Phase 04 · Dashboard khảo sát

- Giữ lưới thẻ chỉ số, vùng biểu đồ, thanh tiến độ và hai khối dưới của Dashboard gốc. Hiển thị đủ 11 chỉ số theo yêu cầu, biểu đồ phiên 7 ngày, tỷ lệ hoàn thành và 5 phiên gần đây.
- Mock Store đọc cục bộ chứa thiết bị, khảo sát, phiên, số lượt AI và token theo phiên, cùng trạng thái hệ thống. Dashboard và các trang xem trước Thiết bị, Danh sách khảo sát, Phiên khảo sát, Thống kê dùng chung dữ liệu này.
- Vite build đạt. Kiểm thử Node có 30 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture riêng. Chromium đối chiếu các chỉ số, biểu đồ, tiến độ, bảng, liên kết tới danh sách phiên và bố cục 1440 × 960 / 390 × 844. Không phát sinh yêu cầu API.
## Phase 05 · Device Manager mô phỏng

- Tái sử dụng lưới thẻ, huy hiệu trạng thái, mẫu nút thao tác và bộ lọc tên/ID không dấu từ màn hình thiết bị gốc. Thêm form thiết bị demo, chi tiết, xác nhận xóa và Live Inspector dạng hộp thoại mô phỏng.
- Start Test tạo phiên từ khảo sát đã chọn. Pause, Resume và Stop cập nhật cùng một phiên, đồng thời phản ánh trên Tổng quan, Phiên khảo sát, Hàng đợi, Live Inspector xem trước và Nhật ký. Xóa thiết bị giữ lịch sử phiên. Dữ liệu thay đổi trong bộ nhớ phiên trình duyệt và đặt lại khi tải lại toàn trang.
- Build Vite đạt. Kiểm thử Node có 30 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture riêng. Chromium kiểm tra thêm/sửa/xóa, tìm kiếm, lọc, hộp thoại, đồng bộ trạng thái và bố cục 1440 × 960 / 390 × 844. Không phát sinh yêu cầu API hoặc thao tác với thiết bị thật.
## Phase 06 · Profile Manager và Survey Manager

- Hồ sơ: tìm kiếm không dấu, lọc khu vực và trạng thái xác nhận, thêm/sửa/xem chi tiết, ngày sinh và tuổi tính theo ngày mô phỏng, thông tin đã xác nhận và lịch sử cập nhật.
- Nhập/xuất hồ sơ theo JSON version 1. Nhập kiểm tra toàn bộ lô trước khi cập nhật Mock Store và tạo ID mới. Tệp xuất chứa các trường hồ sơ để nhập lại. ID và lịch sử cập nhật thuộc từng bản ghi trong bộ nhớ và được tạo lại khi nhập. Dữ liệu demo đặt lại khi tải lại trang.
- Khảo sát: bảng đủ chín cột, tìm kiếm, lọc theo nền tảng/trạng thái, sắp xếp và xem chi tiết. Phiên được lấy trực tiếp từ Mock Store và hiển thị sau Start Test trên trang Thiết bị.
- Build Vite đạt. Bộ Node có 30 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture riêng. Chromium kiểm tra hồ sơ, nội dung JSON xuất, nhập đúng và lô nhập lỗi, bộ lọc, sắp xếp, phiên đồng bộ và giao diện 1440 × 960 / 390 × 844. Không phát sinh yêu cầu API.
## Phase 07 · Live Inspector mô phỏng

- Thay trang xem trước bằng Live Inspector ba cột trên desktop, bố cục xếp dọc trên mobile. Nút Live Inspector từ Thiết bị mở đúng ID demo. Màn hình Android hỗ trợ Zoom, Fit Screen và lớp phủ UI/OCR/câu hỏi.
- Trình mô phỏng có 12 câu chọn một. Start Test, Pause, Resume và Stop dùng chung phiên trong Mock Store. Câu trả lời hợp lệ được lưu cùng phiên, cập nhật tiến độ, nhật ký, số câu đã phân tích và token mô phỏng. Câu cuối đưa phiên sang Hoàn thành. Bộ câu hỏi mẫu dùng chung giữa các khảo sát.
- Bảng chẩn đoán gồm UI Tree, Question Parser, AI Analysis, Profile Memory, Session Memory, Action Executor và Validation Result. Nhật ký có các chế độ Realtime Logs, Error Logs và Debug Information. Lớp phủ và gợi ý AI đều mô phỏng bằng dữ liệu cục bộ.
- Build Vite đạt. Bộ Node có 30 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture riêng. Chromium xác minh liên kết thiết bị, lớp phủ, zoom, kiểm tra câu trả lời, đủ 12 câu, Start/Pause/Resume/Stop, đồng bộ Dashboard và Phiên khảo sát, bố cục 1440 × 960 / 390 × 844 và 0 yêu cầu API.
## Phase 08 · Scenario Builder

- Dùng lại FlowNode, hệ màu theo nhóm, tọa độ cổng và đường cong Bézier của trình chỉnh sửa cũ. Canvas hỗ trợ 13 loại node khảo sát, kéo thả, nối bằng cổng hoặc danh sách, sửa thuộc tính và nhập/xuất JSON version 1.
- Validate kiểm tra luồng một đường từ Start đến Stop, các điểm nối, vòng lặp và node ngoài luồng. Kịch bản đang chỉnh lưu trong Mock Store trong phiên trình duyệt. Xuất JSON để giữ bản sao qua lần tải lại.
- Dry Run đọc thiết bị, hồ sơ, câu hỏi và phiên mẫu từ Mock Store. Canvas tô node đang chạy và cuộn theo bước. User Review chờ xác nhận. Nhật ký ghi từng bước và ghi kết quả tổng hợp vào Nhật ký chung. Dry Run không thay đổi phiên khảo sát hoặc gửi thao tác ra ngoài.
- Build Vite đạt. Bộ Node có 30 đạt, 0 lỗi và 1 bỏ qua do thiếu fixture riêng. Chromium kiểm tra kéo thả, nối cổng, thuộc tính, nhập/xuất, từ chối dữ liệu sai, dừng/chạy đủ 13 bước, User Review, nhật ký chung, desktop/mobile và 0 yêu cầu API.
## Phase 09 · AI Engine và Memory Engine

- AI Engine có bốn provider demo: Local AI, OpenAI, Gemini và Mock Provider. Lưu Model, Context Window, Temperature, Max Tokens, Timeout, Retry, ưu tiên và bật/tắt trong Mock Store. Chạy thử trực tiếp hoặc chọn provider đang bật theo ưu tiên tăng dần. Các giá trị trùng ưu tiên dùng thứ tự hiển thị.
- Kết quả, retry, timeout, token và thời gian là số liệu mô phỏng. Bảng AI Engine thống kê các lượt chạy thử trên màn hình này. Dashboard tiếp tục tổng hợp mức sử dụng theo phiên khảo sát. Không gọi API provider.
- Memory Engine có Profile, Session, Semantic và Knowledge Memory. Tra cứu không dấu, lọc trạng thái, xem nguồn và đánh dấu đã kiểm tra. Hồ sơ, câu trả lời từ Live Inspector và thông tin khảo sát được đọc từ Mock Store. Dấu kiểm tra áp dụng cho giá trị đã xem.
- Thay đổi tồn tại trong phiên trình duyệt và đặt lại khi tải lại toàn trang. Build Vite đạt. Bộ Node có 30 đạt, 0 lỗi và 1 bỏ qua do thiếu fixture riêng. Chromium kiểm tra cấu hình sai/đúng, định tuyến, retry/timeout, bốn tab, nguồn dữ kiện, lọc, đồng bộ Session Memory, ảnh desktop/mobile và 0 yêu cầu API.
## Phase 10 · Nhật ký, Thống kê và Cài đặt

- Nhật ký hiển thị thời gian, mức độ, nguồn và chi tiết sự kiện. Tìm không dấu và lọc theo mức/nguồn. Mock Store ghi sự kiện phiên, Dry Run, AI chạy thử và lưu cài đặt. Có dữ liệu lỗi mẫu.
- Thống kê dùng dữ liệu phiên chung với Dashboard. Bộ lọc thời gian, nền tảng và trạng thái cập nhật thẻ chỉ số, biểu đồ phân bố và bảng tổng hợp theo khảo sát. Khoảng thời gian tính đến ngày dữ liệu mô phỏng.
- Cài đặt dùng chung với khung ứng dụng, Thiết bị, Live Inspector và Nhật ký. Hỗ trợ sáng/tối cho khung, khảo sát mặc định khi Start Test và mức lọc Nhật ký mặc định. Tùy chọn đặt lại khi tải lại trang.
- Build Vite đạt. Bộ Node có 30 đạt, 0 lỗi và 1 bỏ qua do thiếu fixture riêng. Chromium xác minh bộ lọc, chi tiết, số liệu thay đổi khi tạo phiên, đồng bộ tùy chọn, ảnh desktop/mobile và 0 yêu cầu API.
## Phase 11 · Đồng bộ Mock Store

- Start Test tạo phiên, tác vụ có ID ổn định và sự kiện Nhật ký trong một lần cập nhật. Hàng đợi đọc trạng thái và tiến độ từ phiên liên kết. Thiết bị, Hàng đợi, Phiên khảo sát và Live Inspector có chung thao tác Pause/Resume/Stop. Thao tác từ màn hình cũ không thể ghi đè phiên khác.
- Danh mục nền tảng liên kết với khảo sát qua ID. Câu hỏi dùng chung giữa trình mô phỏng, kịch bản và Memory Engine. Câu trả lời thuộc phiên và liên kết câu hỏi bằng ID. Thao tác trả lời đồng bộ tiến độ, dữ kiện bộ nhớ, thống kê, Nhật ký và số liệu AI.
- Live Inspector chọn provider mô phỏng theo cấu hình AI Engine. AI Engine lọc được số liệu mới theo lượt thử riêng hoặc theo phiên. Dashboard và Thống kê tổng hợp mức sử dụng của phiên. Các số liệu mẫu cũ không truy ngược đến từng provider.
- Interface `mockService` cung cấp snapshot, subscribe và thao tác mô phỏng. Dữ liệu sống trong bộ nhớ của tab và đặt lại khi tải lại trang.
- Build Vite đạt. Bộ Node có 30 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture riêng. Kiểm tra thêm xác minh cập nhật nguyên khối, chặn thao tác sai/trùng và hoàn thành 12 câu. Chromium xác minh thao tác xuyên màn hình, định tuyến AI, Memory, Thống kê, Nhật ký, ảnh desktop/mobile và 0 yêu cầu API.
## Phase 12 · Kiểm thử giao diện

- Kiểm tra 14 màn hình ở desktop 1440 × 960 và mobile 390 × 844, thêm 5 màn hình ở 320 × 640. Chạy lại các luồng Thiết bị, Hồ sơ, Khảo sát, Live Inspector, Kịch bản, Hàng đợi, AI, Memory, Thống kê, Nhật ký và Cài đặt.
- Sửa focus thoát menu mobile khi nhấn Tab. Menu giữ focus, trả focus khi đóng và đóng khi chuyển sang desktop. Kiểm tra lại bằng phím và thao tác chạm mô phỏng.
- Build Vite đạt. Node 30 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture riêng. 10 lượt Chromium và kiểm tra tính nhất quán Mock Store đạt, không phát sinh yêu cầu API. Chi tiết ở `docs/TEST_REPORT.md`.
## Phase 13 · Đóng gói Windows x64

- Build thành công NSIS Setup và Portable x64 từ bản sao. Electron mở trực tiếp frontend cục bộ, Tailwind CSS nằm trong gói. Đã đối chiếu SHA-256 và xác nhận cả hai tệp chưa ký Authenticode.
- Đã cài, chạy và gỡ Setup trong thư mục kiểm thử, đồng thời chạy thử Portable. Luồng Thiết bị, Hàng đợi, Live Inspector và Nhật ký đạt trên Windows 10 Pro x64. Môi trường chưa hỗ trợ kiểm thử trực tiếp trên Windows 11.
- Bộ Node có 30 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture riêng. Chromium kiểm tra lại desktop/mobile và đủ 14 route. Xem `docs/TEST_REPORT.md` và `docs/WINDOWS_11.md`.

## Hoàn thiện hồ sơ bàn giao

- Bổ sung `AGENTS.md`, `docs/UI_SPEC.md`, `docs/TASKS.md` và bảng 11 tiêu chí trong `docs/HANDOVER.md`. README trỏ đến tài liệu bàn giao và hướng dẫn Windows.
- Đối chiếu lại SHA-256 và tình trạng Authenticode của cả hai gói. Hai checksum khớp và hai gói chưa ký.
- Phạm vi xác minh trên máy vẫn là Windows 10 Pro x64. Kiểm thử Setup và Portable trên Windows 11 x64 còn mở.

## Bản 1.1.0 · Canvas cho kịch bản lớn

- Tăng giới hạn kịch bản từ 80 lên 2.000 node. Thêm chế độ toàn màn hình, zoom, vừa khung, kéo canvas, ẩn/hiện thuộc tính và tìm, định vị node theo tên hoặc ID.
- Canvas dựng các thẻ trong và sát vùng hiển thị khi chỉnh sửa. Ở mức zoom dưới 30%, dùng bản đồ tổng thể. Kịch bản JSON vẫn dùng version 1.
- Chromium đạt ca 1.000/2.000 node, từ chối 2.001 node, chọn và kéo node gần cuối, vừa khung, kéo canvas và kiểm tra mobile 390 px. Hồi quy kịch bản mẫu đạt. Bộ Node có 32 đạt, 0 lỗi, 1 bỏ qua do thiếu fixture riêng.

## Bản 1.1.1 · Bố cục trình chỉnh sửa cũ

- Canvas mở sát khung ứng dụng. Thanh công cụ nằm trên, thư viện node bên trái, vùng vẽ ở giữa, thuộc tính bên phải và nhật ký Dry Run thu gọn ở đáy.
- Kéo node từ thư viện vào canvas hoặc bấm để thêm. Kéo từ cổng xanh sang node đích để nối. Trên mobile, mở thư viện hoặc thuộc tính khi cần.
- Giữ giới hạn 2.000 node, toàn màn hình, bản đồ tổng thể, zoom và tìm nhanh từ bản 1.1.0.
