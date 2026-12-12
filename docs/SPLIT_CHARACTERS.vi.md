# Tách chuỗi thành từng nhóm ký tự

Trong màn **Kịch bản**, thêm card **Tách văn bản / ký tự** (nhóm Logic Engine).

1. Chọn **Cách tách → Tách lần lượt theo số ký tự**.
2. Nhập **Chuỗi cần tách**, ví dụ `ABCDE`, hoặc biến `{{chuoi_nguon}}`.
3. Nhập **Số ký tự mỗi lần tách**: tự nhập `1`, `2`, `3`, `4`… hoặc biến `{{so_ky_tu}}`. Nhận số nguyên từ 1 đến 100000.
4. Chọn **Biến nhận nhóm ký tự hiện tại**, ví dụ `ky_tu`. Nếu cần, thêm biến nhận tổng số nhóm, ví dụ `so_nhom` (hai biến phải khác nhau).
5. Nối cổng **TRUE** sang bước xử lý `{{ky_tu}}`, rồi nối bước đó quay lại card tách để nhận nhóm kế tiếp. Nối **HẾT DÒNG** sang bước kết thúc/xử lý sau khi hết chuỗi. Lỗi cấu hình đi cổng **ERROR**.

Ví dụ với `ABCDE`: số ký tự 1 nhận A → B → C → D → E; số 2 nhận AB → CD → E; số 3 nhận ABC → DE; số 4 nhận ABCD → E. Nhóm cuối có thể ngắn hơn số đã chọn.

Mỗi lần đi qua card chỉ lấy một nhóm. Sau nhóm cuối, lần đi qua tiếp theo xóa biến nhận thành chuỗi rỗng và đi HẾT DÒNG; tổng số nhóm vẫn được giữ. Chuỗi rỗng có 0 nhóm và đi HẾT DÒNG ngay. Chạy lại kịch bản sẽ bắt đầu lại từ đầu. Khi nguồn hoặc số ký tự thay đổi trong lúc chạy, card cũng bắt đầu lại từ đầu. Dùng biến nguồn riêng với biến kết quả để tránh tự thay đổi nguồn trong vòng lặp.

Khoảng trắng và xuống dòng được giữ nguyên. Đếm theo Unicode code point, không cắt đôi surrogate pair của emoji thông thường. Dấu tổ hợp tách rời và emoji ghép từ nhiều code point có thể được tính thành nhiều ký tự; chức năng không tách theo từ hay theo grapheme cluster.

Web hiển thị xem trước cho chuỗi nhập trực tiếp tối đa 200 đơn vị UTF-16; nguồn dùng biến sẽ được xử lý khi chạy trên Android. Hai chế độ dùng chung loại card SPLIT_TEXT và schemaVersion 2. Kịch bản cũ không có mode vẫn tách từng dòng theo dấu ngăn cách như trước.

Mẫu có thể import trên web: [split-characters.json](../examples/split-characters.json). Mẫu chỉ ghi log, không thao tác lên ứng dụng khác. Cần cài APK mới để Android hiểu mode=characters; APK cũ chưa hỗ trợ chế độ này.
