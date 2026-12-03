/**
 * BugSnap Local — Report Formatters
 *
 * Generates copy-ready Markdown for GitHub, GitLab, Jira, Linear/Notion, Slack,
 * plus self-contained offline interactive HTML reports and JSON bundles.
 */

import { APP_CONFIG } from './config.js';
import { escapeHtml, truncateText } from './sanitize.js';

export const REPORT_TEMPLATES = Object.freeze({
  github: { id: 'github', label: 'GitHub / GitLab', pro: false },
  jira: { id: 'jira', label: 'Jira Wiki', pro: true },
  linear: { id: 'linear', label: 'Linear / Notion', pro: true },
  slack: { id: 'slack', label: 'Slack', pro: true },
});

const SEVERITY_BADGE = Object.freeze({
  critical: 'CRITICAL',
  high: 'HIGH',
  medium: 'MEDIUM',
  low: 'LOW',
});

/**
 * Extracts a concise browser/OS summary from a raw User-Agent string.
 * @param {string} ua
 * @param {string} [platform]
 */
export function parseBrowserSummary(ua = '', platform = '') {
  let browser = 'Unknown Browser';
  const edge = ua.match(/Edg\/([\d.]+)/);
  const chrome = ua.match(/Chrome\/([\d.]+)/);
  const firefox = ua.match(/Firefox\/([\d.]+)/);
  const safari = ua.match(/Version\/([\d.]+).*Safari/);

  if (edge) browser = `Edge ${edge[1]}`;
  else if (chrome) browser = `Chrome ${chrome[1]}`;
  else if (firefox) browser = `Firefox ${firefox[1]}`;
  else if (safari) browser = `Safari ${safari[1]}`;

  let os = platform || 'Unknown OS';
  if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua) && !/Android/i.test(ua)) os = 'Linux';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad/i.test(ua)) os = 'iOS';

  return `${browser} · ${os}`;
}

/**
 * Computes sliced diagnostics lists according to Free vs Pro entitlements.
 */
export function getEffectiveDiagnostics(snap, isPro) {
  const diag = snap.diagnostics || {};
  const allConsoleErrors = diag.consoleErrors || [];
  const allConsoleWarnings = diag.consoleWarnings || [];
  const allFailedNetwork = diag.failedNetwork || [];
  const allSteps = Array.isArray(snap.reproSteps) ? snap.reproSteps.filter((s) => s.trim()) : [];

  const maxConsole = isPro ? allConsoleErrors.length : APP_CONFIG.limits.freeMaxConsoleInReport;
  const maxNetwork = isPro ? allFailedNetwork.length : APP_CONFIG.limits.freeMaxNetworkInReport;
  const maxSteps = isPro ? allSteps.length : APP_CONFIG.limits.freeMaxStepsInReport;

  return {
    consoleErrors: allConsoleErrors.slice(0, maxConsole),
    consoleTruncated: Math.max(0, allConsoleErrors.length - maxConsole),
    consoleWarnings: isPro ? allConsoleWarnings : allConsoleWarnings.slice(0, 2),
    failedNetwork: allFailedNetwork.slice(0, maxNetwork),
    networkTruncated: Math.max(0, allFailedNetwork.length - maxNetwork),
    reproSteps: allSteps.slice(0, maxSteps),
    stepsTruncated: Math.max(0, allSteps.length - maxSteps),
    brokenImages: diag.brokenImages || [],
    storageInventory: diag.storageInventory || { localStorageKeys: [], sessionStorageKeys: [] },
  };
}

/**
 * Formats a bug snap into issue-tracker Markdown / Wiki / Slack markup.
 *
 * @param {object} snap
 * @param {{
 *   template?: 'github' | 'jira' | 'linear' | 'slack',
 *   isPro?: boolean,
 *   sections?: {
 *     steps?: boolean,
 *     environment?: boolean,
 *     console?: boolean,
 *     network?: boolean,
 *     storage?: boolean,
 *     performance?: boolean,
 *   }
 * }} [options]
 */
