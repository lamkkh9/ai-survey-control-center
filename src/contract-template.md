# QUY CHUẨN ĐỒNG NHẤT WEB ↔ APP — KỊCH BẢN AUTOMATION

> Tài liệu này là **hợp đồng** giữa hai bên:
> - **Web** (`App.jsx`, màn hình *Kịch bản*): chỉ **soạn** và **lưu** kịch bản.
> - **App Android / worker**: chỉ **chạy** kịch bản.
>
> Phần bảng (cổng, card, hằng số) được **tự sinh từ `App.jsx`** bởi `tools/gen-contract.mjs`, nên luôn khớp với code web.
> Đi kèm: `scenario.schema.json` (kiểm tra cấu trúc) và `scenario-test-vectors.json` (kiểm tra hành vi giống nhau).
> Phiên bản định dạng hiện tại: **schemaVersion = <!--AUTO:schemaVersion-->**.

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

<!--AUTO:ports-->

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

Phép so sánh `op`: <!--AUTO:ops-->

<!--AUTO:cards-->

---

## 5. QUY TẮC CHẠY CHUẨN THEO TỪNG CARD

Hằng số dùng chung (đổi ở `App.jsx`, tài liệu tự cập nhật):

<!--AUTO:constants-->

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

<!--AUTO:legacy-->

Ghi chú: `type` cũ và mới giống nhau nghĩa là chỉ chuyển nội dung chuỗi `extra` sang `config` (ví dụ `PRESS_KEY` có `Key: HOME` trong `extra` thành `KEY_HOME`; `KILL_APP`, `AI_OCR`… giữ `type`). Trường nào `extra` không có thì để trống, web bắt buộc người dùng điền trước khi lưu.

- **Đã bỏ khỏi thư viện:** <!--AUTO:removed--> (node cũ còn mở được trên web nhưng app không chạy).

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
