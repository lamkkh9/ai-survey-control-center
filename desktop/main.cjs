const { app, BrowserWindow, Menu, ipcMain, dialog, shell, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { normalizeServer, checkServer, loadSettings, saveSettings } = require('./server.cjs');

let connectionWindow, managementWindow, server = '', connecting = false;
const connectionFile = path.join(__dirname, 'connect.html');
const connectionURL = pathToFileURL(connectionFile).href;
const settingsFile = () => path.join(app.getPath('userData'), 'connection.json');
const securePreferences = { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true };

function external(url) {
  try { if (['https:', 'http:'].includes(new URL(url).protocol)) void shell.openExternal(url); } catch {}
}
function installMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Kết nối', submenu: [
      { label: 'Đổi server…', click: () => showConnection() },
      { label: 'Mở web trong trình duyệt', enabled: !!server, click: () => external(server) },
      { type: 'separator' }, { role: 'quit', label: 'Thoát ứng dụng' },
    ] },
    { label: 'Chỉnh sửa', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'Hiển thị', submenu: [{ role: 'reload', label: 'Tải lại', accelerator: 'CmdOrCtrl+R' }, { role: 'resetZoom', label: 'Cỡ mặc định' }, { role: 'zoomIn', label: 'Phóng to' }, { role: 'zoomOut', label: 'Thu nhỏ' }, { role: 'togglefullscreen', label: 'Toàn màn hình' }] },
  ]));
}
function showConnection() {
  if (connectionWindow && !connectionWindow.isDestroyed()) { connectionWindow.show(); connectionWindow.focus(); return; }
  connectionWindow = new BrowserWindow({ width: 670, height: 630, minWidth: 540, minHeight: 570,
    title: 'Kết nối — No-code Control', backgroundColor: '#0f172a',
    webPreferences: { ...securePreferences, preload: path.join(__dirname, 'preload.cjs') },
  });
  connectionWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  connectionWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  connectionWindow.on('closed', () => { connectionWindow = null; });
  void connectionWindow.loadFile(connectionFile);
}
function trustedConnection(event) {
  if (!connectionWindow || event.sender !== connectionWindow.webContents || event.senderFrame?.url !== connectionURL) {
    throw new Error('Yêu cầu kết nối không hợp lệ.');
  }
}
async function openManagement(address) {
  const candidate = new BrowserWindow({ width: 1440, height: 940, minWidth: 1000, minHeight: 680,
    show: false, title: 'No-code Control', backgroundColor: '#0f172a',
    // Remote web content has no preload, no IPC bridge and no Node privileges.
    webPreferences: { ...securePreferences, partition: 'persist:management' },
  });
  const origin = new URL(address).origin;
  const guard = (event, url) => { if (new URL(url).origin !== origin) event.preventDefault(); };
  candidate.webContents.on('will-navigate', guard);
  candidate.webContents.on('will-redirect', guard);
  candidate.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  candidate.webContents.on('render-process-gone', () => {
    if (!candidate.isDestroyed()) void dialog.showMessageBox(candidate, { type: 'error', message: 'Giao diện đã dừng. Chọn Hiển thị → Tải lại để kết nối lại.' });
  });
  let startup = true;
  candidate.webContents.on('did-fail-load', (_event, code, _description, _url, mainFrame) => {
    if (!startup && mainFrame && code !== -3) {
      showConnection();
      void dialog.showMessageBox({ type: 'error', message: 'Không tải được server. Kiểm tra mạng hoặc chọn lại địa chỉ server.' });
    }
  });
  try {
    await candidate.loadURL(address);
    await saveSettings(settingsFile(), address);
    startup = false;
    const previous = managementWindow;
    managementWindow = candidate;
    server = address;
    installMenu();
    candidate.on('closed', () => { if (managementWindow === candidate) managementWindow = null; });
    candidate.show();
    if (previous && !previous.isDestroyed()) previous.close();
    if (connectionWindow && !connectionWindow.isDestroyed()) connectionWindow.close();
  } catch (error) { candidate.destroy(); throw error; }
}

if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  app.on('second-instance', () => {
    const window = connectionWindow || managementWindow;
    if (window) { if (window.isMinimized()) window.restore(); window.show(); window.focus(); }
  });
  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    const remote = session.fromPartition('persist:management');
    remote.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'clipboard-sanitized-write'));
    remote.setPermissionCheckHandler((_contents, permission) => permission === 'clipboard-sanitized-write');
    installMenu();
    ipcMain.handle('connection:settings', async (event) => { trustedConnection(event); return loadSettings(settingsFile()); });
    ipcMain.handle('connection:connect', async (event, input) => {
      trustedConnection(event);
      if (connecting) return { ok: false, error: 'Đang kết nối, vui lòng chờ.' };
      connecting = true;
      try {
        const address = await checkServer(normalizeServer(input));
        await openManagement(address);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error.message.includes('fetch failed') ? 'Không kết nối được server. Kiểm tra địa chỉ, cổng và mạng.' : error.message };
      } finally { connecting = false; }
    });
    showConnection();
  });
  app.on('window-all-closed', () => app.quit());
}
