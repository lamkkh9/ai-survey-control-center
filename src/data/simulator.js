const prompts = [
  ['Bạn đánh giá trải nghiệm ứng dụng thế nào?', ['Tốt', 'Bình thường', 'Cần cải thiện']],
  ['Bạn có dễ tìm mục cần dùng không?', ['Dễ', 'Khá dễ', 'Khó']],
  ['Bạn thường dùng ứng dụng vào lúc nào?', ['Buổi sáng', 'Buổi chiều', 'Buổi tối']],
  ['Bạn thường xem nội dung trên thiết bị nào?', ['Điện thoại', 'Máy tính bảng', 'Máy tính']],
  ['Bạn có hiểu hướng dẫn trên màn hình không?', ['Có', 'Một phần', 'Chưa']],
  ['Bạn thấy tốc độ tải thế nào?', ['Nhanh', 'Vừa đủ', 'Chậm']],
  ['Bạn có dễ đọc nội dung không?', ['Có', 'Một phần', 'Chưa']],
  ['Mục nào hữu ích nhất với bạn?', ['Tìm kiếm', 'Thông tin', 'Trợ giúp']],
  ['Bạn đã thấy thông báo xác nhận chưa?', ['Đã thấy', 'Chưa thấy', 'Không chắc']],
  ['Bạn có muốn nhận hướng dẫn thêm không?', ['Có', 'Không', 'Có thể']],
  ['Bạn muốn cải thiện điều gì?', ['Điều hướng', 'Tốc độ', 'Giao diện']],
  ['Bạn có sẵn sàng hoàn thành phiên thử không?', ['Sẵn sàng', 'Cần xem lại', 'Chưa']],
];

export const demoQuestions = prompts.map(([prompt, options], index) => ({
  id: 'Q-' + (index + 1), prompt, options, suggestion: options[0],
}));

export function inspectorHref(deviceId) {
  return '#/live-inspector?device=' + encodeURIComponent(deviceId);
}
