// Run by Electron, with an isolated profile and a synthetic server. No real accounts/API writes.
const { app, BrowserWindow } = require('electron');
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
app.disableHardwareAcceleration();
const profile = path.join(os.tmpdir(), `nocode-smoke-${process.pid}`);
app.setPath('userData', profile);
const server = http.createServer((req, res) => {
  if (req.url === '/openapi.json') {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ paths: { '/api/v1/device/list': {}, '/api/v1/scenario/list': {} } }));
  } else { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><title>Fixture management</title><h1>Fixture server</h1>'); }
});
const timeout = setTimeout(() => { console.error('Desktop smoke test timed out'); app.exit(1); }, 30000);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
require('../main.cjs');
app.whenReady().then(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let connection;
  for (let i=0; i<100; i++) {
    connection = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/connect.html'));
    if (connection && !connection.webContents.isLoading()) break;
    await wait(100);
  }
  assert.ok(connection, 'Local connection UI exists');
  const output = process.env.NOCODE_TEST_OUTPUT;
  if (output) {
    await fs.mkdir(output, { recursive: true });
    await fs.writeFile(path.join(output, 'windows-connect.png'), (await connection.webContents.capturePage()).toPNG());
  }
  assert.equal(await connection.webContents.executeJavaScript('typeof require'), 'undefined');
  assert.equal(await connection.webContents.executeJavaScript('typeof window.connection.connect'), 'function');
  const address = `http://127.0.0.1:${server.address().port}/`;
  // The successful connection closes its own window, so trigger without awaiting the renderer's promise.
  await connection.webContents.executeJavaScript(`void window.connection.connect(${JSON.stringify(address)})`);
  let remote;
  for (let i=0; i<150; i++) {
    remote = BrowserWindow.getAllWindows().find(w => w.webContents.getURL() === address);
    if (remote && remote.isVisible()) break;
    await wait(100);
  }
  assert.ok(remote?.isVisible(), 'Management window opened');
  assert.equal(await remote.webContents.executeJavaScript('typeof require'), 'undefined');
  assert.equal(await remote.webContents.executeJavaScript('typeof window.connection'), 'undefined');
  assert.equal(remote.webContents.getLastWebPreferences().sandbox, true);
  assert.equal(remote.webContents.getLastWebPreferences().contextIsolation, true);
  assert.equal(JSON.parse(await fs.readFile(path.join(profile, 'connection.json'), 'utf8')).server, address);
  console.log('DESKTOP SMOKE PASS: connection UI, HTTP probe, saved settings, remote isolation');
  clearTimeout(timeout);
  server.close();
  app.exit(0);
}).catch(error => { console.error(error); clearTimeout(timeout); server.close(); app.exit(1); });
