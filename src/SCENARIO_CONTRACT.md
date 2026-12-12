# QUY CHUẨN ĐỒNG NHẤT WEB ↔ APP — KỊCH BẢN AUTOMATION

> Tài liệu này là **hợp đồng** giữa hai bên:
> - **Web** (`App.jsx`, màn hình *Kịch bản*): chỉ **soạn** và **lưu** kịch bản.
> - **App Android / worker**: chỉ **chạy** kịch bản.
>
> Phần bảng (cổng, card, hằng số) được **tự sinh từ `App.jsx`** bởi `tools/gen-contract.mjs`, nên luôn khớp với code web.
> Đi kèm: `scenario.schema.json` (kiểm tra cấu trúc) và `scenario-test-vectors.json` (kiểm tra hành vi giống nhau).
> Phiên bản định dạng hiện tại: **schemaVersion = 2**.

---

## 0. NGUYÊN TẮC ĐỒNG NHẤT

SPLIT_TEXT hỗ trợ `mode=lines` (mặc định cho tài liệu cũ) và `mode=characters`. Chế độ ký tự dùng `source`, `chunkSize` (số nguyên 1..100000 hoặc biến), `targetVar` và `countVar` tùy chọn. Mỗi lần đi qua card lấy nhóm Unicode code point kế tiếp, giữ nguyên khoảng trắng/xuống dòng; nhóm cuối có thể ngắn. Hết nguồn: xóa targetVar và đi HET_DONG, không tự quay lại đầu. Đổi nguồn hoặc chunkSize bắt đầu lại; chạy mới có con trỏ mới. Hai biến kết quả không được trùng tên. Hướng dẫn: docs/SPLIT_CHARACTERS.vi.md.

1. **Một nguồn sự thật:** chỉ có **tài liệu kịch bản JSON** (mục 1) đi giữa hai bên. Web không gửi lệnh riêng, app không đoán ý web.
2. **Không logic ngầm:** mọi thứ app cần để chạy phải nằm trong `config` của card. Web không bao giờ phụ thuộc vào việc app "tự biết".
3. **Cùng một bộ test:** web và app đều phải qua `scenario-test-vectors.json`. Hai bên cho **cùng kết quả** thì mới gọi là đồng nhất.
4. **Mở rộng không phá cũ:** thêm card mới / thêm khóa `config` tùy chọn thì **không** đổi `schemaVersion`. Đổi nghĩa hoặc xóa trường thì **tăng** `schemaVersion` (mục 8).
5. **Lỗi phải nói rõ, không im lặng:** card không chạy được thì ghi log lỗi và đi cổng `ERROR` (hoặc dừng). Không bao giờ bỏ qua card một cách âm thầm.

---

## 1. TÀI LIỆU KỊCH BẢN

```json
{
  "schemaVersion": 2,
  "id": "12",
  "name": "TikTok Auto View",
  "updatedAt": "2026-10-04T10:00:00.000Z",
  "nodes": [
    { "id": "start-node", "type": "START", "category": "START", "title": "🚀 BẮT ĐẦU KỊCH BẢN", "desc": "", "extra": "", "x": 80, "y": 180 },
    { "id": "node-1", "type": "KEY_HOME", "category": "SYSTEM", "title": "🏠 Home", "desc": "", "x": 420, "y": 180,
      "config": { "waitBefore": { "min": "300", "max": "300", "random": false }, "waitAfter": { "min": "500", "max": "500", "random": false } } }
  ],
  "edges": [ { "id": "edge-1", "from": "start-node", "fromPort": "TRUE", "to": "node-1" } ],
  "variables": [ { "name": "APP_PACKAGE", "type": "Static", "value": "com.ss.android.ugc.trill" } ]
}
```

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `schemaVersion` | số nguyên | Phiên bản định dạng. Thiếu = `1` (bản cũ). |
| `id` | chuỗi / `null` | Mã kịch bản do nơi lưu cấp. `null` = chưa lưu. Luôn coi là **chuỗi** khi so sánh. |
| `name` | chuỗi | Tên hiển thị. |
| `updatedAt` | ISO 8601 | Thời điểm lưu. **Server là bên quyết định** nếu có. |
| `nodes[]` | mảng | Các card. Có đúng **một** card `START` (và 0 hoặc nhiều card `SUB_START` làm điểm bắt đầu nhánh hàm con). |
| `nodes[].id` | chuỗi | Duy nhất trong kịch bản. |
| `nodes[].type` | chuỗi | Loại card (mục 4). |
| `nodes[].config` | đối tượng | Cấu hình. **Có với mọi card ở mục 4**, không có với `START`. |
| `nodes[].extra` | chuỗi | **Chỉ** card cũ chưa chuyển đổi và `START`. App **không** chạy card chỉ có `extra`. |
| `nodes[].title` `desc` `x` `y` `category` | | Chỉ để hiển thị trên web. App **bỏ qua**. |
| `edges[]` | mảng | `{ id, from, fromPort, to }`. Mỗi cặp `(from, fromPort)` có **tối đa một** dây. |
| `variables[]` | mảng | `{ name, type, value }` (`type`: `Static`, `Dynamic Account`, `Runtime`). Giá trị là **chuỗi**. |

Quy tắc chung:
- Khóa lạ trong `config` / tài liệu: **bỏ qua** (để bản mới thêm khóa không làm bản cũ hỏng).
- `type` lạ: app **báo lỗi** card đó (không bỏ qua im lặng).
- Dây thiếu `fromPort` coi là `TRUE`.

---

## 2. BIẾN `{{tên}}`

- Cú pháp **duy nhất**: `{{tên_biến}}`. Dạng một ngoặc `{tên}` **không còn** là biến.
- `tên` khớp `^(?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+$` (chữ, số, `_`, có ít nhất một chữ cái). Tên bắt đầu bằng số được phép nhưng web **cảnh báo** (nên dùng `two_fa` thay `2fa`). Không có khoảng trắng trong `{{ }}`.
- **Thay thế** (áp dụng cho mọi ô nhập, kể cả đường dẫn JSON, URL, header, body, lệnh ADB):
  1. `{{tên}}` mà `tên` **không phải biến** (không khai báo và không có card nào gán) → **giữ nguyên** nguyên văn.
  2. `tên` là biến nhưng **chưa có giá trị** → **lỗi** `biến {{tên}} chưa có giá trị`; card đi cổng `ERROR`, lệnh/yêu cầu **không** được chạy với chỗ trống. (Ngoại lệ duy nhất: biến đích của card **Bộ đếm**, coi là `0`.)
  3. Mọi ngoặc nhọn khác (JSON `{"a":1}`, `{x}`, `{{ x }}`) **không bao giờ** bị đụng tới.
- **Số hay chữ:** giá trị là *số* khi khớp `^-?\d+(\.\d+)?$`, còn lại là *chữ*. Không có khai báo kiểu.
- Biến do card gán (`targetVar`, `indexVar`, dòng lấy dữ liệu, tên vị trí của Tách văn bản…) **không** có dấu ngoặc: ghi `user`, không ghi `{{user}}`.
- **Biến mới** chỉ có hiệu lực khi kịch bản được **lưu**: web thêm vào `variables[]` với `type = "Runtime"`.

---

## 3. THỜI GIAN CHỜ, LỖI, CỔNG NỐI

### 3.1. Thứ tự chạy một card
`chờ waitBefore` → `thực thi` → (thành công) `chờ waitAfter` → đi theo dây của **cổng kết quả**.

`waitBefore` / `waitAfter` = `{ "min": "300", "max": "500", "random": true }` (mili giây, là chuỗi, có thể chứa `{{biến}}`):
- `random = false` → chờ đúng `min`.
- `random = true` → chờ ngẫu nhiên số nguyên trong `[min, max]`.
- Sau khi thay biến, giá trị không phải số ≥ 0 → lỗi card.

