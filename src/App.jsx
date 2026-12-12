import React, { useState, useEffect, useMemo, useCallback, useRef, memo, createContext, useContext } from 'react';
import {
  Trash2,
  Edit2, Check, X, Share2, Search, Filter, ChevronDown, ChevronUp,
  PlusCircle, Activity, CheckCircle2, ShieldCheck, Zap, Menu, Play,
  Save, Bot, Terminal, Sparkles, Send, Variable, Download, Upload
} from 'lucide-react';
import { readRoute } from './routes';
import RoutePreview from './components/RoutePreview';
import RunBoard from './components/RunBoard';
import SurveyAnalytics from './components/SurveyAnalytics';
import SurveyLogs from './components/SurveyLogs';
import SurveySettings from './components/SurveySettings';
import AIEngine from './components/AIEngine';
import MemoryEngine from './components/MemoryEngine';
import ScenarioBuilder from './components/ScenarioBuilder';
import LiveInspector from './components/LiveInspector';
import ProfileManager from './components/ProfileManager';
import SurveyManager from './components/SurveyManager';
import SurveyDevicesScreen from './components/SurveyDevicesScreen';
import AppShell from './components/AppShell';
import DashboardOverview from './components/DashboardOverview';
import { api as requestApi } from './utils/api';

// ----------------------------------------------------
// 🎨 BẢNG QUY TRUẨN MÃ MÀU THEO NHÓM CARD
// ----------------------------------------------------
const CARD_THEMES = {
  UI: {
    border: 'border-blue-500',
    headerBg: 'bg-blue-500/10',
    headerText: 'text-blue-400',
    glow: 'ring-blue-500/30'
  },
  LOGIC: {
    border: 'border-purple-500',
    headerBg: 'bg-purple-500/10',
    headerText: 'text-purple-400',
    glow: 'ring-purple-500/30'
  },
  SYSTEM: {
    border: 'border-orange-500',
    headerBg: 'bg-orange-500/10',
    headerText: 'text-orange-400',
    glow: 'ring-orange-500/30'
  },
  NETWORK: {
    border: 'border-emerald-500',
    headerBg: 'bg-emerald-500/10',
    headerText: 'text-emerald-400',
    glow: 'ring-emerald-500/30'
  },
  EXCEPTION: {
    border: 'border-red-500',
    headerBg: 'bg-red-500/10',
    headerText: 'text-red-400',
    glow: 'ring-red-500/30'
  },
  START: {
    border: 'border-yellow-500',
    headerBg: 'bg-yellow-500/10',
    headerText: 'text-yellow-400',
    glow: 'ring-yellow-500/30'
  }
};

// ----------------------------------------------------
// 🃏 DANH SÁCH 35 CARD CHỨC NĂNG CHUẨN HÓA
// ----------------------------------------------------
const ACTION_LIBRARY = [
  // 1. 🖐️ Giao Diện (Bấm, Vuốt, Nhập text, Lấy text dùng bộ chọn phần tử chung; 3 card hình ảnh giữ riêng)
  { group: '1. Giao Diện', category: 'UI', type: 'TAP', title: '👆 Bấm', desc: 'Bấm theo phần tử hoặc tọa độ: thường, đôi, ấn giữ' },
  { group: '1. Giao Diện', category: 'UI', type: 'SWIPE', title: '📜 Vuốt', desc: 'Vuốt đơn giản, tùy chọn hoặc ngẫu nhiên' },
  { group: '1. Giao Diện', category: 'UI', type: 'TYPE_TEXT', title: '⌨️ Nhập text', desc: 'Xóa và/hoặc nhập văn bản vào ô nhập' },
  { group: '1. Giao Diện', category: 'UI', type: 'ELEMENT_EXISTS', title: '👁 Kiểm tra phần tử xuất hiện', desc: 'Chờ phần tử xuất hiện: thấy thì TRUE, hết giờ thì FALSE' },
  { group: '1. Giao Diện', category: 'UI', type: 'GET_ELEMENT_TEXT', title: '🔤 Lấy text phần tử', desc: 'Lấy text của phần tử, gán vào biến' },
  { group: '1. Giao Diện', category: 'UI', type: 'SCROLL_UNTIL', title: '⏬ Cuộn tới khi thấy phần tử', desc: 'Cuộn ngẫu nhiên đến khi thấy phần tử hoặc hết số lần' },
  { group: '1. Giao Diện', category: 'UI', type: 'AI_OCR', title: '🤖 Nhận diện chữ (OCR)', desc: 'Nhận diện chữ bằng AI (Game / Webview)' },
  { group: '1. Giao Diện', category: 'UI', type: 'TEMPLATE_MATCH', title: '🖼️ Khớp ảnh mẫu', desc: 'Khớp ảnh PNG/JPG đã nhập trong app, tương quan ảnh cùng kích thước' },
  { group: '1. Giao Diện', category: 'UI', type: 'CHECK_PIXEL', title: '🎨 Kiểm tra màu điểm ảnh', desc: 'Kiểm tra mã HEX tại tọa độ (x, y)' },

  // 2. ⌨️ Phím Hệ Thống (không có tùy chọn nào ngoài 2 ô thời gian chờ)
  { group: '2. Phím Hệ Thống', category: 'SYSTEM', type: 'KEY_BACK', title: '◀️ Quay lại', desc: 'Bấm phím Back của Android' },
  { group: '2. Phím Hệ Thống', category: 'SYSTEM', type: 'KEY_HOME', title: '🏠 Home', desc: 'Bấm phím Home, về màn hình chính' },
  { group: '2. Phím Hệ Thống', category: 'SYSTEM', type: 'KEY_APP_SWITCH', title: '🗂 Đa nhiệm', desc: 'Mở danh sách app đang chạy' },

  // 3. ⚙️ Hệ Thống & Ứng Dụng
  { group: '3. Hệ Thống & Ứng Dụng', category: 'SYSTEM', type: 'LAUNCH_APP', title: '🚀 Mở app', desc: 'Mở app theo package hoặc mở Deeplink/URL do bạn nhập' },
  { group: '3. Hệ Thống & Ứng Dụng', category: 'SYSTEM', type: 'GET_FOREGROUND_PACKAGE', title: '📦 Lấy package app đang chạy', desc: 'Lấy package app đang hiển thị, gán vào biến' },
  { group: '3. Hệ Thống & Ứng Dụng', category: 'SYSTEM', type: 'CLEAR_APP_DATA', title: '🗑 Xóa dữ liệu app', desc: 'Xóa dữ liệu qua Cài đặt; mất tài khoản, phụ thuộc giao diện máy' },
  { group: '3. Hệ Thống & Ứng Dụng', category: 'SYSTEM', type: 'CLEAR_APP_CACHE', title: '🧹 Xóa bộ nhớ đệm app', desc: 'Chỉ xóa cache, giữ dữ liệu và tài khoản' },
  { group: '3. Hệ Thống & Ứng Dụng', category: 'SYSTEM', type: 'KILL_ALL_APPS', title: '❌ Đóng tất cả app', desc: 'Bấm đóng tất cả trong đa nhiệm; không bảo đảm dừng dịch vụ nền' },
  { group: '3. Hệ Thống & Ứng Dụng', category: 'SYSTEM', type: 'KILL_APP', title: '🛑 Đóng một app (Force Stop)', desc: 'Tắt ép buộc app theo package' },
  { group: '3. Hệ Thống & Ứng Dụng', category: 'SYSTEM', type: 'ADB_COMMAND', title: '⚡ Lệnh ADB', desc: 'Chạy shell với UID ứng dụng; chỉ Accessibility không có quyền ADB' },
  { group: '3. Hệ Thống & Ứng Dụng', category: 'SYSTEM', type: 'OVERLAY', title: '🪧 Thông báo overlay', desc: 'Khung nổi trên màn hình: Package, Số video, Trạng thái' },
  { group: '3. Hệ Thống & Ứng Dụng', category: 'SYSTEM', type: 'LOG', title: '📝 Ghi log', desc: 'Ghi một dòng vào bảng Log, tự gắn thời gian và tên thiết bị' },

  // 4. 🧠 Logic, Biến & Luồng
  { group: '4. Logic Engine', category: 'LOGIC', type: 'COUNTER', title: '🔢 Bộ đếm / Biến', desc: 'Gán hoặc tính toán (+ - x /) rồi ghi lại vào biến' },
  { group: '4. Logic Engine', category: 'LOGIC', type: 'IF_COMPARE', title: '🔀 IF so sánh', desc: 'So sánh giá trị/biến, rẽ nhánh TRUE / FALSE' },
  { group: '4. Logic Engine', category: 'LOGIC', type: 'LOOP_FOR', title: '🔁 For', desc: 'Lặp N lần, cổng LẶP / XONG' },
  { group: '4. Logic Engine', category: 'LOGIC', type: 'LOOP_WHILE', title: '🔄 While', desc: 'Lặp khi điều kiện còn đúng, có giới hạn vòng' },
  { group: '4. Logic Engine', category: 'LOGIC', type: 'BREAK_LOOP', title: '⏹ Thoát vòng lặp', desc: 'Thoát FOR/WHILE gần nhất đang chạy và đi cổng XONG của vòng đó' },
  { group: '4. Logic Engine', category: 'LOGIC', type: 'SPLIT_TEXT', title: '✂️ Tách văn bản / ký tự', desc: 'Tách theo dấu ngăn cách hoặc lấy lần lượt từng nhóm 1, 2, 3… ký tự' },
  { group: '4. Logic Engine', category: 'LOGIC', type: 'FILTER_LIST', title: '🧹 Lọc danh sách', desc: 'Lọc, làm sạch mảng JSON hoặc danh sách văn bản' },
  { group: '4. Logic Engine', category: 'LOGIC', type: 'CALL_SCENARIO', title: '📞 Gọi kịch bản con', desc: 'Gọi chạy một kịch bản/hàm con khác rồi tiếp tục luồng sau khi hoàn thành' },
  { group: '4. Logic Engine', category: 'LOGIC', type: 'SUB_START', title: '🚩 Bắt đầu hàm con', desc: 'Điểm bắt đầu của nhánh kịch bản con nội bộ (subroutine)' },
  { group: '4. Logic Engine', category: 'LOGIC', type: 'RETURN', title: '↩️ Quay về (Return)', desc: 'Kết thúc hàm con và quay về tiếp tục luồng gọi chính' },
  { group: '4. Logic Engine', category: 'LOGIC', type: 'END', title: '🏁 Kết thúc', desc: 'Dừng ngay tiến trình kịch bản, kể cả khi đang ở trong vòng lặp' },

  // 5. 🌐 Mạng, Proxy & Đồng Bộ
  { group: '5. Mạng & Proxy', category: 'NETWORK', type: 'SET_PROXY', title: '🌐 Đặt proxy', desc: 'VPN không root: cần chấp nhận quyền VPN; SOCKS5 hỗ trợ UDP, HTTP chỉ TCP' },
  { group: '5. Mạng & Proxy', category: 'NETWORK', type: 'CLEAR_PROXY', title: '🚫 Tắt proxy', desc: 'Trả thiết bị về mạng thường' },
  { group: '5. Mạng & Proxy', category: 'NETWORK', type: 'HTTP_REQUEST', title: '📡 Gửi request', desc: 'Gửi GET/POST/PUT/DELETE, lấy dữ liệu từ phản hồi vào biến' },
  { group: '5. Mạng & Proxy', category: 'NETWORK', type: 'PARSE_JSON', title: '🧩 Phân tích JSON', desc: 'Lấy giá trị từ một đoạn JSON ra các biến' },

  // 6. 🛡️ Ngoại Lệ & Monitoring
];

// Nhóm action tính 1 lần (trước đây tính lại mỗi lần render)
const ACTION_GROUPS = Array.from(new Set(ACTION_LIBRARY.map((a) => a.group))).map((name) => ({
  name,
  actions: ACTION_LIBRARY.filter((a) => a.group === name),
}));

