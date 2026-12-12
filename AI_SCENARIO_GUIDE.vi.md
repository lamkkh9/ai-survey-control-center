# Chat AI tạo kịch bản

Màn hình **Kịch bản → AI Scenario Builder** hỗ trợ OpenAI và Gemini. Người dùng mô tả yêu cầu; AI trả lời hoặc hỏi thêm thông tin. Khi đủ thông tin, web hiển thị bản nháp với card, dây nối, biến và cảnh báo. Bấm **Đưa vào bản soạn mới**, kiểm tra cấu hình rồi lưu/chạy theo luồng hiện có. Chỉnh sửa qua AI tạo một bản soạn mới để tránh ghi đè kịch bản đã lưu.

## Cấu hình server

Đặt biến môi trường cho tiến trình backend rồi khởi động lại:

- `OPENAI_API_KEY`, `OPENAI_MODEL`: API key OpenAI và tên model có hỗ trợ Responses API + Structured Outputs.
- `GEMINI_API_KEY`, `GEMINI_MODEL`: API key Google và tên model có hỗ trợ generateContent + JSON Schema.
- Có thể chỉ cấu hình một nhà cung cấp. Model không được đặt mặc định; chọn tên model đang khả dụng cho tài khoản của bạn.
- Khi `ADMIN_API_KEY` đã được cấu hình, API tạo bản nháp yêu cầu `X-Admin-Key` theo cơ chế xác thực hiện tại. Web đọc khóa admin từ `sessionStorage.admin_api_key`, giống luồng chạy kịch bản. Khi đưa server lên Internet, cần cấu hình xác thực và giới hạn truy cập tại reverse proxy; cơ chế hiện tại cho phép truy cập local khi không đặt khóa admin.

Cài dependency bằng `.venv/Scripts/python.exe -m pip install -r requirements.txt`, build web bằng `npm run build`, chạy backend theo cách dự án đang dùng. API key nhà cung cấp chỉ ở server; không đặt vào mã React, biến `VITE_*`, localStorage hoặc yêu cầu chat. File `.env` không tự được nạp bởi tính năng này; hãy đặt biến môi trường trong cấu hình chạy backend.

## Thông tin người dùng nên cung cấp

Ví dụ: “Mở deeplink https://example.com/item/123 trong package com.example.app; chờ 2 giây; lấy tất cả text của TextView có resourceId com.example.app:id/title, giữ các kết quả trùng vào biến TITLES; ghi TITLES vào log máy; kết thúc.” Dùng package/resourceId/deeplink thực tế. AI được hướng dẫn hỏi lại nếu thiếu thông tin thay vì tự đoán.

Tùy chọn **Gửi kịch bản hiện tại** mới gửi tài liệu đang soạn tới nhà cung cấp. Server che các trường nhận diện được là password/token/API key và giá trị biến Dynamic Account. Đây là che theo tên trường, không đảm bảo nhận diện bí mật trong mọi văn bản/config; hãy kiểm tra nội dung trước khi gửi. Các lượt hội thoại gần nhất cũng được gửi để AI hiểu câu trả lời tiếp nối.

## Kiểm tra và giới hạn

Backend kiểm tra JSON Schema của 36 loại card và cấu trúc graph: ID, loại card, config, biến, START, cổng nối. Web kiểm tra thêm các điều kiện của form trước khi đưa vào bản soạn. JSON Schema không biểu diễn toàn bộ điều kiện hiển thị/bắt buộc có điều kiện; vượt qua kiểm tra không chứng minh thao tác trên app đích sẽ thành công. Card BREAK_LOOP thoát FOR/WHILE trong cùng, tự đi theo dây XONG của vòng; không có cổng TRUE.

AI không được gọi công cụ, không lưu kịch bản, không điều khiển máy hoặc tự chạy. Mỗi tiến trình backend xử lý tối đa hai yêu cầu AI đồng thời, timeout nhà cung cấp 90 giây; tối đa 150 node trong bản nháp. Nút Dừng chờ hủy chờ phía web; lời gọi đang xử lý trên server có thể tiếp tục và vẫn tính phí.

Đã kiểm thử bằng phản hồi giả lập cho cả hai nhà cung cấp, bản nháp hợp lệ/sai cấu trúc, lỗi API, câu hỏi bổ sung, che ngữ cảnh và xác thực HTTP. Kiểm tra Chrome thật (headless) đạt luồng chat hỏi thêm → trả lời → xem bản nháp → đưa vào trình soạn → đổi nhà cung cấp, không có lỗi JavaScript. Chưa xác nhận phản hồi thật hoặc chất lượng kịch bản AI trên máy Android vì chưa cấu hình API key/model thật.

Chạy kiểm tra: `.venv/Scripts/python.exe -m unittest discover -s tests`, `node --test tests/web-contract.test.mjs`; kiểm tra trình duyệt sau build: `.venv/Scripts/python.exe tests/check_ai_builder_ui.py` (cần Chrome và Playwright).

Tài liệu API: [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses), [Gemini generateContent Structured Outputs](https://ai.google.dev/gemini-api/docs/generate-content/structured-output?hl=en).
