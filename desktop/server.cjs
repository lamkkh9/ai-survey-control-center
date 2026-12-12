const fs = require('node:fs/promises');

function normalizeServer(input) {
  let value = String(input || '').trim();
  if (!value) throw new Error('Vui lòng nhập địa chỉ server.');
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(value)) value = `http://${value}`;
  let url;
  try { url = new URL(value); } catch { throw new Error('Địa chỉ server không hợp lệ.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) {
    throw new Error('Chỉ hỗ trợ địa chỉ HTTP/HTTPS, không chứa tên đăng nhập hoặc mật khẩu.');
  }
  if (url.search || url.hash) throw new Error('Nhập địa chỉ trang web, không kèm tham số hoặc dấu #.');
  url.pathname = url.pathname.replace(/\/+$/, '') + '/';
  return url.href;
}

async function checkServer(input, fetchImpl = fetch) {
  const address = normalizeServer(input);
  // The server serves the same web UI and same-origin APIs used by a browser.
  const response = await fetchImpl(new URL('openapi.json', address), {
    signal: AbortSignal.timeout(12000), redirect: 'error', headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Server trả HTTP ${response.status}. Kiểm tra địa chỉ và quyền truy cập.`);
  const api = await response.json();
  if (!api.paths?.['/api/v1/device/list'] || !api.paths?.['/api/v1/scenario/list']) {
    throw new Error('Địa chỉ này chưa cung cấp API quản lý No-code tương thích.');
  }
  const page = await fetchImpl(address, { signal: AbortSignal.timeout(12000), redirect: 'error' });
  if (!page.ok || !page.headers.get('content-type')?.includes('text/html')) {
    throw new Error('Server có API nhưng chưa phục vụ giao diện web tại địa chỉ đã nhập.');
  }
  return address;
}

async function loadSettings(file) {
  try {
    const saved = JSON.parse(await fs.readFile(file, 'utf8'));
    return { server: normalizeServer(saved.server) };
  } catch { return { server: '' }; }
}
async function saveSettings(file, server) {
  const temporary = `${file}.tmp`;
  await fs.writeFile(temporary, JSON.stringify({ server: normalizeServer(server) }, null, 2), { mode: 0o600 });
  await fs.rename(temporary, file);
}
module.exports = { normalizeServer, checkServer, loadSettings, saveSettings };