### 3.2. Lỗi
Card **thực thi thất bại** (không tìm thấy phần tử, lệnh ADB lỗi, biến chưa có giá trị, chia cho 0, request thất bại…) thì: **ghi log lỗi** → nếu có dây từ cổng `ERROR` thì đi theo → nếu **không có** thì **dừng kịch bản** và báo lỗi.
- Cổng rẽ nhánh như `FALSE`, `KHONG_THAY`, `HET_DONG`, `XONG` là **kết quả bình thường**, không phải lỗi.
- Cổng đánh dấu *tùy chọn* trong bảng cổng (`ERROR`, `THAT_BAI`, `LOI_JSON`) mà không có dây → **dừng kịch bản** (không phải kết thúc thành công).
- Đi tới cổng **không tùy chọn** mà không có dây → **kịch bản kết thúc thành công**.

### 3.3. Cổng

| Mã cổng (`fromPort`) | Nhãn | Tùy chọn (không dây = dừng) | Ý nghĩa |
|---|---|---|---|
| IN | IN | không | Cổng VÀO (IN) |
| TRUE | TRUE | không | Cổng TIẾP THEO / TRUE (Xanh lục) |
| LAP | LẶP | không | Cổng LẶP: nối các card cần lặp, card cuối nối quay lại |
| FALSE | FALSE | không | Cổng FALSE (Đỏ) |
| XONG | XONG | không | Cổng XONG: đi tiếp khi lặp xong |
| HET_DONG | HẾT DÒNG | không | Cổng HẾT DÒNG: không còn dòng hoặc nhóm ký tự để tách |
| THANH_CONG | THÀNH CÔNG | không | Cổng THÀNH CÔNG (Xanh lục) |
| THAT_BAI | THẤT BẠI | có | Cổng THẤT BẠI (Đỏ). Không nối thì kịch bản dừng |
| LOI_JSON | LỖI JSON | có | Cổng LỖI JSON: JSON sai định dạng. Không nối thì kịch bản dừng |
| THAY | THẤY | không | Cổng THẤY: tìm thấy phần tử |
| KHONG_THAY | KHÔNG THẤY | không | Cổng KHÔNG THẤY: hết số lần cuộn vẫn chưa thấy |
| ERROR | ERROR | có | Cổng ERROR: chỉ chạy khi card lỗi. Không nối dây thì kịch bản dừng |

`IN` là cổng vào của mọi card (trừ `START` và `SUB_START`), không xuất hiện trong `fromPort`. Card không khai báo riêng có cổng: `TRUE`, `ERROR`; `START` và `SUB_START` chỉ có `TRUE`.

### 3.4. Vòng lặp
- **Thân vòng lặp** của For/While = các card chạy được từ cổng `LAP` **và** quay lại được card đó (đi ngược bỏ qua dây phát ra từ cổng `LAP` của vòng khác). Thuật toán chuẩn nằm trong `scenario-test-vectors.json` (nhóm `loops`).
- Dây **từ trong thân ra ngoài** (không phải về card vòng lặp) = **thoát vòng lặp**.
- Dây **từ trong thân về chính card For/While** = **vòng kế tiếp** (gồm cả trường hợp "bỏ qua vòng này" nối thẳng từ card rẽ nhánh).
- Đi vào card For/While bằng dây **không** phải dây quay lại (tức từ ngoài thân) = **vào vòng lặp mới, bộ đếm bắt đầu lại từ đầu**.
- Dây từ ngoài thân trỏ **vào giữa** thân (không qua card vòng lặp) là cấu trúc **không hợp lệ**: web cảnh báo; app nên từ chối chạy kịch bản đó.

### 3.5. Nhánh hàm con nội bộ (Subroutine)
- Nhánh hàm con được vẽ trực tiếp trên cùng canvas với kịch bản chính, bắt đầu bằng card **`SUB_START`** (không nối dây từ `START` chính).
- Cuối nhánh hàm con kết thúc bằng card **`RETURN`** (không có cổng ra).
- Luồng chạy: Khi luồng chính gặp card **`CALL_SCENARIO`** với `targetType = "subroutine"`, runner lưu vị trí node gọi vào ngăn xếp gọi (`callStack`), nhảy tới node `SUB_START` có `name` khớp với cấu hình, và thực thi các node trong nhánh con.
- Khi nhánh con gặp card `RETURN` (hoặc hết node): runner rút khung gọi (`pop stack`) và tự động quay lại tiếp tục chạy từ cổng **`TRUE`** của card `CALL_SCENARIO` vừa gọi.
- Nếu nhánh con gặp lỗi trong quá trình thực thi: xử lý qua cổng `ERROR` như bình thường. Nếu không nối dây `ERROR`, toàn bộ kịch bản dừng lại báo lỗi.
- Biến: nếu `inheritVariables = true`, nhánh con dùng chung và đọc/ghi đè trực tiếp lên tập biến của kịch bản cha.

---

## 4. DANH MỤC CARD VÀ `config`

Mọi card (trừ `START`) có thêm `waitBefore`, `waitAfter` (mục 3.1). Dạng dữ liệu theo từng `kind` ở bảng dưới:

| kind | Dạng trong `config` |
|---|---|
| `varInput` | chuỗi (có thể chứa `{{biến}}`) |
| `varTarget` | chuỗi = tên biến (không có `{{ }}`), có thể rỗng nếu tùy chọn |
| `locator` | `{ "kind": "xpath" \| "text" \| "resourceId" \| "accessibilityId", "value": "…" }` |
| `select` | một trong các giá trị liệt kê |
| `checkbox` | boolean |
| `point` | `{ "x": "…", "y": "…" }` (chuỗi số hoặc biến) |
| `area` | `{ "x1","y1","x2","y2" }` (chuỗi số hoặc biến) |
| `range` | `{ "min": "…", "max": "…" }` |
| `conditions` | **hai khóa phẳng** `conditions: [{left, op, right}]` và `joinOp: "AND" \| "OR"` |
| `splitFields` | `[{ "varName": "user" }]` |
| `extractList` | `[{ "path": "…", "targetVar": "…", "condition"?: { "conditions": […], "joinOp": … } }]` |
| `headers` | `[{ "name": "…", "value": "…" }]` |
| `sampleJson` | chuỗi. **Chỉ để soạn trên web, app bỏ qua.** |

Phép so sánh `op`: `==` (=) · `!=` (≠) · `>` (>) · `<` (<) · `>=` (≥) · `<=` (≤) · `contains` (chứa) · `startsWith` (bắt đầu bằng) · `endsWith` (kết thúc bằng)

## 4.1. Card START

Điểm vào của kịch bản. Cổng ra: `TRUE`. Không có `config`.

## 4.2. Nhóm Giao Diện

### `TAP` — 👆 Bấm

Bấm theo phần tử hoặc tọa độ: thường, đôi, ấn giữ. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `target` | select | không | `"element"` | một trong: `element`, `coordPoint`, `coordArea` |
| `locator` | locator | khi trường hiện | `{"kind":"xpath","value":""}` |  |
| `point` | point | khi trường hiện | `{"x":"","y":""}` |  |
| `area` | area | khi trường hiện | `{"x1":"","y1":"","x2":"","y2":""}` |  |
| `tapKind` | select | không | `"single"` | một trong: `single`, `double`, `hold` |
| `holdMs` | varInput | khi trường hiện | `"1000"` | số (hoặc biến) |

Ý nghĩa các trường và lựa chọn:

