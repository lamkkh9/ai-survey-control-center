const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { normalizeServer, checkServer, loadSettings, saveSettings } = require('../server.cjs');

test('accepts public IP, HTTPS and a deployment subpath', () => {
  assert.equal(normalizeServer(' 192.168.1.10:9999 '), 'http://192.168.1.10:9999/');
  assert.equal(normalizeServer('https://example.com/control///'), 'https://example.com/control/');
  for (const value of ['', 'file:///C:/secret', 'javascript://alert(1)', 'https://user:secret@example.com', 'http://localhost/?token=secret', 'https://example.com/#/']) {
    assert.throws(() => normalizeServer(value));
  }
});

test('probes real HTTP endpoints and rejects another service, API-only host and redirect', async (t) => {
  const server = http.createServer((req, res) => {
    if (req.url === '/good/openapi.json' || req.url === '/api-only/openapi.json') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ paths: { '/api/v1/device/list': {}, '/api/v1/scenario/list': {} } }));
    } else if (req.url === '/good/') { res.setHeader('content-type', 'text/html'); res.end('<html>UI</html>'); }
    else if (req.url === '/wrong/openapi.json') { res.setHeader('content-type', 'application/json'); res.end('{"paths":{}}'); }
    else if (req.url === '/redirect/openapi.json') { res.writeHead(302, { location: '/good/openapi.json' }); res.end(); }
    else { res.writeHead(404); res.end('Not found'); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal(await checkServer(`${base}/good`), `${base}/good/`);
  await assert.rejects(checkServer(`${base}/wrong`), /tương thích/);
  await assert.rejects(checkServer(`${base}/api-only`), /giao diện web/);
  await assert.rejects(checkServer(`${base}/redirect`));
  await assert.rejects(checkServer(`${base}/offline`), /HTTP 404/);
});

test('timeout is attached to probes and network errors propagate', async () => {
  await assert.rejects(checkServer('http://example.com', async (_url, options) => {
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.redirect, 'error');
    throw new Error('offline fixture');
  }), /offline fixture/);
});

test('saves only the normalized address, survives missing/corrupt settings and paths with spaces', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nocode desktop '));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'connection.json');
  assert.deepEqual(await loadSettings(file), { server: '' });
  await saveSettings(file, 'https://example.com');
  assert.deepEqual(await loadSettings(file), { server: 'https://example.com/' });
  await saveSettings(file, '127.0.0.1:9999');
  assert.deepEqual(await loadSettings(file), { server: 'http://127.0.0.1:9999/' });
  await fs.writeFile(file, '{broken');
  assert.deepEqual(await loadSettings(file), { server: '' });
});
