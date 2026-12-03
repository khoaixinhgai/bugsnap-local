import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RECORDER_PATH = path.join(ROOT, 'extension/src/injected/recorder.js');
const MANIFEST_PATH = path.join(ROOT, 'extension/manifest.json');

test('manifest.json conforms to MV3 minimal permission and asset constraints', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.name.length <= 75, 'Name exceeds 75 char CWS limit');
  assert.ok(manifest.description.length <= 132, 'Description exceeds 132 char CWS limit');
  assert.deepEqual(manifest.host_permissions, ['https://api.gumroad.com/*']);
  assert.ok(!manifest.permissions.includes('<all_urls>'));
  assert.ok(manifest.action?.default_popup);
  assert.ok(manifest.background?.service_worker);

  // Ensure every referenced icon file exists
  for (const [, relPath] of Object.entries(manifest.icons)) {
    const abs = path.join(ROOT, 'extension', relPath);
    assert.ok(fs.existsSync(abs), `Missing icon file: ${relPath}`);
  }
});

test('injected recorder captures console errors, failed fetch calls, and stays idempotent', async () => {
  const code = fs.readFileSync(RECORDER_PATH, 'utf8');
  const listeners = new Map();
  const addListener = (evt, fn) => {
    listeners.set(evt, fn);
  };

  class FakeXHR {
    open() {}
    send() {}
    addEventListener() {}
  }

  const fakeConsole = {
    error: () => {},
    warn: () => {},
    info: () => {},
    log: () => {},
  };

  const sandbox = {
    console: fakeConsole,
    performance: { now: () => 100 },
    XMLHttpRequest: FakeXHR,
    history: { pushState: () => {} },
    document: { addEventListener: addListener },
    location: { href: 'https://demo.app/orders', pathname: '/orders', hash: '' },
    addEventListener: addListener,
    fetch: async (url) => ({
      status: 500,
      statusText: 'Internal Server Error',
      ok: false,
      headers: { get: () => 'application/json' },
      clone: () => ({ text: async () => '{"error":"db timeout"}' }),
      url,
    }),
  };
  sandbox.window = sandbox;

  const ctx = vm.createContext(sandbox);
  // Run twice to verify idempotency (no double wrapping!)
  vm.runInContext(code, ctx);
  vm.runInContext(code, ctx);

  ctx.console.error('Boom error', { code: 500 });
  await ctx.fetch('https://demo.app/api/orders', { method: 'POST' });

  const state = ctx.__BUGSNAP_LOCAL_RECORDER__;
  assert.equal(state.installed, true);
  assert.equal(state.consoleLogs.length, 1);
  assert.match(state.consoleLogs[0].message, /Boom error/);
  assert.equal(state.networkLogs.length, 1);
  assert.equal(state.networkLogs[0].status, 500);
  assert.equal(state.networkLogs[0].method, 'POST');
  assert.match(state.networkLogs[0].responseSnippet, /db timeout/);
});
