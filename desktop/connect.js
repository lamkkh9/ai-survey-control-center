const input = document.querySelector('#server');
const button = document.querySelector('#connect');
const status = document.querySelector('#status');
window.connection.settings().then(({ server }) => { input.value = server || 'http://192.168.100.6'; input.focus(); }).catch(() => { status.textContent = 'Không đọc được địa chỉ đã lưu. Bạn có thể nhập lại bên trên.'; });
document.querySelector('#form').addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  input.disabled = true;
  button.textContent = 'Đang kiểm tra và kết nối…';
  status.textContent = '';
  try {
    const result = await window.connection.connect(input.value);
    if (!result.ok) status.textContent = result.error;
  } catch { status.textContent = 'Kết nối chưa hoàn tất. Vui lòng thử lại.'; }
  finally { button.disabled = false; input.disabled = false; button.textContent = 'Kết nối server'; }
});