- `target`: Cách xác định vị trí. element: Theo phần tử; coordPoint: Theo tọa độ · điểm (x, y); coordArea: Theo tọa độ · vùng của nút (bấm ngẫu nhiên bên trong)
- `locator`: Phần tử cần bấm. Không tìm thấy phần tử thì card báo lỗi: ghi log và đi cổng ERROR (không nối ERROR thì kịch bản dừng).
- `point`: Điểm bấm
- `area`: Vùng của nút (x1, y1 = góc trên trái · x2, y2 = góc dưới phải). Khi chạy, bấm ngẫu nhiên một vị trí bên trong vùng này.
- `tapKind`: Kiểu bấm. single: Bấm thường; double: Bấm đôi; hold: Ấn giữ
- `holdMs`: Thời gian giữ (ms)

### `SWIPE` — 📜 Vuốt

Vuốt đơn giản, tùy chọn hoặc ngẫu nhiên. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `mode` | select | không | `"simple"` | một trong: `simple`, `custom`, `random` |
| `direction` | select | không | `"up"` | một trong: `up`, `down`, `left`, `right` |
| `from` | point | khi trường hiện | `{"x":"","y":""}` |  |
| `to` | point | khi trường hiện | `{"x":"","y":""}` |  |

Ý nghĩa các trường và lựa chọn:

- `mode`: Kiểu vuốt. simple: Đơn giản (chọn hướng); custom: Tùy chọn (nhập điểm đầu và điểm cuối); random: Ngẫu nhiên
- `direction`: Hướng vuốt. App tự lấy điểm đầu và điểm cuối.. up: Vuốt lên; down: Vuốt xuống; left: Vuốt trái; right: Vuốt phải
- `from`: Điểm bắt đầu (x, y)
- `to`: Điểm kết thúc (x, y)

### `TYPE_TEXT` — ⌨️ Nhập text

Xóa và/hoặc nhập văn bản vào ô nhập. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `doClear` | checkbox | không | `false` |  |
| `doType` | checkbox | không | `true` |  |
| `locator` | locator | khi trường hiện | `{"kind":"xpath","value":""}` |  |
| `text` | varInput | khi trường hiện | `""` |  |
| `inputMode` | select | không | `"char"` | một trong: `paste`, `char` |
| `typeTime` | range | khi trường hiện | `{"min":"50","max":"200"}` |  |

Ý nghĩa các trường và lựa chọn:

- `doClear`: Xóa text (xóa sạch nội dung cũ của ô nhập)
- `doType`: Nhập text (gõ nội dung mới). Chọn cả hai: xóa trước, nhập sau
- `locator`: Ô nhập. Không tìm thấy phần tử thì card báo lỗi: ghi log và đi cổng ERROR (không nối ERROR thì kịch bản dừng).
- `text`: Nội dung văn bản
- `inputMode`: Kiểu nhập. paste: Dán cả đoạn một lần; char: Gõ từng ký tự
- `typeTime`: Thời gian nhập: nghỉ ngẫu nhiên giữa các ký tự (ms)

### `ELEMENT_EXISTS` — 👁 Kiểm tra phần tử xuất hiện

