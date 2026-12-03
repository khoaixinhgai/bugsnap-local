import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildJsonReport,
  buildSelfContainedHtmlReport,
  formatBugReportText,
  parseBrowserSummary,
} from '../extension/src/shared/formatters.js';
import { escapeHtml, maskSensitiveText, sanitizeUrl, slugifyFilename } from '../extension/src/shared/sanitize.js';

const SAMPLE_SNAP = {
  id: 'snap_123',
  createdAt: '2026-12-03T10:00:00.000Z',
  title: 'Checkout crashes on coupon',
  severity: 'high',
  actualBehavior: 'Returns 500 and freezes UI',
  expectedBehavior: 'Applies 10% discount',
  reproSteps: ['Open checkout', 'Enter SAVE10', 'Click Apply', 'Click Pay'],
  environment: {
    url: 'https://staging.example.com/checkout?token=[REDACTED]',
    title: 'Checkout',
    viewportWidth: 1440,
    viewportHeight: 900,
    devicePixelRatio: 2,
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    platform: 'macOS',
    timezone: 'Asia/Ho_Chi_Minh',
    language: 'en-US',
  },
  performance: { ttfbMs: 120, domContentLoadedMs: 450, loadEventMs: 920 },
  diagnostics: {
    consoleLogs: [
      { level: 'error', message: 'TypeError: x is undefined', stack: 'at foo.js:10', timestamp: '2026-12-03T10:00:00Z' },
      { level: 'error', message: 'Error 2', stack: '', timestamp: '2026-12-03T10:00:01Z' },
      { level: 'error', message: 'Error 3', stack: '', timestamp: '2026-12-03T10:00:02Z' },
      { level: 'error', message: 'Error 4 (Pro only)', stack: '', timestamp: '2026-12-03T10:00:03Z' },
    ],
    consoleErrors: [
      { level: 'error', message: 'TypeError: x is undefined', stack: 'at foo.js:10', timestamp: '2026-12-03T10:00:00Z' },
      { level: 'error', message: 'Error 2', stack: '', timestamp: '2026-12-03T10:00:01Z' },
      { level: 'error', message: 'Error 3', stack: '', timestamp: '2026-12-03T10:00:02Z' },
      { level: 'error', message: 'Error 4 (Pro only)', stack: '', timestamp: '2026-12-03T10:00:03Z' },
    ],
    consoleWarnings: [],
    networkLogs: [
      { method: 'POST', status: 500, ok: false, durationMs: 310, url: 'https://api.example.com/pay', responseSnippet: '{"err":"boom"}' },
      { method: 'GET', status: 404, ok: false, durationMs: 90, url: 'https://api.example.com/coupon' },
      { method: 'GET', status: 503, ok: false, durationMs: 500, url: 'https://api.example.com/tax' },
    ],
    failedNetwork: [
      { method: 'POST', status: 500, ok: false, durationMs: 310, url: 'https://api.example.com/pay', responseSnippet: '{"err":"boom"}' },
      { method: 'GET', status: 404, ok: false, durationMs: 90, url: 'https://api.example.com/coupon' },
      { method: 'GET', status: 503, ok: false, durationMs: 500, url: 'https://api.example.com/tax' },
    ],
    brokenImages: ['https://cdn.example.com/missing.png'],
    storageInventory: { localStorageKeys: ['theme', 'cartId'], sessionStorageKeys: ['step'] },
  },
};

test('sanitizeUrl redacts sensitive query params while preserving harmless ones', () => {
  const res = sanitizeUrl('https://app.test/cb?page=2&access_token=secret123&api_key=abc&tab=billing');
  assert.match(res, /page=2/);
  assert.match(res, /tab=billing/);
  assert.match(res, /access_token=%5BREDACTED%5D/);
  assert.match(res, /api_key=%5BREDACTED%5D/);
  assert.doesNotMatch(res, /secret123/);
});

test('maskSensitiveText redacts Bearer tokens, JWTs, and Stripe-style keys', () => {
  const input = 'Auth failed: Bearer abc.def.ghi sk_live_1234567890abcdef eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc1234567890';
  const masked = maskSensitiveText(input);
  assert.match(masked, /Bearer \[REDACTED\]/);
  assert.match(masked, /\[API_KEY_REDACTED\]/);
  assert.match(masked, /\[JWT_REDACTED\]/);
  assert.doesNotMatch(masked, /sk_live_/);
});

test('parseBrowserSummary extracts Chrome and macOS cleanly', () => {
  assert.equal(parseBrowserSummary(SAMPLE_SNAP.environment.userAgent), 'Chrome 131.0.0.0 · macOS');
});

test('Free GitHub Markdown enforces Free log limits and appends viral footer', () => {
  const md = formatBugReportText(SAMPLE_SNAP, { template: 'github', isPro: false });
  assert.match(md, /## \[HIGH\] Checkout crashes on coupon/);
  assert.match(md, /\+1 more console errors/);
  assert.match(md, /\+1 more failed requests/);
  assert.match(md, /\+1 more recorded steps/);
  assert.match(md, /Captured 100% locally with \[BugSnap Local\]/);
  assert.doesNotMatch(md, /Error 4 \(Pro only\)/);
});

test('Pro Jira and Slack templates unlock full logs and omit branding footer', () => {
  const jira = formatBugReportText(SAMPLE_SNAP, { template: 'jira', isPro: true });
  assert.match(jira, /^h2\. \[HIGH\] Checkout crashes on coupon/);
  assert.match(jira, /Error 4 \(Pro only\)/);
  assert.match(jira, /at foo\.js:10/);
  assert.doesNotMatch(jira, /Captured 100% locally/);

  const slack = formatBugReportText(SAMPLE_SNAP, { template: 'slack', isPro: true });
  assert.match(slack, /^\*\[HIGH\] Checkout crashes on coupon\*/);
  assert.match(slack, /POST 500/);
});

test('buildSelfContainedHtmlReport escapes XSS payloads safely', () => {
  const malicious = {
    ...SAMPLE_SNAP,
    title: '<script>alert(1)</script>',
    actualBehavior: '<img src=x onerror=alert(2)>',
  };
  const html = buildSelfContainedHtmlReport(malicious, 'data:image/png;base64,AAAA');
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /data:image\/png;base64,AAAA/);
  assert.equal(escapeHtml('<b>"x"</b>'), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
});

test('buildJsonReport and slugifyFilename work reliably', () => {
  const parsed = JSON.parse(buildJsonReport(SAMPLE_SNAP, false));
  assert.equal(parsed.id, 'snap_123');
  assert.equal(parsed.screenshotDataUrl, undefined);
  assert.equal(slugifyFilename('Lỗi thanh toán #500! / Checkout'), 'loi-thanh-toan-500-checkout');
});
