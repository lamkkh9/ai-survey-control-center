import { test } from 'node:test';
import assert from 'node:assert/strict';

async function setup(t, suffix) {
  const original = { fetch: globalThis.fetch, sessionStorage: globalThis.sessionStorage, window: globalThis.window };
  const values = new Map();
  globalThis.sessionStorage = { getItem: (key) => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  t.after(() => Object.assign(globalThis, original));
  return { ...(await import(`../src/utils/api.js?${suffix}`)), values };
}

test('API adds the current admin key and preserves caller headers and body', async (t) => {
  const { api, jsonBody, values } = await setup(t, 'headers');
  values.set('admin_api_key', 'synthetic-key');
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/v1/setting/update/1');
    assert.equal(options.headers.get('X-Admin-Key'), 'synthetic-key');
    assert.equal(options.headers.get('Content-Type'), 'application/json');
    assert.equal(options.body, '{"value":1}');
    return Response.json({ status: 'success' });
  };
  assert.deepEqual(await api('/api/v1/setting/update/1', jsonBody('PUT', { value: 1 })), { status: 'success' });
});

test('API never sends credentials to external URLs', async (t) => {
  const { api } = await setup(t, 'origin');
  globalThis.fetch = () => { assert.fail('Network request must not run'); };
  for (const url of ['https://example.com/api/v1/account/list', '//example.com/api/test']) {
    await assert.rejects(api(url), /nội bộ/);
  }
});

test('API exposes backend validation errors', async (t) => {
  const { api } = await setup(t, 'errors');
  globalThis.fetch = async () => Response.json({ detail: [{ msg: 'invalid range' }] }, { status: 422 });
  await assert.rejects(api('/api/test'), /422: invalid range/);
});

test('concurrent unauthorized requests share a key prompt and retry with authentication', async (t) => {
  const { api } = await setup(t, 'auth');
  let prompts = 0;
  globalThis.window = { prompt: () => { prompts++; return 'new-test-key'; } };
  globalThis.fetch = async (_url, options) => options.headers.get('X-Admin-Key') === 'new-test-key'
    ? Response.json({ ok: true }) : Response.json({ detail: 'Unauthorized' }, { status: 401 });
  assert.deepEqual(await Promise.all([api('/api/a'), api('/api/b'), api('/api/c')]), [{ ok: true }, { ok: true }, { ok: true }]);
  assert.equal(prompts, 1);
});

test('cancelled authentication does not repeatedly prompt or report success', async (t) => {
  const { api } = await setup(t, 'cancel');
  let prompts = 0;
  globalThis.window = { prompt: () => { prompts++; return null; } };
  globalThis.fetch = async () => Response.json({ detail: 'Unauthorized' }, { status: 401 });
  await assert.rejects(api('/api/a'), /401/);
  await assert.rejects(api('/api/b'), /401/);
  assert.equal(prompts, 1);
});