Chờ phần tử xuất hiện: thấy thì TRUE, hết giờ thì FALSE. Cổng ra: `TRUE`, `FALSE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `locator` | locator | có | `{"kind":"xpath","value":""}` |  |
| `timeoutMs` | varInput | có | `"5000"` | số (hoặc biến) |

Ý nghĩa các trường và lựa chọn:

- `locator`: Phần tử cần kiểm tra
- `timeoutMs`: Thời gian chờ tối đa (ms). Thấy phần tử trong thời gian chờ: đi cổng TRUE ngay (không chờ hết giờ). Hết giờ vẫn không thấy: đi cổng FALSE. Kết quả chỉ dùng để rẽ nhánh, không lưu vào biến. App tự quét mỗi 500ms.

### `GET_ELEMENT_TEXT` — 🔤 Lấy text phần tử

Lấy text của phần tử, gán vào biến. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `locator` | locator | có | `{"kind":"xpath","value":""}` |  |
| `resultMode` | select | không | `"first"` | một trong: `first`, `all` |
| `targetVar` | varTarget | có | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `locator`: Phần tử cần lấy text. Không tìm thấy phần tử thì card báo lỗi: ghi log và đi cổng ERROR (không nối ERROR thì kịch bản dừng).
- `resultMode`: Số lượng kết quả. Lấy tất cả giữ một kết quả cho mỗi phần tử khớp, kể cả text trùng nhau hoặc rỗng, theo thứ tự tìm thấy. Không tự quét ngoài locator. Với Resource ID mẫu, dùng * cho phần ID thay đổi và có thể kết hợp class android.widget.TextView.. first: Lấy một phần tử đầu tiên; all: Lấy tất cả phần tử (JSON array)
- `targetVar`: Gán text vào biến

### `SCROLL_UNTIL` — ⏬ Cuộn tới khi thấy phần tử

Cuộn ngẫu nhiên đến khi thấy phần tử hoặc hết số lần. Cổng ra: `THAY`, `KHONG_THAY`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `locator` | locator | có | `{"kind":"xpath","value":""}` |  |
| `direction` | select | không | `"up"` | một trong: `up`, `down`, `left`, `right` |
| `maxScrolls` | varInput | có | `"10"` | số (hoặc biến) |

Ý nghĩa các trường và lựa chọn:

- `locator`: Phần tử cần tìm
- `direction`: Hướng cuộn. up: Lên (vuốt ngón tay lên); down: Xuống (vuốt ngón tay xuống); left: Sang trái; right: Sang phải
- `maxScrolls`: Số lần cuộn tối đa. Thấy phần tử thì dừng ngay (đi cổng THẤY). Hết số lần mà vẫn chưa thấy thì đi cổng KHÔNG THẤY. Mỗi lần cuộn dùng cách vuốt ngẫu nhiên của card Vuốt (điểm bắt đầu trong 1/4 màn hình, dài khoảng 2/3 màn hình, có vùng an toàn).

### `AI_OCR` — 🤖 Nhận diện chữ (OCR)

Nhận diện chữ bằng AI (Game / Webview). Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `text` | varInput | có | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `text`: Chữ cần nhận diện. Nhận diện chữ bằng AI trên ảnh màn hình (dùng cho Game / Webview không có cây phần tử).

### `TEMPLATE_MATCH` — 🖼️ Khớp ảnh mẫu

Khớp ảnh PNG/JPG đã nhập trong app, tương quan ảnh cùng kích thước. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `imageName` | varInput | có | `""` |  |
| `threshold` | varInput | có | `"95"` | số (hoặc biến) |

Ý nghĩa các trường và lựa chọn:

- `imageName`: Ảnh mẫu (tên file). Nhập ảnh mẫu trong app, dùng đúng tên PNG app thông báo. Khớp tương quan ảnh cùng tỷ lệ; không cần OpenCV.
- `threshold`: Độ giống tối thiểu (%)

### `CHECK_PIXEL` — 🎨 Kiểm tra màu điểm ảnh

Kiểm tra mã HEX tại tọa độ (x, y). Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `point` | point | có | `{"x":"","y":""}` |  |
| `hex` | varInput | có | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `point`: Tọa độ điểm ảnh (x, y)
- `hex`: Mã màu HEX

## 4.3. Nhóm Phím Hệ Thống

### `KEY_BACK` — ◀️ Quay lại

Bấm phím Back của Android. Cổng ra: `TRUE`, `ERROR`.

_Chỉ có `waitBefore`, `waitAfter`._

### `KEY_HOME` — 🏠 Home

Bấm phím Home, về màn hình chính. Cổng ra: `TRUE`, `ERROR`.

_Chỉ có `waitBefore`, `waitAfter`._

### `KEY_APP_SWITCH` — 🗂 Đa nhiệm

Mở danh sách app đang chạy. Cổng ra: `TRUE`, `ERROR`.

_Chỉ có `waitBefore`, `waitAfter`._

## 4.4. Nhóm Hệ Thống & Ứng Dụng

### `LAUNCH_APP` — 🚀 Mở app

Mở app theo package hoặc mở Deeplink/URL do bạn nhập. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `launchMode` | select | không | `"app"` | một trong: `app`, `deeplink` |
| `package` | varInput | có | `""` |  |
| `activity` | varInput | không | `""` |  |
| `deeplink` | varInput | khi trường hiện | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `launchMode`: Cách mở. app: Mở ứng dụng; deeplink: Mở Deeplink/URL
- `package`: Package
- `deeplink`: Deeplink/URL. Nhập đường dẫn được app đích hỗ trợ, hoặc dùng biến {{ten_bien}}. Không cần ADB. Không mở được sẽ đi ERROR.
- `activity`: Activity (tùy chọn)

### `GET_FOREGROUND_PACKAGE` — 📦 Lấy package app đang chạy

Lấy package app đang hiển thị, gán vào biến. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `targetVar` | varTarget | có | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `targetVar`: Gán package vào biến

### `CLEAR_APP_DATA` — 🗑 Xóa dữ liệu app

Xóa dữ liệu qua Cài đặt; mất tài khoản, phụ thuộc giao diện máy. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `package` | varInput | có | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `package`: Package. Xóa TOÀN BỘ dữ liệu, app như mới cài (mất cả tài khoản đang đăng nhập).

### `CLEAR_APP_CACHE` — 🧹 Xóa bộ nhớ đệm app

Chỉ xóa cache, giữ dữ liệu và tài khoản. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `package` | varInput | có | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `package`: Package. Chỉ xóa cache, không đụng dữ liệu hay tài khoản.

### `KILL_ALL_APPS` — ❌ Đóng tất cả app

Bấm đóng tất cả trong đa nhiệm; không bảo đảm dừng dịch vụ nền. Cổng ra: `TRUE`, `ERROR`.

_Chỉ có `waitBefore`, `waitAfter`._

### `KILL_APP` — 🛑 Đóng một app (Force Stop)

Tắt ép buộc app theo package. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `package` | varInput | có | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `package`: Package. Tắt ép buộc một app theo package (dùng khi app treo, đơ).

### `ADB_COMMAND` — ⚡ Lệnh ADB

Chạy shell với UID ứng dụng; chỉ Accessibility không có quyền ADB. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `command` | varInput | có | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `command`: Lệnh ADB. Android chỉ Accessibility: lệnh chạy với UID ứng dụng. am/pm/settings/input/adb/su cần quyền shell và đi ERROR. Dùng card Mở app hoặc các card Cài đặt thay thế. Giới hạn lệnh 15 giây; không trả kết quả vào biến.

### `OVERLAY` — 🪧 Thông báo overlay

Khung nổi trên màn hình: Package, Số video, Trạng thái. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `linePackage` | varInput | không | `""` |  |
| `lineVideoCount` | varInput | không | `""` |  |
| `lineStatus` | varInput | không | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `linePackage`: Dòng Package
- `lineVideoCount`: Dòng Số video
- `lineStatus`: Dòng Trạng thái

### `LOG` — 📝 Ghi log

Ghi một dòng vào bảng Log, tự gắn thời gian và tên thiết bị. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `text` | varInput | có | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `text`: Nội dung log. Ghi vào log của thiết bị Android. App gắn thời gian vào mỗi dòng; xem bằng nút Log trong app.

## 4.5. Nhóm Logic Engine

### `COUNTER` — 🔢 Bộ đếm / Biến

Gán hoặc tính toán (+ - x /) rồi ghi lại vào biến. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `targetVar` | varTarget | có | `""` |  |
| `op` | select | không | `"="` | một trong: `=`, `+`, `-`, `*`, `/`, `%` |
| `value` | varInput | có | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `targetVar`: Biến
- `op`: Phép tính. =: =  gán thẳng (thay giá trị cũ); +: +  cộng (chữ thì nối chuỗi); -: -  trừ; *: x  nhân; /: /  chia; %: %  chia lấy dư
- `value`: Giá trị. Nhập tay hoặc lấy từ biến khác, có thể trộn chữ và biến. Kết quả ghi lại vào chính biến này. Biến chưa có giá trị được coi là 0. Chia cho 0 hoặc biến đang chứa chữ mà tính số: báo lỗi.

### `IF_COMPARE` — 🔀 IF so sánh

So sánh giá trị/biến, rẽ nhánh TRUE / FALSE. Cổng ra: `TRUE`, `FALSE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `conditions` | conditions | không | `[{"left":"","op":"==","right":""}]` | đi cùng `joinOp` |
| `joinOp` | select | không | `"AND"` |  |

Ý nghĩa các trường và lựa chọn:

- `conditions`: Điều kiện

### `LOOP_FOR` — 🔁 For

Lặp N lần, cổng LẶP / XONG. Cổng ra: `LAP`, `XONG`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `count` | varInput | có | `"1"` | số (hoặc biến) |
| `indexVar` | varTarget | không | `""` |  |
| `startAt` | select | không | `"0"` | một trong: `0`, `1` |

Ý nghĩa các trường và lựa chọn:

- `count`: Số lần lặp
- `indexVar`: Biến đếm vòng (tùy chọn). Mỗi vòng ghi số thứ tự vòng hiện tại vào biến này. Nối cổng LẶP tới các card cần lặp, card cuối nối quay lại card For. Đủ số lần thì đi cổng XONG.
- `startAt`: Bắt đầu từ. 0: 0 (vòng đầu = 0, khớp vị trí trong danh sách JSON); 1: 1 (vòng đầu = 1)

### `LOOP_WHILE` — 🔄 While

Lặp khi điều kiện còn đúng, có giới hạn vòng. Cổng ra: `LAP`, `XONG`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `conditions` | conditions | không | `[{"left":"","op":"==","right":""}]` | đi cùng `joinOp` |
| `joinOp` | select | không | `"AND"` |  |
| `maxLoops` | varInput | có | `"1000"` | số (hoặc biến) |

Ý nghĩa các trường và lựa chọn:

- `conditions`: Điều kiện lặp
- `maxLoops`: Số vòng tối đa (an toàn). Nhập số nguyên từ 1 đến 100000. Kiểm tra điều kiện trước mỗi vòng; chạm giới hạn thì thoát XONG. Mỗi lần chạy còn có giới hạn tổng 100000 bước, gồm tất cả card.

### `BREAK_LOOP` — ⏹ Thoát vòng lặp

Thoát FOR/WHILE gần nhất đang chạy và đi cổng XONG của vòng đó. Cổng ra: `ERROR`.

_Chỉ có `waitBefore`, `waitAfter`._

### `SPLIT_TEXT` — ✂️ Tách văn bản / ký tự

