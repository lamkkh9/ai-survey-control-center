let recovery = null;
let askedForKey = false;
const savedKey = () => {
  try { return sessionStorage.getItem('admin_api_key') || ''; } catch { return ''; }
};

export const api = async (url, options = {}) => {
  const send = (key) => {
    const headers = new Headers(options.headers);
    if (key) headers.set('X-Admin-Key', key);
    // Never attach credentials to external or protocol-relative URLs.
    if (!String(url).startsWith('/api/') || String(url).startsWith('//')) {
      throw new Error('API chỉ chấp nhận đường dẫn nội bộ /api/.');
    }
    return fetch(url, { ...options, headers, redirect: 'error' });
  };
  const initialKey = savedKey();
  let res = await send(initialKey);
  if (res.status === 401 && typeof window !== 'undefined') {
    if (savedKey() !== initialKey) {
      res = await send(savedKey());
    } else if (!askedForKey || recovery) {
      if (!recovery) {
        askedForKey = true;
        recovery = Promise.resolve().then(() => {
          const key = window.prompt('Server yêu cầu xác thực. Nhập khóa Admin (chỉ lưu trong phiên này):');
          if (key?.trim()) sessionStorage.setItem('admin_api_key', key.trim());
          return key?.trim();
        }).finally(() => { recovery = null; });
      }
      const key = await recovery;
      if (key) res = await send(key);
    }
  }
  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    const detail = payload?.detail;
    const message = typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map((e) => e.msg).join('; ') : url;
    throw new Error(`${res.status}: ${message}`);
  }
  return res.json().catch(() => null);
};

export const jsonBody = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const readNameMap = () => {
  try {
    return JSON.parse(localStorage.getItem('custom_device_names')) || {};
  } catch {
    return {};
  }
};