// ----------------------------------------------------
// ⚙️ HẰNG SỐ CẤU HÌNH CARD (đổi ở đây, không phải sửa logic)
// ----------------------------------------------------
const DEFAULT_WAIT_BEFORE_MS = 300;   // R1: mặc định "Chờ trước khi làm"
const DEFAULT_WAIT_AFTER_MS = 500;    // R1: mặc định "Chờ sau khi làm"
const VAR_NAME_RE = /^(?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+$/; // có ít nhất 1 chữ cái: cho phép '2fa', loại '{2}'
const VAR_REF_RE = /\{\{((?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+)\}\}/g; // chỉ nhận {{tên}}, không nhận {tên}
const UNSAVED_VAR_TYPE = 'Runtime';   // loại biến được tạo khi lưu kịch bản

// ----------------------------------------------------
// 🌐 DANH SÁCH BIẾN HỆ THỐNG MẶC ĐỊNH (App Android tự động nạp sẵn vào ngữ cảnh kịch bản)
// ----------------------------------------------------
const SYSTEM_BUILTIN_VARIABLES = [
  // 1. Nhóm Ứng dụng TikTok
  { name: 'selected_tiktok_apps', type: 'Static', desc: 'Mảng JSON package TikTok đã chọn', value: '["com.ss.android.ugc.trill"]' },
  { name: 'selected_apps', type: 'Static', desc: 'Alias của selected_tiktok_apps', value: '["com.ss.android.ugc.trill"]' },
  { name: 'tiktok_apps', type: 'Static', desc: 'Alias của selected_tiktok_apps', value: '["com.ss.android.ugc.trill"]' },

  // 2. Nhóm Tài khoản TikTok gán cho thiết bị
  { name: 'accounts', type: 'Dynamic Account', desc: 'Mảng JSON tất cả tài khoản app nhận cho thiết bị, giữ nguyên trạng thái', value: '[{"username":"user1","password":"123","twoFa":"ABC","status":"LIVE"}]' },
  { name: 'accounts_json', type: 'Dynamic Account', desc: 'Alias của accounts', value: '[{"username":"user1","password":"123","twoFa":"ABC","status":"LIVE"}]' },
  { name: 'raw_accounts', type: 'Dynamic Account', desc: 'Mảng JSON danh sách username', value: '["user1","user2"]' },
  { name: 'account_usernames', type: 'Dynamic Account', desc: 'Alias của raw_accounts', value: '["user1","user2"]' },
  { name: 'username', type: 'Dynamic Account', desc: 'Username nick đầu tiên', value: 'user1' },
  { name: 'password', type: 'Dynamic Account', desc: 'Password nick đầu tiên', value: '123' },
  { name: 'twoFa', type: 'Dynamic Account', desc: '2FA code nick đầu tiên', value: 'ABC' },
  { name: 'two_fa', type: 'Dynamic Account', desc: 'Alias của twoFa', value: 'ABC' },

  // 3. Nhóm Thiết bị & Server
  { name: 'server_ip', type: 'Static', desc: 'IP Server API đang kết nối', value: '127.0.0.1' },
  { name: 'device_id', type: 'Static', desc: 'Mã ID thiết bị Android', value: 'device_01' },
  { name: 'device_name', type: 'Static', desc: 'Tên hiển thị của máy', value: 'Device 01' },
  { name: 'battery', type: 'Runtime', desc: 'Mức pin hiện tại (0-100)', value: '100' },
  // 4. Settings server. Original units remain unchanged; *_ms is for card waits.
  { name: 'settings', type: 'Runtime', desc: 'JSON cấu hình server đã được app parse', value: '{}' },
  { name: 'settings_json', type: 'Runtime', desc: 'Alias của settings', value: '{}' },
  { name: 'open_link_delay', type: 'Runtime', desc: 'Chờ trước mở link (giây)', value: '' },
  { name: 'video_load_delay', type: 'Runtime', desc: 'Chờ tải video (giây)', value: '' },
  { name: 'watch_time_min', type: 'Runtime', desc: 'Thời gian xem tối thiểu (giây)', value: '' },
  { name: 'watch_time_max', type: 'Runtime', desc: 'Thời gian xem tối đa (giây)', value: '' },
  { name: 'rest_time_minutes', type: 'Runtime', desc: 'Thời gian nghỉ (phút)', value: '' },
  { name: 'views_before_rest', type: 'Runtime', desc: 'Ngưỡng/lượt trước nghỉ theo cấu hình', value: '' },
  { name: 'max_views_per_video', type: 'Runtime', desc: 'Ngưỡng view/video theo cấu hình', value: '' },
  { name: 'default_scenario_id', type: 'Runtime', desc: 'ID mặc định theo model settings app (null/thiếu được parse thành -1)', value: '' },
  { name: 'open_link_delay_ms', type: 'Runtime', desc: 'Chờ trước mở link (ms, giây × 1000)', value: '' },
  { name: 'video_load_delay_ms', type: 'Runtime', desc: 'Chờ tải video (ms, giây × 1000)', value: '' },
  { name: 'watch_time_min_ms', type: 'Runtime', desc: 'Thời gian xem tối thiểu (ms)', value: '' },
  { name: 'watch_time_max_ms', type: 'Runtime', desc: 'Thời gian xem tối đa (ms)', value: '' },
  { name: 'rest_time_ms', type: 'Runtime', desc: 'Thời gian nghỉ (ms, phút × 60000)', value: '' },
];

const LOCATOR_KINDS = [
  { id: 'xpath', short: 'XPath', label: 'XPath', placeholder: '//android.widget.Button[@text="Đăng nhập"]' },
  { id: 'text', short: 'Text', label: 'Text', placeholder: 'Đăng nhập' },
  { id: 'resourceId', short: 'Resource ID', label: 'Resource ID (ID của nút)', placeholder: 'com.app:id/btn_login' },
  { id: 'resourceIdPattern', short: 'Resource ID mẫu', label: 'Resource ID mẫu (* thay đổi)', placeholder: 'com.ss.android.ugc.trill:id/*' },
];
const LEGACY_LOCATOR_KINDS = ['accessibilityId'];
const COMPARE_OPS = [
  { id: '==', label: '=' }, { id: '!=', label: '≠' }, { id: '>', label: '>' }, { id: '<', label: '<' },
  { id: '>=', label: '≥' }, { id: '<=', label: '≤' },
  { id: 'contains', label: 'chứa' }, { id: 'startsWith', label: 'bắt đầu bằng' }, { id: 'endsWith', label: 'kết thúc bằng' },
];
const makeWait = (ms) => ({ min: String(ms), max: String(ms), random: false });
const makeLocator = () => ({ kind: 'xpath', value: '' });
const makeConditions = () => ({ conditions: [{ left: '', op: '==', right: '' }], joinOp: 'AND' });

// ---- Cấu hình card Vuốt / Nhập text / Bấm (đổi ở đây, không phải sửa logic) ----
const SWIPE_SAFE_MARGIN = { x: 0.08, y: 0.08 }; // vùng an toàn: chừa 8% mỗi mép (thanh điều hướng, thông báo)
const SWIPE_START_ZONE = 0.25;                  // điểm bắt đầu nằm trong 1/4 màn hình phía xuất phát
const SWIPE_LENGTH_RATIO = 2 / 3;               // độ dài vuốt = 2/3 kích thước màn hình theo hướng vuốt
const SWIPE_CROSS_JITTER = 0.05;                // lệch ngang (khi vuốt dọc) / lệch dọc (khi vuốt ngang), theo tỉ lệ màn hình
const DEFAULT_ELEMENT_TIMEOUT_MS = 5000;        // Kiểm tra phần tử xuất hiện: chờ tối đa
const SCAN_INTERVAL_MS = 500;                   // chu kỳ quét phần tử khi chờ (app tự đặt, người dùng không nhập)
const DEFAULT_MAX_LOOPS = 1000;                 // While: số vòng tối đa mặc định
const DEFAULT_LOOP_START = '0';                 // For mới: biến đếm vòng bắt đầu từ 0 (khớp danh sách JSON)
const LEGACY_LOOP_START = '1';                  // For đã có trước đây: giữ hành vi cũ (bắt đầu từ 1)
const LOOP_FLOW_NOTE = 'Thoát vòng lặp: nối cổng của card rẽ nhánh (IF, Kiểm tra phần tử, Cuộn tới khi thấy...) ra một card nằm ngoài thân vòng lặp. Bỏ qua vòng này: nối dây từ card rẽ nhánh về thẳng card này. Khi kịch bản chạy vào card này từ ngoài vòng lặp, bộ đếm vòng bắt đầu lại từ đầu.';
const DEFAULT_SPLIT_DELIMITER = '|';
const DEFAULT_SPLIT_FIELDS = ['user', 'pass', 'two_fa']; // tên bắt đầu bằng số dễ gây lỗi nên dùng two_fa
const OVERLAY_CLEAR_ON_FINISH = true;           // G4: true = overlay tắt khi kịch bản kết thúc (kể cả dừng do lỗi); false = giữ dòng trạng thái cuối
const DEFAULT_PROXY_TYPE = 'http';
const DEFAULT_HTTP_TIMEOUT_MS = 10000;
const DEFAULT_MAX_SCROLLS = 10;
const EXTRACT_KEEP_BLOCKING_ROW_VALUE = true;   // G8: dòng chứa điều kiện chặn mà không đủ điều kiện vẫn giữ giá trị vừa lấy (false = cũng đặt thành "")
const SCROLL_CHECK_BEFORE_FIRST = true;         // Cuộn tới khi thấy: kiểm tra phần tử trước khi cuộn lần đầu
const DEFAULT_HOLD_MS = 1000;                   // thời gian ấn giữ mặc định
const DEFAULT_TYPE_DELAY_MS = { min: 50, max: 200 }; // G2: nghỉ giữa các ký tự khi gõ từng ký tự
// Từ khóa nguy hiểm trong Lệnh ADB: chỉ CẢNH BÁO khi lưu, không chặn
const DANGEROUS_ADB_PATTERNS = [
  { re: /\brm\b/i, label: 'rm (xóa file)' },
  { re: /\bpm\s+(clear|uninstall)\b/i, label: 'pm clear/uninstall (xóa dữ liệu/gỡ app)' },
  { re: /\breboot\b/i, label: 'reboot (khởi động lại)' },
  { re: /\b(shutdown|poweroff)\b|svc\s+power\s+shutdown/i, label: 'tắt máy' },
  { re: /\b(wipe|mkfs|format)\b|factory[_\s-]?reset/i, label: 'xóa/định dạng thiết bị' },
  { re: /\bdd\s+if=/i, label: 'dd (ghi đè dữ liệu)' },
];



// ---- Hàm tham chiếu cho quy tắc ngẫu nhiên. Việc chạy thật thuộc backend (G6); UI chưa gọi các hàm này. ----
const clampNum = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const randBetween = (lo, hi, rng = Math.random) => lo + (hi - lo) * rng();
// Bấm ngẫu nhiên một điểm bên trong vùng chữ nhật (chấp nhận x1>x2 / y1>y2)
const pickPointInArea = ({ x1, y1, x2, y2 }, rng = Math.random) => ({
  x: Math.round(randBetween(Math.min(x1, x2), Math.max(x1, x2), rng)),
  y: Math.round(randBetween(Math.min(y1, y2), Math.max(y1, y2), rng)),
});
// Vuốt ngẫu nhiên: bắt đầu trong 1/4 phía xuất phát, dài ~2/3 màn hình, luôn nằm trong vùng an toàn.
const computeRandomSwipe = (W, H, direction, rng = Math.random) => {
  const dir = DIR_LABELS[direction] ? direction : 'up';
  const loX = W * SWIPE_SAFE_MARGIN.x, hiX = W * (1 - SWIPE_SAFE_MARGIN.x);
  const loY = H * SWIPE_SAFE_MARGIN.y, hiY = H * (1 - SWIPE_SAFE_MARGIN.y);
  const vertical = dir === 'up' || dir === 'down';
  const [lo, hi, size, loC, hiC, sizeC] = vertical ? [loY, hiY, H, loX, hiX, W] : [loX, hiX, W, loY, hiY, H];
  const positive = dir === 'down' || dir === 'right'; // đi theo chiều tăng của trục
  const zone = size * SWIPE_START_ZONE;
  // vuốt lên/trái: bắt đầu ở phần cuối (dưới/phải); vuốt xuống/phải: bắt đầu ở phần đầu (trên/trái)
  const start = positive ? randBetween(lo, Math.min(hi, zone), rng) : randBetween(Math.max(lo, size - zone), hi, rng);
  const end = clampNum(start + (positive ? 1 : -1) * size * SWIPE_LENGTH_RATIO, lo, hi);
  const crossStart = randBetween(loC, hiC, rng);
  const crossEnd = clampNum(crossStart + randBetween(-1, 1, rng) * sizeC * SWIPE_CROSS_JITTER, loC, hiC);
  const r = Math.round;
  return vertical
    ? { from: { x: r(crossStart), y: r(start) }, to: { x: r(crossEnd), y: r(end) }, direction: dir }
    : { from: { x: r(start), y: r(crossStart) }, to: { x: r(end), y: r(crossEnd) }, direction: dir };
};

// ---- Hàm tham chiếu cho Bộ đếm / IF / While / Tách văn bản (R5, Card 15–19). Chạy thật thuộc backend (G6). ----
const isNumericText = (v) => /^-?\d+(\.\d+)?$/.test(String(v ?? '').trim()) ;
const fmtNum = (n) => String(parseFloat(n.toFixed(10)));
// Thay {{tên}} bằng giá trị thật. vars: mọi biến đang có (key tồn tại; giá trị null/undefined = chưa có giá trị).
// {{tên}} mà tên không phải biến thì giữ nguyên, ngoặc nhọn khác (vd. JSON) không bao giờ bị đụng tới.
// Biến có tồn tại nhưng chưa có giá trị thì báo lỗi rõ ràng (R5).
const interpolate = (text, vars) =>
  String(text ?? '').replace(VAR_REF_RE, (whole, name) => {
    if (!Object.prototype.hasOwnProperty.call(vars, name)) return whole;
    if (vars[name] === undefined || vars[name] === null) throw new Error(`biến {{${name}}} chưa có giá trị`);
    return String(vars[name]);
  });
// Card 15. current: giá trị hiện tại của biến (chưa có thì coi là 0). valueText: giá trị đã thay biến.
const applyCounterOp = (name, current, op, valueText) => {
  if (op === '=') return valueText;
  const missing = current === undefined || current === null || current === '';
  if (op === '+') {
    if (missing) return isNumericText(valueText) ? fmtNum(Number(valueText)) : valueText;
    return isNumericText(current) && isNumericText(valueText) ? fmtNum(Number(current) + Number(valueText)) : String(current) + valueText;
  }
  const cur = missing ? '0' : String(current);
  if (!isNumericText(cur)) throw new Error(`biến {{${name}}} đang chứa chữ ("${cur}"), không thể tính số`);
  if (!isNumericText(valueText)) throw new Error(`giá trị "${valueText}" không phải số, không thể tính với biến {{${name}}}`);
  const a = Number(cur), b = Number(valueText);
  if (op === '-') return fmtNum(a - b);
  if (op === '*') return fmtNum(a * b);
  if (op === '/') {
    if (b === 0) throw new Error(`chia cho 0 (biến {{${name}}})`);
    return fmtNum(a / b);
  }
  if (op === '%') {
    if (b === 0) throw new Error(`chia dư cho 0 (biến {{${name}}})`);
    return fmtNum(a % b);
  }
  throw new Error(`phép tính "${op}" không hợp lệ`);
};
// Card 16/18. Hai bên là số thì so sánh số (9 < 10), ngược lại so sánh chữ.
const compareValues = (l, op, r) => {
  if (op === 'contains') return String(l).includes(String(r));
  if (op === 'startsWith') return String(l).startsWith(String(r));
  if (op === 'endsWith') return String(l).endsWith(String(r));
  const numeric = isNumericText(l) && isNumericText(r);
  const [a, b] = numeric ? [Number(l), Number(r)] : [String(l), String(r)];
  switch (op) {
    case '==': return a === b;
    case '!=': return a !== b;
    case '>': return a > b;
    case '<': return a < b;
    case '>=': return a >= b;
    case '<=': return a <= b;
    default: throw new Error(`phép so sánh "${op}" không hợp lệ`);
  }
};
const evaluateConditions = (conditions, joinOp, vars) => {
  const results = conditions.map((c) => compareValues(interpolate(c.left, vars), c.op, interpolate(c.right, vars)));
  return joinOp === 'OR' ? results.some(Boolean) : results.every(Boolean);
};
// Card 19. Bỏ dòng trống hẳn (không tính là một dòng dữ liệu).
const getSplitLines = (source) => String(source ?? '').split(/\r?\n/).filter((l) => l.trim() !== '');

const splitCharacters = (source, chunkSize) => {
  const size = Number(chunkSize);
  if (String(chunkSize ?? '').trim() === '' || !Number.isInteger(size) || size < 1 || size > 100000) {
    throw new Error('Số ký tự mỗi lần phải là số nguyên từ 1 đến 100000.');
  }
  const characters = Array.from(String(source ?? ''));
  const chunks = [];
  for (let i = 0; i < characters.length; i += size) chunks.push(characters.slice(i, i + size).join(''));
  return chunks;
};
// Hai ký tự ngăn cách liền nhau cho giá trị rỗng, vị trí sau không bị lệch; giá trị rỗng vẫn được ghi.
const splitLine = (line, delimiter, varNames) => {
  const parts = String(line).split(delimiter).map((p) => p.trim());
  const out = {};
  varNames.forEach((name, i) => { out[name] = parts[i] ?? ''; });
  return out;
};

// Card Ghi log: app tự gắn thời gian và tên thiết bị vào đầu dòng. Lưu log xem lại sau thuộc backend (G5).
const formatDeviceLog = (deviceName, text, date = new Date()) =>
  `[${date.toLocaleTimeString('vi-VN', { hour12: false })}] [${deviceName}] ${text}`;
// Card Thông báo overlay: ô để trống thì giữ nguyên dòng cũ, ô có chữ thì cập nhật (cùng một khung, không tạo khung mới).
const OVERLAY_LINES = [
  { key: 'linePackage', label: 'Package', placeholder: 'com.zhiliaoapp.musically' },
  { key: 'lineVideoCount', label: 'Số video', placeholder: '{{i}}/{{tong}}' },
  { key: 'lineStatus', label: 'Trạng thái', placeholder: 'Đang xem video' },
];
const applyOverlayUpdate = (prev, cfg, vars) => {
  const next = { ...prev };
  OVERLAY_LINES.forEach(({ key }) => {
    if (String(cfg[key] ?? '').trim() !== '') next[key] = interpolate(cfg[key], vars);
  });
  return next;
};

// ---- Lấy dữ liệu từ JSON (dùng chung cho Gửi request và Phân tích JSON). Chạy thật thuộc backend (G1); đây là quy tắc tham chiếu. ----
// Đường dẫn: khóa lồng nhau nối bằng dấu chấm, phần tử danh sách theo vị trí [số]: data.user.name, accounts[3].username, [0].username
const PATH_FORMAT_RE = /^(?:[^.[\]\s]+|\[\d+\])(?:\.[^.[\]\s]+|\[\d+\])*$/;
const isValidPath = (p) => PATH_FORMAT_RE.test(String(p ?? '').trim());
const isValidPathTemplate = (p) => isValidPath(String(p ?? '').replace(/\{\{(?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+\}\}/g, '0'));
const parsePath = (p) => [...String(p).trim().matchAll(/\[(\d+)\]|([^.[\]]+)/g)].map((m) => (m[1] !== undefined ? Number(m[1]) : m[2]));
const getByPath = (root, path) => {
  if (!isValidPath(path)) throw new Error('Đường dẫn JSON không hợp lệ: ' + path);
  let cur = root;
  for (const tok of parsePath(path)) {
    if (cur === null || cur === undefined) return undefined;
    if (typeof tok === 'number') {
      if (!Array.isArray(cur)) return undefined;
      cur = cur[tok];
    } else {
      if (typeof cur !== 'object' || Array.isArray(cur) || !Object.prototype.hasOwnProperty.call(cur, tok)) return undefined;
      cur = cur[tok];
    }
  }
  return cur;
};
// Khối JSON (đối tượng/danh sách) -> JSON con dạng text; giá trị đơn -> chữ; không tồn tại hoặc null -> "".
const stringifyExtracted = (v) => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const parseJsonText = (text) => {
  try { return { ok: true, value: JSON.parse(String(text)) }; } catch (e) { return { ok: false, error: e.message }; }
};
// Xử lý từ trên xuống dưới. Dòng có điều kiện chặn mà không đủ điều kiện: các dòng phía sau đặt "" và không lấy nữa.
const runExtract = (json, rows, vars = {}, missingPath = 'empty') => {
  const out = { ...vars };
  let blocked = false;
  (rows || []).forEach((row) => {
    const name = (row.targetVar || '').trim();
    if (!name) return;
    if (blocked) { out[name] = ''; return; }
    const path = interpolate(row.path, out).trim();
    const value = getByPath(json, path);
    if (value === undefined && missingPath === 'error') throw new Error(`Không tìm thấy đường dẫn JSON: ${path}. Kiểm tra chỉ số mảng (bắt đầu từ 0) và tên trường.`);
    out[name] = stringifyExtracted(value);
    if (row.condition && !evaluateConditions(row.condition.conditions, row.condition.joinOp, out)) {
      blocked = true;
      if (!EXTRACT_KEEP_BLOCKING_ROW_VALUE) out[name] = '';
    }
  });
  return out;
};
// Card Phân tích JSON: trả cổng đi tiếp + biến mới. JSON sai định dạng -> LOI_JSON (biến giữ nguyên).
const runParseJson = (cfg, vars) => {
  const parsed = parseJsonText(interpolate(cfg.source, vars));
  if (!parsed.ok) return { port: 'LOI_JSON', vars, error: parsed.error };
  try { return { port: 'TRUE', vars: runExtract(parsed.value, cfg.extract, vars, cfg.missingPath || 'empty') }; }
  catch (error) { return { port: 'ERROR', vars, error: error.message }; }
};
// Card Gửi request: ghép yêu cầu thật. Body là text thuần, chỉ thay {{biến}} hợp lệ; header/body chỉ gửi theo phương thức.
const buildHttpRequest = (cfg, vars) => ({
  method: cfg.method,
  url: interpolate(cfg.url, vars),
  headers: (cfg.headers || []).filter((h) => (h.name || '').trim()).map((h) => ({ name: h.name.trim(), value: interpolate(h.value, vars) })),
  body: cfg.method === 'POST' || cfg.method === 'PUT' ? interpolate(cfg.body, vars) : undefined,
  timeoutMs: Number(interpolate(cfg.timeoutMs, vars)),
});
// Danh sách khóa từ JSON mẫu để chọn nhanh khi soạn (chỉ dùng lúc soạn). Danh sách lấy phần tử đầu làm mẫu.
const listJsonPaths = (value, prefix = '', depth = 0, out = []) => {
  if (depth > 6 || out.length >= 200 || value === null || typeof value !== 'object') return out;
  if (Array.isArray(value)) {
    if (!value.length) return out;
    const p = `${prefix}[0]`;
    out.push(p);
    return listJsonPaths(value[0], p, depth + 1, out);
  }
  Object.keys(value).forEach((k) => {
    const p = prefix ? `${prefix}.${k}` : k;
    out.push(p);
    listJsonPaths(value[k], p, depth + 1, out);
  });
  return out;
};
// Card Cuộn tới khi thấy: mỗi lần cuộn dùng đúng cách vuốt ngẫu nhiên của card Vuốt (computeRandomSwipe).
const scrollUntil = ({ maxScrolls, direction, screen, isVisible, doSwipe, rng = Math.random }) => {
  let scrolls = 0;
  if (SCROLL_CHECK_BEFORE_FIRST && isVisible()) return { found: true, scrolls };
  while (scrolls < maxScrolls) {
    doSwipe(computeRandomSwipe(screen.W, screen.H, direction, rng));
    scrolls += 1;
    if (isVisible()) return { found: true, scrolls };
  }
  return { found: false, scrolls };
};

// ----------------------------------------------------
// 🧾 CARD_FORM_SCHEMA: mô tả form + mặc định + tóm tắt cho từng type.
// field: { key, label, kind, required?, show?(cfg), advanced?, placeholder?, options?, multiline?, hint? }
// kind: varInput | varTarget | locator | select | checkbox | conditions
// Hai ô chờ (R1) luôn được thêm tự động ở cuối form, không khai báo ở đây.
// (Giai đoạn 1: mới khai báo nhóm card đơn giản của Giai đoạn 2; các card còn lại thêm ở GĐ 3–4.)
// ----------------------------------------------------
const validateConditions = (c) =>
  (c.conditions || []).flatMap((cond, i) => (String(cond.left ?? '').trim() ? [] : [`điều kiện ${i + 1} thiếu giá trị trái.`]));
const conditionsSummary = (word, c) => {
  const first = (c.conditions || [])[0] || {};
  const op = (COMPARE_OPS.find((o) => o.id === first.op) || {}).label || first.op;
  const more = (c.conditions || []).length > 1 ? ` ${c.joinOp === 'OR' ? 'HOẶC' : 'VÀ'} +${c.conditions.length - 1}` : '';
  return `${word} ${first.left || '…'} ${op} ${first.right || '…'}${more}`;
};
const urlHost = (u) => (String(u || '').replace(/^https?:\/\//i, '').split(/[/?#]/)[0] || '…');
const filledRows = (rows) => (rows || []).filter((r) => (r.path || '').trim() || (r.targetVar || '').trim());
const validateExtract = (c, requireOne) => {
  const out = [];
  const rows = filledRows(c.extract);
  if (requireOne && !rows.length) out.push('cần ít nhất một dòng lấy dữ liệu.');
  rows.forEach((r, i) => {
    const tag = `dòng lấy dữ liệu ${i + 1}`;
    const path = (r.path || '').trim();
    const name = (r.targetVar || '').trim();
    if (!path) out.push(`${tag} thiếu đường dẫn.`);
    else if (!isValidPathTemplate(path)) out.push(`${tag}: đường dẫn "${path}" sai cú pháp. Dùng [{{acc_so}}].username, không dùng [{{acc_so}}].[username].`);
    if (!name) out.push(`${tag} thiếu biến nhận.`);
    else if (!VAR_NAME_RE.test(name)) out.push(`${tag}: tên biến "${name}" không hợp lệ.`);
    if (r.condition) out.push(...validateConditions(r.condition).map((m) => `${tag}, ${m}`));
  });
  return out;
};
const sampleJsonWarn = (c) => (String(c.sampleJson || '').trim() && !parseJsonText(c.sampleJson).ok ? ['JSON mẫu sai định dạng (chỉ dùng lúc soạn, không ảnh hưởng khi chạy).'] : []);
const SCROLL_DIR_OPTIONS = [
  { id: 'up', label: 'Lên (vuốt ngón tay lên)' }, { id: 'down', label: 'Xuống (vuốt ngón tay xuống)' },
  { id: 'left', label: 'Sang trái' }, { id: 'right', label: 'Sang phải' },
];
const EXTRACT_HINT = 'Ví dụ [{{acc_so}}].username; chỉ số bắt đầu từ 0. Xử lý từ trên xuống dưới. JSON con được lưu dạng text. Chọn cách xử lý khi không tìm thấy đường dẫn ở bên dưới.';
const DIR_LABELS = { up: 'lên', down: 'xuống', left: 'trái', right: 'phải' };
const DIR_OPTIONS = Object.entries(DIR_LABELS).map(([id, label]) => ({ id, label: `Vuốt ${label}` }));
const locShort = (loc) => (LOCATOR_KINDS.find((k) => k.id === loc?.kind) || LOCATOR_KINDS[0]).short;
const toNum = (str) => (/^\s*-?\d+(\.\d+)?\s*$/.test(str ?? '') ? Number(str) : null);
const NOT_FOUND_HINT = 'Không tìm thấy phần tử thì card báo lỗi: ghi log và đi cổng ERROR (không nối ERROR thì kịch bản dừng).';
const resolveProp = (p, cfg) => (typeof p === 'function' ? p(cfg) : p);

const CARD_FORM_SCHEMA = {
  END: { fields: [], summary: () => 'Dừng kịch bản ngay lập tức' },
  RETURN: { fields: [], summary: () => '↩️ Quay về luồng chính' },
  BREAK_LOOP: {
    fields: [{ key: '_note', kind: 'note', label: 'Nối nhánh cần thoát vào card này. Tự thoát vòng FOR/WHILE gần nhất đang chạy và đi theo dây XONG của vòng đó; không cần dây tiếp theo. Vòng lồng nhau chỉ thoát vòng trong cùng. Nằm ngoài vòng hoặc vòng thiếu dây XONG sẽ đi ERROR. Không thoát vòng ở hàm gọi phía ngoài.' }],
    summary: () => 'Thoát vòng đang chạy → XONG của FOR/WHILE',
  },
  KEY_BACK: { fields: [], summary: () => 'Phím Quay lại' },
  KEY_HOME: { fields: [], summary: () => 'Phím Home' },
  KEY_APP_SWITCH: { fields: [], summary: () => 'Phím Đa nhiệm' },
  KILL_ALL_APPS: { fields: [], summary: () => 'Đóng tất cả app' },
  LAUNCH_APP: {
    defaults: { launchMode: 'app', package: '', activity: '', deeplink: '' },
    fields: [
      { key: 'launchMode', label: 'Cách mở', kind: 'select', options: [
        { id: 'app', label: 'Mở ứng dụng' },
        { id: 'deeplink', label: 'Mở Deeplink/URL' },
      ] },
      { key: 'package', label: 'Package', kind: 'varInput', required: true, placeholder: 'com.ss.android.ugc.trill' },
      { key: 'deeplink', label: 'Deeplink/URL', kind: 'varInput', required: true, show: (c) => c.launchMode === 'deeplink',
        placeholder: 'https://… hoặc {{video_url}}', hint: 'Nhập đường dẫn được app đích hỗ trợ, hoặc dùng biến {{ten_bien}}. Không cần ADB. Không mở được sẽ đi ERROR.' },
      { key: 'activity', label: 'Activity (tùy chọn)', kind: 'varInput', advanced: true, show: (c) => c.launchMode !== 'deeplink' },
    ],
    validate: (c) => c.launchMode === 'deeplink' && c.deeplink && !HAS_VAR_RE.test(c.deeplink) &&
      (!/^[A-Za-z][A-Za-z0-9+.-]*:\S+$/.test(c.deeplink.trim()) || /\s/.test(c.deeplink.trim()))
      ? ['Deeplink/URL phải có scheme (ví dụ https:// hoặc myapp://) và không chứa khoảng trắng.'] : [],
    summary: (c) => c.launchMode === 'deeplink' ? `Mở link ${c.deeplink || '…'} trong ${c.package || '…'}` : `Mở ${c.package || '…'}`,
  },
  CLEAR_APP_DATA: {
    defaults: { package: '' },
    fields: [{ key: 'package', label: 'Package', kind: 'varInput', required: true, placeholder: 'com.ss.android.ugc.trill',
      hint: 'Xóa TOÀN BỘ dữ liệu, app như mới cài (mất cả tài khoản đang đăng nhập).' }],
    summary: (c) => `Xóa dữ liệu ${c.package || '…'}`,
  },
  CLEAR_APP_CACHE: {
    defaults: { package: '' },
    fields: [{ key: 'package', label: 'Package', kind: 'varInput', required: true, placeholder: 'com.ss.android.ugc.trill',
      hint: 'Chỉ xóa cache, không đụng dữ liệu hay tài khoản.' }],
    summary: (c) => `Xóa cache ${c.package || '…'}`,
  },
  GET_FOREGROUND_PACKAGE: {
    defaults: { targetVar: '' },
    fields: [{ key: 'targetVar', label: 'Gán package vào biến', kind: 'varTarget', required: true }],
    summary: (c) => `Package → {{${c.targetVar || '…'}}}`,
  },
  TAP: {
    defaults: {
      target: 'element', locator: makeLocator(), point: { x: '', y: '' }, area: { x1: '', y1: '', x2: '', y2: '' },
      tapKind: 'single', holdMs: String(DEFAULT_HOLD_MS),
    },
    fields: [
      { key: 'target', label: 'Cách xác định vị trí', kind: 'select', options: [
        { id: 'element', label: 'Theo phần tử' },
        { id: 'coordPoint', label: 'Theo tọa độ · điểm (x, y)' },
        { id: 'coordArea', label: 'Theo tọa độ · vùng của nút (bấm ngẫu nhiên bên trong)' },
      ] },
      { key: 'locator', label: 'Phần tử cần bấm', kind: 'locator', required: true, show: (c) => c.target === 'element', hint: NOT_FOUND_HINT },
      { key: 'point', label: 'Điểm bấm', kind: 'point', required: true, show: (c) => c.target === 'coordPoint' },
      { key: 'area', label: 'Vùng của nút (x1, y1 = góc trên trái · x2, y2 = góc dưới phải)', kind: 'area', required: true,
        show: (c) => c.target === 'coordArea', hint: 'Khi chạy, bấm ngẫu nhiên một vị trí bên trong vùng này.' },
      { key: 'tapKind', label: 'Kiểu bấm', kind: 'select', options: [
        { id: 'single', label: 'Bấm thường' }, { id: 'double', label: 'Bấm đôi' }, { id: 'hold', label: 'Ấn giữ' },
      ] },
      { key: 'holdMs', label: 'Thời gian giữ (ms)', kind: 'varInput', numeric: true, required: true, show: (c) => c.tapKind === 'hold' },
    ],
    validate: (c) => {
      if (c.target !== 'coordArea') return [];
      const [x1, y1, x2, y2] = [c.area.x1, c.area.y1, c.area.x2, c.area.y2].map(toNum);
      const out = [];
      if (x1 !== null && x2 !== null && x1 >= x2) out.push('vùng của nút: x1 phải nhỏ hơn x2.');
      if (y1 !== null && y2 !== null && y1 >= y2) out.push('vùng của nút: y1 phải nhỏ hơn y2.');
      return out;
    },
    summary: (c) => {
      const kind = c.tapKind === 'double' ? 'bấm đôi' : c.tapKind === 'hold' ? `ấn giữ ${c.holdMs || '…'}ms` : 'bấm thường';
      const where = c.target === 'element' ? locShort(c.locator)
        : c.target === 'coordPoint' ? `(${c.point.x || '…'},${c.point.y || '…'})`
        : `vùng (${c.area.x1 || '…'},${c.area.y1 || '…'})-(${c.area.x2 || '…'},${c.area.y2 || '…'})`;
      return `Bấm · ${where} · ${kind}`;
    },
  },
  SWIPE: {
    defaults: { mode: 'simple', direction: 'up', from: { x: '', y: '' }, to: { x: '', y: '' } },
    fields: [
      { key: 'mode', label: 'Kiểu vuốt', kind: 'select', options: [
        { id: 'simple', label: 'Đơn giản (chọn hướng)' }, { id: 'custom', label: 'Tùy chọn (nhập điểm đầu và điểm cuối)' }, { id: 'random', label: 'Ngẫu nhiên' },
      ] },
      { key: 'direction', label: 'Hướng vuốt', kind: 'select', options: DIR_OPTIONS, show: (c) => c.mode !== 'custom',
        hint: (c) => (c.mode === 'random'
          ? `Điểm bắt đầu ngẫu nhiên trong 1/4 màn hình phía xuất phát, vuốt dài khoảng 2/3 màn hình theo hướng đã chọn. Chừa vùng an toàn ${Math.round(SWIPE_SAFE_MARGIN.x * 100)}% ở mép trái/phải và ${Math.round(SWIPE_SAFE_MARGIN.y * 100)}% ở mép trên/dưới.`
          : 'App tự lấy điểm đầu và điểm cuối.') },
      { key: 'from', label: 'Điểm bắt đầu (x, y)', kind: 'point', required: true, show: (c) => c.mode === 'custom' },
      { key: 'to', label: 'Điểm kết thúc (x, y)', kind: 'point', required: true, show: (c) => c.mode === 'custom' },
    ],
    summary: (c) => c.mode === 'custom' ? `Vuốt · (${c.from.x || '…'},${c.from.y || '…'})→(${c.to.x || '…'},${c.to.y || '…'})`
      : c.mode === 'random' ? `Vuốt · ngẫu nhiên · ${DIR_LABELS[c.direction] || '…'}`
      : `Vuốt · ${DIR_LABELS[c.direction] || '…'}`,
  },
  GET_ELEMENT_TEXT: {
    defaults: { locator: makeLocator(), resultMode: 'first', targetVar: '' },
    fields: [
      { key: 'locator', label: 'Phần tử cần lấy text', kind: 'locator', required: true, hint: NOT_FOUND_HINT },
      { key: 'resultMode', label: 'Số lượng kết quả', kind: 'select', options: [
        { id: 'first', label: 'Lấy một phần tử đầu tiên' },
        { id: 'all', label: 'Lấy tất cả phần tử (JSON array)' },
      ], hint: 'Lấy tất cả giữ một kết quả cho mỗi phần tử khớp, kể cả text trùng nhau hoặc rỗng, theo thứ tự tìm thấy. Không tự quét ngoài locator. Với Resource ID mẫu, dùng * cho phần ID thay đổi và có thể kết hợp class android.widget.TextView.' },
      { key: 'targetVar', label: 'Gán text vào biến', kind: 'varTarget', required: true },
    ],
    summary: (c) => `Text ${c.resultMode === 'all' ? '(tất cả)' : '(một)'} [${locShort(c.locator)}] → {{${c.targetVar || '…'}}}`,
  },
  TYPE_TEXT: {
    defaults: { doClear: false, doType: true, locator: makeLocator(), text: '', inputMode: 'char', typeTime: { min: String(DEFAULT_TYPE_DELAY_MS.min), max: String(DEFAULT_TYPE_DELAY_MS.max) } },
    fields: [
      { key: '_fn', label: 'Chức năng', kind: 'heading' },
      { key: 'doClear', label: 'Xóa text (xóa sạch nội dung cũ của ô nhập)', kind: 'checkbox' },
      { key: 'doType', label: 'Nhập text (gõ nội dung mới). Chọn cả hai: xóa trước, nhập sau', kind: 'checkbox' },
      { key: 'locator', label: 'Ô nhập', kind: 'locator', required: true, show: (c) => c.doClear || c.doType, hint: NOT_FOUND_HINT },
      { key: 'text', label: 'Nội dung văn bản', kind: 'varInput', multiline: true, required: true, show: (c) => c.doType },
      { key: 'inputMode', label: 'Kiểu nhập', kind: 'select', show: (c) => c.doType, options: [
        { id: 'paste', label: 'Dán cả đoạn một lần' }, { id: 'char', label: 'Gõ từng ký tự' },
      ] },
      { key: 'typeTime', kind: 'range', required: true, show: (c) => c.doType, single: (c) => c.inputMode === 'paste',
        label: (c) => (c.inputMode === 'paste' ? 'Thời gian chờ sau khi dán (ms)' : 'Thời gian nhập: nghỉ ngẫu nhiên giữa các ký tự (ms)') },
    ],
    validate: (c) => (!c.doClear && !c.doType ? ['phải chọn ít nhất "Xóa text" hoặc "Nhập text".'] : []),
    summary: (c) => {
      const fn = c.doClear && c.doType ? 'Xóa + nhập' : c.doClear ? 'Xóa text' : 'Nhập';
      const t = c.doType ? ` "${(c.text || '…').replace(/\s+/g, ' ')}"` : '';
      return `${fn}${t} · ${locShort(c.locator)}`;
    },
  },
  ADB_COMMAND: {
    defaults: { command: '' },
    fields: [{ key: 'command', label: 'Lệnh ADB', kind: 'varInput', multiline: true, rows: 4, required: true,
      placeholder: 'echo "Thiết bị {{device_id}}"',
      hint: 'Android chỉ Accessibility: lệnh chạy với UID ứng dụng. am/pm/settings/input/adb/su cần quyền shell và đi ERROR. Dùng card Mở app hoặc các card Cài đặt thay thế. Giới hạn lệnh 15 giây; không trả kết quả vào biến.' }],
    warn: (c) => DANGEROUS_ADB_PATTERNS.filter((p) => p.re.test(c.command || '')).map((p) => `lệnh chứa từ khóa nguy hiểm: ${p.label}.`),
    summary: (c) => `adb: ${(c.command || '…').split('\n')[0]}`,
  },

  ELEMENT_EXISTS: {
    defaults: { locator: makeLocator(), timeoutMs: String(DEFAULT_ELEMENT_TIMEOUT_MS) },
    fields: [
      { key: 'locator', label: 'Phần tử cần kiểm tra', kind: 'locator', required: true },
      { key: 'timeoutMs', label: 'Thời gian chờ tối đa (ms)', kind: 'varInput', numeric: true, required: true,
        hint: `Thấy phần tử trong thời gian chờ: đi cổng TRUE ngay (không chờ hết giờ). Hết giờ vẫn không thấy: đi cổng FALSE. Kết quả chỉ dùng để rẽ nhánh, không lưu vào biến. App tự quét mỗi ${SCAN_INTERVAL_MS}ms.` },
    ],
    summary: (c) => `Có [${locShort(c.locator)}]? · chờ ${c.timeoutMs || '…'}ms`,
  },
  COUNTER: {
    defaults: { targetVar: '', op: '=', value: '' },
    fields: [
      { key: 'targetVar', label: 'Biến', kind: 'varTarget', required: true },
      { key: 'op', label: 'Phép tính', kind: 'select', options: [
        { id: '=', label: '=  gán thẳng (thay giá trị cũ)' }, { id: '+', label: '+  cộng (chữ thì nối chuỗi)' },
        { id: '-', label: '-  trừ' }, { id: '*', label: 'x  nhân' }, { id: '/', label: '/  chia' }, { id: '%', label: '%  chia lấy dư' },
      ] },
      { key: 'value', label: 'Giá trị', kind: 'varInput', required: true,
        hint: 'Nhập tay hoặc lấy từ biến khác, có thể trộn chữ và biến. Kết quả ghi lại vào chính biến này. Biến chưa có giá trị được coi là 0. Chia cho 0 hoặc biến đang chứa chữ mà tính số: báo lỗi.' },
    ],
    validate: (c) => {
      const out = [];
      if (['-', '*', '/', '%'].includes(c.op) && c.value && !HAS_VAR_RE.test(c.value) && toNum(c.value) === null) out.push('giá trị phải là số với phép tính này.');
      if (['/', '%'].includes(c.op) && toNum(c.value) === 0) out.push('không thể chia cho 0.');
      return out;
    },
    summary: (c) => `{{${c.targetVar || '…'}}} ${{ '=': '=', '+': '+=', '-': '-=', '*': '×=', '/': '÷=' }[c.op] || c.op} ${c.value || '…'}`,
  },
  IF_COMPARE: {
    defaults: { conditions: [{ left: '', op: '==', right: '' }], joinOp: 'AND' },
    fields: [{ key: 'conditions', label: 'Điều kiện', kind: 'conditions' }],
    validate: validateConditions,
    summary: (c) => conditionsSummary('IF', c),
  },
  LOOP_FOR: {
    defaults: { count: '1', indexVar: '', startAt: DEFAULT_LOOP_START },
    fields: [
      { key: 'count', label: 'Số lần lặp', kind: 'varInput', numeric: true, required: true },
      { key: 'indexVar', label: 'Biến đếm vòng (tùy chọn)', kind: 'varTarget',
        hint: 'Mỗi vòng ghi số thứ tự vòng hiện tại vào biến này. Nối cổng LẶP tới các card cần lặp, card cuối nối quay lại card For. Đủ số lần thì đi cổng XONG.' },
      { key: '_flow', kind: 'note', label: LOOP_FLOW_NOTE },
      { key: 'startAt', label: 'Bắt đầu từ', kind: 'select', show: (c) => !!(c.indexVar || '').trim(), options: [
        { id: '0', label: '0 (vòng đầu = 0, khớp vị trí trong danh sách JSON)' }, { id: '1', label: '1 (vòng đầu = 1)' },
      ] },
    ],
    validate: (c) => (toNum(c.count) !== null && (toNum(c.count) < 0 || toNum(c.count) > 100000 || !Number.isInteger(toNum(c.count))) ? ['số lần lặp phải là số nguyên trong [0,100000].'] : []),
    summary: (c) => `For ${c.count || '…'} lần${c.indexVar ? ` · {{${c.indexVar}}} từ ${c.startAt ?? LEGACY_LOOP_START}` : ''}`,
  },
  LOOP_WHILE: {
    defaults: { conditions: [{ left: '', op: '==', right: '' }], joinOp: 'AND', maxLoops: String(DEFAULT_MAX_LOOPS) },
    fields: [
      { key: 'conditions', label: 'Điều kiện lặp', kind: 'conditions' },
      { key: '_flow', kind: 'note', label: LOOP_FLOW_NOTE },
      { key: 'maxLoops', label: 'Số vòng tối đa (an toàn)', kind: 'varInput', numeric: true, required: true,
        hint: 'Nhập số nguyên từ 1 đến 100000. Kiểm tra điều kiện trước mỗi vòng; chạm giới hạn thì thoát XONG. Mỗi lần chạy còn có giới hạn tổng 100000 bước, gồm tất cả card.' },
    ],
    validate: (c) => [...validateConditions(c), ...(toNum(c.maxLoops) !== null && (toNum(c.maxLoops) < 1 || toNum(c.maxLoops) > 100000 || !Number.isInteger(toNum(c.maxLoops))) ? ['số vòng tối đa phải là số nguyên trong [1,100000].'] : [])],
    summary: (c) => `${conditionsSummary('While', c)} · tối đa ${c.maxLoops || '…'}`,
  },
  SPLIT_TEXT: {
    defaults: { mode: 'lines', source: '', delimiter: DEFAULT_SPLIT_DELIMITER, fields: DEFAULT_SPLIT_FIELDS.map((varName) => ({ varName })), chunkSize: '1', targetVar: '', countVar: '' },
    fields: [
      { key: 'mode', label: 'Cách tách', kind: 'select', options: [
        { id: 'lines', label: 'Tách từng dòng theo dấu ngăn cách' },
        { id: 'characters', label: 'Tách lần lượt theo số ký tự' },
      ] },
      { key: 'source', label: (c) => c.mode === 'characters' ? 'Chuỗi cần tách (hoặc {{biến}})' : 'Văn bản nguồn (mỗi dòng một bản ghi)', kind: 'varInput', multiline: true, rows: 4, required: true,
        placeholder: '{{chuoi_nguon}} hoặc văn bản cần tách' },
      { key: 'chunkSize', label: 'Số ký tự mỗi lần tách', kind: 'varInput', numeric: true, required: true, show: (c) => c.mode === 'characters',
        hint: 'Tự nhập 1, 2, 3, 4… hoặc {{so_ky_tu}}; số nguyên từ 1 đến 100000. Ví dụ ABCDE, nhập 2 → AB, CD, E.' },
      { key: 'targetVar', label: 'Biến nhận nhóm ký tự hiện tại', kind: 'varTarget', required: true, show: (c) => c.mode === 'characters', placeholder: 'ky_tu' },
      { key: 'countVar', label: 'Biến nhận tổng số nhóm (tùy chọn)', kind: 'varTarget', show: (c) => c.mode === 'characters', placeholder: 'so_nhom' },
      { key: '_characters', kind: 'note', show: (c) => c.mode === 'characters',
        label: 'Mỗi lần đi qua card lấy nhóm tiếp theo vào biến, đi cổng TRUE. Nối bước xử lý quay lại card để lấy tiếp. Hết chuỗi: xóa giá trị biến nhận và đi HẾT DÒNG. Đổi nguồn hoặc số ký tự sẽ bắt đầu lại. Giữ nguyên khoảng trắng/xuống dòng; đếm theo Unicode code point.' },
      { key: '_preview', kind: 'note', show: (c) => c.mode === 'characters' && String(c.source || '').length <= 200 && !HAS_VAR_RE.test(c.source || '') && !HAS_VAR_RE.test(String(c.chunkSize || '')),
        label: (c) => { try { return `Xem trước: ${JSON.stringify(splitCharacters(c.source, c.chunkSize))}`; } catch { return 'Nhập số ký tự hợp lệ để xem trước.'; } } },
      { key: 'delimiter', label: 'Ký tự ngăn cách (một ký tự)', kind: 'varInput', show: (c) => c.mode !== 'characters',
        hint: 'Hai ký tự ngăn cách liền nhau nghĩa là vị trí đó rỗng, các vị trí sau không bị lệch. Giá trị rỗng vẫn được ghi vào biến. Mỗi giá trị được cắt khoảng trắng đầu/cuối.' },
      { key: 'fields', label: 'Cấu trúc dòng (từ trên xuống, theo thứ tự giá trị)', kind: 'splitFields', show: (c) => c.mode !== 'characters',
        hint: `Mỗi lần kịch bản chạy qua card này, lấy dòng kế tiếp (bắt đầu từ dòng 1; trong vòng lặp mỗi vòng tự sang dòng mới). Hết dòng thì đi cổng HẾT DÒNG. Dòng thiếu giá trị thì biến thừa để rỗng.` },
    ],
    validate: (c) => {
      const out = [];
      if (!['lines', 'characters'].includes(c.mode || 'lines')) return ['chế độ tách không hợp lệ.'];
      if (c.mode === 'characters') {
        if (!HAS_VAR_RE.test(String(c.chunkSize ?? ''))) {
          try { splitCharacters('', c.chunkSize); } catch (error) { out.push(error.message); }
        }
        if (!VAR_NAME_RE.test(String(c.targetVar || '').trim())) out.push('thiếu hoặc sai tên biến nhận nhóm ký tự.');
        if (c.countVar && !VAR_NAME_RE.test(String(c.countVar).trim())) out.push('tên biến nhận số nhóm không hợp lệ.');
        if (c.countVar && String(c.countVar).trim() === String(c.targetVar || '').trim()) out.push('biến nhận nhóm ký tự và biến số nhóm phải khác nhau.');
        return out;
      }
      const d = c.delimiter ?? '';
      if (!d) out.push('thiếu ký tự ngăn cách.');
      else if (!HAS_VAR_RE.test(d) && [...d].length !== 1) out.push('ký tự ngăn cách phải đúng một ký tự.');
      const names = (c.fields || []).map((f) => (f.varName || '').trim());
      names.forEach((n, i) => {
        if (!n) out.push(`vị trí ${i + 1} chưa có tên biến.`);
        else if (!VAR_NAME_RE.test(n)) out.push(`tên biến "${n}" không hợp lệ.`);
      });
      const filled = names.filter(Boolean);
      if (new Set(filled).size !== filled.length) out.push('có hai vị trí dùng cùng một tên biến.');
      return out;
    },
    summary: (c) => c.mode === 'characters' ? `Tách ${c.chunkSize || '…'} ký tự/lần → {{${c.targetVar || '…'}}}` : `Tách "${c.delimiter || '…'}" → ${(c.fields || []).map((f) => f.varName || '…').join(', ')}`,
  },

  FILTER_LIST: {
    defaults: {
      source: '',
      mode: 'blacklist',
      excludeExact: '',
      excludeContains: '',
      minLength: '',
      cleanTrim: true,
      removeEmpty: true,
      unique: true,
      outputFormat: 'jsonArray',
      targetVar: '',
      countVar: '',
    },
    fields: [
      { key: 'source', label: 'Dữ liệu nguồn (mảng JSON hoặc chuỗi văn bản)', kind: 'varInput', multiline: true, rows: 2, required: true,
        placeholder: '{{raw_accounts}} hoặc ["item1", "item2"]' },
      { key: 'mode', label: 'Chế độ lọc', kind: 'select', options: [
        { id: 'blacklist', label: 'Lọc bỏ (Loại bỏ các mục khớp điều kiện bên dưới)' },
        { id: 'whitelist', label: 'Chỉ giữ lại (Chỉ giữ các mục khớp điều kiện bên dưới)' },
      ] },
      { key: 'excludeExact', label: 'Khớp chính xác (mỗi từ một dòng)', kind: 'varInput', multiline: true, rows: 3,
        placeholder: 'Trang tính dưới cùng\nChuyển đổi tài khoản\nĐóng\nThêm tài khoản',
        hint: 'Mỗi từ một dòng. Mục nào trùng khớp chính xác từ này sẽ được xử lý.' },
      { key: 'excludeContains', label: 'Chứa ký tự / từ khóa (phân cách bằng dấu phẩy)', kind: 'varInput',
        placeholder: '+, @',
        hint: 'Ví dụ nhập "+" sẽ lọc bỏ các mục như "9+", "99+". Phân cách nhiều từ bằng dấu phẩy.' },
      { key: 'minLength', label: 'Độ dài tối thiểu (ký tự)', kind: 'varInput', numeric: true, placeholder: '3',
        hint: 'Mục ngắn hơn độ dài này sẽ bị loại bỏ (hữu ích để lọc badge rác, icon).' },
      { key: 'cleanTrim', label: 'Cắt khoảng trắng thừa ở 2 đầu từng mục (Trim)', kind: 'checkbox' },
      { key: 'removeEmpty', label: 'Bỏ các mục rỗng', kind: 'checkbox' },
      { key: 'unique', label: 'Loại bỏ phần tử trùng lặp (Unique)', kind: 'checkbox' },
      { key: 'outputFormat', label: 'Định dạng kết quả đầu ra', kind: 'select', options: [
        { id: 'jsonArray', label: 'Mảng JSON (["user1", "user2"])' },
        { id: 'lines', label: 'Từng dòng văn bản (để nối vào card Tách văn bản)' },
      ] },
      { key: 'targetVar', label: 'Gán kết quả sạch vào biến', kind: 'varTarget', required: true },
      { key: 'countVar', label: 'Gán số lượng phần tử vào biến (tùy chọn)', kind: 'varTarget' },
    ],
    validate: (c) => {
      const out = [];
      if (!(c.source || '').trim()) out.push('thiếu dữ liệu nguồn.');
      if (!(c.targetVar || '').trim()) out.push('thiếu biến nhận kết quả.');
      else if (!VAR_NAME_RE.test(c.targetVar.trim())) out.push(`tên biến "${c.targetVar}" không hợp lệ.`);
      if ((c.countVar || '').trim() && !VAR_NAME_RE.test(c.countVar.trim())) out.push(`tên biến "${c.countVar}" không hợp lệ.`);
      return out;
    },
    summary: (c) => `Lọc [${(c.source || '…').slice(0, 20)}] → {{${c.targetVar || '…'}}}${c.countVar ? ` (đếm → {{${c.countVar}}})` : ''}`,
  },

  CALL_SCENARIO: {
    defaults: {
      targetType: 'scenario',
      scenarioId: '',
      subroutine: '',
      inheritVariables: true,
      passParams: '',
    },
    fields: [
      {
        key: 'targetType',
        label: 'Loại kịch bản con',
        kind: 'select',
        options: [
          { id: 'scenario', label: '📁 Kịch bản độc lập (file khác)' },
          { id: 'subroutine', label: '🚩 Nhánh con nội bộ (cùng canvas)' },
        ],
        hint: 'Chọn gọi kịch bản từ file riêng biệt hay gọi nhánh hàm con (SUB_START) nằm ngay trên canvas này.',
      },
      {
        key: 'subroutine',
        label: 'Tên nhánh con nội bộ',
        kind: 'varInput',
        show: (c) => c.targetType === 'subroutine',
        required: true,
        placeholder: 'dong_popup',
        hint: 'Nhập tên hàm con (khớp với tên ở card [Bắt đầu hàm con] trên canvas).',
      },
      {
        key: 'scenarioId',
        label: 'ID hoặc Tên kịch bản con',
        kind: 'varInput',
        show: (c) => (c.targetType || 'scenario') !== 'subroutine',
        required: true,
        placeholder: 'Ví dụ: 2 hoặc {{sub_id}} hoặc kịch bản đăng nhập',
        hint: 'Nhập ID số hoặc Tên kịch bản con cần gọi. Khi chạy, App Android sẽ thực thi kịch bản con từ đầu đến cuối, sau đó quay lại chạy tiếp từ cổng TRUE của card này.',
      },
      {
        key: 'inheritVariables',
        label: 'Dùng chung biến với kịch bản cha (Inherit Scope)',
        kind: 'checkbox',
      },
      {
        key: 'passParams',
        label: 'Tham số truyền vào (JSON hoặc biến, tùy chọn)',
        kind: 'varInput',
        multiline: true,
        rows: 2,
        placeholder: '{"retry": 3, "account": "{{current_user}}"}',
        hint: 'Các khóa này sẽ được gán đè vào biến của kịch bản con khi bắt đầu chạy.',
      },
    ],
    validate: (c) => {
      const out = [];
      if (c.targetType === 'subroutine') {
        if (!String(c.subroutine ?? '').trim()) out.push('thiếu tên nhánh con nội bộ.');
      } else {
        if (!String(c.scenarioId ?? '').trim()) out.push('thiếu ID hoặc tên kịch bản con.');
      }
      return out;
    },
    summary: (c) =>
      c.targetType === 'subroutine'
        ? `Gọi hàm [${c.subroutine || '…'}]${c.passParams ? ' (có tham số)' : ''}`
        : `Gọi kịch bản #${c.scenarioId || '…'}${c.passParams ? ' (có tham số)' : ''}`,
  },

  SUB_START: {
    defaults: { name: '', desc: '' },
    fields: [
      {
        key: 'name',
        label: 'Tên hàm con',
        kind: 'varInput',
        required: true,
        placeholder: 'dong_popup',
        hint: 'Tên định danh duy nhất của nhánh con trên canvas (vd: dong_popup, check_mang). Card [Gọi kịch bản con] sẽ trỏ tới tên này.',
      },
      {
        key: 'desc',
        label: 'Mô tả nhiệm vụ',
        kind: 'varInput',
        placeholder: 'Xử lý đóng thông báo bất ngờ...',
        hint: 'Ghi chú tóm tắt công việc của hàm con này.',
      },
    ],
    validate: (c) => {
      const n = (c.name || '').trim();
      if (!n) return ['phải điền "Tên hàm con".'];
      if (!/^[A-Za-z0-9_]+$/.test(n)) return ['Tên hàm con chỉ được chứa chữ cái, số và dấu gạch dưới (_), không chứa khoảng trắng.'];
      return [];
    },
    summary: (c) => `Hàm con: [${c.name || 'chưa đặt tên'}]${c.desc ? ` - ${c.desc}` : ''}`,
  },

  LOG: {
    defaults: { text: '' },
    fields: [{ key: 'text', label: 'Nội dung log', kind: 'varInput', required: true, placeholder: 'Đã đăng nhập {{user}}',
      hint: 'Ghi vào log của thiết bị Android. App gắn thời gian vào mỗi dòng; xem bằng nút Log trong app.' }],
    summary: (c) => `Log: ${(c.text || '…').replace(/\s+/g, ' ')}`,
  },
  OVERLAY: {
    defaults: { linePackage: '', lineVideoCount: '', lineStatus: '' },
    fields: [
      ...OVERLAY_LINES.map((l) => ({ key: l.key, label: `Dòng ${l.label}`, kind: 'varInput', placeholder: l.placeholder })),
      { key: '_note', kind: 'note', label: () => (OVERLAY_CLEAR_ON_FINISH
        ? 'Khung nổi trên màn hình điện thoại, mỗi lần chạy qua card chỉ cập nhật các dòng có nội dung (ô trống giữ dòng cũ). Tự tắt khi kịch bản kết thúc, kể cả dừng do lỗi.'
        : 'Khung nổi trên màn hình điện thoại, mỗi lần chạy qua card chỉ cập nhật các dòng có nội dung (ô trống giữ dòng cũ). Khi kịch bản dừng, khung giữ lại dòng trạng thái cuối.') },
    ],
    warn: (c) => (OVERLAY_LINES.every((l) => !String(c[l.key] ?? '').trim()) ? ['cả ba dòng đều trống, card không cập nhật gì.'] : []),
    summary: (c) => {
      const parts = OVERLAY_LINES.map((l) => (c[l.key] || '').trim()).filter(Boolean);
      return `Overlay: ${parts.join(' · ') || '(trống)'}`;
    },
  },
  SET_PROXY: {
    defaults: { host: '', port: '', user: '', pass: '', proxyType: DEFAULT_PROXY_TYPE },
    fields: [
      { key: 'proxyType', label: 'Loại proxy', kind: 'select', options: [{ id: 'http', label: 'HTTP' }, { id: 'socks5', label: 'SOCKS5' }] },
      { key: 'host', label: 'IP / tên máy chủ', kind: 'varInput', required: true, placeholder: '1.2.3.4' },
      { key: 'port', label: 'Port', kind: 'varInput', numeric: true, required: true, placeholder: '8080' },
      { key: 'user', label: 'User (tùy chọn)', kind: 'varInput' },
      { key: 'pass', label: 'Pass (tùy chọn)', kind: 'varInput', secret: true,
        hint: 'Proxy không có đăng nhập thì để trống User và Pass, kết nối thẳng.' },
      { key: '_note', kind: 'note', label: 'Sau khi đặt, card thử kết nối qua proxy: được thì đi cổng THÀNH CÔNG, sai thông tin hoặc proxy chết thì đi cổng THẤT BẠI (không nối THẤT BẠI thì kịch bản dừng). Proxy giữ nguyên sau khi kịch bản kết thúc, chỉ gỡ khi chạy tới card Tắt proxy; các kịch bản chạy nối tiếp trên cùng thiết bị dùng chung IP đó.' },
    ],
    validate: (c) => {
      const p = toNum(c.port);
      return p !== null && (!Number.isInteger(p) || p < 1 || p > 65535) ? ['port phải là số nguyên từ 1 đến 65535.'] : [];
    },
    warn: (c) => (!!(c.user || '').trim() !== !!(c.pass || '').trim() ? ['chỉ điền một trong hai ô User / Pass.'] : []),
    summary: (c) => `Proxy · ${c.host || '…'}:${c.port || '…'}${c.proxyType === 'socks5' ? ' · SOCKS5' : ''}`,
  },
  CLEAR_PROXY: { fields: [], summary: () => 'Tắt proxy' },

  PARSE_JSON: {
    defaults: { source: '', extract: [{ path: '', targetVar: '' }], missingPath: 'error', sampleJson: '' },
    fields: [
      { key: 'source', label: 'JSON nguồn', kind: 'varInput', multiline: true, rows: 3, required: true, placeholder: '{{accounts}}',
        hint: 'Thường chọn biến chứa JSON bằng nút {x} (ví dụ JSON con do card Gửi request lưu). Nhập tay vẫn dùng được để thử.' },
      { key: 'extract', label: 'Lấy dữ liệu', kind: 'extractList', minRows: 1, hint: EXTRACT_HINT },
      { key: 'missingPath', label: 'Không tìm thấy đường dẫn', kind: 'select', options: [{ id: 'error', label: 'Báo lỗi → ERROR' }, { id: 'empty', label: 'Gán chuỗi rỗng (tương thích cũ)' }] },
      { key: 'sampleJson', label: 'JSON mẫu (tùy chọn)', kind: 'sampleJson' },
    ],
    validate: (c) => validateExtract(c, true),
    warn: sampleJsonWarn,
    summary: (c) => `JSON ← ${(c.source || '…').replace(/\s+/g, ' ').slice(0, 28)} · ${filledRows(c.extract).length} giá trị`,
  },
  HTTP_REQUEST: {
    defaults: { url: '', method: 'GET', headers: [], body: '', timeoutMs: String(DEFAULT_HTTP_TIMEOUT_MS), extract: [{ path: '', targetVar: '' }], missingPath: 'error', responseVar: '', statusVar: '', sampleJson: '' },
    fields: [
      { key: 'url', label: 'URL', kind: 'varInput', required: true, placeholder: '{{server_ip}}/api/v1/video/uncompleted',
        hint: 'Có thể bắt đầu bằng biến chứa URL đầy đủ. {{server_ip}} đã gồm http:// hoặc https://, không thêm giao thức phía trước.' },
      { key: 'method', label: 'Phương thức', kind: 'select', options: ['GET', 'POST', 'PUT', 'DELETE'].map((m) => ({ id: m, label: m })) },
      { key: 'headers', label: 'Header', kind: 'headers' },
      { key: 'body', label: 'Body (nội dung gửi đi)', kind: 'varInput', multiline: true, rows: 4, show: (c) => c.method === 'POST' || c.method === 'PUT',
        placeholder: '{"user":"{{name}}","coin":{{coin}}}',
        hint: 'Text thuần, nhập tự do (kể cả JSON). Chỉ các {{biến}} hợp lệ được thay, mọi ngoặc nhọn đơn của JSON giữ nguyên.' },
      { key: 'timeoutMs', label: 'Thời gian chờ phản hồi tối đa (ms)', kind: 'varInput', numeric: true, required: true },
      { key: 'extract', label: 'Lấy dữ liệu từ phản hồi', kind: 'extractList', minRows: 0, hint: EXTRACT_HINT },
      { key: 'missingPath', label: 'Không tìm thấy đường dẫn', kind: 'select', options: [{ id: 'error', label: 'Báo lỗi → ERROR' }, { id: 'empty', label: 'Gán chuỗi rỗng (tương thích cũ)' }] },
      { key: 'responseVar', label: 'Lưu toàn bộ phản hồi vào biến (tùy chọn)', kind: 'varTarget' },
      { key: 'statusVar', label: 'Gán mã trạng thái vào biến (tùy chọn)', kind: 'varTarget', hint: 'Ví dụ 200, 404; dùng với IF so sánh để rẽ nhánh. Server trả lỗi (4xx/5xx), hết thời gian chờ hoặc mất mạng: đi cổng THẤT BẠI.' },
      { key: 'sampleJson', label: 'JSON mẫu của phản hồi (tùy chọn)', kind: 'sampleJson' },
    ],
    validate: (c) => {
      const out = validateExtract(c, false);
      (c.headers || []).forEach((h, i) => { if ((h.value || '').trim() && !(h.name || '').trim()) out.push(`header ${i + 1} thiếu tên.`); });
      if (toNum(c.timeoutMs) !== null && toNum(c.timeoutMs) < 1) out.push('thời gian chờ phản hồi phải lớn hơn 0.');
      return out;
    },
    warn: (c) => [
      ...sampleJsonWarn(c),
      ...((c.url || '').trim() && (c.url || '').trim().match(HAS_VAR_RE)?.index !== 0 && !/^https?:\/\//i.test(c.url.trim()) ? ['URL nên bắt đầu bằng http://, https:// hoặc biến chứa URL đầy đủ như {{server_ip}}.'] : []),
    ],
    summary: (c) => `${c.method} · ${urlHost(c.url)} · ${filledRows(c.extract).length} giá trị`,
  },
  SCROLL_UNTIL: {
    defaults: { locator: makeLocator(), direction: 'up', maxScrolls: String(DEFAULT_MAX_SCROLLS) },
    fields: [
      { key: 'locator', label: 'Phần tử cần tìm', kind: 'locator', required: true },
      { key: 'direction', label: 'Hướng cuộn', kind: 'select', options: SCROLL_DIR_OPTIONS },
      { key: 'maxScrolls', label: 'Số lần cuộn tối đa', kind: 'varInput', numeric: true, required: true,
        hint: 'Thấy phần tử thì dừng ngay (đi cổng THẤY). Hết số lần mà vẫn chưa thấy thì đi cổng KHÔNG THẤY. Mỗi lần cuộn dùng cách vuốt ngẫu nhiên của card Vuốt (điểm bắt đầu trong 1/4 màn hình, dài khoảng 2/3 màn hình, có vùng an toàn).' },
    ],
    validate: (c) => (toNum(c.maxScrolls) !== null && (toNum(c.maxScrolls) < 0 || !Number.isInteger(toNum(c.maxScrolls))) ? ['số lần cuộn tối đa phải là số nguyên không âm.'] : []),
    summary: (c) => `Cuộn ${DIR_LABELS[c.direction] || '…'} tới [${locShort(c.locator)}] · tối đa ${c.maxScrolls || '…'}`,
  },

  KILL_APP: {
    defaults: { package: '' },
    fields: [{ key: 'package', label: 'Package', kind: 'varInput', required: true, placeholder: 'com.ss.android.ugc.trill',
      hint: 'Tắt ép buộc một app theo package (dùng khi app treo, đơ).' }],
    summary: (c) => `Đóng ${c.package || '…'}`,
  },
  AI_OCR: {
    defaults: { text: '' },
    fields: [{ key: 'text', label: 'Chữ cần nhận diện', kind: 'varInput', required: true, placeholder: 'Confirm',
      hint: 'Nhận diện chữ bằng AI trên ảnh màn hình (dùng cho Game / Webview không có cây phần tử).' }],
    summary: (c) => `OCR "${c.text || '…'}"`,
  },
  TEMPLATE_MATCH: {
    defaults: { imageName: '', threshold: '95' },
    fields: [
      { key: 'imageName', label: 'Ảnh mẫu (tên file)', kind: 'varInput', required: true, placeholder: 'crop_btn.png', hint: 'Nhập ảnh mẫu trong app, dùng đúng tên PNG app thông báo. Khớp tương quan ảnh cùng tỷ lệ; không cần OpenCV.' },
      { key: 'threshold', label: 'Độ giống tối thiểu (%)', kind: 'varInput', numeric: true, required: true },
    ],
    validate: (c) => (toNum(c.threshold) !== null && (toNum(c.threshold) < 1 || toNum(c.threshold) > 100) ? ['độ giống phải từ 1 đến 100.'] : []),
    summary: (c) => `Khớp ảnh ${c.imageName || '…'} ≥ ${c.threshold || '…'}%`,
  },
  CHECK_PIXEL: {
    defaults: { point: { x: '', y: '' }, hex: '' },
    fields: [
      { key: 'point', label: 'Tọa độ điểm ảnh (x, y)', kind: 'point', required: true },
      { key: 'hex', label: 'Mã màu HEX', kind: 'varInput', required: true, placeholder: '#FF0000' },
    ],
    validate: (c) => (c.hex && !HAS_VAR_RE.test(c.hex) && !/^#?[0-9a-fA-F]{6}$/.test(c.hex.trim()) ? ['mã màu HEX phải dạng #RRGGBB.'] : []),
    summary: (c) => `Màu (${c.point.x || '…'},${c.point.y || '…'}) = ${c.hex || '…'}`,
  },
};

const getSchema = (type) => CARD_FORM_SCHEMA[type];
const buildDefaultConfig = (type) => {
  const sc = getSchema(type);
  if (!sc) return undefined;
  const base = JSON.parse(JSON.stringify(sc.defaults || {})); // sao chép sâu: các node không dùng chung object
  return { ...base, waitBefore: makeWait(DEFAULT_WAIT_BEFORE_MS), waitAfter: makeWait(DEFAULT_WAIT_AFTER_MS) };
};
const summarizeNode = (node) => {
  const sc = getSchema(node.type);
  return sc && node.config ? sc.summary(node.config) : node.extra;
};
// Tên biến mà card này GÁN (kind: varTarget)
const getNodeTargetVars = (node) => {
  const sc = getSchema(node.type);
  if (!sc || !node.config) return [];
  const out = [];
  sc.fields.forEach((f) => {
    if (f.show && !f.show(node.config)) return;
    if (f.kind === 'varTarget') out.push(node.config[f.key]);
    if (f.kind === 'splitFields') (node.config[f.key] || []).forEach((x) => out.push(x.varName));
    if (f.kind === 'extractList') (node.config[f.key] || []).forEach((x) => out.push(x.targetVar));
  });
  return out.map((v) => (v || '').trim()).filter(Boolean);
};
// Tên biến mà card này ĐỌC ({tên} nằm trong mọi giá trị chữ của config)
const collectRefs = (val, out = new Set()) => {
  if (typeof val === 'string') for (const m of val.matchAll(VAR_REF_RE)) out.add(m[1]);
  else if (Array.isArray(val)) val.forEach((v) => collectRefs(v, out));
  else if (val && typeof val === 'object') Object.values(val).forEach((v) => collectRefs(v, out));
  return out;
};

// ----------------------------------------------------
// 🔁 TƯƠNG THÍCH NGƯỢC: đưa node lưu theo định dạng cũ (extra là chuỗi) sang type + config mới.
// Trả về node cũ nguyên vẹn nếu không chuyển được. Chỉ đổi title nếu còn là tên mặc định cũ.
// ----------------------------------------------------
const LEGACY_DEFAULT_TITLES = new Set([
  '🚀 Launch App', '🧹 Clear Data / Cache', '📱 Press System Keys',
  '⌨️ Emulate Human Typing', '🧹 Clear Text Box', '⚡ Execute ADB Shell',
  '🔀 IF/ELSE Element State', '🔀 IF/ELSE Variable Compare', '⏳ Wait / Smart Sleep', '🔄 Loop / Retry Counter',
  '📡 HTTP API Request',
  '👆 Smart Tap / Click', '⏱️ Press & Hold', '📜 Human-like Swipe', '🖐️ Drag & Drop', '🌐 Change Proxy / IP',
  '🛑 Force Stop App', '🤖 OCR Text Recognition', '🖼️ Template Matching', '🎨 Check Pixel Color',
]);
const LEGACY_KEY_TYPES = { BACK: 'KEY_BACK', HOME: 'KEY_HOME', APP_SWITCH: 'KEY_APP_SWITCH' };
const legacyField = (extra, name) => (new RegExp(`${name}:\\s*(\\S+)`, 'i').exec(extra || '') || [])[1] || '';
// Mỗi hàm trả { type, patch } hoặc null (không chuyển được)
const LEGACY_MIGRATIONS = {
  LAUNCH_APP: (n) => ({ type: 'LAUNCH_APP', patch: { package: legacyField(n.extra, 'pkg') } }),
  CLEAR_DATA: () => ({ type: 'CLEAR_APP_DATA' }), // card cũ gộp data/cache; mô tả cũ là "xóa sạch dữ liệu"
  PRESS_KEY: (n) => {
    const t = LEGACY_KEY_TYPES[legacyField(n.extra, 'Key').toUpperCase()];
    return t ? { type: t } : null;
  },
  TYPE_TEXT: (n) => ({ type: 'TYPE_TEXT', patch: { doType: true, doClear: false, text: ((/Text:\s*"?([^"]*)"?/i.exec(n.extra || '') || [])[1] || '').trim() } }),
  CLEAR_TEXT: () => ({ type: 'TYPE_TEXT', patch: { doClear: true, doType: false } }),
  // Loop / Retry Counter cũ -> For. Dây cũ TRUE -> LẶP, FALSE -> XONG (xem migrateScenario). Giả định: đổi ở đây nếu sai ý.
  LOOP_COUNTER: (n) => ({ type: 'LOOP_FOR', patch: { count: (/(\d+)/.exec(n.extra || '') || [])[1] || '3', startAt: LEGACY_LOOP_START } }),
  HTTP_REQUEST: (n) => {
    const m = /^\s*(GET|POST|PUT|DELETE)\s*(?:->|→)?\s*(.*)$/i.exec(n.extra || '');
    return { type: 'HTTP_REQUEST', patch: m ? { method: m[1].toUpperCase(), url: m[2].trim() } : {} };
  },
  KILL_APP: (n) => ({ type: 'KILL_APP', patch: { package: legacyField(n.extra, 'pkg') } }),
  AI_OCR: (n) => ({ type: 'AI_OCR', patch: { text: ((/target_text:\s*"?([^"]*)"?/i.exec(n.extra || '') || [])[1] || '').trim() } }),
  TEMPLATE_MATCH: (n) => {
    const m = /image:\s*(\S+)\s*\((\d+)\s*%\)/i.exec(n.extra || '');
    return { type: 'TEMPLATE_MATCH', patch: m ? { imageName: m[1], threshold: m[2] } : {} };
  },
  CHECK_PIXEL: (n) => {
    const m = /X:\s*(\d+).*?Y:\s*(\d+).*?HEX:\s*(#?[0-9a-fA-F]+)/i.exec(n.extra || '');
    return { type: 'CHECK_PIXEL', patch: m ? { point: { x: m[1], y: m[2] }, hex: m[3] } : {} };
  },
  // Card Bấm / Vuốt / Đặt proxy thay các card cũ. Thông tin không có trong extra cũ (phần tử, host, port...) để trống, bắt buộc điền khi lưu.
  SMART_TAP: () => ({ type: 'TAP', patch: { target: 'element', tapKind: 'single' } }),
  PRESS_HOLD: (n) => ({ type: 'TAP', patch: { target: 'element', tapKind: 'hold', holdMs: (/Hold:\s*(\d+)\s*ms/i.exec(n.extra || '') || [])[1] || String(DEFAULT_HOLD_MS) } }),
  HUMAN_SWIPE: (n) => ({ type: 'SWIPE', patch: { mode: 'random', direction: ((/Direction:\s*(UP|DOWN|LEFT|RIGHT)/i.exec(n.extra || '') || [])[1] || 'up').toLowerCase() } }),
  DRAG_DROP: (n) => {
    const m = /A\(\s*(\d+)\s*,\s*(\d+)\s*\)\D*B\(\s*(\d+)\s*,\s*(\d+)\s*\)/i.exec(n.extra || '');
    return { type: 'SWIPE', patch: m ? { mode: 'custom', from: { x: m[1], y: m[2] }, to: { x: m[3], y: m[4] } } : { mode: 'custom' } };
  },
  CHANGE_PROXY: (n) => ({ type: 'SET_PROXY', patch: /socks5/i.test(n.extra || '') ? { proxyType: 'socks5' } : {} }),
  IF_ELEMENT: () => ({ type: 'ELEMENT_EXISTS' }), // locator cũ không có trong extra: để trống, buộc người dùng điền khi lưu
  SMART_SLEEP: (n) => {
    const m = /Timeout:\s*(\d+(?:\.\d+)?)\s*(ms|s)?/i.exec(n.extra || '');
    return { type: 'ELEMENT_EXISTS', patch: m ? { timeoutMs: String(Math.round(Number(m[1]) * ((m[2] || 's').toLowerCase() === 'ms' ? 1 : 1000))) } : {} };
  },
  IF_VARIABLE: (n) => {
    const m = /If\s+(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+)$/i.exec(n.extra || '');
    const asVar = (t) => t.trim().replace(/^\{([A-Za-z0-9_]+)\}$/, '{{$1}}'); // card cũ: {x} nguyên vẹn luôn là biến
    return { type: 'IF_COMPARE', patch: m ? { conditions: [{ left: asVar(m[1]), op: m[2], right: asVar(m[3]) }] } : {} };
  },
  ADB_SHELL: (n) => ({ type: 'ADB_COMMAND', patch: { command: ((/cmd:\s*(.*)/i.exec(n.extra || '') || [])[1] || '').trim() } }),
};
const migrateNode = (node) => {
  if (!node || node.config) return node;
  const m = LEGACY_MIGRATIONS[node.type]?.(node);
  if (!m) return node;
  const lib = ACTION_LIBRARY.find((a) => a.type === m.type);
  const renamed = LEGACY_DEFAULT_TITLES.has(node.title) && lib;
  return {
    ...node,
    type: m.type,
    title: renamed ? lib.title : node.title,
    desc: renamed ? lib.desc : node.desc,
    extra: '',
    config: { ...buildDefaultConfig(m.type), ...(m.patch || {}) },
  };
};


// Card cũ đã bị thay: node vẫn mở được (form 3 ô) nhưng có nhãn cảnh báo và gợi ý card thay thế.
const LEGACY_REPLACEMENT_HINT = {
  FIND_RESOURCE_ID: 'Bấm / Lấy text phần tử (chọn Resource ID)',
  FIND_TEXT: 'Bấm / Lấy text phần tử (chọn Text)',
  FIND_ACCESS_ID: 'Bấm / Lấy text phần tử (dùng XPath với thuộc tính content-desc)',
  FIND_XPATH: 'Bấm / Lấy text phần tử (chọn XPath)',
  COORD_CLICK: 'Bấm (theo tọa độ)',
  PRESS_KEY: 'Quay lại / Home / Đa nhiệm',
};
// Card đã bỏ hẳn khỏi thư viện (không có card thay thế)
const REMOVED_CARD_TYPES = new Set([
  'CALL_FUNC', 'RANDOM_DELAY', 'AUTO_PERMISSION', 'TOGGLE_AIRPLANE',
  'SOLVE_CAPTCHA', 'READ_2FA_SMS', 'POPUP_CLEANER', 'ERROR_SNAPSHOT', 'TELEGRAM_ALERT',
]);
const isLegacyNode = (node) => node.type !== 'START' && !ACTION_LIBRARY.some((a) => a.type === node.type);
const legacyHint = (node) => LEGACY_REPLACEMENT_HINT[node.type] || 'card tương ứng trong thư viện mới';
const legacyAdvice = (node) => (REMOVED_CARD_TYPES.has(node.type)
  ? 'Chức năng này đã bỏ khỏi thư viện, nên xóa card.'
  : `Nên thay bằng: ${legacyHint(node)}.`);

// Chuyển cả node lẫn dây: dây FALSE (nghĩa "lỗi") của card không còn cổng FALSE thì sang ERROR.
// ---- Phiên bản cú pháp biến: node đã ở bản 2 thì không chuyển lại (chuyển đúng một lần) ----
const VAR_SYNTAX_VERSION = 2;
const mapStrings = (val, fn) => {
  if (typeof val === 'string') return fn(val);
  if (Array.isArray(val)) return val.map((v) => mapStrings(v, fn));
  if (val && typeof val === 'object') return Object.fromEntries(Object.entries(val).map(([k, v]) => [k, mapStrings(v, fn)]));
  return val;
};
// {tên} -> {{tên}} chỉ khi tên đúng là biến đang có. {"a":1}, {x} lạ, {{tên}} sẵn có đều giữ nguyên.
const upgradeVarText = (str, known) =>
  str.replace(/\{([A-Za-z0-9_]+)\}/g, (m, name, offset, whole) => {
    if (whole[offset - 1] === '{' || whole[offset + m.length] === '}') return m;
    return known.has(name) ? `{{${name}}}` : m;
  });
const upgradeNodeVarSyntax = (node, known) => {
  if (node.varSyntax === VAR_SYNTAX_VERSION) return node;
  return {
    ...node,
    extra: typeof node.extra === 'string' ? upgradeVarText(node.extra, known) : node.extra,
    ...(node.config ? { config: mapStrings(node.config, (t) => upgradeVarText(t, known)) } : {}),
    varSyntax: VAR_SYNTAX_VERSION,
  };
};

const migrateScenario = (rawNodes, rawEdges, knownVarNames = []) => {
  const notes = [];
  const migratedFrom = {};
  let nodes = rawNodes.map((n) => {
    let m = migrateNode(n);
    if (m !== n) {
      migratedFrom[n.id] = n.type;
      notes.push(`Đã chuyển card "${n.title}" (${n.type} → ${m.type}).`);
    }
    // For cũ chưa có "Bắt đầu từ": giữ hành vi cũ (bắt đầu từ 1) để kịch bản đang có không đổi
    if (m.type === 'LOOP_FOR' && m.config && m.config.startAt === undefined) m = { ...m, config: { ...m.config, startAt: LEGACY_LOOP_START } };
    if (['PARSE_JSON', 'HTTP_REQUEST'].includes(m.type) && m.config && m.config.missingPath === undefined) m = { ...m, config: { ...m.config, missingPath: 'empty' } };
    return m;
  });
  const known = new Set(knownVarNames);
  nodes.forEach((n) => getNodeTargetVars(n).forEach((v) => known.add(v)));
  nodes = nodes.map((n) => {
    const u = upgradeNodeVarSyntax(n, known);
    if (u !== n && JSON.stringify([u.extra, u.config]) !== JSON.stringify([n.extra, n.config])) {
      notes.push(`Đã đổi cú pháp biến {tên} → {{tên}} ở card "${n.title}".`);
    }
    return u;
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const kept = new Map(); // mỗi cổng ra chỉ giữ một dây (giống thao tác nối dây)
  rawEdges.forEach((e) => {
    const was = e.fromPort || 'TRUE';
    let port = was;
    const src = byId.get(e.from);
    if (src) {
      if (migratedFrom[e.from] === 'LOOP_COUNTER') port = { TRUE: 'LAP', FALSE: 'XONG' }[was] || was;
      else if (migratedFrom[e.from] === 'CHANGE_PROXY') port = { TRUE: 'THANH_CONG', FALSE: 'THAT_BAI' }[was] || was;
      else if (was === 'FALSE' && !getOutPorts(src.type).includes('FALSE')) port = 'ERROR';
    }
    if (port !== was) notes.push(`Đã chuyển dây ${e.id}: cổng ${was} → ${port}.`);
    kept.set(`${e.from}|${port}`, { ...e, fromPort: port });
  });
  return { nodes, edges: [...kept.values()], notes };
};

// Kiểm tra khi lưu (mục 6.7). Chưa gồm cảnh báo ADB (thêm ở GĐ 3) và kiểm tra riêng từng card (GĐ 4).
// ----------------------------------------------------
// 🔁 THÂN VÒNG LẶP (không có card "Thoát vòng lặp" / "Bỏ qua vòng này": người dùng tự nối dây)
//  - Thân của For/While = các card chạy được từ cổng LẶP VÀ quay lại được card đó (đi ngược không qua dây phát ra từ cổng LẶP của vòng khác).
//  - Dây từ trong thân ra ngoài thân (không phải về chính card vòng lặp) = THOÁT vòng lặp, hợp lệ.
//  - Dây từ card rẽ nhánh (trong thân) về thẳng card For/While = sang vòng kế (bỏ qua vòng này). Dây về card vòng lặp từ trong thân gọi là "dây quay lại".
//  - Dây từ ngoài thân trỏ vào giữa thân (không qua card For/While) = cảnh báo.
//  - Chạy vào card For/While bằng dây KHÔNG phải dây quay lại thì bộ đếm vòng bắt đầu lại từ đầu (backend dùng `backEdges` để phân biệt).
// ----------------------------------------------------
const LOOP_TYPES = new Set(['LOOP_FOR', 'LOOP_WHILE']);
const analyzeLoops = (nodes, edges) => {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const valid = edges.filter((e) => byId.has(e.from) && byId.has(e.to));
  const outOf = new Map();
  const into = new Map();
  valid.forEach((e) => {
    if (!outOf.has(e.from)) outOf.set(e.from, []);
    if (!into.has(e.to)) into.set(e.to, []);
    outOf.get(e.from).push(e);
    into.get(e.to).push(e);
  });
  const bodies = new Map();
  const backEdges = new Set();
  const exitEdges = new Set();
  const intrusions = [];
  const openLoops = [];
  nodes.filter((n) => LOOP_TYPES.has(n.type)).forEach((L) => {
    const lapEdges = (outOf.get(L.id) || []).filter((e) => (e.fromPort || 'TRUE') === 'LAP');
    // đi tới: từ cổng LẶP, không đi qua chính card vòng lặp
    const fwd = new Set();
    const q = lapEdges.map((e) => e.to);
    while (q.length) {
      const id = q.shift();
      if (id === L.id || fwd.has(id)) continue;
      fwd.add(id);
      (outOf.get(id) || []).forEach((e) => q.push(e.to));
    }
    // đi ngược: từ card vòng lặp, bỏ qua dây phát ra từ cổng LẶP của vòng khác (đó là đường đi vào thân vòng ngoài)
    const back = new Set();
    const bq = (into.get(L.id) || []).filter((e) => (e.fromPort || 'TRUE') !== 'LAP').map((e) => e.from);
    while (bq.length) {
      const id = bq.shift();
      if (id === L.id || back.has(id)) continue;
      back.add(id);
      (into.get(id) || []).filter((e) => (e.fromPort || 'TRUE') !== 'LAP').forEach((e) => bq.push(e.from));
    }
    const body = new Set([...fwd].filter((id) => back.has(id)));
    bodies.set(L.id, body);
    (into.get(L.id) || []).filter((e) => body.has(e.from)).forEach((e) => backEdges.add(e.id));
    valid.filter((e) => body.has(e.from) && e.to !== L.id && !body.has(e.to)).forEach((e) => exitEdges.add(e.id));
    valid.filter((e) => body.has(e.to) && !body.has(e.from) && e.from !== L.id).forEach((e) => intrusions.push({ edge: e, loopId: L.id }));
    if (lapEdges.length && ![...backEdges].some((id) => (into.get(L.id) || []).some((e) => e.id === id))) openLoops.push(L.id);
  });
  return { bodies, backEdges, exitEdges, intrusions, openLoops };
};

const NUMERIC_KINDS = new Set(['point', 'area', 'range']);
const HAS_VAR_RE = /\{\{(?=[A-Za-z0-9_]*[A-Za-z_])[A-Za-z0-9_]+\}\}/;
const isNumLike = (str) => toNum(str) !== null || HAS_VAR_RE.test(str ?? '');
const fieldParts = (kind, v) => {
  if (kind === 'point') return [v?.x, v?.y];
  if (kind === 'area') return [v?.x1, v?.y1, v?.x2, v?.y2];
  if (kind === 'range') return [v?.min, v?.max];
  return [v];
};
const isEmptyValue = (kind, v) => {
  if (kind === 'locator') return !v?.value?.trim();
  if (kind === 'multicheck') return !(v || []).length;
  if (kind === 'checkbox') return false;
  if (NUMERIC_KINDS.has(kind)) return fieldParts(kind, v).some((p) => !String(p ?? '').trim());
  return typeof v === 'string' ? !v.trim() : v == null;
};

const validateScenario = (nodes, edges, savedVarNames) => {
  const errors = [];
  const warnings = [];
  const systemVarNames = SYSTEM_BUILTIN_VARIABLES.map((v) => v.name);
  const assigned = new Set([...savedVarNames, ...systemVarNames]);
  nodes.forEach((n) => getNodeTargetVars(n).forEach((v) => assigned.add(v)));

  // Thu thập danh sách hàm con nội bộ (SUB_START)
  const subStartNodes = nodes.filter((n) => n.type === 'SUB_START');
  const subNames = new Set();
  subStartNodes.forEach((sn) => {
    const sName = (sn.config?.name || '').trim();
    if (sName) {
      if (subNames.has(sName)) {
        errors.push(`[${sn.title}] Tên hàm con "${sName}" bị trùng lặp trên canvas.`);
      } else {
        subNames.add(sName);
      }
    }
  });

  nodes.forEach((n) => {
    const sc = getSchema(n.type);
    const tag = `[${n.title}]`;
    if (sc && n.config) {
      const cfg = n.config;
      sc.fields.forEach((f) => {
        if (f.kind === 'heading' || f.kind === 'note' || (f.show && !f.show(cfg))) return;
        const label = resolveProp(f.label, cfg);
        const v = cfg[f.key];
        const empty = isEmptyValue(f.kind, v);
        if (resolveProp(f.required, cfg) && empty) errors.push(`${tag} thiếu "${label}".`);
        if (!empty && (NUMERIC_KINDS.has(f.kind) || f.numeric) && !fieldParts(f.kind, v).every(isNumLike)) {
          errors.push(`${tag} "${label}" phải là số (hoặc biến).`);
        }
        if (f.kind === 'varTarget' && v && !VAR_NAME_RE.test(v.trim())) errors.push(`${tag} tên biến "${v}" không hợp lệ.`);
      });
      [['waitBefore', 'Chờ trước khi làm'], ['waitAfter', 'Chờ sau khi làm']].forEach(([key, label]) => {
        const w = cfg[key];
        if (w && ![w.min, w.max].every((x) => isNumLike(x))) errors.push(`${tag} "${label}" phải là số (hoặc biến).`);
      });
      (sc.validate?.(cfg) || []).forEach((m) => errors.push(`${tag} ${m}`));
      (sc.warn?.(cfg) || []).forEach((m) => warnings.push(`${tag} ${m}`));
      collectRefs({ ...cfg, sampleJson: undefined }).forEach((name) => {
        if (!assigned.has(name)) warnings.push(`${tag} dùng biến {{${name}}} nhưng chưa có nơi gán.`);
      });

      // Kiểm tra gọi hàm con nội bộ
      if (n.type === 'CALL_SCENARIO' && cfg.targetType === 'subroutine') {
        const sub = (cfg.subroutine || '').trim();
        if (sub && !subNames.has(sub)) {
          warnings.push(`${tag} gọi hàm con "${sub}" nhưng không tìm thấy card [Bắt đầu hàm con] nào có tên này trên canvas.`);
        }
      }
    }
    if (isLegacyNode(n)) warnings.push(`${tag} là card cũ. ${legacyAdvice(n)}`);
    [...new Set(getNodeTargetVars(n))].filter((v) => /^\d/.test(v)).forEach((v) =>
      warnings.push(`${tag} tên biến "${v}" bắt đầu bằng số, dễ gây lỗi; nên đổi (ví dụ two_${v.replace(/^\d+/, '') || 'x'}).`));
    if (n.type !== 'START' && n.type !== 'SUB_START' && !edges.some((e) => e.to === n.id)) {
      warnings.push(`${tag} chưa có dây nối vào, sẽ không bao giờ được chạy.`);
    }
    getOutPorts(n.type).forEach((p) => {
      if (getPortDef(p).optional) return; // ERROR / THẤT BẠI để trống = dừng kịch bản (hợp lệ)
      if (!edges.some((e) => e.from === n.id && (e.fromPort || 'TRUE') === p)) {
        warnings.push(`${tag} cổng ${getPortDef(p).label || 'tiếp theo'} chưa nối.`);
      }
    });
  });
  const ids = new Map(nodes.map((n) => [n.id, n]));
  edges.forEach((e) => {
    const src = ids.get(e.from);
    if (!src || !ids.has(e.to)) warnings.push(`Dây ${e.id} nối tới card không tồn tại.`);
    else if (!getOutPorts(src.type).includes(e.fromPort || 'TRUE')) warnings.push(`[${src.title}] có dây từ cổng ${e.fromPort} không còn tồn tại trên card này.`);
  });
  // Vòng lặp: thoát bằng dây đi ra ngoài thân là hợp lệ; chỉ cảnh báo dây từ ngoài trỏ vào giữa thân, hoặc thân không quay lại card
  const loopInfo = analyzeLoops(nodes, edges);
  loopInfo.intrusions.forEach(({ edge, loopId }) => {
    warnings.push(`[${ids.get(edge.from).title}] nối vào giữa thân vòng lặp "${ids.get(loopId).title}" mà không đi qua card này; hãy nối vào chính card vòng lặp.`);
  });
  loopInfo.openLoops.forEach((id) => warnings.push(`[${ids.get(id).title}] cổng LẶP không có đường quay lại card này, vòng lặp chỉ chạy một vòng.`));
  return { errors, warnings };
};

// ----------------------------------------------------
// 📐 HẰNG SỐ & TOẠ ĐỘ CANVAS (một nguồn duy nhất cho dây SVG + nút cổng)
// ----------------------------------------------------
const CARD_WIDTH = 240;
const CARD_HEIGHT = 110;
const PORT_SIZE = 28; // w-7 h-7

// ---- Bảng cấu hình cổng: thêm cổng mới (vd. BO_QUA) chỉ cần thêm 1 dòng vào PORT_DEFS ----
// side: 'left' | 'bottom' | 'right'. fx = vị trí ngang (0–1) cho cổng ở đáy, y = vị trí dọc cho cổng ở cạnh trái/phải.
const PORT_DEFS = {
  IN:       { label: 'IN',       side: 'left',   y: 38,  bg: 'bg-cyan-500',   stroke: '#06B6D4', title: 'Cổng VÀO (IN)' },
  TRUE:     { label: 'TRUE',     side: 'bottom', fx: 0.5, bg: 'bg-emerald-500 hover:bg-emerald-400', stroke: '#10B981', title: 'Cổng TIẾP THEO / TRUE (Xanh lục)' },
  LAP:      { label: 'LẶP',      side: 'bottom', fx: 0.5, bg: 'bg-emerald-500 hover:bg-emerald-400', stroke: '#10B981', title: 'Cổng LẶP: nối các card cần lặp, card cuối nối quay lại' },
  FALSE:    { label: 'FALSE',    side: 'right',  y: 38,  bg: 'bg-red-500 hover:bg-red-400',         stroke: '#EF4444', title: 'Cổng FALSE (Đỏ)' },
  XONG:     { label: 'XONG',     side: 'right',  y: 38,  bg: 'bg-amber-500 hover:bg-amber-400',     stroke: '#F59E0B', title: 'Cổng XONG: đi tiếp khi lặp xong' },
  HET_DONG: { label: 'HẾT DÒNG', side: 'right',  y: 38,  bg: 'bg-amber-500 hover:bg-amber-400',     stroke: '#F59E0B', title: 'Cổng HẾT DÒNG: không còn dòng hoặc nhóm ký tự để tách' },
  THANH_CONG: { label: 'THÀNH CÔNG', side: 'bottom', fx: 0.5, bg: 'bg-emerald-500 hover:bg-emerald-400', stroke: '#10B981', title: 'Cổng THÀNH CÔNG (Xanh lục)' },
  THAT_BAI:   { label: 'THẤT BẠI',   side: 'right',  y: 38,  bg: 'bg-red-500 hover:bg-red-400',         stroke: '#EF4444', optional: true, title: 'Cổng THẤT BẠI (Đỏ). Không nối thì kịch bản dừng' },
  LOI_JSON:   { label: 'LỖI JSON',   side: 'right',  y: 38,  bg: 'bg-red-500 hover:bg-red-400',         stroke: '#EF4444', optional: true, title: 'Cổng LỖI JSON: JSON sai định dạng. Không nối thì kịch bản dừng' },
  THAY:       { label: 'THẤY',       side: 'bottom', fx: 0.5, bg: 'bg-emerald-500 hover:bg-emerald-400', stroke: '#10B981', title: 'Cổng THẤY: tìm thấy phần tử' },
  KHONG_THAY: { label: 'KHÔNG THẤY', side: 'right',  y: 38,  bg: 'bg-red-500 hover:bg-red-400',         stroke: '#EF4444', title: 'Cổng KHÔNG THẤY: hết số lần cuộn vẫn chưa thấy' },
  ERROR:    { optional: true, label: 'ERROR',    side: 'bottom', fx: 0.85, bg: 'bg-orange-600 hover:bg-orange-500', stroke: '#EA580C', title: 'Cổng ERROR: chỉ chạy khi card lỗi. Không nối dây thì kịch bản dừng' },
};
// Cổng ra theo type. Mặc định: 1 cổng thường (TRUE) + ERROR. START chỉ có cổng thường.
const DEFAULT_OUT_PORTS = ['TRUE', 'ERROR'];
const OUT_PORTS_BY_TYPE = {
  START: ['TRUE'],
  SUB_START: ['TRUE'],
  END: [],
  RETURN: [],
  BREAK_LOOP: ['ERROR'],
  ELEMENT_EXISTS: ['TRUE', 'FALSE', 'ERROR'],
  IF_COMPARE: ['TRUE', 'FALSE', 'ERROR'],
  IF_ELEMENT: ['TRUE', 'FALSE', 'ERROR'],   // card cũ, giữ nhánh điều kiện
  IF_VARIABLE: ['TRUE', 'FALSE', 'ERROR'],  // card cũ, giữ nhánh điều kiện
  LOOP_FOR: ['LAP', 'XONG', 'ERROR'],
  LOOP_WHILE: ['LAP', 'XONG', 'ERROR'],
  SPLIT_TEXT: ['TRUE', 'HET_DONG', 'ERROR'],
  FILTER_LIST: ['TRUE', 'ERROR'],
  CALL_SCENARIO: ['TRUE', 'ERROR'],
  SET_PROXY: ['THANH_CONG', 'THAT_BAI', 'ERROR'],
  HTTP_REQUEST: ['THANH_CONG', 'THAT_BAI', 'ERROR'],
  PARSE_JSON: ['TRUE', 'LOI_JSON', 'ERROR'],
  SCROLL_UNTIL: ['THAY', 'KHONG_THAY', 'ERROR'],
};
const getOutPorts = (type) => OUT_PORTS_BY_TYPE[type] || DEFAULT_OUT_PORTS;
const getPortDef = (portType) => PORT_DEFS[portType] || PORT_DEFS.TRUE;
const EMPTY_CARD_ISSUES = [];

// Drafts can be saved; these issues block execution and identify affected cards.
const executionIssues = (nodes, edges) => {
  const issues = []; const byId = new Map(nodes.map((n) => [n.id, n]));
  const outgoing = (id) => edges.filter((e) => e.from === id && byId.has(e.to));
  const seen = new Set(); const queue = nodes.filter((n) => n.type === 'START').map((n) => n.id);
  while (queue.length) {
    const id = queue.pop(); if (seen.has(id) || !byId.has(id)) continue; seen.add(id);
    outgoing(id).forEach((e) => queue.push(e.to));
    const node = byId.get(id);
    if (node.type === 'CALL_SCENARIO' && node.config?.targetType === 'subroutine') {
      const sub = nodes.find((n) => n.type === 'SUB_START' && n.config?.name === node.config.subroutine);
      if (sub) queue.push(sub.id); else issues.push({ nodeId: id, message: 'Không tìm thấy hàm con được gọi.' });
    }
  }
  const requirePort = (node, port) => {
    if (!outgoing(node.id).some((e) => (e.fromPort || 'TRUE') === port)) issues.push({ nodeId: node.id, message: `Thiếu dây ${port}${LOOP_TYPES.has(node.type) ? ' của vòng lặp' : ' trong thân vòng lặp'}.` });
  };
  nodes.filter((n) => seen.has(n.id) && ['START', 'LOOP_FOR', 'LOOP_WHILE'].includes(n.type)).forEach((node) => {
    if (node.type === 'START') { requirePort(node, 'TRUE'); return; }
    requirePort(node, 'LAP'); requirePort(node, 'XONG');
    const exits = new Set(outgoing(node.id).filter((e) => (e.fromPort || 'TRUE') !== 'LAP').map((e) => e.to));
    const visited = new Set(); const pending = outgoing(node.id).filter((e) => e.fromPort === 'LAP').map((e) => e.to);
    let finishes = false;
    while (pending.length) {
      const id = pending.pop();
      if (id === node.id) { finishes = true; continue; }
      if (exits.has(id)) { finishes = true; continue; }
      if (visited.has(id) || !byId.has(id)) continue; visited.add(id);
      const current = byId.get(id);
      if (['BREAK_LOOP', 'END', 'RETURN'].includes(current.type)) { finishes = true; continue; }
      getOutPorts(current.type).filter((p) => !getPortDef(p).optional).forEach((p) => requirePort(current, p));
      outgoing(id).filter((e) => !getPortDef(e.fromPort || 'TRUE').optional).forEach((e) => pending.push(e.to));
    }
    if (visited.size && !finishes) issues.push({ nodeId: node.id, message: 'Thân vòng không có đường quay lại FOR/WHILE hoặc thoát hợp lệ.' });
  });
  return issues.filter((issue, index) => issues.findIndex((other) => other.nodeId === issue.nodeId && other.message === issue.message) === index);
};

const getPortOffset = (portType) => {
  const d = getPortDef(portType);
  if (d.side === 'left') return { x: 0, y: d.y };
  if (d.side === 'right') return { x: CARD_WIDTH, y: d.y };
  return { x: CARD_WIDTH * d.fx, y: CARD_HEIGHT };
};
const getPortCoordinates = (node, portType) => {
  const o = getPortOffset(portType);
  return { x: node.x + o.x, y: node.y + o.y };
};
const getPortStyle = (portType) => {
  const o = getPortOffset(portType);
  return { left: o.x - PORT_SIZE / 2, top: o.y - PORT_SIZE / 2 };
};
const getPortLabelStyle = (portType) => {
  const o = getPortOffset(portType);
  return getPortDef(portType).side === 'right'
    ? { left: o.x + PORT_SIZE / 2 + 2, top: o.y - 6 }
    : { left: o.x - 34, top: o.y + PORT_SIZE / 2 + 1, width: 68, textAlign: 'center' };
};
const edgeControls = (s, e, fromBottom) => {
  const dx = Math.max(40, Math.abs(e.x - s.x) * 0.5);
  const dy = Math.max(40, Math.abs(e.y - s.y) * 0.5);
  return fromBottom
    ? [{ x: s.x, y: s.y + dy }, { x: e.x - dx, y: e.y }]
    : [{ x: s.x + dx, y: s.y }, { x: e.x - dx, y: e.y }];
};
const edgePath = (s, e, fromBottom) => {
  const [c1, c2] = edgeControls(s, e, fromBottom);
  return `M ${s.x} ${s.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${e.x} ${e.y}`;
};
// Điểm giữa (t = 0.5) của đường cong Bézier bậc 3
const edgeMidpoint = (s, e, fromBottom) => {
  const [c1, c2] = edgeControls(s, e, fromBottom);
  return { x: (s.x + 3 * c1.x + 3 * c2.x + e.x) / 8, y: (s.y + 3 * c1.y + 3 * c2.y + e.y) / 8 };
};

// ----------------------------------------------------
// 🌐 API HELPER: tự kiểm tra res.ok, lỗi được ném ra thay vì nuốt im lặng
// ----------------------------------------------------
const api = requestApi;
const jsonBody = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const readNameMap = () => {
  try {
    return JSON.parse(localStorage.getItem('custom_device_names')) || {};
  } catch {
    return {};
  }
};

// ----------------------------------------------------
// 🃏 CARD NODE (memo: kéo 1 card không làm render lại các card còn lại)
// ----------------------------------------------------
const FlowNode = memo(function FlowNode({
  issues = [], simulation = false, running = false, canDelete, onPointerDown, onPortPointerDown, onSelect,
  node, isDragging, isHovered,
  onMouseDown, onMouseUp, onDoubleClick, onEnter, onLeave, onDelete, onPortDown,
}) {
  const isStart = node.type === 'START';
  const isSubStart = node.type === 'SUB_START';
  const theme = isSubStart ? CARD_THEMES.START : (CARD_THEMES[node.category] || CARD_THEMES.UI);
  const ports = simulation ? (node.type === 'STOP' ? [] : ['TRUE']) : getOutPorts(node.type);
  const hasFalse = ports.includes('FALSE');
  const summary = simulation ? null : summarizeNode(node);
  const legacy = !simulation && isLegacyNode(node);

  return (
    <div
      onPointerDown={onPointerDown ? (e) => onPointerDown(e, node) : undefined}
      onClick={onSelect ? () => onSelect(node.id) : undefined}
      onMouseDown={(e) => onMouseDown?.(e, node)}
      onMouseUp={(e) => onMouseUp?.(e, node.id)}
      onDoubleClick={(e) => onDoubleClick?.(e, node)}
      onMouseEnter={() => onEnter?.(node.id)}
      onMouseLeave={onLeave}
      style={{ left: node.x, top: node.y, width: CARD_WIDTH, height: CARD_HEIGHT }}
      title={issues.join('\n')}
      data-node-id={simulation ? node.id : undefined}
      className={`absolute pointer-events-auto cursor-move ${simulation ? 'touch-none select-none' : ''} ${isDragging ? 'z-50' : ''} ${issues.length ? 'ring-2 ring-red-500 rounded-xl' : ''}`}
    >
      {!isStart && !isSubStart && (
        <div
          style={getPortStyle('IN')}
          className={`absolute w-7 h-7 rounded-full border-2 border-slate-950 flex items-center justify-center shadow-md pointer-events-none z-30 ${
            isHovered ? 'bg-cyan-300' : 'bg-cyan-500'
          }`}
          title="Cổng VÀO (IN)"
        >
          <div className="w-2.5 h-2.5 bg-slate-950 rounded-full"></div>
        </div>
      )}

      {ports.map((p) => {
        const def = getPortDef(p);
        const label = p === 'TRUE' && !hasFalse ? '' : def.label;
        return (
          <React.Fragment key={p}>
            <div
              style={getPortStyle(p)}
              onPointerDown={simulation ? (e) => { e.stopPropagation(); onPortPointerDown?.(e, node.id); } : undefined}
              onClick={simulation ? (e) => { e.stopPropagation(); onPortDown(e, node.id, p); } : undefined}
              onMouseDown={simulation ? undefined : (e) => onPortDown(e, node.id, p)}
              className={`absolute w-7 h-7 ${def.bg} rounded-full border-2 border-slate-950 flex items-center justify-center cursor-pointer shadow-md z-30`}
              title={def.title}
            >
              <div className="w-2.5 h-2.5 bg-white rounded-full pointer-events-none"></div>
            </div>
            {label && (
              <span style={getPortLabelStyle(p)} className="absolute text-[9px] font-bold text-slate-400 pointer-events-none whitespace-nowrap z-30">
                {label}
              </span>
            )}
          </React.Fragment>
        );
      })}

      <div
        className={`absolute inset-0 p-3 bg-slate-900/95 border-2 ${theme.border} rounded-xl shadow-lg flex flex-col justify-between transition-colors ${
          running ? 'ring-4 ring-amber-400' : isDragging ? 'ring-4 ring-cyan-400' : ''
        } ${isHovered ? 'ring-4 ring-cyan-400 bg-cyan-950/40' : ''}`}
      >
        <div className={`flex justify-between items-center text-xs font-bold border-b border-slate-800 pb-1.5 ${theme.headerBg} -mx-3 -mt-3 p-2 rounded-t-lg pointer-events-none`}>
          <span className={`truncate pr-2 ${theme.headerText}`}>{node.title}</span>
          <div className="flex items-center gap-1 shrink-0 pointer-events-auto">
            {legacy && (
              <span
                title={`Card cũ. ${legacyAdvice(node)}`}
                className="text-[9px] px-1 py-px rounded bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 whitespace-nowrap"
              >
                ⚠ Card cũ
              </span>
            )}
            {(canDelete ?? !isStart) && (
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(node.id);
                }}
                className="text-red-400 hover:bg-red-500/20 p-0.5 rounded transition"
                title="Xóa Card"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>

        <div>
          <p className="text-[11px] text-slate-300 pointer-events-none truncate">{node.desc}</p>
          {summary && (
            <div className="text-[10px] text-cyan-300 mt-1 font-mono bg-slate-950/80 px-1.5 py-0.5 rounded border border-slate-800 pointer-events-none truncate">
              {summary}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

// ----------------------------------------------------
// 🧩 COMPONENT DÙNG CHUNG CHO FORM CARD
// ----------------------------------------------------
const VarContext = createContext({ saved: [], unsaved: [], splitCards: [] });
// text-[16px] trên điện thoại: iOS tự phóng to trang khi ô nhập nhỏ hơn 16px
const inputCls = 'w-full min-w-0 bg-slate-950 border border-slate-800 rounded px-3 py-2 text-[16px] sm:text-xs text-slate-200 outline-none focus:border-cyan-500 select-text';
const labelCls = 'block text-slate-400 mb-1 font-medium';

// Nút {x} + danh sách biến (kịch bản & hệ thống nạp sẵn)
function VarPicker({ onPick }) {
  const { saved, unsaved } = useContext(VarContext);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const pick = (name) => { onPick(name); setOpen(false); };

  const systemVarNames = useMemo(() => new Set(SYSTEM_BUILTIN_VARIABLES.map((v) => v.name)), []);
  const userSaved = useMemo(() => saved.filter((n) => !systemVarNames.has(n)), [saved, systemVarNames]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="h-full px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-cyan-400 font-mono text-[11px] font-bold"
        title="Chọn biến (kịch bản & hệ thống)"
      >
        {'{x}'}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 w-72 max-w-[85vw] max-h-72 overflow-y-auto bg-slate-950 border border-slate-700 rounded-lg shadow-2xl py-2 text-xs divide-y divide-slate-800">
          {/* Nhóm Biến Kịch Bản */}
          <div className="pb-1.5">
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Biến kịch bản</span>
              <span className="text-slate-500 font-mono">{userSaved.length + unsaved.length}</span>
            </div>
            {userSaved.length + unsaved.length === 0 && (
              <p className="px-3 py-1 text-slate-500 italic text-[11px]">Chưa có biến riêng</p>
            )}
            {userSaved.map((n) => (
              <button key={n} type="button" onClick={() => pick(n)} className="w-full text-left px-3 py-1.5 hover:bg-slate-800 font-mono text-cyan-300">
                {`{{${n}}}`}
              </button>
            ))}
            {unsaved.map((n) => (
              <button key={n} type="button" onClick={() => pick(n)} className="w-full text-left px-3 py-1.5 hover:bg-slate-800 font-mono text-cyan-300 flex justify-between items-center">
                <span>{`{{${n}}}`}</span> <span className="text-[10px] text-yellow-400 font-sans">chưa lưu</span>
              </button>
            ))}
          </div>

          {/* Nhóm Biến Hệ Thống Mặc Định */}
          <div className="pt-1.5">
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-purple-400 flex items-center justify-between">
              <span>⚡ Biến App nạp sẵn</span>
              <span className="text-slate-500 font-mono">{SYSTEM_BUILTIN_VARIABLES.length}</span>
            </div>
            {SYSTEM_BUILTIN_VARIABLES.map((sv) => (
              <button
                key={sv.name}
                type="button"
                onClick={() => pick(sv.name)}
                className="w-full text-left px-3 py-1.5 hover:bg-slate-800 group flex flex-col transition-colors"
                title={sv.desc}
              >
                <div className="flex items-center justify-between font-mono text-cyan-300">
                  <span className="font-semibold">{`{{${sv.name}}}`}</span>
                  <span className="text-[9px] px-1 py-0.5 rounded bg-purple-950/80 text-purple-300 border border-purple-800/60 font-sans">{sv.type}</span>
                </div>
                {sv.desc && <span className="text-[10px] text-slate-400 group-hover:text-slate-300 truncate">{sv.desc}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// R3: ô nhập + nút {x}. Chèn {tên_biến} tại vị trí con trỏ.
function VariableInput({ value, onChange, placeholder, multiline = false, rows = 3, mono = false, secret = false, extra = null }) {
  const ref = useRef(null);
  const insert = (name) => {
    const el = ref.current;
    const cur = value ?? '';
    const text = `{{${name}}}`;
    const s0 = el?.selectionStart ?? cur.length;
    const e0 = el?.selectionEnd ?? cur.length;
    onChange(cur.slice(0, s0) + text + cur.slice(e0));
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(s0 + text.length, s0 + text.length);
    });
  };
  const Tag = multiline ? 'textarea' : 'input';
  return (
    <div className="flex gap-1.5 items-stretch">
      <Tag
        ref={ref}
        type={secret && !multiline ? 'password' : multiline ? undefined : 'text'}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={multiline ? rows : undefined}
        className={`${inputCls} ${mono ? 'font-mono text-cyan-300' : ''}`}
      />
      <VarPicker onPick={insert} />
      {extra}
    </div>
  );
}

// R4: ô gán vào biến. Gõ tên mới chỉ ghi vào config; biến được tạo khi LƯU KỊCH BẢN.
function VariableTargetField({ value, onChange, placeholder = 'tên_biến' }) {
  const { saved } = useContext(VarContext);
  const name = (value ?? '').trim();
  const invalid = name && !VAR_NAME_RE.test(name);
  const isNew = name && !invalid && !saved.includes(name);
  return (
    <div className="space-y-1">
      <div className="flex gap-1.5 items-stretch">
        <input
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value.replace(/[{}\s]/g, ''))}
          placeholder={placeholder}
          className={`${inputCls} font-mono text-cyan-300`}
        />
        <VarPicker onPick={onChange} />
      </div>
      {invalid && <p className="text-[11px] text-red-400">Tên biến chỉ gồm chữ, số, dấu gạch dưới và phải có ít nhất một chữ cái.</p>}
      {isNew && <p className="text-[11px] text-yellow-400">Biến mới: sẽ được tạo khi lưu kịch bản.</p>}
    </div>
  );
}

// R2: bộ chọn cách tìm phần tử, mặc định XPath
function ElementLocatorField({ value, onChange }) {
  const loc = value || makeLocator();
  const kind = LOCATOR_KINDS.find((k) => k.id === loc.kind) || LOCATOR_KINDS[0];
  const isLegacyLocator = LEGACY_LOCATOR_KINDS.includes(loc.kind);

  const handleChangeKind = (newKindId) => {
    const next = { ...loc, kind: newKindId };
    if (newKindId !== 'resourceIdPattern' && next.className !== undefined) {
      delete next.className;
    }
    onChange(next);
  };

  const handleChangeValue = (v) => {
    const cleaned = (v || '').replace(/^["']+|["']+$/g, '');
    onChange({ ...loc, value: cleaned });
  };

  return (
    <div className="space-y-2">
      <select value={isLegacyLocator ? '' : kind.id} onChange={(e) => handleChangeKind(e.target.value)} className={inputCls}>
        {isLegacyLocator && <option value="" disabled>Chọn cách tìm mới để chỉnh sửa</option>}
        {LOCATOR_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
      </select>
      {isLegacyLocator ? <p className="text-[11px] text-amber-300">Kịch bản dùng bộ tìm cũ, vẫn giữ nguyên khi chạy. Chọn một cách tìm ở trên để thay thế: <code>{loc.value}</code></p> : <VariableInput value={loc.value} onChange={handleChangeValue} placeholder={kind.placeholder} mono />}
      {kind.id === 'resourceIdPattern' && (
        <VariableInput value={loc.className || ''} onChange={(v) => onChange({ ...loc, className: v })} placeholder="android.widget.TextView (tùy chọn)" mono />
      )}
      {kind.id === 'resourceIdPattern' && <p className="text-[11px] text-slate-500">Dùng <code className="text-cyan-300">*</code> làm wildcard. Ví dụ: <code className="text-cyan-300">com.ss.android.ugc.trill:id/*</code> sẽ khớp mọi resource-id thuộc package này.</p>}
    </div>
  );
}

// Điều kiện dùng chung cho IF so sánh và While
function ConditionEditor({ value, onChange, defaultLeft = '' }) {
  const v = value || makeConditions();
  const setCond = (i, patch) => onChange({ ...v, conditions: v.conditions.map((c, idx) => (idx === i ? { ...c, ...patch } : c)) });
  return (
    <div className="space-y-2">
      {v.conditions.map((c, i) => (
        <div key={i} className="p-2 bg-slate-950/60 border border-slate-800 rounded-lg space-y-1.5">
          <div className="flex justify-between items-center text-[11px] text-slate-500">
            <span>Điều kiện {i + 1}</span>
            {i > 0 && (
              <button type="button" onClick={() => onChange({ ...v, conditions: v.conditions.filter((_, idx) => idx !== i) })} className="text-red-400 hover:bg-red-500/20 p-0.5 rounded" title="Xóa điều kiện">
                <Trash2 size={12} />
              </button>
            )}
          </div>
          <VariableInput value={c.left} onChange={(x) => setCond(i, { left: x })} placeholder="Giá trị trái" />
          <select value={c.op} onChange={(e) => setCond(i, { op: e.target.value })} className={inputCls}>
            {COMPARE_OPS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          <VariableInput value={c.right} onChange={(x) => setCond(i, { right: x })} placeholder="Giá trị phải" />
        </div>
      ))}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChange({ ...v, conditions: [...v.conditions, { left: defaultLeft, op: '==', right: '' }] })}
          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 rounded text-[11px] font-semibold flex items-center gap-1"
        >
          <PlusCircle size={12} /> Thêm điều kiện
        </button>
        {v.conditions.length >= 2 && (
          <select value={v.joinOp} onChange={(e) => onChange({ ...v, joinOp: e.target.value })} className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 outline-none focus:border-cyan-500">
            <option value="AND">VÀ (tất cả đúng)</option>
            <option value="OR">HOẶC (một cái đúng)</option>
          </select>
        )}
      </div>
    </div>
  );
}

// R1: ô thời gian chờ (ms), có thể nhập khoảng ngẫu nhiên min–max
function WaitField({ label, value, onChange }) {
  const w = value || makeWait(0);
  return (
    <div>
      <label className={labelCls}>{label} (ms):</label>
      <div className="flex gap-1.5 items-center">
        <div className="flex-1 min-w-0">
          <VariableInput value={w.min} onChange={(x) => onChange({ ...w, min: x, max: w.random ? w.max : x })} placeholder={w.random ? 'Tối thiểu' : 'ms'} />
        </div>
        {w.random && (
          <div className="flex-1 min-w-0">
            <VariableInput value={w.max} onChange={(x) => onChange({ ...w, max: x })} placeholder="Tối đa" />
          </div>
        )}
      </div>
      <label className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-400 cursor-pointer">
        <input type="checkbox" checked={!!w.random} onChange={(e) => onChange({ ...w, random: e.target.checked, max: e.target.checked ? w.max : w.min })} />
        Ngẫu nhiên trong khoảng (giống người thật)
      </label>
    </div>
  );
}

// Card Tách văn bản: danh sách tên vị trí (mỗi vị trí là một biến), xem trước cấu trúc, sao chép từ card khác.
function SplitFieldsEditor({ fields, delimiter, onChange }) {
  const { splitCards } = useContext(VarContext);
  const [srcId, setSrcId] = useState('');
  const list = fields || [];
  const preview = list.map((f) => f.varName || '…').join(delimiter || '?');
  const copyFrom = splitCards.find((c) => c.id === srcId);
  return (
    <div className="space-y-2">
      {list.map((f, i) => (
        <div key={i} className="flex gap-1.5 items-start">
          <span className="w-5 pt-2 text-[11px] text-slate-500 text-right shrink-0">{i + 1}</span>
          <div className="flex-1 min-w-0">
            <VariableTargetField value={f.varName} onChange={(v) => onChange(list.map((x, idx) => (idx === i ? { ...x, varName: v } : x)))} placeholder="tên vị trí" />
          </div>
          <button
            type="button"
            disabled={list.length <= 1}
            onClick={() => onChange(list.filter((_, idx) => idx !== i))}
            className="mt-1.5 text-red-400 hover:bg-red-500/20 p-1 rounded disabled:opacity-30 disabled:cursor-not-allowed"
            title={list.length <= 1 ? 'Phải còn ít nhất một vị trí' : 'Xóa vị trí'}
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...list, { varName: '' }])}
        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 rounded text-[11px] font-semibold flex items-center gap-1"
      >
        <PlusCircle size={12} /> Thêm vị trí
      </button>
      <div className="text-[11px] text-slate-400">
        Xem trước cấu trúc: <code className="text-cyan-300 font-mono bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">{preview || '…'}</code>
      </div>
      <div className="flex gap-1.5 items-stretch">
        <select value={srcId} onChange={(e) => setSrcId(e.target.value)} className={inputCls}>
          <option value="">{splitCards.length ? 'Chọn card Tách văn bản khác…' : 'Chưa có card Tách văn bản nào khác'}</option>
          {splitCards.map((c) => (
            <option key={c.id} value={c.id}>{c.title}: {c.fields.map((f) => f.varName || '…').join(', ')}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={!copyFrom}
          onClick={() => onChange(copyFrom.fields.map((f) => ({ varName: f.varName })))}
          className="shrink-0 px-2.5 bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 rounded text-[11px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Sao chép cấu trúc
        </button>
      </div>
    </div>
  );
}

// Chọn nhanh đường dẫn từ JSON mẫu (chỉ hiện khi card có JSON mẫu hợp lệ)
function PathPicker({ paths, onPick }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  if (!paths.length) return null;
  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" onClick={() => setOpen((o) => !o)} className="h-full px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-amber-300 text-[11px] font-bold" title="Chọn khóa từ JSON mẫu">
        Khóa
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 w-64 max-w-[80vw] max-h-48 overflow-y-auto bg-slate-950 border border-slate-700 rounded-lg shadow-2xl py-1">
          {paths.map((p) => (
            <button key={p} type="button" onClick={() => { onPick(p); setOpen(false); }} className="w-full text-left px-3 py-1 hover:bg-slate-800 font-mono text-amber-200 truncate">{p}</button>
          ))}
        </div>
      )}
    </div>
  );
}

// "Danh sách lấy dữ liệu": dùng chung cho Gửi request và Phân tích JSON.
// Mỗi dòng: đường dẫn (có {x}) -> biến nhận, kèm điều kiện chặn tùy chọn (ConditionEditor dùng chung với IF).
function ExtractList({ rows, onChange, samplePaths = [], minRows = 0 }) {
  const list = rows || [];
  const setRow = (i, patch) => onChange(list.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const removeKey = (obj, key) => { const { [key]: _drop, ...rest } = obj; return rest; };
  const setTarget = (i, name) => {
    const r = list[i];
    const old = (r.targetVar || '').trim();
    const nu = name.trim();
    let condition = r.condition;
    // vế trái đang là "giá trị vừa lấy ở dòng này" thì đổi theo tên biến mới
    if (condition && old && condition.conditions[0] && condition.conditions[0].left === `{{${old}}}`) {
      condition = { ...condition, conditions: condition.conditions.map((c, k) => (k === 0 ? { ...c, left: nu ? `{{${nu}}}` : '' } : c)) };
    }
    setRow(i, { targetVar: name, ...(condition ? { condition } : {}) });
  };
  const toggleCondition = (i, on) => {
    const r = list[i];
    if (!on) { onChange(list.map((x, idx) => (idx === i ? removeKey(x, 'condition') : x))); return; }
    const t = (r.targetVar || '').trim();
    setRow(i, { condition: { conditions: [{ left: t ? `{{${t}}}` : '', op: '==', right: '' }], joinOp: 'AND' } });
  };
  return (
    <div className="space-y-2">
      {list.map((r, i) => (
        <div key={i} className="p-2 bg-slate-950/60 border border-slate-800 rounded-lg space-y-2">
          <div className="flex justify-between items-center text-[11px] text-slate-500">
            <span>Dòng {i + 1}</span>
            <button type="button" disabled={list.length <= minRows} onClick={() => onChange(list.filter((_, idx) => idx !== i))}
              className="text-red-400 hover:bg-red-500/20 p-0.5 rounded disabled:opacity-30 disabled:cursor-not-allowed" title={list.length <= minRows ? 'Phải còn ít nhất một dòng' : 'Xóa dòng'}>
              <Trash2 size={12} />
            </button>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-0.5">Đường dẫn</label>
            <VariableInput value={r.path} onChange={(v) => setRow(i, { path: v })} placeholder="data.user.name  hoặc  [{{i}}].username" mono
              extra={<PathPicker paths={samplePaths} onPick={(p) => setRow(i, { path: p })} />} />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-0.5">Gán vào biến</label>
            <VariableTargetField value={r.targetVar} onChange={(v) => setTarget(i, v)} />
          </div>
          <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
            <input type="checkbox" checked={!!r.condition} onChange={(e) => toggleCondition(i, e.target.checked)} />
            Chỉ lấy tiếp nếu đủ điều kiện
          </label>
          {r.condition && (
            <div className="space-y-1">
              <ConditionEditor value={r.condition} onChange={(v) => setRow(i, { condition: v })} defaultLeft={(r.targetVar || '').trim() ? `{{${r.targetVar.trim()}}}` : ''} />
              <p className="text-[11px] text-slate-500">Vế trái mặc định là giá trị vừa lấy ở dòng này, đổi được sang {'{{biến}}'} bất kỳ. Không đủ điều kiện thì các dòng phía sau không được lấy và biến của chúng đặt thành rỗng; card vẫn đi cổng thường.</p>
            </div>
          )}
        </div>
      ))}
      <button type="button" onClick={() => onChange([...list, { path: '', targetVar: '' }])}
        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 rounded text-[11px] font-semibold flex items-center gap-1">
        <PlusCircle size={12} /> Thêm dòng
      </button>
    </div>
  );
}

// Header của Gửi request: danh sách cặp tên / giá trị
function HeadersEditor({ headers, onChange }) {
  const list = headers || [];
  const setRow = (i, patch) => onChange(list.map((h, idx) => (idx === i ? { ...h, ...patch } : h)));
  return (
    <div className="space-y-2">
      {list.map((h, i) => (
        <div key={i} className="flex gap-1.5 items-start">
          <input value={h.name} onChange={(e) => setRow(i, { name: e.target.value })} placeholder="Tên (vd. Authorization)" className={`${inputCls} w-2/5 shrink-0`} />
          <div className="flex-1 min-w-0">
            <VariableInput value={h.value} onChange={(v) => setRow(i, { value: v })} placeholder="Giá trị" />
          </div>
          <button type="button" onClick={() => onChange(list.filter((_, idx) => idx !== i))} className="mt-1.5 text-red-400 hover:bg-red-500/20 p-1 rounded" title="Xóa header">
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...list, { name: '', value: '' }])}
        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 rounded text-[11px] font-semibold flex items-center gap-1">
        <PlusCircle size={12} /> Thêm header
      </button>
    </div>
  );
}

// JSON mẫu: chỉ dùng lúc soạn để chọn đường dẫn, không ảnh hưởng khi chạy
function SampleJsonField({ value, onChange, paths }) {
  const text = String(value || '').trim();
  const parsed = text ? parseJsonText(text) : null;
  return (
    <details className="border border-slate-800 rounded-lg p-2" open={!!text}>
      <summary className="cursor-pointer text-slate-400 font-medium">Dán phản hồi mẫu để chọn đường dẫn nhanh</summary>
      <div className="mt-2 space-y-1">
        <textarea value={value ?? ''} onChange={(e) => onChange(e.target.value)} rows={5} placeholder='{"status":"success","accounts":[{"username":"user_a"}]}' className={`${inputCls} font-mono text-[12px]`} />
        {parsed && parsed.ok && <p className="text-[11px] text-emerald-400">Đọc được {paths.length} khóa. Bấm nút "Khóa" cạnh ô Đường dẫn để chọn.</p>}
        {parsed && !parsed.ok && <p className="text-[11px] text-yellow-400">JSON mẫu sai định dạng: {parsed.error}</p>}
      </div>
    </details>
  );
}

// Hai ô min–max (hoặc một ô khi single). Dùng cho "Thời gian nhập văn bản".
function RangeField({ value, onChange, single }) {
  const r = value || { min: '', max: '' };
  return (
    <div className="flex gap-1.5">
      <div className="flex-1 min-w-0">
        <VariableInput value={r.min} onChange={(v) => onChange({ min: v, max: single ? v : r.max })} placeholder={single ? 'ms' : 'Tối thiểu'} />
      </div>
      {!single && (
        <div className="flex-1 min-w-0">
          <VariableInput value={r.max} onChange={(v) => onChange({ ...r, max: v })} placeholder="Tối đa" />
        </div>
      )}
    </div>
  );
}

// Form sinh theo CARD_FORM_SCHEMA
function CardConfigForm({ schema, config, onChange }) {
  const { scenarioList, subroutineList } = useContext(VarContext) || {};
  const set = (patch) => onChange({ ...config, ...patch });
  const visible = schema.fields.filter((f) => !f.show || f.show(config));
  const sampleParsed = parseJsonText(config.sampleJson || '');
  const samplePaths = useMemo(() => (String(config.sampleJson || '').trim() && sampleParsed.ok ? listJsonPaths(sampleParsed.value) : []), [config.sampleJson]); // eslint-disable-line react-hooks/exhaustive-deps
  const renderField = (f) => {
    const label = resolveProp(f.label, config);
    const hint = resolveProp(f.hint, config);
    const val = config[f.key];
    const setVal = (v) => set({ [f.key]: v });
    return (
      <div key={f.key}>
        {f.kind === 'checkbox' ? (
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input type="checkbox" checked={!!val} onChange={(e) => setVal(e.target.checked)} /> {label}
          </label>
        ) : (
          f.kind === 'note' ? null : <label className={labelCls}>{label}{f.required && f.kind !== 'heading' ? ' *' : ''}{f.kind === 'heading' ? '' : ':'}</label>
        )}
        {f.kind === 'varInput' && (
          <div>
            <VariableInput value={val} onChange={setVal} placeholder={f.placeholder} multiline={f.multiline} rows={f.rows} mono secret={f.secret} />
            {f.key === 'subroutine' && subroutineList && subroutineList.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1 items-center">
                <span className="text-[10px] text-slate-400">Gợi ý hàm con:</span>
                {subroutineList.map((sub) => (
                  <button
                    key={sub.name}
                    type="button"
                    onClick={() => setVal(sub.name)}
                    className="px-1.5 py-0.5 rounded bg-purple-900/50 hover:bg-purple-800 text-purple-300 text-[10px] border border-purple-700 hover:border-purple-400 transition cursor-pointer"
                    title={sub.desc ? `${sub.name}: ${sub.desc}` : sub.name}
                  >
                    🚩 {sub.name}
                  </button>
                ))}
              </div>
            )}
            {f.key === 'scenarioId' && scenarioList && scenarioList.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1 items-center">
                <span className="text-[10px] text-slate-400">Gợi ý kịch bản:</span>
                {scenarioList.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setVal(String(sc.id))}
                    className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] border border-slate-700 hover:border-cyan-500 transition cursor-pointer"
                    title={`Chọn "${sc.name}" (ID: ${sc.id})`}
                  >
                    #{sc.id} {sc.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {f.kind === 'extractList' && <ExtractList rows={val} onChange={setVal} samplePaths={samplePaths} minRows={f.minRows ?? 0} />}
        {f.kind === 'headers' && <HeadersEditor headers={val} onChange={setVal} />}
        {f.kind === 'sampleJson' && <SampleJsonField value={val} onChange={setVal} paths={samplePaths} />}
        {f.kind === 'note' && <p className="text-[11px] text-slate-500">{label}</p>}
        {f.kind === 'varTarget' && <VariableTargetField value={val} onChange={setVal} placeholder={f.placeholder} />}
        {f.kind === 'locator' && <ElementLocatorField value={val} onChange={setVal} />}
        {f.kind === 'conditions' && (
          <ConditionEditor
            value={{ conditions: config.conditions, joinOp: config.joinOp }}
            onChange={(v) => set({ conditions: v.conditions, joinOp: v.joinOp })}
          />
        )}
        {f.kind === 'splitFields' && <SplitFieldsEditor fields={val} delimiter={config.delimiter} onChange={setVal} />}
        {f.kind === 'select' && (
          <select value={val} onChange={(e) => setVal(e.target.value)} className={inputCls}>
            {f.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        )}
        {f.kind === 'point' && (
          <div className="grid grid-cols-2 gap-2">
            <VariableInput value={val?.x} onChange={(v) => setVal({ ...val, x: v })} placeholder="x" />
            <VariableInput value={val?.y} onChange={(v) => setVal({ ...val, y: v })} placeholder="y" />
          </div>
        )}
        {f.kind === 'area' && (
          <div className="grid grid-cols-2 gap-2">
            {['x1', 'y1', 'x2', 'y2'].map((k) => (
              <VariableInput key={k} value={val?.[k]} onChange={(v) => setVal({ ...val, [k]: v })} placeholder={k} />
            ))}
          </div>
        )}
        {f.kind === 'range' && <RangeField value={val} onChange={setVal} single={f.single?.(config)} />}
        {f.kind === 'multicheck' && (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {f.options.map((o) => (
              <label key={o.id} className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={(val || []).includes(o.id)}
                  onChange={(e) => setVal(e.target.checked ? [...(val || []), o.id] : (val || []).filter((d) => d !== o.id))}
                />
                {o.label}
              </label>
            ))}
          </div>
        )}
        {hint && <p className="text-[11px] text-slate-500 mt-1">{hint}</p>}
      </div>
    );
  };
  return (
    <div className="space-y-3">
      {visible.filter((f) => !f.advanced).map(renderField)}
      {visible.some((f) => f.advanced) && (
        <details className="border border-slate-800 rounded-lg p-2">
          <summary className="cursor-pointer text-slate-400 font-medium">Nâng cao</summary>
          <div className="space-y-3 mt-2">{visible.filter((f) => f.advanced).map(renderField)}</div>
        </details>
      )}
      <div className="border-t border-slate-800 pt-3 space-y-3">
        <WaitField label="Chờ trước khi làm" value={config.waitBefore} onChange={(v) => set({ waitBefore: v })} />
        <WaitField label="Chờ sau khi làm" value={config.waitAfter} onChange={(v) => set({ waitAfter: v })} />
      </div>
    </div>
  );
}

function SurveyScenarioScreen() {
  return <ScenarioBuilder NodeCard={FlowNode} edgePath={edgePath} portPoint={getPortCoordinates} cardWidth={CARD_WIDTH} cardHeight={CARD_HEIGHT} />;
}

export default function App() {
  const [activeTab, setActiveTab] = useState(readRoute);

  useEffect(() => {
    const syncRoute = () => {
      const route = readRoute();
      if (window.location.hash !== route.href) history.replaceState(null, '', route.href);
      setActiveTab(route);
    };
    syncRoute();
    window.addEventListener('hashchange', syncRoute);
    return () => window.removeEventListener('hashchange', syncRoute);
  }, []);

  const Screen = { scenarios: SurveyScenarioScreen, dashboard: DashboardOverview, devices: SurveyDevicesScreen, profiles: ProfileManager, surveys: SurveyManager, 'live-inspector': LiveInspector, 'ai-engine': AIEngine, 'memory-engine': MemoryEngine, analytics: SurveyAnalytics, sessions: RunBoard, queue: RunBoard, logs: SurveyLogs, settings: SurveySettings }[activeTab.id] ?? RoutePreview;

  return (
    <AppShell activeTab={activeTab}>
      <Screen route={activeTab} />
    </AppShell>
  );
}

// ----------------------------------------------------
// 💾 TÀI LIỆU KỊCH BẢN & LƯU TRỮ
// Web và app Android dùng CHUNG một định dạng JSON (xem SCENARIO_CONTRACT.md). Web chỉ soạn, app chỉ chạy.
// Server là nơi lưu chung. Nếu server chưa có API kịch bản thì web lưu cục bộ trong trình duyệt (app Android sẽ KHÔNG thấy).
// ----------------------------------------------------
const SCENARIO_SCHEMA_VERSION = 2;            // v1: {tên} + extra dạng chuỗi · v2: {{tên}} + config có cấu trúc
const SCENARIO_API = '/api/v1/scenario';      // list · get/{id} · create · update/{id}
const SCENARIO_LOCAL_KEY = 'automation_scenarios_v1';
const SCENARIO_LAST_KEY = 'automation_last_scenario_id';
const NEW_SCENARIO_NAME = 'Kịch bản mới';
const SYSTEM_VARIABLE_DEFAULTS = SYSTEM_BUILTIN_VARIABLES.map((v) => ({
  name: v.name, type: 'Runtime',
  value: ['selected_tiktok_apps', 'selected_apps', 'tiktok_apps', 'accounts', 'accounts_json', 'raw_accounts', 'account_usernames'].includes(v.name) ? '[]' : ['settings', 'settings_json'].includes(v.name) ? '{}' : '',
}));
const SYSTEM_VARIABLE_NAMES = new Set(SYSTEM_VARIABLE_DEFAULTS.map((v) => v.name));
const ensureSystemVariables = (variables = []) => [
  ...variables.filter((v) => !SYSTEM_VARIABLE_NAMES.has(v.name)).map((v) => ({ ...v })),
  ...SYSTEM_VARIABLE_DEFAULTS.map((v) => ({ ...v })),
];
const DEFAULT_VARIABLES = ensureSystemVariables([
  { name: 'TIMEOUT_SHORT', type: 'Static', value: '3000' },
  { name: 'APP_PACKAGE', type: 'Static', value: 'com.ss.android.ugc.trill' },
]);
const makeStartNode = () => ({ id: 'start-node', category: 'START', title: '🚀 BẮT ĐẦU KỊCH BẢN', type: 'START', desc: 'Khởi chạy luồng automation chính.', extra: '', x: 80, y: 180 });

// State của editor -> tài liệu chuẩn. Không chứa cờ nội bộ (varSyntax); card có config thì bỏ `extra`.
const buildScenarioDocument = ({ id, name, nodes, edges, variables }) => ({
  schemaVersion: SCENARIO_SCHEMA_VERSION,
  id: id ?? null,
  name,
  nodes: nodes.map((n) => {
    const { varSyntax: _internal, extra, ...rest } = n;
    return { ...rest, x: Math.round(n.x), y: Math.round(n.y), ...(n.config ? {} : { extra: extra ?? '' }) };
  }),
  edges: edges.map((e) => ({ id: e.id, from: e.from, fromPort: e.fromPort || 'TRUE', to: e.to })),
  variables: ensureSystemVariables(variables).map((v) => ({ name: v.name, type: v.type, value: v.value })),
});
// Tài liệu (mọi phiên bản <= hiện tại) -> state của editor. Bản cũ đi qua migrateScenario; bản mới hơn thì từ chối để không mất dữ liệu.
const parseScenarioDocument = (doc) => {
  if (!doc || !Array.isArray(doc.nodes) || !Array.isArray(doc.edges)) throw new Error('Kịch bản không đúng định dạng (thiếu nodes / edges).');
  const version = Number(doc.schemaVersion ?? 1);
  if (version > SCENARIO_SCHEMA_VERSION) throw new Error(`Kịch bản lưu bằng định dạng v${version}, bản web này chỉ hiểu tới v${SCENARIO_SCHEMA_VERSION}. Hãy cập nhật web.`);
  if (doc.nodes.some((n) => !n || !n.id || !n.type)) throw new Error('Kịch bản có card thiếu id hoặc type.');
  const variables = ensureSystemVariables(Array.isArray(doc.variables) ? doc.variables.map((v) => ({ name: v.name, type: v.type || 'Static', value: v.value ?? '' })) : DEFAULT_VARIABLES);
  // Hợp đồng: mọi giá trị ô nhập là CHUỖI. Bản lưu sớm có typeTime dạng số thì đổi sang chuỗi.
  const stringifyRange = (n) => (n.config && n.config.typeTime && typeof n.config.typeTime.min === 'number'
    ? { ...n, config: { ...n.config, typeTime: { min: String(n.config.typeTime.min), max: String(n.config.typeTime.max) } } } : n);
  const rawNodes = doc.nodes.map(stringifyRange).map((n) => (version >= 2 ? { ...n, varSyntax: VAR_SYNTAX_VERSION } : n));
  const migrated = migrateScenario(rawNodes, doc.edges, variables.map((v) => v.name));
  return { id: doc.id === undefined || doc.id === null ? null : String(doc.id), name: doc.name || NEW_SCENARIO_NAME, nodes: migrated.nodes, edges: migrated.edges, variables, notes: migrated.notes };
};

const readLocalScenarios = () => {
  try {
    const v = JSON.parse(localStorage.getItem(SCENARIO_LOCAL_KEY));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const summarizeScenario = (d) => ({ id: String(d.id), name: d.name || NEW_SCENARIO_NAME, updatedAt: d.updatedAt || d.updated_at || null });
const byRecent = (a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
const scenarioServerVersions = new Map();
const scenarioStore = {
  // Hỏi server trước. Server lỗi / chưa có API (không trả mảng) thì dùng kho cục bộ cho cả phiên làm việc.
  async list() {
    try {
      const data = await api(`${SCENARIO_API}/list`);
      if (!Array.isArray(data)) throw new Error('server không trả về danh sách kịch bản');
      return { mode: 'server', items: data.map(summarizeScenario).sort(byRecent) };
    } catch (err) {
      return { mode: 'local', items: readLocalScenarios().map(summarizeScenario).sort(byRecent), reason: err.message };
    }
  },
  async get(mode, id) {
    if (mode === 'server') {
      const data = await api(`${SCENARIO_API}/get/${encodeURIComponent(id)}`);
      if (data?.updated_at) scenarioServerVersions.set(String(id), data.updated_at);
      return data && data.document ? data.document : data;
    }
    const found = readLocalScenarios().find((d) => String(d.id) === String(id));
    if (!found) throw new Error('không tìm thấy kịch bản trong trình duyệt');
    return found;
  },
  // Trả { id, updatedAt }. Đã ở chế độ server thì lỗi là lỗi thật, KHÔNG tự lưu cục bộ (tránh hai bản lệch nhau).
  async save(mode, doc) {
    const updatedAt = new Date().toISOString();
    if (mode === 'server') {
      if (doc.id === null) {
        const { id: _none, ...body } = doc;
        const res = await api(`${SCENARIO_API}/create`, jsonBody('POST', { ...body, updatedAt }));
        if (!res || res.id === undefined || res.id === null) throw new Error('server không trả về id kịch bản');
        if (res.updated_at) scenarioServerVersions.set(String(res.id), res.updated_at);
        return { id: String(res.id), updatedAt: res.updated_at || updatedAt };
      }
      const res = await api(`${SCENARIO_API}/update/${encodeURIComponent(doc.id)}`, jsonBody('PUT', { ...doc, updatedAt, expectedUpdatedAt: scenarioServerVersions.get(String(doc.id)) || null }));
      if (res.updated_at) scenarioServerVersions.set(String(doc.id), res.updated_at);
      return { id: String(doc.id), updatedAt: res.updated_at || updatedAt };
    }
    const id = doc.id !== null ? String(doc.id) : `local-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const existing = readLocalScenarios();
    if (existing.some((item) => String(item.id) !== id && String(item.name || '').trim().toLocaleLowerCase() === String(doc.name || '').trim().toLocaleLowerCase())) {
      throw new Error(`Tên kịch bản đã tồn tại: "${String(doc.name || '').trim()}"`);
    }
    try {
      localStorage.setItem(SCENARIO_LOCAL_KEY, JSON.stringify([...existing.filter((d) => String(d.id) !== id), { ...doc, id, updatedAt }]));
    } catch (err) {
      throw new Error(`trình duyệt không cho lưu (${err.message})`);
    }
    return { id, updatedAt };
  },
  async remove(mode, id) {
    if (mode === 'server') {
      const version = scenarioServerVersions.get(String(id));
      await api(`${SCENARIO_API}/delete/${encodeURIComponent(id)}${version ? '?expectedUpdatedAt=' + encodeURIComponent(version) : ''}`, { method: 'DELETE' });
      scenarioServerVersions.delete(String(id));
    } else {
      localStorage.setItem(SCENARIO_LOCAL_KEY, JSON.stringify(readLocalScenarios().filter((item) => String(item.id) !== String(id))));
    }
  },
  async rename(mode, id, name) {
    const clean = name.trim();
    if (!clean) throw new Error('Tên kịch bản không được để trống');
    if (mode === 'server') {
      const result = await api(`${SCENARIO_API}/rename/${encodeURIComponent(id)}`, jsonBody('PUT', { name: clean }));
      if (result?.updated_at) scenarioServerVersions.set(String(id), result.updated_at);
      return { id: String(id), name: result?.name || clean };
    }
    const items = readLocalScenarios();
    if (items.some((item) => String(item.id) !== String(id) && String(item.name || '').trim().toLocaleLowerCase() === clean.toLocaleLowerCase())) {
      throw new Error(`Tên kịch bản đã tồn tại: "${clean}"`);
    }
    const updated = items.map((item) => String(item.id) === String(id) ? { ...item, name: clean, updatedAt: new Date().toISOString() } : item);
    localStorage.setItem(SCENARIO_LOCAL_KEY, JSON.stringify(updated));
    return { id: String(id), name: clean };
  },
};

// ----------------------------------------------------
// 0. SCENARIOS SCREEN (FIXED: CĂN CHUẨN PIXEL DÂY NỐI CỔNG 100%)
// ----------------------------------------------------
function ScenariosScreen({ devices = [], onOpenMobileMenu }) {
  // Kịch bản: danh sách tải khi mở tab, kịch bản đang mở, trạng thái lưu
  const [scenarioList, setScenarioList] = useState([]);
  const [scenarioId, setScenarioId] = useState(null);          // null = kịch bản mới, chưa lưu lần nào
  const [scenarioName, setScenarioName] = useState(NEW_SCENARIO_NAME);
  const [storageMode, setStorageMode] = useState('local');     // 'server' | 'local' (xác định khi tải danh sách)
  const [isScenarioLoading, setIsScenarioLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDispatching, setIsDispatching] = useState(false);
  const [activeRunId, setActiveRunId] = useState(null);
  const [savedSnapshot, setSavedSnapshot] = useState(null);    // bản đã lưu gần nhất, để biết có thay đổi chưa lưu
  const [newScenarioDraft, setNewScenarioDraft] = useState(null); // null = đóng hộp thoại tạo mới
  const [renameScenarioDraft, setRenameScenarioDraft] = useState(null);
  const [isAiOpen, setIsAiOpen] = useState(true);
  const [isLogsOpen, setIsLogsOpen] = useState(true);
  const [isActionLibraryOpen, setIsActionLibraryOpen] = useState(true);
  const [isVarManagerOpen, setIsVarManagerOpen] = useState(false);

  // Canvas Transform
  const [transform, setTransform] = useState({ x: 100, y: 100, zoom: 1 });
  const [isPanning, setIsPanning] = useState(false);
  const [startPan, setStartPan] = useState({ x: 0, y: 0 });

  // Variable Manager (lưu cùng kịch bản)
  const [variables, setVariables] = useState(() => DEFAULT_VARIABLES.map((v) => ({ ...v })));

  const [nodes, setNodes] = useState(() => [makeStartNode()]);
  const [edges, setEdges] = useState([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);

  const [draggingNodeId, setDraggingNodeId] = useState(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  const [connectingState, setConnectingState] = useState(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [hoveredNodeId, setHoveredNodeId] = useState(null);

  const [editingNode, setEditingNode] = useState(null);
  const [nodeFormData, setNodeFormData] = useState({ title: '', desc: '', extra: '', config: null });

  const [chatMessages, setChatMessages] = useState([
    { sender: 'system', text: 'Mô tả yêu cầu để AI tạo bản nháp kịch bản. Bạn có thể xem lại trước khi lưu và chạy.' },
    { sender: 'system', text: '🟢 Đã khởi tạo workspace chuẩn tọa độ SVG.' }
  ]);
  const [inputChat, setInputChat] = useState('');
  const [aiProvider, setAiProvider] = useState('openai');
  const [aiProviders, setAiProviders] = useState({});
  const [aiBusy, setAiBusy] = useState(false);
  const [aiUseContext, setAiUseContext] = useState(false);
  const [aiDraft, setAiDraft] = useState(null);
  const aiRequest = useRef(null);
  useEffect(() => {
    api('/api/v1/ai-scenarios/providers').then(setAiProviders).catch(() => setAiProviders({}));
    return () => aiRequest.current?.abort();
  }, []);
  const [logs, setLogs] = useState([
    { type: 'info', time: new Date().toLocaleTimeString('vi-VN', { hour12: false }), text: '[System] Trình soạn sẵn sàng. Log thực thi chi tiết nằm trong app Android.' },
  ]);
  // type: 'info' | 'warning' | 'error'. Log lỗi lúc chạy thật do backend gửi về cũng đi qua hàm này (G6).
  const addLog = useCallback((type, text) => {
    const time = new Date().toLocaleTimeString('vi-VN', { hour12: false });
    setLogs((prev) => [...prev.slice(-199), { type, time, text }]);
  }, []);

  // ---- Canvas: refs giúp handler ổn định (không phụ thuộc state) ----
  const canvasRef = useRef(null);
  const transformRef = useRef(transform);
  const connectingRef = useRef(connectingState);
  transformRef.current = transform;
  connectingRef.current = connectingState;

  // Toạ độ chuột thực trên canvas, đã bù pan + zoom
  const getCanvasMousePos = useCallback((e) => {
    const el = canvasRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const t = transformRef.current;
    return { x: (e.clientX - rect.left - t.x) / t.zoom, y: (e.clientY - rect.top - t.y) / t.zoom };
  }, []);

  // Zoom quanh con trỏ chuột; phải gắn thủ công (passive:false) thì preventDefault mới có tác dụng
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      setTransform((prev) => {
        const zoom = Math.min(2.5, Math.max(0.3, prev.zoom * factor));
        const k = zoom / prev.zoom;
        return { zoom, x: mx - (mx - prev.x) * k, y: my - (my - prev.y) * k };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handleDragStartAction = (e, action) => {
    e.dataTransfer.setData('application/json', JSON.stringify(action));
  };

  const handleDropCanvas = (e) => {
    e.preventDefault();
    const dataStr = e.dataTransfer.getData('application/json');
    if (!dataStr) return;

    let action;
    try {
      action = JSON.parse(dataStr);
    } catch {
      return;
    }
    const pos = getCanvasMousePos(e);

    setNodes((prev) => [
      ...prev,
      {
        id: `node-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        category: action.category,
        title: action.title,
        type: action.type,
        desc: action.desc,
        extra: action.extra || '',
        config: buildDefaultConfig(action.type),
        varSyntax: VAR_SYNTAX_VERSION,
        x: Math.max(0, pos.x - CARD_WIDTH / 2),
        y: Math.max(0, pos.y - CARD_HEIGHT / 2),
      },
    ]);
  };

  const handleDeleteCard = useCallback((nodeId) => {
    if (nodeId === 'start-node') {
      alert('Không thể xóa Card START mặc định!');
      return;
    }
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setEdges((prev) => prev.filter((e) => e.from !== nodeId && e.to !== nodeId));
    setSelectedEdgeId(null);
  }, []);

  const handlePortOutMouseDown = useCallback((e, nodeId, portType) => {
    e.stopPropagation();
    e.preventDefault();
    setConnectingState({ fromNodeId: nodeId, portType });
    setMousePos(getCanvasMousePos(e));
  }, [getCanvasMousePos]);

  const handleCardMouseUp = useCallback((e, targetNodeId) => {
    const conn = connectingRef.current;
    if (!conn) return;
    e.stopPropagation();
    const { fromNodeId, portType } = conn;

    setNodes((currentNodes) => {
      const targetNode = currentNodes.find((n) => n.id === targetNodeId);
      if (fromNodeId !== targetNodeId && targetNodeId !== 'start-node' && targetNode?.type !== 'SUB_START') {
        setEdges((prev) => [
          ...prev.filter((edge) => !(edge.from === fromNodeId && edge.fromPort === portType)),
          {
            id: `edge-${fromNodeId}-${portType}-${targetNodeId}`,
            from: fromNodeId,
            fromPort: portType,
            to: targetNodeId,
          },
        ]);
      }
      return currentNodes;
    });
    setConnectingState(null);
    setHoveredNodeId(null);
  }, []);

  const handleDeleteEdge = useCallback((edgeId) => {
    setEdges((prev) => prev.filter((e) => e.id !== edgeId));
    setSelectedEdgeId(null);
  }, []);
  // Phím Delete/Backspace xóa dây đang chọn (không áp dụng khi đang gõ trong ô nhập)
  useEffect(() => {
    if (!selectedEdgeId) return undefined;
    const onKey = (ev) => {
      if (ev.target.closest?.('input, textarea, select')) return;
      if (ev.key === 'Delete' || ev.key === 'Backspace') handleDeleteEdge(selectedEdgeId);
      if (ev.key === 'Escape') setSelectedEdgeId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedEdgeId, handleDeleteEdge]);

  const handleCardEnter = useCallback((id) => {
    if (connectingRef.current) setHoveredNodeId(id);
  }, []);
  const handleCardLeave = useCallback(() => {
    if (connectingRef.current) setHoveredNodeId(null);
  }, []);

  const handleMouseDownCanvas = (e) => {
    if (e.target.dataset.type === 'canvas') {
      setSelectedEdgeId(null);
      setIsPanning(true);
      setStartPan({ x: e.clientX - transform.x, y: e.clientY - transform.y });
      if (connectingState) {
        setConnectingState(null);
        setHoveredNodeId(null);
      }
    }
  };

  // Gộp mọi mousemove trong 1 frame thành 1 lần setState (trước đây mỗi event tạo 1 rAF)
  const rafRef = useRef(0);
  const pointerRef = useRef({ clientX: 0, clientY: 0 });
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const handleMouseMove = (e) => {
    pointerRef.current = { clientX: e.clientX, clientY: e.clientY };
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const pt = pointerRef.current;

      if (connectingState) setMousePos(getCanvasMousePos(pt));

      if (isPanning) {
        setTransform((prev) => ({ ...prev, x: pt.clientX - startPan.x, y: pt.clientY - startPan.y }));
      }

      if (draggingNodeId) {
        const pos = getCanvasMousePos(pt);
        setNodes((prev) =>
          prev.map((n) =>
            n.id === draggingNodeId ? { ...n, x: pos.x - dragOffset.x, y: pos.y - dragOffset.y } : n
          )
        );
      }
    });
  };

  const handleMouseUp = () => {
    setIsPanning(false);
    setDraggingNodeId(null);
    if (connectingState) {
      setConnectingState(null);
      setHoveredNodeId(null);
    }
  };

  const handleMouseDownCard = useCallback((e, node) => {
    e.stopPropagation();
    if (connectingRef.current) return;
    const pos = getCanvasMousePos(e);
    setDraggingNodeId(node.id);
    setDragOffset({ x: pos.x - node.x, y: pos.y - node.y });
  }, [getCanvasMousePos]);

  const handleDoubleClickCard = useCallback((e, node) => {
    e.stopPropagation();
    if (node.type === 'START') return;
    setEditingNode(node);
    setNodeFormData({ title: node.title, desc: node.desc, extra: node.extra || '', config: node.config ? JSON.parse(JSON.stringify(node.config)) : null });
  }, []);

  const handleSaveNodeConfig = () => {
    if (!editingNode) return;
    setNodes((prev) =>
      prev.map((n) =>
        n.id === editingNode.id
          ? { ...n, title: nodeFormData.title, desc: nodeFormData.desc, extra: nodeFormData.extra, ...(nodeFormData.config ? { config: nodeFormData.config } : {}) }
          : n
      )
    );
    setEditingNode(null);
  };

  const handleSendChat = async () => {
    if (!inputChat.trim() || aiBusy) return;
    const userMsg = inputChat.trim();
    const history = chatMessages.filter((m) => m.sender === 'user' || m.sender === 'ai').slice(-12)
      .map((m) => ({ role: m.sender === 'user' ? 'user' : 'assistant', content: m.text.slice(0, 12000) }));
    setChatMessages((prev) => [...prev, { sender: 'user', text: userMsg }]);
    setInputChat('');
    setAiBusy(true);
    setAiDraft(null);
    const controller = new AbortController();
    aiRequest.current = controller;
    const timeout = setTimeout(() => controller.abort(), 110000);
    try {
      const options = jsonBody('POST', {
        provider: aiProvider, prompt: userMsg, history,
        current_document: aiUseContext ? buildScenarioDocument({ id: scenarioId, name: scenarioName, nodes, edges, variables }) : null,
      });
      const key = sessionStorage.getItem('admin_api_key');
      if (key) options.headers['X-Admin-Key'] = key;
      const result = await api('/api/v1/ai-scenarios/generate', { ...options, signal: controller.signal });
      if (result.document) {
        const parsed = parseScenarioDocument(result.document);
        const validation = validateScenario(parsed.nodes, parsed.edges, parsed.variables.map((v) => v.name));
        if (validation.errors.length) throw new Error('Bản nháp chưa hợp lệ: ' + validation.errors.join('; '));
        setAiDraft({ parsed: { ...parsed, id: null }, warnings: [...(result.warnings || []), ...validation.warnings] });
      }
      setChatMessages((prev) => [...prev, { sender: 'ai', text: [result.message, ...(result.questions || []).map((q) => '• ' + q)].join('\n') }]);
    } catch (error) {
      setChatMessages((prev) => [...prev, { sender: 'system', text: error.name === 'AbortError' ? 'Đã dừng chờ AI. Bản soạn hiện tại vẫn được giữ.' : error.message }]);
    } finally {
      clearTimeout(timeout);
      aiRequest.current = null;
      setAiBusy(false);
    }
  };

  // ---- Biến: đã lưu (Variable Manager) và chưa lưu (suy ra từ các card, mất theo khi xóa/sửa card) ----
  const savedVarNames = useMemo(() => variables.map((v) => v.name), [variables]);
  const canvasIssues = useMemo(() => {
    const issues = executionIssues(nodes, edges);
    nodes.forEach((node) => {
      validateScenario([node], [], savedVarNames).errors.forEach((message) => issues.push({ nodeId: node.id, message }));
    });
    return issues;
  }, [nodes, edges, savedVarNames]);
  const canvasIssuesByNode = useMemo(() => {
    const map = new Map();
    canvasIssues.forEach((issue) => { if (!map.has(issue.nodeId)) map.set(issue.nodeId, []); map.get(issue.nodeId).push(issue.message); });
    return map;
  }, [canvasIssues]);
  const unsavedVarNames = useMemo(() => {
    const set = new Set();
    nodes.forEach((n) => getNodeTargetVars(n).forEach((name) => {
      if (VAR_NAME_RE.test(name) && !savedVarNames.includes(name)) set.add(name);
    }));
    return [...set];
  }, [nodes, savedVarNames]);
  // Các card Tách văn bản khác (để "Sao chép cấu trúc"); sau khi chép, hai card độc lập
  const splitCards = useMemo(
    () => nodes.filter((n) => n.type === 'SPLIT_TEXT' && n.config && n.config.mode !== 'characters' && n.id !== editingNode?.id)
      .map((n) => ({ id: n.id, title: n.title, fields: n.config.fields || [] })),
    [nodes, editingNode]
  );
  const subroutineList = useMemo(
    () => nodes.filter((n) => n.type === 'SUB_START' && n.config?.name).map((n) => ({ name: n.config.name, title: n.title, desc: n.config.desc })),
    [nodes]
  );
  const varContextValue = useMemo(() => ({ saved: savedVarNames, unsaved: unsavedVarNames, splitCards, scenarioList, subroutineList }), [savedVarNames, unsavedVarNames, splitCards, scenarioList, subroutineList]);

  // ---- Tài liệu hiện tại & trạng thái "chưa lưu" ----
  const currentSnapshot = useMemo(
    () => JSON.stringify(buildScenarioDocument({ id: scenarioId, name: scenarioName, nodes, edges, variables })),
    [scenarioId, scenarioName, nodes, edges, variables]
  );
  const isDirty = currentSnapshot !== savedSnapshot;
  // Kịch bản mới chưa đụng gì thì bỏ đi cũng không mất dữ liệu: không hỏi xác nhận
  const isBlankDraft = useMemo(
    () => scenarioId === null && currentSnapshot === JSON.stringify(buildScenarioDocument({ id: null, name: scenarioName, nodes: [makeStartNode()], edges: [], variables: DEFAULT_VARIABLES })),
    [scenarioId, scenarioName, currentSnapshot]
  );
  const confirmDiscard = () => !isDirty || isBlankDraft || window.confirm('Kịch bản hiện tại có thay đổi chưa lưu. Bỏ thay đổi và tiếp tục?');

  const applyScenario = useCallback((parsed, { markSaved = true } = {}) => {
    setNodes(parsed.nodes);
    setEdges(parsed.edges);
    setVariables(ensureSystemVariables(parsed.variables));
    setScenarioId(parsed.id);
    setScenarioName(parsed.name);
    setSelectedEdgeId(null);
    setEditingNode(null);
    setConnectingState(null);
    setTransform({ x: 100, y: 100, zoom: 1 });
    setSavedSnapshot(markSaved ? JSON.stringify(buildScenarioDocument(parsed)) : null);
  }, []);

  const openScenario = useCallback(async (id, mode) => {
    setIsScenarioLoading(true);
    try {
      const parsed = parseScenarioDocument({ ...(await scenarioStore.get(mode, id)), id });
      // Kịch bản định dạng cũ vừa được nâng cấp: để ở trạng thái "chưa lưu" để người dùng lưu lại bản mới
      applyScenario(parsed, { markSaved: parsed.notes.length === 0 });
      parsed.notes.forEach((n) => addLog('info', `[Migrate] ${n}`));
      try { localStorage.setItem(SCENARIO_LAST_KEY, String(id)); } catch { /* bỏ qua */ }
      addLog('info', `Đã mở kịch bản "${parsed.name}".`);
    } catch (err) {
      addLog('error', `Không mở được kịch bản: ${err.message}`);
      setIsLogsOpen(true);
    } finally {
      setIsScenarioLoading(false);
    }
  }, [applyScenario, addLog]);

  // Mở tab Kịch bản: tải danh sách rồi mở kịch bản dùng gần nhất
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { mode, items, reason } = await scenarioStore.list();
      if (cancelled) return;
      setStorageMode(mode);
      setScenarioList(items);
      if (mode === 'local') {
        addLog('warning', `Server chưa có API kịch bản (${reason}). Kịch bản được lưu trong trình duyệt này; app Android sẽ KHÔNG thấy chúng.`);
      }
      let last = null;
      try { last = localStorage.getItem(SCENARIO_LAST_KEY); } catch { /* bỏ qua */ }
      const target = items.find((i) => i.id === last) || items[0];
      if (target) await openScenario(target.id, mode);
      else setIsScenarioLoading(false);
    })();
    return () => { cancelled = true; };
  }, [openScenario, addLog]);

  const handleSelectScenario = (value) => {
    if (value === '__new__' || value === scenarioId || !confirmDiscard()) return;
    openScenario(value, storageMode);
  };
  const handleCreateScenario = () => {
    const name = (newScenarioDraft || '').trim();
    if (!name || !confirmDiscard()) return;
    if (scenarioList.some((item) => String(item.name || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
      addLog('error', `Tên kịch bản đã tồn tại: "${name}"`);
      setIsLogsOpen(true);
      return;
    }
    applyScenario({ id: null, name, nodes: [makeStartNode()], edges: [], variables: DEFAULT_VARIABLES.map((v) => ({ ...v })) }, { markSaved: false });
    setNewScenarioDraft(null);
  };

  const handleRenameScenario = async () => {
    const name = (renameScenarioDraft || '').trim();
    if (!name || scenarioId === null || isSaving) return;
    if (scenarioList.some((item) => String(item.id) !== String(scenarioId) && String(item.name || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
      addLog('error', `Tên kịch bản đã tồn tại: "${name}"`);
      setIsLogsOpen(true);
      return;
    }
    setIsSaving(true);
    try {
      const renamed = await scenarioStore.rename(storageMode, scenarioId, name);
      setScenarioName(renamed.name);
      setScenarioList((prev) => prev.map((item) => item.id === scenarioId ? { ...item, name: renamed.name, updatedAt: new Date().toISOString() } : item));
      setSavedSnapshot(JSON.stringify(buildScenarioDocument({ id: scenarioId, name: renamed.name, nodes, edges, variables })));
      setRenameScenarioDraft(null);
      addLog('info', `Đã đổi tên kịch bản thành "${renamed.name}".`);
    } catch (err) {
      addLog('error', `Không đổi được tên kịch bản: ${err.message}`);
      setIsLogsOpen(true);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteScenario = async () => {
    if (scenarioId === null || isSaving || isDeleting || isScenarioLoading) return;
    const warning = `Xóa kịch bản "${scenarioName}"? Các thiết bị và cấu hình mặc định dùng kịch bản này sẽ được bỏ gán. ${isDirty ? 'Thay đổi chưa lưu cũng sẽ bị bỏ. ' : ''}Lượt chờ/đang chạy hoặc kịch bản còn được gọi từ kịch bản khác sẽ chặn xóa.`;
    if (!window.confirm(warning)) return;
    setIsDeleting(true);
    try {
      await scenarioStore.remove(storageMode, scenarioId);
      const remaining = scenarioList.filter((item) => String(item.id) !== String(scenarioId));
      setScenarioList(remaining);
      try { localStorage.removeItem(SCENARIO_LAST_KEY); } catch { }
      applyScenario({ id: null, name: NEW_SCENARIO_NAME, nodes: [makeStartNode()], edges: [], variables: DEFAULT_VARIABLES });
      addLog('info', `Đã xóa kịch bản "${scenarioName}".`);
      if (remaining.length) await openScenario(remaining[0].id, storageMode);
    } catch (err) {
      addLog('error', `Không xóa được kịch bản: ${err.message}`);
      setIsLogsOpen(true);
      window.alert(`Không xóa được kịch bản: ${err.message}`);
    } finally { setIsDeleting(false); }
  };

  const updateVariable = (index, patch) => {
    const current = variables[index];
    if (current && SYSTEM_VARIABLE_NAMES.has(current.name)) return;
    if (patch.name && SYSTEM_VARIABLE_NAMES.has(patch.name)) {
      addLog('warning', 'Tên này dành cho biến mặc định do Android nạp khi chạy.');
      return;
    }
    if (current && patch.name !== undefined && patch.name !== current.name && VAR_NAME_RE.test(patch.name)) {
      const escaped = current.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const ref = new RegExp(`\\{\\{${escaped}\\}\\}`, 'g');
      setNodes((prev) => prev.map((node) => ({ ...node, config: node.config ? mapStrings(node.config, (value) => value.replace(ref, `{{${patch.name}}}`)) : node.config })));
    }
    setVariables((prev) => prev.map((item, i) => i === index ? { ...item, ...patch } : item));
  };
  const deleteVariable = (index) => {
    const variable = variables[index];
    if (!variable) return;
    if (SYSTEM_VARIABLE_NAMES.has(variable.name)) return;
    if (window.confirm(`Xóa biến ${variable.name}? Các card đang tham chiếu sẽ cần được gán lại hoặc tạo lại biến khi lưu.`)) {
      setVariables((prev) => prev.filter((_, i) => i !== index));
    }
  };
  const addVariable = () => {
    const used = new Set(variables.map((item) => item.name));
    let i = 1;
    while (used.has(`NEW_VAR${i}`)) i += 1;
    setVariables((prev) => [...prev, { name: `NEW_VAR${i}`, type: 'Static', value: '' }]);
  };
  const syncSystemVariables = () => {
    const existing = new Set(variables.map((item) => item.name));
    const missing = SYSTEM_VARIABLE_DEFAULTS.filter((sv) => !existing.has(sv.name)).map((sv) => ({
      name: sv.name,
      type: sv.type,
      value: sv.value,
    }));
    if (missing.length === 0) {
      addLog('info', 'Kịch bản đã có đầy đủ các biến hệ thống mặc định.');
      return;
    }
    setVariables((prev) => [...prev, ...missing]);
    addLog('info', `Đã nạp ${missing.length} biến hệ thống mặc định vào kịch bản.`);
  };

  // Lưu kịch bản: kiểm tra -> tạo biến mới -> ghi vào kho (server hoặc cục bộ)
  const handleSaveScenario = async () => {
    if (isSaving || isDeleting || isScenarioLoading) return;
    const invalidVariables = variables.filter((v) => !VAR_NAME_RE.test(String(v.name || '').trim()));
    const variableNames = variables.map((v) => String(v.name || '').trim()).filter(Boolean);
    const duplicateVariables = variableNames.filter((name, index) => variableNames.indexOf(name) !== index);
    if (invalidVariables.length || duplicateVariables.length) {
      if (invalidVariables.length) addLog('error', 'Có biến có tên không hợp lệ. Tên biến chỉ gồm chữ, số, dấu gạch dưới và phải có ít nhất một chữ cái.');
      if (duplicateVariables.length) addLog('error', `Tên biến bị trùng: ${[...new Set(duplicateVariables)].join(', ')}`);
      setIsLogsOpen(true);
      return;
    }
    const { errors, warnings } = validateScenario(nodes, edges, savedVarNames);
    warnings.forEach((w) => addLog('warning', w));
    if (errors.length) {
      errors.forEach((er) => addLog('error', er));
      addLog('error', `Không thể lưu kịch bản: ${errors.length} lỗi.`);
      setIsLogsOpen(true);
      return;
    }
    const newVars = unsavedVarNames.map((name) => ({ name, type: UNSAVED_VAR_TYPE, value: '' }));
    const finalVars = [...variables, ...newVars];
    const name = scenarioName.trim() || NEW_SCENARIO_NAME;
    setIsSaving(true);
    try {
      const saved = await scenarioStore.save(storageMode, buildScenarioDocument({ id: scenarioId, name, nodes, edges, variables: finalVars }));
      if (newVars.length) {
        setVariables(finalVars);
        addLog('info', `Đã tạo ${newVars.length} biến mới: ${newVars.map((v) => `{{${v.name}}}`).join(', ')}`);
      }
      setScenarioId(saved.id);
      setScenarioName(name);
      setSavedSnapshot(JSON.stringify(buildScenarioDocument({ id: saved.id, name, nodes, edges, variables: finalVars })));
      setScenarioList((prev) => [{ id: saved.id, name, updatedAt: saved.updatedAt }, ...prev.filter((i) => i.id !== saved.id)]);
      try { localStorage.setItem(SCENARIO_LAST_KEY, saved.id); } catch { /* bỏ qua */ }
      addLog('info', `Đã lưu kịch bản "${name}" ${storageMode === 'server' ? 'lên server' : 'trong trình duyệt'}${warnings.length ? ` (${warnings.length} cảnh báo)` : ''}.`);
      if (warnings.length) setIsLogsOpen(true);
    } catch (err) {
      addLog('error', `Không lưu được kịch bản: ${err.message}`);
      setIsLogsOpen(true);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunScenario = async () => {
    if(isDispatching || isSaving || isDeleting || isScenarioLoading) return;
    setIsLogsOpen(true);
    if(storageMode !== 'server') { addLog('error', 'Chuyển kho lưu sang server để chạy trên Android.'); return; }
    const { errors } = validateScenario(nodes, edges, savedVarNames);
    if(errors.length) { errors.forEach((error) => addLog('error', error)); return; }
    const blockingIssues = executionIssues(nodes, edges);
    if (blockingIssues.length) { blockingIssues.forEach((issue) => addLog('error', `[${issue.nodeId}] ${issue.message}`)); addLog('error', 'Chưa gửi tới Android. Sửa các card đánh dấu đỏ trước khi chạy.'); return; }
    setIsDispatching(true);
    try {
      const devices = await api('/api/v1/device/list');
      if(!devices.length) throw new Error('Chưa có thiết bị Android đăng ký.');
      const deviceId = window.prompt('Nhập device_id cần chạy (Accessibility phải bật):\n' + devices.map((d) => d.device_id + ' — ' + d.device_name).join('\n'), devices[0].device_id);
      if(!deviceId) return;
      if(!devices.some((d) => d.device_id === deviceId)) throw new Error('device_id không tồn tại.');
      const finalVars = [...variables, ...unsavedVarNames.map((name) => ({ name, type: UNSAVED_VAR_TYPE, value: '' }))];
      const name = scenarioName.trim() || NEW_SCENARIO_NAME;
      const saved = await scenarioStore.save('server', buildScenarioDocument({ id: scenarioId, name, nodes, edges, variables: finalVars }));
      setScenarioId(saved.id); setScenarioName(name); setVariables(finalVars);
      setSavedSnapshot(JSON.stringify(buildScenarioDocument({ id: saved.id, name, nodes, edges, variables: finalVars })));
      setScenarioList((previous) => [{ id: saved.id, name, updatedAt: saved.updatedAt }, ...previous.filter((item) => item.id !== saved.id)]);
      const options = jsonBody('POST', { device_id: deviceId, scenario_id: Number(saved.id) });
      const adminKey = sessionStorage.getItem('admin_api_key');
      if(adminKey) options.headers['X-Admin-Key'] = adminKey;
      const run = await api('/api/v1/runs/start', options);
      setActiveRunId(run.id);
      addLog('info', 'Đã gửi lượt chạy ' + run.id + ' cho ' + deviceId + '. Đang chờ app nhận.');
      // Status is server acknowledgement, never a browser simulation.
      let attentionShown = false;
      for(let i=0; i<200; i++) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const state = await api('/api/v1/runs/' + run.id);
        if (state.needs_attention && !attentionShown) {
          attentionShown = true;
          addLog('error', 'Thiết bị đã ngừng gửi heartbeat. Kiểm tra điện thoại; hệ thống giữ lượt chạy để tránh thực thi trùng. Có thể hủy lượt sau khi xác nhận máy đã dừng.');
        }
        if(['SUCCEEDED','FAILED','CANCELLED'].includes(state.status)) {
          addLog(state.status === 'SUCCEEDED' ? 'info' : 'error', state.status + ': ' + state.message);
          return;
        }
        if(i === 9 && state.status === 'QUEUED') addLog('warning', 'App chưa nhận: kiểm tra địa chỉ server, kết nối và quyền Accessibility. Run ID: ' + run.id);
      }
      addLog('warning', 'Lượt chạy chưa kết thúc sau 10 phút. Tra cứu /api/v1/runs/' + run.id + '; dùng DELETE để hủy nếu cần.');
    } catch(error) { addLog('error', 'Không chạy được: ' + error.message); }
    finally { setIsDispatching(false); setActiveRunId(null); }
  };

  const handleCancelRun = async () => {
    if(!activeRunId) return;
    try {
      const key = sessionStorage.getItem('admin_api_key');
      await api('/api/v1/runs/' + activeRunId, { method: 'DELETE', headers: key ? { 'X-Admin-Key': key } : {} });
      addLog('info', 'Đã gửi yêu cầu hủy; app kiểm tra trong chu kỳ nhận lệnh tiếp theo.');
    } catch(error) { addLog('error', error.message); }
  };

  const handleLoadExample = async () => {
    if(nodes.length > 1 && !window.confirm('Thay bản đang sửa bằng mẫu E2E? Lưu bản hiện tại trước nếu cần.')) return;
    try {
      const parsed = parseScenarioDocument(await api('/api/v1/scenario/example/e2e'));
      setScenarioId(null); setScenarioName(parsed.name); setNodes(parsed.nodes); setEdges(parsed.edges); setVariables(parsed.variables);
      addLog('info', 'Đã nạp mẫu: HTTP → 4 vòng → hàm con → kiểm tra sum=6 → E2E_OK → END.');
    } catch(error) { addLog('error', error.message); setIsLogsOpen(true); }
  };

  const fileInputRef = useRef(null);

  // Xuất kịch bản hiện tại thành file JSON và tự động tải về máy
  const handleExportScenario = () => {
    try {
      const finalVars = [...variables, ...unsavedVarNames.map((name) => ({ name, type: UNSAVED_VAR_TYPE, value: '' }))];
      const name = scenarioName.trim() || NEW_SCENARIO_NAME;
      const doc = buildScenarioDocument({ id: scenarioId, name, nodes, edges, variables: finalVars });
      const jsonStr = JSON.stringify(doc, null, 2) + '\n';
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = name.replace(/[/\\?%*:|"<>]/g, '_').replace(/\s+/g, '_') || 'kich_ban';
      a.href = url;
      a.download = `${safeName}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      addLog('info', `Đã xuất kịch bản "${name}" thành file ${safeName}.json và tải về máy.`);
    } catch (err) {
      addLog('error', `Lỗi khi xuất kịch bản: ${err.message}`);
      setIsLogsOpen(true);
    }
  };

  // Nhập kịch bản từ file JSON đã lưu trên máy
  const handleImportScenarioFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!confirmDiscard()) {
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target.result);
        const parsed = parseScenarioDocument(json);
        applyScenario({ ...parsed, id: null }, { markSaved: false });
        addLog('info', `Đã nạp kịch bản "${parsed.name}" từ file ${file.name}. Hãy bấm "Lưu & Phát Hành" để ghi vào hệ thống.`);
      } catch (err) {
        addLog('error', `Không thể nạp file JSON: ${err.message}`);
        setIsLogsOpen(true);
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  // Tra cứu node O(1) + chỉ tính lại dây khi nodes/edges đổi (không tính lại khi pan/zoom)
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const edgeElements = useMemo(
    () =>
      edges.map((edge) => {
        const fromNode = nodeMap.get(edge.from);
        const toNode = nodeMap.get(edge.to);
        if (!fromNode || !toNode) return null;

        const port = edge.fromPort || 'TRUE';
        const def = getPortDef(port);
        const sp = getPortCoordinates(fromNode, port);
        const ep = getPortCoordinates(toNode, 'IN');
        const fromBottom = def.side === 'bottom';
        const d = edgePath(sp, ep, fromBottom);
        const selected = selectedEdgeId === edge.id;
        const mid = selected ? edgeMidpoint(sp, ep, fromBottom) : null;
        return (
          <g key={edge.id}>
            {/* vùng bấm rộng, trong suốt: bấm vào dây để chọn */}
            <path
              d={d}
              fill="none"
              stroke="transparent"
              strokeWidth="18"
              style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); setSelectedEdgeId(edge.id); }}
            />
            <path
              d={d}
              fill="none"
              stroke={def.stroke}
              strokeWidth={selected ? 4.5 : 2.5}
              strokeDasharray={selected ? undefined : '6 4'}
              style={{ pointerEvents: 'none' }}
            />
            {selected && (
              <g
                transform={`translate(${mid.x} ${mid.y})`}
                style={{ pointerEvents: 'all', cursor: 'pointer' }}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); handleDeleteEdge(edge.id); }}
              >
                <title>Xóa dây này</title>
                <circle r="13" fill="#0F172A" stroke="#EF4444" strokeWidth="2" />
                <path d="M -5 -5 L 5 5 M 5 -5 L -5 5" stroke="#EF4444" strokeWidth="2.5" strokeLinecap="round" />
              </g>
            )}
          </g>
        );
      }),
    [edges, nodeMap, selectedEdgeId, handleDeleteEdge]
  );


  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100 overflow-hidden relative select-none">
      {/* HEADER BAR */}
      <header className="h-[60px] border-b border-slate-800 bg-slate-900/90 px-4 flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Mở menu" aria-controls="main-navigation" onClick={onOpenMobileMenu} className="md:hidden p-1.5 text-slate-300 hover:bg-slate-800 rounded-lg">
            <Menu size={20} />
          </button>
          <span 
            className="font-extrabold text-cyan-400 tracking-wider flex items-center gap-1.5 text-sm md:text-base cursor-pointer hover:opacity-80 transition select-none"
            onClick={() => setIsActionLibraryOpen(!isActionLibraryOpen)}
            title="Thu nhỏ/Mở rộng thư viện"
          >
            <Zap size={18} className="text-yellow-400 fill-yellow-400" /> ⚡ AUTO-ASS
          </span>
          <div className="h-4 w-[1px] bg-slate-700 hidden sm:block"></div>
          
          <select
            aria-label="Chọn kịch bản"
            value={scenarioId ?? '__new__'}
            onChange={(e) => handleSelectScenario(e.target.value)}
            disabled={isScenarioLoading || isDeleting}
            className="max-w-[40vw] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs md:text-sm font-semibold text-slate-200 outline-none focus:border-cyan-500 select-text"
          >
            {scenarioId === null && <option value="__new__">{scenarioName} (chưa lưu)</option>}
            {scenarioList.map((sc) => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
          </select>
          <button
            onClick={() => setNewScenarioDraft('')}
            disabled={isScenarioLoading || isDeleting}
            className="p-1 text-cyan-400 hover:bg-slate-800 rounded-lg disabled:opacity-40"
            title="Tạo kịch bản mới"
          >
            <PlusCircle size={16} />
          </button>
          <button
            onClick={() => scenarioId !== null && setRenameScenarioDraft(scenarioName)}
            disabled={isScenarioLoading || isDeleting || scenarioId === null}
            className="p-1 text-cyan-400 hover:bg-slate-800 rounded-lg disabled:opacity-40"
            title="Đổi tên kịch bản đang mở"
          >
            <Edit2 size={15} />
          </button>

          <button onClick={handleDeleteScenario} disabled={isScenarioLoading || isDeleting || isSaving || isDispatching || scenarioId === null}
            aria-label="Xóa kịch bản đang mở" title="Xóa kịch bản đang mở" className="p-1 text-red-400 hover:bg-red-950 rounded-lg disabled:opacity-40">
            <Trash2 size={15} />
          </button>

          <button
            onClick={handleExportScenario}
            disabled={isScenarioLoading}
            className="p-1 text-cyan-400 hover:bg-slate-800 rounded-lg disabled:opacity-40"
            title="Tải kịch bản về máy (.json)"
            aria-label="Tải kịch bản về máy"
          >
            <Download size={15} />
          </button>

          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[11px] border px-2 py-0.5 rounded-full font-medium ${
              isScenarioLoading ? 'bg-slate-500/10 text-slate-300 border-slate-500/30'
              : isDirty ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30'
              : 'bg-green-500/10 text-green-400 border-green-500/30'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isScenarioLoading ? 'bg-slate-400' : isDirty ? 'bg-yellow-400' : 'bg-green-400'}`}></span>
            {isScenarioLoading ? 'Đang tải...' : isDirty ? 'Chưa lưu' : 'Đã lưu'}
          </span>
          <span
            className={`hidden md:inline-flex text-[11px] border px-2 py-0.5 rounded-full ${storageMode === 'server' ? 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10' : 'text-orange-300 border-orange-500/30 bg-orange-500/10'}`}
            title={storageMode === 'server' ? 'Kịch bản lưu trên server, app Android dùng chung' : 'Server chưa có API kịch bản: lưu trong trình duyệt này, app Android không thấy'}
          >
            {storageMode === 'server' ? 'Server' : 'Cục bộ'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button 
            onClick={() => setIsVarManagerOpen(true)}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Variable size={14} className="text-purple-400" /> <span className="hidden sm:inline">Quản Lý Biến</span>
          </button>

          <div className="hidden lg:flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-400 font-mono mr-2">
            <button onClick={() => setTransform((p) => ({ ...p, zoom: Math.min(2.5, p.zoom + 0.1) }))} className="px-1.5 hover:text-white">+</button>
            <span>{Math.round(transform.zoom * 100)}%</span>
            <button onClick={() => setTransform((p) => ({ ...p, zoom: Math.max(0.3, p.zoom - 0.1) }))} className="px-1.5 hover:text-white">-</button>
            <button onClick={() => setTransform({ x: 100, y: 100, zoom: 1 })} className="ml-1 text-[10px] text-cyan-400 hover:underline">Reset</button>
          </div>

          <button onClick={handleRunScenario} disabled={isDispatching || isSaving || isDeleting || isScenarioLoading} className="px-2.5 py-1.5 bg-green-600 hover:bg-green-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition disabled:opacity-50">
            <Play size={13} fill="currentColor" /> <span className="hidden sm:inline">▶️ Chạy Android</span>
          </button>

          <button onClick={handleLoadExample} className="px-2 py-1.5 rounded-lg border border-slate-700 text-xs">Mẫu E2E</button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImportScenarioFile}
            accept=".json,application/json"
            className="hidden"
          />

          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isScenarioLoading || isSaving}
            title="Nhập kịch bản từ file JSON trên máy"
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <Upload size={13} /> <span className="hidden sm:inline">Nhập JSON</span>
          </button>

          <button
            onClick={handleExportScenario}
            disabled={isScenarioLoading}
            title="Xuất kịch bản thành file JSON và tự động tải về máy"
            className="px-2.5 py-1.5 bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/60 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <Download size={13} /> <span className="hidden sm:inline">Xuất JSON</span>
          </button>
          {activeRunId && <button onClick={handleCancelRun} className="px-2 py-1.5 rounded-lg bg-red-700 text-xs">Dừng lượt chạy</button>}

          <button onClick={handleSaveScenario} disabled={isSaving || isDeleting || isScenarioLoading} className="px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition disabled:opacity-60 disabled:cursor-not-allowed">
            <Save size={13} /> <span className="hidden sm:inline">{isSaving ? 'Đang lưu...' : '💾 Lưu & Phát Hành'}</span>
          </button>

          <button 
            onClick={() => setIsAiOpen(!isAiOpen)}
            className={`p-1.5 rounded-lg border transition ${isAiOpen ? 'bg-purple-600/20 border-purple-500 text-purple-300' : 'border-slate-700 text-slate-400 hover:bg-slate-800'}`}
          >
            <Bot size={18} />
          </button>
        </div>
      </header>

      {/* WORKSPACE */}
      <div className="flex-1 flex min-h-0 relative">
        {/* SIDEBAR THƯ VIỆN CHỨC NĂNG */}
        <div className={`bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 z-20 transition-all duration-300 ${isActionLibraryOpen ? 'w-72' : 'w-10'}`}>
          <div className="p-3 border-b border-slate-800 flex justify-between items-center bg-slate-950/60">
            {isActionLibraryOpen && <span className="text-xs font-bold text-slate-200">🛠 Thư Viện Card Chức Năng</span>}
            <button onClick={() => setIsActionLibraryOpen(!isActionLibraryOpen)} className="p-1 text-slate-400 hover:text-slate-200">
              {isActionLibraryOpen ? <ChevronUp size={16} className="-rotate-90" /> : <ChevronDown size={16} className="-rotate-90" />}
            </button>
          </div>

          {isActionLibraryOpen && (
            <div className="p-2 space-y-3 overflow-y-auto flex-1 text-xs">
              {ACTION_GROUPS.map(({ name: groupName, actions }) => (
                <div key={groupName} className="space-y-1">
                  <p className="text-[11px] font-bold text-slate-400 px-1 uppercase tracking-wider">{groupName}</p>
                  {actions.map((action) => {
                    const theme = CARD_THEMES[action.category] || CARD_THEMES.UI;
                    return (
                      <div 
                        key={action.type} 
                        draggable
                        onDragStart={(e) => handleDragStartAction(e, action)}
                        className={`p-2 bg-slate-950 hover:bg-slate-800/80 rounded-lg border-l-4 ${theme.border} border-y border-r border-slate-800 cursor-grab active:cursor-grabbing transition group`}
                      >
                        <p className={`font-semibold ${theme.headerText}`}>{action.title}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">{action.desc}</p>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* CANVAS WORKSPACE */}
        <div 
          ref={canvasRef}
          id="flow-canvas-container"
          data-type="canvas"
          onMouseDown={handleMouseDownCanvas}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDropCanvas}
          className={`flex-1 bg-slate-950 relative overflow-hidden flex flex-col justify-between ${
            isPanning ? 'cursor-grabbing' : connectingState ? 'cursor-crosshair' : 'cursor-grab'
          }`}
        >
          {connectingState && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 bg-purple-600/90 backdrop-blur text-white text-xs px-4 py-1.5 rounded-full shadow-lg font-medium flex items-center gap-2 animate-pulse">
              <span>🧲 Đang kéo dây từ cổng <b>{getPortDef(connectingState.portType).label || 'TIẾP THEO'}</b>... Thả vào thân Card khác để nối!</span>
            </div>
          )}

          {canvasIssues.length > 0 && <details className="absolute top-3 left-3 z-30 max-w-sm max-h-60 overflow-auto rounded-lg border border-red-500 bg-slate-950/95 p-2 text-xs text-red-300">
            <summary className="cursor-pointer font-semibold">{canvasIssues.length} vấn đề cần sửa — card được đánh dấu đỏ</summary>
            {canvasIssues.map((issue, index) => <button key={index} className="block text-left py-1 hover:text-white" onClick={() => { const node = nodeMap.get(issue.nodeId); if (node) setTransform({ x: 80 - node.x * transform.zoom, y: 80 - node.y * transform.zoom, zoom: transform.zoom }); }}>{nodeMap.get(issue.nodeId)?.title || issue.nodeId}: {issue.message}</button>)}
          </details>}

          {/* Grid Dots Background */}
          <div 
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: 'radial-gradient(#38bdf8 1.2px, transparent 1.2px)',
              backgroundSize: `${24 * transform.zoom}px ${24 * transform.zoom}px`,
              backgroundPosition: `${transform.x}px ${transform.y}px`,
              opacity: 0.25
            }}
          />

          {/* LAYER CARDS & SVG EDGES */}
          <div 
            className="absolute inset-0 pointer-events-none"
            style={{
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.zoom})`,
              transformOrigin: '0 0',
              willChange: isPanning || draggingNodeId ? 'transform' : 'auto'
            }}
          >
            {/* SVG EDGES VẼ TỌA ĐỘ TÂM CHUẨN NỐI ĐÚNG NÚT */}
            <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none">
              {edgeElements}

              {/* Dây nối xem trước bám chính xác theo trỏ chuột */}
              {connectingState && nodeMap.get(connectingState.fromNodeId) && (() => {
                const startPos = getPortCoordinates(nodeMap.get(connectingState.fromNodeId), connectingState.portType);
                const def = getPortDef(connectingState.portType);
                return (
                  <path
                    d={edgePath(startPos, mousePos, def.side === 'bottom')}
                    fill="none"
                    stroke={def.stroke}
                    strokeWidth="3"
                    strokeDasharray="4 4"
                  />
                );
              })()}
            </svg>

            {nodes.map((node) => (
              <FlowNode
                key={node.id}
                node={node}
                issues={canvasIssuesByNode.get(node.id) || EMPTY_CARD_ISSUES}
                isDragging={draggingNodeId === node.id}
                isHovered={hoveredNodeId === node.id && connectingState?.fromNodeId !== node.id && node.type !== 'START' && node.type !== 'SUB_START'}
                onMouseDown={handleMouseDownCard}
                onMouseUp={handleCardMouseUp}
                onDoubleClick={handleDoubleClickCard}
                onEnter={handleCardEnter}
                onLeave={handleCardLeave}
                onDelete={handleDeleteCard}
                onPortDown={handlePortOutMouseDown}
              />
            ))}
          </div>

          {/* LIVE LOGS BOTTOM */}
          <div className={`border-t border-slate-800 bg-slate-900/95 transition-all duration-300 shrink-0 z-20 ${isLogsOpen ? 'h-[140px]' : 'h-8'}`}>
            <div className="h-8 px-4 bg-slate-950/80 border-b border-slate-800 flex justify-between items-center text-xs font-mono text-slate-400">
              <span className="flex items-center gap-2">
                <Terminal size={14} className="text-green-400" /> Nhật ký trình soạn & trạng thái lượt chạy
              </span>
              <button onClick={() => setIsLogsOpen(!isLogsOpen)} className="hover:text-slate-200">
                {isLogsOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </button>
            </div>

            {isLogsOpen && (
              <div className="p-3 h-[108px] overflow-y-auto font-mono text-xs space-y-1 bg-slate-950/90">
                {logs.map((log, index) => (
                  <div key={index} className="flex gap-2">
                    <span className="text-slate-500">[{log.time}]</span>
                    <span className={log.type === 'error' ? 'text-red-400' : log.type === 'warning' ? 'text-yellow-400' : 'text-green-400'}>
                      {log.text}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* AI SIDEBAR */}
        {isAiOpen && (
          <aside className="w-full md:w-[360px] bg-slate-900 border-l border-slate-800 flex flex-col shrink-0 absolute md:static inset-y-0 right-0 z-30 shadow-2xl">
            <div className="p-3 border-b border-slate-800 flex justify-between items-center bg-slate-950/50">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-purple-400" />
                <span className="text-xs md:text-sm font-bold text-slate-200">AI Scenario Builder</span>
              </div>
              <button onClick={() => setIsAiOpen(false)} className="text-slate-400 hover:text-slate-200">
                <X size={16} />
              </button>
            </div>

            <div className="p-3 border-b border-slate-800 text-xs space-y-2">
              <select aria-label="Nhà cung cấp AI" value={aiProvider} disabled={aiBusy} onChange={(e) => { setAiProvider(e.target.value); setAiDraft(null); setChatMessages([]); }} className="w-full p-2 bg-slate-950 rounded border border-slate-700">
                <option value="openai">OpenAI (ChatGPT API)</option><option value="gemini">Google Gemini</option>
              </select>
              <p className="text-slate-400">{aiProviders[aiProvider]?.configured ? `Model: ${aiProviders[aiProvider].model}` : 'Cần cấu hình API key và model trên server (AI_SCENARIO_GUIDE.vi.md).'}</p>
              <label className="flex gap-2"><input type="checkbox" checked={aiUseContext} disabled={aiBusy} onChange={(e) => setAiUseContext(e.target.checked)} />Gửi kịch bản hiện tại để AI chỉnh sửa</label>
              <p className="text-slate-400">Yêu cầu và ngữ cảnh đã chọn sẽ gửi tới nhà cung cấp AI. Không nhập mật khẩu/API key. Bản nháp cần xem lại trước khi chạy.</p>
            </div>
            <div className="flex-1 p-3 overflow-y-auto space-y-3 text-xs">
              {chatMessages.map((msg, i) => (
                <div key={i} className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}>
                  {msg.sender === 'system' ? (
                    <div className="p-2 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-400 w-full font-mono">
                      {msg.text}
                    </div>
                  ) : (
                    <div className={`p-2.5 whitespace-pre-wrap rounded-lg max-w-[85%] ${
                      msg.sender === 'user' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-200 border border-slate-700'
                    }`}>
                      {msg.text}
                    </div>
                  )}
                </div>
              ))}
              {aiBusy && <p className="text-purple-300">AI đang soạn kịch bản… <button onClick={() => aiRequest.current?.abort()} className="underline">Dừng chờ</button></p>}
              {aiDraft && <div className="p-3 rounded border border-purple-500 space-y-2">
                <p className="font-bold">Bản nháp: {aiDraft.parsed.name}</p>
                <p>{aiDraft.parsed.nodes.length} node · {aiDraft.parsed.edges.length} dây · {aiDraft.parsed.variables.length} biến</p>
                <details><summary className="cursor-pointer">Xem card và cấu hình</summary><pre className="max-h-64 overflow-auto whitespace-pre-wrap mt-2">{JSON.stringify(aiDraft.parsed, null, 2)}</pre></details>
                {aiDraft.warnings.map((warning, i) => <p key={i} className="text-amber-300">{warning}</p>)}
                <button onClick={() => { if (!confirmDiscard()) return; applyScenario(aiDraft.parsed, { markSaved: false }); setAiDraft(null); addLog('info', '[AI] Đã đưa bản nháp vào trình soạn. Chưa lưu hoặc chạy.'); }} className="px-3 py-2 bg-purple-600 rounded">Đưa vào bản soạn mới</button>
              </div>}
            </div>

            <div className="p-3 border-t border-slate-800 bg-slate-950/60 flex gap-2">
              <input
                type="text"
                maxLength={12000}
                value={inputChat}
                onChange={(e) => setInputChat(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && handleSendChat()}
                placeholder="Yêu cầu AI vẽ kịch bản..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 outline-none focus:border-purple-500"
              />
              <button aria-label="Gửi yêu cầu AI" disabled={aiBusy || !inputChat.trim()} onClick={handleSendChat} className="p-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 rounded-lg text-white transition">
                <Send size={14} />
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* VARIABLE MANAGER MODAL */}
      {isVarManagerOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-sm md:text-base font-bold text-cyan-400 flex items-center gap-2">
                <Variable size={18} className="text-purple-400" /> Bảng Quản Lý Biến Hệ Thống (Variable Manager)
              </h3>
              <button onClick={() => setIsVarManagerOpen(false)} className="text-slate-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Sử dụng cú pháp <code className="text-cyan-300 font-mono">{`{{TEN_BIEN}}`}</code> trực tiếp vào bất kỳ ô nhập liệu nào trên Card.
            </p>

            <div className="overflow-x-auto max-h-64 border border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950 text-slate-400 font-mono">
                    <th className="p-2.5">Tên Biến</th>
                    <th className="p-2.5">Loại Biến</th>
                    <th className="p-2.5">Giá Trị Mặc Định / Nguồn</th>
                    <th className="p-2.5">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono">
                  {variables.map((v, i) => SYSTEM_VARIABLE_NAMES.has(v.name) ? (
                    <tr key={i} className="bg-slate-900/60">
                      <td className="p-2.5 text-cyan-300">{v.name}</td>
                      <td className="p-2.5 text-slate-400">Runtime</td>
                      <td className="p-2.5 text-slate-400">Android tự nạp trước khi chạy{v.value === '[]' ? ' · rỗng: []' : ''}</td>
                      <td className="p-2.5 text-right text-slate-500">Mặc định</td>
                    </tr>
                  ) : (
                    <tr key={i} className="hover:bg-slate-800/30">
                      <td className="p-2.5"><input value={v.name} onChange={(e) => updateVariable(i, { name: e.target.value.replace(/[{}\s]/g, '') })} className="w-full min-w-28 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-cyan-300 font-mono outline-none focus:border-cyan-500" /></td>
                      <td className="p-2.5"><select value={v.type} onChange={(e) => updateVariable(i, { type: e.target.value })} className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 outline-none focus:border-cyan-500"><option value="Static">Static</option><option value="Dynamic Account">Dynamic Account</option><option value="Runtime">Runtime</option></select></td>
                      <td className="p-2.5"><input value={v.value ?? ''} onChange={(e) => updateVariable(i, { value: e.target.value })} className="w-full min-w-36 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-300 font-mono outline-none focus:border-cyan-500" /></td>
                      <td className="p-2.5 text-right"><button onClick={() => deleteVariable(i)} className="p-1 text-red-400 hover:bg-red-500/20 rounded" title="Xóa biến"><Trash2 size={14} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center border-t border-slate-800 pt-3">
              <div className="flex items-center gap-2">
                <button 
                  onClick={addVariable}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 rounded text-xs font-semibold flex items-center gap-1"
                >
                  <PlusCircle size={14} /> Thêm Biến Mới
                </button>
                <button
                  onClick={syncSystemVariables}
                  className="px-3 py-1.5 bg-purple-950/60 hover:bg-purple-900/60 text-purple-300 border border-purple-800 rounded text-xs font-semibold flex items-center gap-1"
                  title="Nạp đầy đủ các biến mặc định (Apps, Accounts, Device, Battery)"
                >
                  <Sparkles size={14} /> Nạp Biến Hệ Thống
                </button>
              </div>
              <button
                onClick={() => setIsVarManagerOpen(false)}
                className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-xs font-semibold"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HỘP THOẠI TẠO KỊCH BẢN MỚI */}
      {newScenarioDraft !== null && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-sm p-5 shadow-2xl space-y-3 text-xs">
            <h3 className="text-sm font-bold text-cyan-400">➕ Tạo kịch bản mới</h3>
            <input
              autoFocus
              value={newScenarioDraft}
              onChange={(e) => setNewScenarioDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleCreateScenario(); }}
              placeholder="Tên kịch bản"
              className={inputCls}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setNewScenarioDraft(null)} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-slate-200">Hủy</button>
              <button onClick={handleCreateScenario} disabled={!newScenarioDraft.trim()} className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 rounded text-white font-semibold disabled:opacity-50">Tạo</button>
            </div>
          </div>
        </div>
      )}

      {renameScenarioDraft !== null && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-sm p-5 shadow-2xl space-y-3 text-xs">
            <h3 className="text-sm font-bold text-cyan-400">Đổi tên kịch bản đang mở</h3>
            <input
              autoFocus
              value={renameScenarioDraft}
              onChange={(e) => setRenameScenarioDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleRenameScenario(); }}
              placeholder="Tên kịch bản"
              className={inputCls}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setRenameScenarioDraft(null)} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-slate-200">Hủy</button>
              <button onClick={handleRenameScenario} disabled={!renameScenarioDraft.trim() || isSaving} className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 rounded text-white font-semibold disabled:opacity-50">Lưu tên</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL SETTING CARD */}
      {editingNode && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-lg max-h-[92dvh] overflow-y-auto p-3 sm:p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-sm md:text-base font-bold text-cyan-400 flex items-center gap-2">
                ⚙️ Cấu Hình Thông Số Card
              </h3>
              <button onClick={() => setEditingNode(null)} className="text-slate-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-medium">Tên Hành Động:</label>
                <input
                  type="text"
                  value={nodeFormData.title}
                  onChange={(e) => setNodeFormData({ ...nodeFormData, title: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-[16px] sm:text-xs text-slate-200 outline-none focus:border-cyan-500 select-text"
                />
              </div>

              {CARD_FORM_SCHEMA[editingNode.type] && nodeFormData.config ? (
                <VarContext.Provider value={varContextValue}>
                  <CardConfigForm
                    schema={CARD_FORM_SCHEMA[editingNode.type]}
                    config={nodeFormData.config}
                    onChange={(cfg) => setNodeFormData((d) => ({ ...d, config: cfg }))}
                  />
                </VarContext.Provider>
              ) : (
                <>
              <div>
                <label className="block text-slate-400 mb-1 font-medium">Mô Tả Lệnh:</label>
                <textarea
                  value={nodeFormData.desc}
                  onChange={(e) => setNodeFormData({ ...nodeFormData, desc: e.target.value })}
                  rows={2}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-[16px] sm:text-xs text-slate-200 outline-none focus:border-cyan-500 select-text"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-medium">Thông Số / Cú Pháp Biến {`{{BIEN}}`}:</label>
                <input
                  type="text"
                  value={nodeFormData.extra}
                  onChange={(e) => setNodeFormData({ ...nodeFormData, extra: e.target.value })}
                  placeholder="Ví dụ: {{USERNAME}}, Delay: 5000ms..."
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-[16px] sm:text-xs text-cyan-300 font-mono outline-none focus:border-cyan-500 select-text"
                />
              </div>
                            </>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-800 pt-3 pb-1 sticky bottom-0 bg-slate-900">
              <button
                onClick={() => setEditingNode(null)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-xs font-semibold"
              >
                Hủy
              </button>
              <button
                onClick={handleSaveNodeConfig}
                className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-xs font-semibold flex items-center gap-1"
              >
                <Check size={14} /> Lưu Cấu Hình
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