Tách theo dấu ngăn cách hoặc lấy lần lượt từng nhóm 1, 2, 3… ký tự. Cổng ra: `TRUE`, `HET_DONG`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `mode` | select | không | `"lines"` | một trong: `lines`, `characters` |
| `source` | varInput | có | `""` |  |
| `delimiter` | varInput | không | `"\|"` |  |
| `fields` | splitFields | không | `[{"varName":"user"},{"varName":"pass"},{"varName":"two_fa"}]` |  |
| `chunkSize` | varInput | khi trường hiện | `"1"` | số (hoặc biến) |
| `targetVar` | varTarget | khi trường hiện | `""` |  |
| `countVar` | varTarget | không | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `mode`: Cách tách. lines: Tách từng dòng theo dấu ngăn cách; characters: Tách lần lượt theo số ký tự
- `source`: Văn bản nguồn (mỗi dòng một bản ghi)
- `chunkSize`: Số ký tự mỗi lần tách. Tự nhập 1, 2, 3, 4… hoặc {{so_ky_tu}}; số nguyên từ 1 đến 100000. Ví dụ ABCDE, nhập 2 → AB, CD, E.
- `targetVar`: Biến nhận nhóm ký tự hiện tại
- `countVar`: Biến nhận tổng số nhóm (tùy chọn)
- `delimiter`: Ký tự ngăn cách (một ký tự). Hai ký tự ngăn cách liền nhau nghĩa là vị trí đó rỗng, các vị trí sau không bị lệch. Giá trị rỗng vẫn được ghi vào biến. Mỗi giá trị được cắt khoảng trắng đầu/cuối.
- `fields`: Cấu trúc dòng (từ trên xuống, theo thứ tự giá trị). Mỗi lần kịch bản chạy qua card này, lấy dòng kế tiếp (bắt đầu từ dòng 1; trong vòng lặp mỗi vòng tự sang dòng mới). Hết dòng thì đi cổng HẾT DÒNG. Dòng thiếu giá trị thì biến thừa để rỗng.

### `FILTER_LIST` — 🧹 Lọc danh sách

Lọc, làm sạch mảng JSON hoặc danh sách văn bản. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `source` | varInput | có | `""` |  |
| `mode` | select | không | `"blacklist"` | một trong: `blacklist`, `whitelist` |
| `excludeExact` | varInput | không | `""` |  |
| `excludeContains` | varInput | không | `""` |  |
| `minLength` | varInput | không | `""` | số (hoặc biến) |
| `cleanTrim` | checkbox | không | `true` |  |
| `removeEmpty` | checkbox | không | `true` |  |
| `unique` | checkbox | không | `true` |  |
| `outputFormat` | select | không | `"jsonArray"` | một trong: `jsonArray`, `lines` |
| `targetVar` | varTarget | có | `""` |  |
| `countVar` | varTarget | không | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `source`: Dữ liệu nguồn (mảng JSON hoặc chuỗi văn bản)
- `mode`: Chế độ lọc. blacklist: Lọc bỏ (Loại bỏ các mục khớp điều kiện bên dưới); whitelist: Chỉ giữ lại (Chỉ giữ các mục khớp điều kiện bên dưới)
- `excludeExact`: Khớp chính xác (mỗi từ một dòng). Mỗi từ một dòng. Mục nào trùng khớp chính xác từ này sẽ được xử lý.
- `excludeContains`: Chứa ký tự / từ khóa (phân cách bằng dấu phẩy). Ví dụ nhập "+" sẽ lọc bỏ các mục như "9+", "99+". Phân cách nhiều từ bằng dấu phẩy.
- `minLength`: Độ dài tối thiểu (ký tự). Mục ngắn hơn độ dài này sẽ bị loại bỏ (hữu ích để lọc badge rác, icon).
- `cleanTrim`: Cắt khoảng trắng thừa ở 2 đầu từng mục (Trim)
- `removeEmpty`: Bỏ các mục rỗng
- `unique`: Loại bỏ phần tử trùng lặp (Unique)
- `outputFormat`: Định dạng kết quả đầu ra. jsonArray: Mảng JSON (["user1", "user2"]); lines: Từng dòng văn bản (để nối vào card Tách văn bản)
- `targetVar`: Gán kết quả sạch vào biến
- `countVar`: Gán số lượng phần tử vào biến (tùy chọn)

### `CALL_SCENARIO` — 📞 Gọi kịch bản con

Gọi chạy một kịch bản/hàm con khác rồi tiếp tục luồng sau khi hoàn thành. Cổng ra: `TRUE`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `targetType` | select | không | `"scenario"` | một trong: `scenario`, `subroutine` |
| `scenarioId` | varInput | khi trường hiện | `""` |  |
| `subroutine` | varInput | khi trường hiện | `""` |  |
| `inheritVariables` | checkbox | không | `true` |  |
| `passParams` | varInput | không | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `targetType`: Loại kịch bản con. Chọn gọi kịch bản từ file riêng biệt hay gọi nhánh hàm con (SUB_START) nằm ngay trên canvas này.. scenario: 📁 Kịch bản độc lập (file khác); subroutine: 🚩 Nhánh con nội bộ (cùng canvas)
- `subroutine`: Tên nhánh con nội bộ. Nhập tên hàm con (khớp với tên ở card [Bắt đầu hàm con] trên canvas).
- `scenarioId`: ID hoặc Tên kịch bản con. Nhập ID số hoặc Tên kịch bản con cần gọi. Khi chạy, App Android sẽ thực thi kịch bản con từ đầu đến cuối, sau đó quay lại chạy tiếp từ cổng TRUE của card này.
- `inheritVariables`: Dùng chung biến với kịch bản cha (Inherit Scope)
- `passParams`: Tham số truyền vào (JSON hoặc biến, tùy chọn). Các khóa này sẽ được gán đè vào biến của kịch bản con khi bắt đầu chạy.

### `SUB_START` — 🚩 Bắt đầu hàm con

Điểm bắt đầu của nhánh kịch bản con nội bộ (subroutine). Cổng ra: `TRUE`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `name` | varInput | có | `""` |  |
| `desc` | varInput | không | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `name`: Tên hàm con. Tên định danh duy nhất của nhánh con trên canvas (vd: dong_popup, check_mang). Card [Gọi kịch bản con] sẽ trỏ tới tên này.
- `desc`: Mô tả nhiệm vụ. Ghi chú tóm tắt công việc của hàm con này.

### `RETURN` — ↩️ Quay về (Return)

Kết thúc hàm con và quay về tiếp tục luồng gọi chính. Cổng ra: .

_Chỉ có `waitBefore`, `waitAfter`._

### `END` — 🏁 Kết thúc

Dừng ngay tiến trình kịch bản, kể cả khi đang ở trong vòng lặp. Cổng ra: .

_Chỉ có `waitBefore`, `waitAfter`._

## 4.6. Nhóm Mạng & Proxy

### `SET_PROXY` — 🌐 Đặt proxy

VPN không root: cần chấp nhận quyền VPN; SOCKS5 hỗ trợ UDP, HTTP chỉ TCP. Cổng ra: `THANH_CONG`, `THAT_BAI`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `host` | varInput | có | `""` |  |
| `port` | varInput | có | `""` | số (hoặc biến) |
| `user` | varInput | không | `""` |  |
| `pass` | varInput | không | `""` |  |
| `proxyType` | select | không | `"http"` | một trong: `http`, `socks5` |

Ý nghĩa các trường và lựa chọn:

- `proxyType`: Loại proxy. http: HTTP; socks5: SOCKS5
- `host`: IP / tên máy chủ
- `port`: Port
- `user`: User (tùy chọn)
- `pass`: Pass (tùy chọn). Proxy không có đăng nhập thì để trống User và Pass, kết nối thẳng.

### `CLEAR_PROXY` — 🚫 Tắt proxy

Trả thiết bị về mạng thường. Cổng ra: `TRUE`, `ERROR`.

_Chỉ có `waitBefore`, `waitAfter`._

### `HTTP_REQUEST` — 📡 Gửi request

