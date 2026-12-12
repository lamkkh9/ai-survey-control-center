const { app, BrowserWindow, Menu, net, protocol, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const scheme = 'survey-app';
const entry = scheme + '://local/index.html';
const appId = 'com.ai-survey.control-center';
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
let window;

protocol.registerSchemesAsPrivileged([{ scheme, privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function registerLocalUi() {
  const ui = app.isPackaged ? path.join(process.resourcesPath, 'ui') : path.resolve(__dirname, '..', 'dist');
  protocol.handle(scheme, async (request) => {
    const { hostname, pathname } = new URL(request.url);
    const permitted = pathname === '/index.html' || /^\/assets\/[a-zA-Z0-9_.-]+$/.test(pathname);
    if (hostname !== 'local' || request.method !== 'GET' || !permitted) return new Response(null, { status: 404 });
    const file = path.join(ui, pathname.slice(1));
    const response = await net.fetch(pathToFileURL(file).href);
    if (pathname !== '/index.html') return response;
    const headers = new Headers(response.headers);
    headers.set('Content-Security-Policy', csp);
    return new Response(response.body, { status: response.status, headers });
  });
}

function openWindow() {
  window = new BrowserWindow({
    width: 1440, height: 940, minWidth: 390, minHeight: 640,
    backgroundColor: '#020617', title: 'AI Survey Control Center',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('will-redirect', (event) => event.preventDefault());
  window.on('closed', () => { window = null; });
  return window.loadURL(entry);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId(appId);
  app.on('second-instance', () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    session.defaultSession.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
      (_request, callback) => callback({ cancel: true }),
    );
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'Ứng dụng', submenu: [{ role: 'quit', label: 'Thoát' }] },
      { label: 'Chỉnh sửa', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
      { label: 'Hiển thị', submenu: [
        { role: 'reload', label: 'Tải lại' }, { role: 'resetZoom', label: 'Cỡ mặc định' },
        { role: 'zoomIn', label: 'Phóng to' }, { role: 'zoomOut', label: 'Thu nhỏ' },
      ] },
    ]));
    registerLocalUi();
    return openWindow();
  }).catch((error) => {
    console.error(error);
    app.exit(1);
  });
  app.on('window-all-closed', () => app.quit());
}