export function formatBugReportText(snap, options = {}) {
  const isPro = Boolean(options.isPro);
  const requestedTemplate = options.template || 'github';
  const template = !isPro && requestedTemplate !== 'github' ? 'github' : requestedTemplate;

  const sections = {
    steps: true,
    environment: true,
    console: true,
    network: true,
    storage: false,
    performance: true,
    ...(options.sections || {}),
  };

  if (template === 'jira') {
    return formatJiraWiki(snap, isPro, sections);
  }
  if (template === 'slack') {
    return formatSlackMessage(snap, isPro, sections);
  }
  return formatStandardMarkdown(snap, isPro, sections, template === 'linear');
}

function formatStandardMarkdown(snap, isPro, sections, isLinear) {
  const env = snap.environment || {};
  const perf = snap.performance || {};
  const eff = getEffectiveDiagnostics(snap, isPro);
  const severity = SEVERITY_BADGE[snap.severity] || 'MEDIUM';
  const browserSummary = parseBrowserSummary(env.userAgent, env.platform);

  const lines = [];
  lines.push(`## [${severity}] ${snap.title || 'Bug Report'}`);
  lines.push('');

  if (snap.actualBehavior?.trim() || snap.expectedBehavior?.trim()) {
    if (snap.actualBehavior?.trim()) {
      lines.push(`**Actual Behavior:** ${snap.actualBehavior.trim()}`);
    }
    if (snap.expectedBehavior?.trim()) {
      lines.push(`**Expected Behavior:** ${snap.expectedBehavior.trim()}`);
    }
    lines.push('');
  }

  if (sections.steps && eff.reproSteps.length > 0) {
    lines.push('### Steps to Reproduce');
    eff.reproSteps.forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step}`);
    });
    if (eff.stepsTruncated > 0) {
      lines.push(`_… +${eff.stepsTruncated} more recorded steps (unlock full log with BugSnap Pro)_`);
    }
    lines.push('');
  }

  if (sections.environment) {
    lines.push('### Environment');
    lines.push('| Field | Value |');
    lines.push('| :--- | :--- |');
    lines.push(`| **URL** | ${env.url || 'N/A'} |`);
    lines.push(`| **Browser / OS** | ${browserSummary} |`);
    lines.push(
      `| **Viewport** | ${env.viewportWidth || 0}×${env.viewportHeight || 0} (DPR ${env.devicePixelRatio || 1}) |`
    );
    lines.push(`| **Captured At** | ${snap.createdAt || env.capturedAt || ''} |`);
    if (sections.performance && (perf.ttfbMs != null || perf.loadEventMs != null)) {
      const perfParts = [];
      if (perf.ttfbMs != null) perfParts.push(`TTFB ${perf.ttfbMs}ms`);
      if (perf.domContentLoadedMs != null) perfParts.push(`DCL ${perf.domContentLoadedMs}ms`);
      if (perf.loadEventMs != null) perfParts.push(`Load ${perf.loadEventMs}ms`);
      lines.push(`| **Timing** | ${perfParts.join(' · ')} |`);
    }
    if (eff.brokenImages.length > 0) {
      lines.push(`| **Broken Images** | ${eff.brokenImages.length} detected |`);
    }
    lines.push('');
  }

  if (sections.console && eff.consoleErrors.length > 0) {
    const header = `### Console Errors (${eff.consoleErrors.length}${eff.consoleTruncated ? `+${eff.consoleTruncated}` : ''})`;
    if (!isLinear) {
      lines.push('<details open>');
      lines.push(`<summary><strong>${header.replace('### ', '')}</strong></summary>`);
      lines.push('');
    } else {
      lines.push(header);
    }
    lines.push('```text');
    for (const err of eff.consoleErrors) {
      const ts = err.timestamp ? `[${err.timestamp.slice(11, 19)}] ` : '';
      lines.push(`${ts}ERROR: ${truncateText(err.message, 500)}`);
      if (isPro && err.stack) {
        const stackLines = err.stack.split('\n').slice(0, 4).join('\n  ');
        lines.push(`  ${stackLines}`);
      }
    }
    if (eff.consoleTruncated > 0) {
      lines.push(`... +${eff.consoleTruncated} more console errors (full logs in BugSnap Pro)`);
    }
    lines.push('```');
    if (!isLinear) {
      lines.push('</details>');
    }
    lines.push('');
  }

  if (sections.network && eff.failedNetwork.length > 0) {
    lines.push(
      `### Failed Network Requests (${eff.failedNetwork.length}${eff.networkTruncated ? `+${eff.networkTruncated}` : ''})`
    );
    lines.push('| Method | Status | Duration | URL |');
    lines.push('| :--- | :--- | :--- | :--- |');
    for (const req of eff.failedNetwork) {
      const statusLabel = req.status ? `${req.status}` : 'NET_ERR';
      const safeUrlCell = truncateText(req.url, 120).replaceAll('|', '\\|');
      lines.push(`| \`${req.method || 'GET'}\` | **${statusLabel}** | ${req.durationMs ?? 0}ms | \`${safeUrlCell}\` |`);
    }
    if (eff.networkTruncated > 0) {
      lines.push(`_… +${eff.networkTruncated} more failed requests (full capture in BugSnap Pro)_`);
    }
    lines.push('');
  }

  if (sections.storage) {
    const ls = eff.storageInventory.localStorageKeys || [];
    const ss = eff.storageInventory.sessionStorageKeys || [];
    if (ls.length > 0 || ss.length > 0) {
      lines.push('### Storage Keys (Names Only)');
      if (ls.length > 0) lines.push(`- **localStorage (${ls.length})**: \`${ls.slice(0, 20).join('`, `')}\``);
      if (ss.length > 0) lines.push(`- **sessionStorage (${ss.length})**: \`${ss.slice(0, 20).join('`, `')}\``);
      lines.push('');
    }
  }

  lines.push('### Screenshot');
  lines.push('_Paste the copied annotated screenshot (`Cmd/Ctrl + V`) or attach the exported PNG here._');

  if (!isPro) {
    lines.push('');
    lines.push(`> _Captured 100% locally with [BugSnap Local](${APP_CONFIG.websiteUrl})_`);
  }

  return lines.join('\n').trim();
}