Gửi GET/POST/PUT/DELETE, lấy dữ liệu từ phản hồi vào biến. Cổng ra: `THANH_CONG`, `THAT_BAI`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `url` | varInput | có | `""` |  |
| `method` | select | không | `"GET"` | một trong: `GET`, `POST`, `PUT`, `DELETE` |
| `headers` | headers | không | `[]` |  |
| `body` | varInput | không | `""` |  |
| `timeoutMs` | varInput | có | `"10000"` | số (hoặc biến) |
| `extract` | extractList | không | `[{"path":"","targetVar":""}]` |  |
| `missingPath` | select | không | `"error"` | một trong: `error`, `empty` |
| `responseVar` | varTarget | không | `""` |  |
| `statusVar` | varTarget | không | `""` |  |
| `sampleJson` | sampleJson | không | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `url`: URL. Có thể bắt đầu bằng biến chứa URL đầy đủ. {{server_ip}} đã gồm http:// hoặc https://, không thêm giao thức phía trước.
- `method`: Phương thức. GET: GET; POST: POST; PUT: PUT; DELETE: DELETE
- `headers`: Header
- `body`: Body (nội dung gửi đi). Text thuần, nhập tự do (kể cả JSON). Chỉ các {{biến}} hợp lệ được thay, mọi ngoặc nhọn đơn của JSON giữ nguyên.
- `timeoutMs`: Thời gian chờ phản hồi tối đa (ms)
- `extract`: Lấy dữ liệu từ phản hồi. Ví dụ [{{acc_so}}].username; chỉ số bắt đầu từ 0. Xử lý từ trên xuống dưới. JSON con được lưu dạng text. Chọn cách xử lý khi không tìm thấy đường dẫn ở bên dưới.
- `missingPath`: Không tìm thấy đường dẫn. error: Báo lỗi → ERROR; empty: Gán chuỗi rỗng (tương thích cũ)
- `responseVar`: Lưu toàn bộ phản hồi vào biến (tùy chọn)
- `statusVar`: Gán mã trạng thái vào biến (tùy chọn). Ví dụ 200, 404; dùng với IF so sánh để rẽ nhánh. Server trả lỗi (4xx/5xx), hết thời gian chờ hoặc mất mạng: đi cổng THẤT BẠI.
- `sampleJson`: JSON mẫu của phản hồi (tùy chọn)

### `PARSE_JSON` — 🧩 Phân tích JSON

Lấy giá trị từ một đoạn JSON ra các biến. Cổng ra: `TRUE`, `LOI_JSON`, `ERROR`.

| Khóa `config` | kind | Bắt buộc | Mặc định | Ghi chú |
|---|---|---|---|---|
| `source` | varInput | có | `""` |  |
| `extract` | extractList | không | `[{"path":"","targetVar":""}]` |  |
| `missingPath` | select | không | `"error"` | một trong: `error`, `empty` |
| `sampleJson` | sampleJson | không | `""` |  |

Ý nghĩa các trường và lựa chọn:

- `source`: JSON nguồn. Thường chọn biến chứa JSON bằng nút {x} (ví dụ JSON con do card Gửi request lưu). Nhập tay vẫn dùng được để thử.
- `extract`: Lấy dữ liệu. Ví dụ [{{acc_so}}].username; chỉ số bắt đầu từ 0. Xử lý từ trên xuống dưới. JSON con được lưu dạng text. Chọn cách xử lý khi không tìm thấy đường dẫn ở bên dưới.
- `missingPath`: Không tìm thấy đường dẫn. error: Báo lỗi → ERROR; empty: Gán chuỗi rỗng (tương thích cũ)
- `sampleJson`: JSON mẫu (tùy chọn)


---

## 5. QUY TẮC CHẠY CHUẨN THEO TỪNG CARD

Hằng số dùng chung (đổi ở `App.jsx`, tài liệu tự cập nhật):

| Hằng số | Giá trị | Ý nghĩa |
|---|---|---|
| `SCENARIO_SCHEMA_VERSION` | `2` | Phiên bản định dạng hiện tại |
| `DEFAULT_WAIT_BEFORE_MS` | `300` | Mặc định "Chờ trước khi làm" (ms) |
| `DEFAULT_WAIT_AFTER_MS` | `500` | Mặc định "Chờ sau khi làm" (ms) |
| `SWIPE_SAFE_MARGIN` | `{"x":0.08,"y":0.08}` | Vùng an toàn khi vuốt ngẫu nhiên (tỉ lệ màn hình, mỗi mép) |
| `SWIPE_START_ZONE` | `0.25` | Điểm bắt đầu nằm trong phần này của màn hình |
| `SWIPE_LENGTH_RATIO` | `0.6666666666666666` | Độ dài vuốt / kích thước màn hình theo hướng vuốt |
| `SWIPE_CROSS_JITTER` | `0.05` | Độ lệch tối đa theo trục còn lại (tỉ lệ màn hình) |
| `DEFAULT_HOLD_MS` | `1000` | Thời gian ấn giữ mặc định (ms) |
| `DEFAULT_TYPE_DELAY_MS` | `{"min":50,"max":200}` | Nghỉ giữa các ký tự khi gõ (ms, min–max) |
| `SCAN_INTERVAL_MS` | `500` | Chu kỳ quét phần tử khi chờ (ms) |
| `DEFAULT_ELEMENT_TIMEOUT_MS` | `5000` | Chờ phần tử xuất hiện mặc định (ms) |
| `DEFAULT_MAX_SCROLLS` | `10` | Số lần cuộn tối đa mặc định |
| `DEFAULT_MAX_LOOPS` | `1000` | Số vòng tối đa mặc định của While |
| `DEFAULT_LOOP_START` | `"0"` | Số bắt đầu của biến đếm vòng ở For mới |
| `LEGACY_LOOP_START` | `"1"` | Số bắt đầu khi thiếu `startAt` (kịch bản cũ) |
| `DEFAULT_HTTP_TIMEOUT_MS` | `10000` | Chờ phản hồi HTTP mặc định (ms) |
| `EXTRACT_KEEP_BLOCKING_ROW_VALUE` | `true` | Dòng chứa điều kiện chặn có giữ giá trị vừa lấy không |
| `SCROLL_CHECK_BEFORE_FIRST` | `true` | Cuộn tới khi thấy: kiểm tra trước lần cuộn đầu |
| `OVERLAY_CLEAR_ON_FINISH` | `true` | Overlay tắt khi kịch bản kết thúc (kể cả dừng do lỗi) |

**Giao diện**
- **TAP** — `target`: `element` (tìm theo `locator`, không thấy → lỗi) · `coordPoint` (bấm đúng `(x,y)`) · `coordArea` (bấm **một điểm ngẫu nhiên đều** trong hình chữ nhật `x1,y1,x2,y2`). `tapKind`: `single` · `double` · `hold` (giữ `holdMs`).
- **SWIPE** — `mode`: `simple` (một `direction`, app tự lấy điểm đầu/cuối) · `custom` (`from` → `to`) · `random` (một `direction`).
  Ngẫu nhiên: vuốt **lên/trái** bắt đầu trong **1/4 cuối** (dưới/phải) của màn hình, vuốt **xuống/phải** bắt đầu trong **1/4 đầu** (trên/trái); độ dài = `SWIPE_LENGTH_RATIO` kích thước màn hình theo hướng vuốt; mọi điểm nằm trong vùng an toàn `SWIPE_SAFE_MARGIN`; điểm cuối bị chặn trong vùng an toàn; tọa độ ngang (khi vuốt dọc) lệch tối đa `SWIPE_CROSS_JITTER`. Giới hạn cụ thể theo kích thước màn hình: `scenario-test-vectors.json` → `swipeRandom`.
