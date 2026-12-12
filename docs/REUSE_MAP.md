# Bản đồ tái sử dụng

| Nguồn dự án gốc | Bản nâng cấp | Phần tái sử dụng |
|---|---|---|
| `src/App.jsx` · App | `src/components/AppShell.jsx` | Sidebar responsive, header, drawer và lớp phủ mobile, lưu trạng thái thu gọn, nút đổi giao diện, vùng cuộn nội dung. |
| `src/App.jsx` · Tailwind slate/cyan | `src/app-shell.css` | Màu nền, viền, chữ, menu đang chọn và trạng thái tương tác. |
| `src/App.jsx` · ScenariosScreen | `src/App.jsx` | Toolbar và canvas riêng. Nút menu mobile chuyển sang callback của App Shell. |
| `src/components/DashboardOverview.jsx` | Cùng đường dẫn | Bố cục thẻ, lưới chỉ số và báo cáo. |
| `index.html`, `src/main.jsx` | Cùng đường dẫn | Vite entry, React root và Tailwind. Cập nhật tiêu đề và nạp stylesheet của App Shell. |

| Nguồn Device Manager | Bản nâng cấp | Phần tái sử dụng |
|---|---|---|
| `src/components/DevicesScreen.jsx` | `src/components/SurveyDevicesScreen.jsx` | Lưới thẻ responsive, huy hiệu trạng thái, nút chỉnh sửa, xóa và mở màn hình giám sát. |
| `src/utils/device-filters.js` | Cùng đường dẫn | Tìm kiếm tên/ID không dấu và lọc trạng thái. |

| Nguồn Profile và Survey Manager | Bản nâng cấp | Phần tái sử dụng |
|---|---|---|
| `src/components/AccountsScreen.jsx` | `src/components/ProfileManager.jsx`, `src/components/ManagerControls.jsx` | Bộ lọc phía trên, bảng cuộn ngang, phân cách dòng, trạng thái màu và thao tác theo dòng. |
| `src/components/VideosScreen.jsx` | `src/components/SurveyManager.jsx`, `src/components/ManagerControls.jsx` | Bố cục bảng quản lý, tìm kiếm, bộ lọc và vùng xem chi tiết. |
| `src/components/SurveyDevicesScreen.jsx` | `src/components/ManagerControls.jsx` | Mẫu hộp thoại native và nhóm nút. |

| Nguồn Scenario Builder | Bản nâng cấp | Phần tái sử dụng |
|---|---|---|
| `src/App.jsx` · FlowNode, CARD_THEMES, getPortCoordinates, edgePath | `src/components/ScenarioBuilder.jsx` dùng trực tiếp qua App | Thẻ node và màu, cổng và đường cong Bézier của canvas. |
| `src/App.jsx` · ScenariosScreen | `src/components/ScenarioBuilder.jsx`, `src/data/scenarios.js` | Mẫu canvas, sửa thuộc tính, nhập/xuất và nhật ký. Bộ node và trình chạy dùng nghiệp vụ khảo sát mô phỏng. |

| Nguồn đóng gói | Bản nâng cấp | Phần tái sử dụng |
|---|---|---|
| `desktop/package.json`, `desktop/launch.cjs`, `desktop/main.cjs` | `desktop/package.json`, `desktop/launch.cjs`, `desktop/survey-main.cjs` | Electron, electron-builder, NSIS/Portable và khung cửa sổ cách ly renderer. Điểm khởi động bàn giao nạp frontend và CSS cục bộ. |