function formatJiraWiki(snap, isPro, sections) {
  const env = snap.environment || {};
  const eff = getEffectiveDiagnostics(snap, isPro);
  const severity = SEVERITY_BADGE[snap.severity] || 'MEDIUM';
  const browserSummary = parseBrowserSummary(env.userAgent, env.platform);

  const lines = [];
  lines.push(`h2. [${severity}] ${snap.title || 'Bug Report'}`);
  lines.push('');

  if (snap.actualBehavior?.trim()) {
    lines.push(`*Actual Behavior:* ${snap.actualBehavior.trim()}`);
  }
  if (snap.expectedBehavior?.trim()) {
    lines.push(`*Expected Behavior:* ${snap.expectedBehavior.trim()}`);
  }
  if (snap.actualBehavior?.trim() || snap.expectedBehavior?.trim()) lines.push('');

  if (sections.steps && eff.reproSteps.length > 0) {
    lines.push('h3. Steps to Reproduce');
    for (const step of eff.reproSteps) {
      lines.push(`# ${step}`);
    }
    lines.push('');
  }

  if (sections.environment) {
    lines.push('h3. Environment');
    lines.push('||Field||Value||');
    lines.push(`|URL|${env.url || 'N/A'}|`);
    lines.push(`|Browser / OS|${browserSummary}|`);
    lines.push(`|Viewport|${env.viewportWidth || 0}x${env.viewportHeight || 0} (DPR ${env.devicePixelRatio || 1})|`);
    lines.push(`|Captured At|${snap.createdAt || env.capturedAt || ''}|`);
    lines.push('');
  }

  if (sections.console && eff.consoleErrors.length > 0) {
    lines.push(`h3. Console Errors (${eff.consoleErrors.length})`);
    lines.push('{code:title=Console Errors}');
    for (const err of eff.consoleErrors) {
      lines.push(`[${(err.timestamp || '').slice(11, 19)}] ${truncateText(err.message, 500)}`);
      if (err.stack) {
        lines.push(`  ${err.stack.split('\n').slice(0, 4).join('\n  ')}`);
      }
    }
    lines.push('{code}');
    lines.push('');
  }

  if (sections.network && eff.failedNetwork.length > 0) {
    lines.push(`h3. Failed Network Requests (${eff.failedNetwork.length})`);
    lines.push('||Method||Status||Duration||URL||');
    for (const req of eff.failedNetwork) {
      lines.push(
        `|${req.method || 'GET'}|${req.status || 'NET_ERR'}|${req.durationMs ?? 0}ms|${truncateText(req.url, 120)}|`
      );
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}

function formatSlackMessage(snap, isPro, sections) {
  const env = snap.environment || {};
  const eff = getEffectiveDiagnostics(snap, isPro);
  const severity = SEVERITY_BADGE[snap.severity] || 'MEDIUM';
  const browserSummary = parseBrowserSummary(env.userAgent, env.platform);

  const lines = [];
  lines.push(`*[${severity}] ${snap.title || 'Bug Report'}*`);
  if (env.url) lines.push(`• *URL:* ${env.url}`);
  lines.push(`• *Env:* ${browserSummary} (${env.viewportWidth || 0}×${env.viewportHeight || 0})`);

  if (snap.actualBehavior?.trim()) {
    lines.push(`• *Actual:* ${snap.actualBehavior.trim()}`);
  }
  if (snap.expectedBehavior?.trim()) {
    lines.push(`• *Expected:* ${snap.expectedBehavior.trim()}`);
  }

  if (sections.steps && eff.reproSteps.length > 0) {
    lines.push('');
    lines.push('*Steps to Reproduce:*');
    eff.reproSteps.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`));
  }

  if (sections.console && eff.consoleErrors.length > 0) {
    lines.push('');
    lines.push(`*Console Errors (${eff.consoleErrors.length}):*`);
    lines.push('```');
    for (const err of eff.consoleErrors.slice(0, 10)) {
      lines.push(truncateText(err.message, 300));
    }
    lines.push('```');
  }

  if (sections.network && eff.failedNetwork.length > 0) {
    lines.push('');
    lines.push(`*Failed Network (${eff.failedNetwork.length}):*`);
    for (const req of eff.failedNetwork.slice(0, 10)) {
      lines.push(`• \`${req.method || 'GET'} ${req.status || 'NET_ERR'}\` ${truncateText(req.url, 110)} (${req.durationMs ?? 0}ms)`);
    }
  }

  return lines.join('\n').trim();
}

/**
 * Generates a 100% self-contained, zero-dependency offline interactive HTML bug report (Pro).
 * Safe against XSS: every dynamic field is HTML-escaped.
 *
 * @param {object} snap
 * @param {string} annotatedImageDataUrl
 */
export function buildSelfContainedHtmlReport(snap, annotatedImageDataUrl) {
  const env = snap.environment || {};
  const perf = snap.performance || {};
  const diag = snap.diagnostics || {};
  const browserSummary = parseBrowserSummary(env.userAgent, env.platform);
  const severity = SEVERITY_BADGE[snap.severity] || 'MEDIUM';

  const consoleRows = (diag.consoleLogs || [])
    .map((c) => {
      const lvl = escapeHtml(c.level || 'log');
      return `<tr data-level="${lvl}">
        <td><span class="badge lvl-${lvl}">${lvl.toUpperCase()}</span></td>
        <td class="mono">${escapeHtml((c.timestamp || '').slice(11, 19))}</td>
        <td><pre class="log-pre">${escapeHtml(c.message)}${c.stack ? `\n${escapeHtml(c.stack)}` : ''}</pre></td>
      </tr>`;
    })
    .join('\n');

  const networkRows = (diag.networkLogs || [])
    .map((n) => {
      const failed = !n.ok || (n.status >= 400 && n.status < 600);
      const statusText = n.status ? String(n.status) : 'NET_ERR';
      return `<tr data-failed="${failed ? '1' : '0'}">
        <td><span class="mono">${escapeHtml(n.method || 'GET')}</span></td>
        <td><span class="badge ${failed ? 'lvl-error' : 'lvl-ok'}">${escapeHtml(statusText)}</span></td>
        <td class="mono">${escapeHtml(String(n.durationMs ?? 0))}ms</td>
        <td><div class="mono break">${escapeHtml(n.url)}</div>${
          n.responseSnippet ? `<pre class="log-pre muted">${escapeHtml(n.responseSnippet)}</pre>` : ''
        }</td>
      </tr>`;
    })
    .join('\n');

  const stepsHtml = (snap.reproSteps || [])
    .filter((s) => s.trim())
    .map((s) => `<li>${escapeHtml(s)}</li>`)
    .join('');

  const safeImgSrc =
    typeof annotatedImageDataUrl === 'string' && annotatedImageDataUrl.startsWith('data:image/')
      ? annotatedImageDataUrl
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(snap.title || 'BugSnap Local Report')}</title>
  <style>
    :root { color-scheme: dark; --bg:#0b1120; --surface:#111827; --border:#1f2937; --text:#f3f4f6; --muted:#9ca3af; --accent:#f97316; --err:#ef4444; --warn:#f59e0b; --ok:#22c55e; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; padding: 24px; }
    .container { max-width: 1120px; margin: 0 auto; display: grid; gap: 20px; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 20px; }
    h1 { margin: 0 0 8px; font-size: 22px; }
    h2 { margin: 0 0 12px; font-size: 16px; color: #e5e7eb; }
    .meta { display: flex; flex-wrap: wrap; gap: 10px; font-size: 13px; color: var(--muted); }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; }
    .sev-CRITICAL, .sev-HIGH, .lvl-error { background: rgba(239,68,68,0.18); color: #fca5a5; border: 1px solid rgba(239,68,68,0.4); }
    .sev-MEDIUM, .lvl-warn { background: rgba(245,158,11,0.18); color: #fcd34d; border: 1px solid rgba(245,158,11,0.4); }
    .sev-LOW, .lvl-ok { background: rgba(34,197,94,0.16); color: #86efac; border: 1px solid rgba(34,197,94,0.35); }
    .lvl-log, .lvl-info { background: rgba(56,189,248,0.15); color: #7dd3fc; border: 1px solid rgba(56,189,248,0.3); }
    .shot { width: 100%; border-radius: 8px; border: 1px solid var(--border); display: block; background: #030712; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
    .kv { background: #0f172a; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; }
    .kv-label { font-size: 11px; text-transform: uppercase; color: var(--muted); letter-spacing: 0.05em; }
    .kv-val { font-size: 13px; margin-top: 2px; word-break: break-all; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { color: var(--muted); font-weight: 600; font-size: 12px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
    .break { word-break: break-all; }
    .log-pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, Menlo, monospace; font-size: 12px; }
    .muted { color: var(--muted); }
    .filters { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
    button { background: #1f2937; color: #e5e7eb; border: 1px solid #374151; border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer; }
    button.active { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
    ol { margin: 0; padding-left: 20px; }
    footer { text-align: center; font-size: 12px; color: var(--muted); padding: 8px 0 24px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="card">
      <div class="meta" style="margin-bottom:8px;">
        <span class="badge sev-${escapeHtml(severity)}">${escapeHtml(severity)}</span>
        <span>${escapeHtml(snap.createdAt || '')}</span>
        <span>${escapeHtml(browserSummary)}</span>
      </div>
      <h1>${escapeHtml(snap.title || 'Bug Report')}</h1>
      <div class="meta">${escapeHtml(env.url || '')}</div>
      ${
        snap.actualBehavior || snap.expectedBehavior
          ? `<div class="grid-2" style="margin-top:14px;">
              <div class="kv"><div class="kv-label">Actual Behavior</div><div class="kv-val">${escapeHtml(snap.actualBehavior || '—')}</div></div>
              <div class="kv"><div class="kv-label">Expected Behavior</div><div class="kv-val">${escapeHtml(snap.expectedBehavior || '—')}</div></div>
            </div>`
          : ''
      }
    </div>

    ${
      safeImgSrc
        ? `<div class="card"><h2>Annotated Screenshot</h2><img class="shot" src="${safeImgSrc}" alt="Annotated bug screenshot" /></div>`
        : ''
    }

    ${
      stepsHtml
        ? `<div class="card"><h2>Steps to Reproduce</h2><ol>${stepsHtml}</ol></div>`
        : ''
    }

    <div class="card">
      <h2>Environment &amp; Performance</h2>
      <div class="grid-2">
        <div class="kv"><div class="kv-label">URL</div><div class="kv-val mono">${escapeHtml(env.url || 'N/A')}</div></div>
        <div class="kv"><div class="kv-label">Browser / OS</div><div class="kv-val">${escapeHtml(browserSummary)}</div></div>
        <div class="kv"><div class="kv-label">Viewport</div><div class="kv-val">${escapeHtml(`${env.viewportWidth || 0}×${env.viewportHeight || 0} (DPR ${env.devicePixelRatio || 1})`)}</div></div>
        <div class="kv"><div class="kv-label">Timezone / Locale</div><div class="kv-val">${escapeHtml(`${env.timezone || '—'} · ${env.language || '—'}`)}</div></div>
        <div class="kv"><div class="kv-label">Timings</div><div class="kv-val mono">${escapeHtml(`TTFB ${perf.ttfbMs ?? '—'}ms · DCL ${perf.domContentLoadedMs ?? '—'}ms · Load ${perf.loadEventMs ?? '—'}ms`)}</div></div>
        <div class="kv"><div class="kv-label">Broken Images</div><div class="kv-val">${escapeHtml(String((diag.brokenImages || []).length))}</div></div>
      </div>
    </div>

    <div class="card">
      <h2>Console Logs (${escapeHtml(String((diag.consoleLogs || []).length))})</h2>
      <div class="filters" id="console-filters">
        <button class="active" data-filter="all">All</button>
        <button data-filter="error">Errors Only</button>
        <button data-filter="warn">Warnings</button>
      </div>
      ${
        consoleRows
          ? `<table id="console-table"><thead><tr><th>Level</th><th>Time</th><th>Message</th></tr></thead><tbody>${consoleRows}</tbody></table>`
          : '<p class="muted">No console entries captured.</p>'
      }
    </div>

    <div class="card">
      <h2>Network Requests (${escapeHtml(String((diag.networkLogs || []).length))})</h2>
      <div class="filters" id="net-filters">
        <button class="active" data-filter="all">All</button>
        <button data-filter="failed">Failed Only (4xx/5xx/ERR)</button>
      </div>
      ${
        networkRows
          ? `<table id="net-table"><thead><tr><th>Method</th><th>Status</th><th>Time</th><th>URL &amp; Snippet</th></tr></thead><tbody>${networkRows}</tbody></table>`
          : '<p class="muted">No network entries captured.</p>'
      }
    </div>

    <footer>Self-contained offline bug report · Generated 100% locally</footer>
  </div>
  <script>
    const cf = document.getElementById('console-filters');
    if (cf) cf.addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') return;
      cf.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
      e.target.classList.add('active');
      const mode = e.target.dataset.filter;
      document.querySelectorAll('#console-table tbody tr').forEach((tr) => {
        tr.style.display = mode === 'all' || tr.dataset.level === mode ? '' : 'none';
      });
    });
    const nf = document.getElementById('net-filters');
    if (nf) nf.addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') return;
      nf.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
      e.target.classList.add('active');
      const mode = e.target.dataset.filter;
      document.querySelectorAll('#net-table tbody tr').forEach((tr) => {
        tr.style.display = mode === 'all' || tr.dataset.failed === '1' ? '' : 'none';
      });
    });
  </script>
</body>
</html>`;
}

/**
 * Generates a structured JSON export bundle (without raw uncropped image overhead unless requested).
 */
export function buildJsonReport(snap, includeImage = false) {
  const payload = {
    schemaVersion: '1.0',
    generator: APP_CONFIG.appName,
    id: snap.id,
    title: snap.title,
    severity: snap.severity,
    createdAt: snap.createdAt,
    expectedBehavior: snap.expectedBehavior || '',
    actualBehavior: snap.actualBehavior || '',
    reproSteps: snap.reproSteps || [],
    environment: snap.environment || {},
    performance: snap.performance || {},
    diagnostics: snap.diagnostics || {},
  };
  if (includeImage && snap.screenshotDataUrl) {
    payload.screenshotDataUrl = snap.screenshotDataUrl;
  }
  return JSON.stringify(payload, null, 2);
}