- **TYPE_TEXT** — `doClear` và/hoặc `doType`, cả hai thì **xóa trước, nhập sau**. `inputMode`: `paste` (dán một lần, `typeTime.min` = chờ sau khi dán) · `char` (gõ từng ký tự, nghỉ ngẫu nhiên trong `[typeTime.min, typeTime.max]` giữa các ký tự).
- **ELEMENT_EXISTS** — quét mỗi `SCAN_INTERVAL_MS` đến hết `timeoutMs`. Thấy → cổng `TRUE` **ngay** (không chờ hết giờ). Hết giờ → `FALSE` (không phải lỗi). Không lưu vào biến.
- **GET_ELEMENT_TEXT** — gán text phần tử vào `targetVar`; không thấy phần tử → lỗi.
- **SCROLL_UNTIL** — nếu `SCROLL_CHECK_BEFORE_FIRST`: kiểm tra trước; rồi lặp tối đa `maxScrolls` lần: vuốt ngẫu nhiên theo `direction` (đúng quy tắc SWIPE ngẫu nhiên) → kiểm tra. Thấy → `THAY`; hết lần → `KHONG_THAY`.

**Phím / hệ thống**
- `KEY_BACK`, `KEY_HOME`, `KEY_APP_SWITCH`: bấm phím tương ứng. `KILL_ALL_APPS`: đóng mọi app như vuốt xóa ở màn hình đa nhiệm.
- `LAUNCH_APP` (`package`, `activity` tùy chọn) · `GET_FOREGROUND_PACKAGE` (package app đang hiển thị → `targetVar`) · `CLEAR_APP_DATA` (xóa **toàn bộ** dữ liệu, như mới cài) · `CLEAR_APP_CACHE` (chỉ cache) · `KILL_APP` (force-stop theo `package`).
- **ADB_COMMAND** — thay `{{biến}}` rồi chạy `command`; biến chưa có giá trị → lỗi và **không chạy**. Không trả kết quả vào biến. Lệnh thoát lỗi → lỗi card. Từ khóa nguy hiểm chỉ **cảnh báo ở web**, app không tự chặn.
- **OVERLAY** — một khung nổi duy nhất với 3 dòng cố định (*Package*, *Số video*, *Trạng thái*). Mỗi lần chạy qua card chỉ **cập nhật các dòng có nội dung**, ô trống giữ dòng cũ. Tắt khi kịch bản kết thúc nếu `OVERLAY_CLEAR_ON_FINISH`.
- **LOG** — app ghi `[HH:mm:ss] <text>` vào log Android trong RAM, giữ 500 dòng cuối. Log bước có ID/type/title. Chưa lưu file bền vững hoặc tự upload log; formatter hiện chưa tự gắn tên máy như mô tả thư viện.
- **SET_PROXY** — đặt proxy (`proxyType`: `http` \| `socks5`; `user`/`pass` rỗng = không đăng nhập), rồi **thử kết nối qua proxy**: được → `THANH_CONG`, sai/chết → `THAT_BAI`. Proxy **giữ nguyên** sau khi kịch bản kết thúc cho đến khi chạy `CLEAR_PROXY`.

**Logic / dữ liệu**
- **COUNTER** — `op`: `=` gán · `+` · `-` · `*` · `/`. Biến chưa có giá trị = `0`. `+` với chữ thì **nối chuỗi**. `-` `*` `/` với chữ, hoặc chia cho 0 → lỗi nêu rõ biến. Kết quả ghi lại vào chính biến.
- **IF_COMPARE** — nhiều điều kiện nối bằng `joinOp`. Hai vế đều là số → so sánh số; ngược lại so sánh chữ. `contains` / `startsWith` / `endsWith` luôn so sánh chữ. Đúng → `TRUE`, sai → `FALSE`.
- **LOOP_FOR** — lặp `count` lần; mỗi vòng, nếu có `indexVar` thì ghi số vòng, **bắt đầu từ `startAt`** (`"0"` hoặc `"1"`; thiếu = `"1"` cho kịch bản cũ). Xong → `XONG`.
- **LOOP_WHILE** — kiểm tra điều kiện trước mỗi vòng; sai từ đầu thì 0 vòng. Chạm maxLoops → XONG. Web nhận 1–100000; app còn giới hạn tổng 100000 bước.
- **SPLIT_TEXT** — mỗi lần chạy qua card lấy **dòng kế tiếp** (đếm riêng cho từng card, bắt đầu từ dòng 1, **bỏ qua dòng trống hẳn**). Tách bằng `delimiter` **không bỏ giá trị rỗng** (`a||b` → `a`, ``, `b`), cắt khoảng trắng đầu/cuối, thiếu giá trị thì biến thừa = rỗng, thừa giá trị thì bỏ phần dư. **Giá trị rỗng vẫn được ghi đè** vào biến. Hết dòng → `HET_DONG`.
- **FILTER_LIST** — thay biến trong `source`, phân tích mảng JSON hoặc danh sách từng dòng. Lọc theo `mode` (`blacklist` loại bỏ hoặc `whitelist` giữ lại), `excludeExact` (khớp chính xác theo dòng), `excludeContains` (chứa chuỗi con, phân cách bởi dấu phẩy), `minLength` (độ dài tối thiểu). Tùy chọn `cleanTrim`, `removeEmpty`, `unique`. Xuất định dạng `outputFormat` (`jsonArray` hoặc `lines`). Gán kết quả vào `targetVar`, số lượng vào `countVar`. Cổng ra: `TRUE`, `ERROR`.
- **CALL_SCENARIO** — tùy chọn `targetType`:
  - `scenario`: nạp bản ngoài theo scenarioId, chạy từ START. inheritVariables=true dùng chung biến; passParams gán vào context con. Hết nhánh không có END thì quay về TRUE; END kết thúc toàn tiến trình, không chạy tiếp cha. App thường chỉ cho phép bản được chọn. Lỗi hoặc không tìm thấy → ERROR.
  - `subroutine`: gọi nhánh hàm con nội bộ trên cùng canvas bắt đầu tại node `SUB_START` có `name` khớp với cấu hình. Đẩy khung gọi vào `callStack`. Thực thi nhánh con tới khi gặp `RETURN` hoặc hết node: rút khung gọi và tiếp tục luồng gọi tại cổng `TRUE`. Nếu không tìm thấy tên hàm con: đi cổng `ERROR`.
- **SUB_START** — Điểm vào của nhánh hàm con nội bộ trên cùng canvas. Không có cổng vào (`IN`), có cổng ra `TRUE`. Khởi chạy khi được `CALL_SCENARIO` (loại `subroutine`) gọi đến.
- **RETURN** — Kết thúc nhánh hàm con nội bộ. Rút khung gọi (`pop stack`) và đưa luồng điều khiển quay về cổng `TRUE` của card `CALL_SCENARIO` đã gọi nhánh này. Không có cổng ra.
- **PARSE_JSON** — thay biến trong `source`, parse JSON; sai → `LOI_JSON` (biến giữ nguyên). Đúng → chạy danh sách lấy dữ liệu → `TRUE`.
- **HTTP_REQUEST** — thay biến URL/headers/body, body chỉ gửi POST/PUT. 2xx → extract → THANH_CONG; timeout/mạng/non-2xx → THAT_BAI. statusVar mã HTTP, responseVar toàn body. Giới hạn 4MB, timeout 1–120000ms. missingPath=empty cho rỗng khi thiếu; error khiến extract thiếu dữ liệu/JSON không hợp lệ đi ERROR.

**Danh sách lấy dữ liệu (`extract`, dùng cho PARSE_JSON và HTTP_REQUEST)** — xử lý **từ trên xuống dưới**:
1. Thay biến trong `path`. Đường dẫn: khóa nối bằng `.`, phần tử danh sách theo vị trí `[số]` (đếm từ **0**): `data.user.name`, `accounts[3].username`, `[0].id`.
2. Object/array → JSON string, đơn → chuỗi, JSON null → rỗng. Không tồn tại: missingPath=empty → rỗng, error → ERROR và không ghi một phần biến extract. `[{{acc_so}}].password` hợp lệ; `[{{acc_so}}].[password]` không hợp lệ.
3. Dòng có `condition`: sau khi ghi biến, tính điều kiện (vế trái mặc định là `{{targetVar}}` của dòng). **Sai** → các dòng **phía sau** đặt rỗng và dừng lấy. Dòng chứa điều kiện **giữ** giá trị vừa lấy (`EXTRACT_KEEP_BLOCKING_ROW_VALUE`). Card vẫn đi cổng thường.

**Thẻ hình ảnh (OCR, khớp ảnh mẫu, kiểm tra màu)** — web chỉ định nghĩa tham số (`config`); cách nhận diện do app quyết định (xem mục 9).

---

## 6. LƯU TRỮ — API ĐỀ XUẤT

Theo đúng mẫu `/api/v1/<tài nguyên>/<hành động>` đang dùng cho thiết bị / tài khoản / video. **Server hiện chưa có các API này**: khi `GET /list` lỗi, web tự chuyển sang lưu **cục bộ trong trình duyệt** (app Android sẽ **không** thấy). Muốn web và app dùng chung thì server phải cài các API sau.

| Hành động | Yêu cầu | Phản hồi |
|---|---|---|
| Danh sách | `GET /api/v1/scenario/list` | `[ { "id": 12, "name": "…", "updated_at": "ISO" } ]`, mới nhất trước |
| Lấy một | `GET /api/v1/scenario/get/{id}` | **tài liệu kịch bản** (mục 1) — hoặc `{ "document": {…} }` |
| Tạo | `POST /api/v1/scenario/create` (body = tài liệu, **không có `id`**) | `{ "id": 12 }` |
| Sửa | `PUT /api/v1/scenario/update/{id}` (body = tài liệu) | 2xx, nội dung tùy ý |

Server nên: kiểm tra JSON hợp lệ và `schemaVersion ≤ bản server hiểu`; **lưu nguyên văn** tài liệu (không tự sửa `config`); tự đặt `updated_at`; trả 4xx kèm lý do khi từ chối. Web coi mọi lỗi khi **lưu** là lỗi thật và **không** tự lưu cục bộ (tránh hai bản lệch nhau).

Giới hạn đã biết: ghi đè theo kiểu *bản lưu sau thắng* (chưa có khóa chống hai người sửa cùng lúc).

---

## 7. LUỒNG LÀM VIỆC CHUẨN

1. **Mở tab Kịch bản:** web gọi `list` → mở kịch bản dùng gần nhất. Mở kịch bản = `get` → `parse` (nâng cấp nếu cũ) → hiển thị.
2. **Sửa:** mọi thay đổi → trạng thái *Chưa lưu*. Đổi/tạo kịch bản khi chưa lưu → hỏi xác nhận (kịch bản mới còn trống thì không hỏi).
3. **Lưu:** kiểm tra (lỗi → chặn; cảnh báo → vẫn lưu) → tạo biến mới → `create`/`update`.
4. **App:** `get` kịch bản được giao → kiểm tra `schemaVersion` → chạy theo mục 3–5.

*(Cách giao kịch bản cho thiết bị chưa nằm trong tài liệu này: xem mục 9.)*

---

## 8. PHIÊN BẢN VÀ TƯƠNG THÍCH

| `schemaVersion` | Nội dung |
|---|---|
| 1 (hoặc thiếu) | Biến `{tên}`, cấu hình card là chuỗi `extra`. |
| 2 | Biến `{{tên}}`, cấu hình có cấu trúc `config`. |

- **Web mở bản cũ:** tự nâng cấp (đổi `{tên}` → `{{tên}}` **chỉ với tên đúng là biến**, đổi card cũ sang card mới, đổi dây `FALSE`→`ERROR` khi cần) và để ở trạng thái *Chưa lưu* để người dùng lưu lại bản v2.
- **Gặp bản mới hơn mình hiểu:** web **từ chối mở**; app **từ chối chạy**. Không đoán.
- **App không chạy** card chưa có `config` (card cũ). Các `type` cũ web còn chuyển đổi được:

| `type` cũ | Chuyển thành |
|---|---|
| `LAUNCH_APP` | `LAUNCH_APP` |
| `CLEAR_DATA` | `CLEAR_APP_DATA` |
| `PRESS_KEY` | `PRESS_KEY` |
| `TYPE_TEXT` | `TYPE_TEXT` |
| `CLEAR_TEXT` | `TYPE_TEXT` |
| `LOOP_COUNTER` | `LOOP_FOR` |
| `HTTP_REQUEST` | `HTTP_REQUEST` |
| `KILL_APP` | `KILL_APP` |
| `AI_OCR` | `AI_OCR` |
| `TEMPLATE_MATCH` | `TEMPLATE_MATCH` |
| `CHECK_PIXEL` | `CHECK_PIXEL` |
| `SMART_TAP` | `TAP` |
| `PRESS_HOLD` | `TAP` |
| `HUMAN_SWIPE` | `SWIPE` |
| `DRAG_DROP` | `SWIPE` |
| `CHANGE_PROXY` | `SET_PROXY` |
| `IF_ELEMENT` | `ELEMENT_EXISTS` |
| `SMART_SLEEP` | `ELEMENT_EXISTS` |
| `IF_VARIABLE` | `IF_COMPARE` |
| `ADB_SHELL` | `ADB_COMMAND` |

Ghi chú: `type` cũ và mới giống nhau nghĩa là chỉ chuyển nội dung chuỗi `extra` sang `config` (ví dụ `PRESS_KEY` có `Key: HOME` trong `extra` thành `KEY_HOME`; `KILL_APP`, `AI_OCR`… giữ `type`). Trường nào `extra` không có thì để trống, web bắt buộc người dùng điền trước khi lưu.

- **Đã bỏ khỏi thư viện:** `CALL_FUNC`, `RANDOM_DELAY`, `AUTO_PERMISSION`, `TOGGLE_AIRPLANE`, `SOLVE_CAPTCHA`, `READ_2FA_SMS`, `POPUP_CLEANER`, `ERROR_SNAPSHOT`, `TELEGRAM_ALERT` (node cũ còn mở được trên web nhưng app không chạy).

---

## 9. GIỚI HẠN VÀ TÀI LIỆU TRIỂN KHAI

1. **Giao kịch bản:** đã có get-config, runs/start/next/report/cancel; xem docs/API.vi.md và docs/WEB_APP.vi.md. Server giữ snapshot, Android thực thi.
2. **Tách văn bản trên nhiều máy:** mỗi máy đọc riêng hay chia nhau danh sách — chưa quyết. Hiện mỗi máy giữ con trỏ dòng riêng, nên hai máy có thể đọc trùng một dòng nếu dán danh sách thủ công.
3. **Thẻ hình ảnh:** phụ thuộc chụp màn hình/VisionActions; Android 9/10 đang ẩn UI cấp chụp và nhập ảnh mẫu. Không coi có card là đã dùng được trên mọi máy.
4. **Secret trong config/biến:** lưu chuỗi không mã hóa. Đổi loại sang Dynamic Account không tự mã hóa. Không lưu secret thật vào mẫu/Git.
5. **Ghi đè đồng thời:** update có expectedUpdatedAt và 409; client bỏ token vẫn có thể ghi đè. Không phải khóa bắt buộc mọi client.

---

## 10. CẬP NHẬT TÀI LIỆU NÀY

Sau khi sửa App.jsx: `node src/gen-contract.mjs src/App.jsx src --stub-lucide`. Quy tắc chữ ở src/contract-template.md, bảng/mô tả/schema sinh từ web. API: `python scripts/generate_api_docs.py` khi backend chạy; chú thích Swagger ở app/api_documentation.py.
