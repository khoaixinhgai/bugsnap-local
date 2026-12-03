#!/usr/bin/env node
/**
 * Generates pixel-exact PNG extension icons (16, 48, 128) and Chrome Web Store
 * promotional graphics (440x280, 1280x800) using rsvg-convert.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ICON_SVG = path.join(ROOT, 'extension/icons/icon.svg');
const ICON_DIR = path.join(ROOT, 'extension/icons');
const ASSETS_DIR = path.join(ROOT, 'store-assets');

fs.mkdirSync(ASSETS_DIR, { recursive: true });

function renderSvgToPng(svgPath, pngPath, width, height) {
  execFileSync('rsvg-convert', ['-w', String(width), '-h', String(height), '-o', pngPath, svgPath], {
    stdio: 'inherit',
  });
}

// 1. Extension icons (exact 16x16, 48x48, 128x128)
for (const size of [16, 48, 128]) {
  const out = path.join(ICON_DIR, `icon-${size}.png`);
  renderSvgToPng(ICON_SVG, out, size, size);
  console.log(`Generated ${path.relative(ROOT, out)} (${size}x${size})`);
}

// 2. Small Promo Tile (440x280)
const promoSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="440" height="280" viewBox="0 0 440 280">
  <defs>
    <linearGradient id="pbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070b14"/>
      <stop offset="100%" stop-color="#172033"/>
    </linearGradient>
    <linearGradient id="pacc" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f97316"/>
      <stop offset="100%" stop-color="#ef4444"/>
    </linearGradient>
  </defs>
  <rect width="440" height="280" fill="url(#pbg)"/>
  <circle cx="385" cy="45" r="95" fill="#f97316" fill-opacity="0.12"/>
  <circle cx="55" cy="245" r="85" fill="#38bdf8" fill-opacity="0.1"/>

  <!-- Mini icon badge -->
  <rect x="28" y="28" width="54" height="54" rx="14" fill="#0f172a" stroke="#334155" stroke-width="2"/>
  <g fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round">
    <path d="M39 45 V38 H46"/><path d="M64 38 H71 V45"/>
    <path d="M39 65 V72 H46"/><path d="M64 72 H71 V65"/>
  </g>
  <ellipse cx="55" cy="57" rx="9" ry="11" fill="url(#pacc)"/>
  <circle cx="55" cy="46" r="5" fill="#f8fafc"/>

  <text x="96" y="51" fill="#f8fafc" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="22" font-weight="800">BugSnap Local</text>
  <text x="96" y="72" fill="#94a3b8" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="13" font-weight="500">100% Local · Zero Cloud</text>

  <text x="28" y="130" fill="#f8fafc" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="25" font-weight="800">1-Click Bug Reports</text>
  <text x="28" y="160" fill="#cbd5e1" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="15">Annotate + Console &amp; Network Logs</text>
  <text x="28" y="182" fill="#cbd5e1" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="15">to GitHub, Jira, Slack &amp; Offline HTML</text>

  <rect x="28" y="214" width="128" height="34" rx="8" fill="url(#pacc)"/>
  <text x="92" y="236" text-anchor="middle" fill="#ffffff" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="13" font-weight="700">Alt+Shift+B Snap</text>

  <rect x="168" y="214" width="120" height="34" rx="8" fill="#0f172a" stroke="#334155" stroke-width="1.5"/>
  <text x="228" y="236" text-anchor="middle" fill="#86efac" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="13" font-weight="700">No Login Needed</text>
</svg>`;

const promoSvgPath = path.join(ASSETS_DIR, 'small-promo-440x280.svg');
fs.writeFileSync(promoSvgPath, promoSvg);
renderSvgToPng(promoSvgPath, path.join(ASSETS_DIR, 'small-promo-440x280.png'), 440, 280);
fs.unlinkSync(promoSvgPath);
console.log('Generated store-assets/small-promo-440x280.png (440x280)');

// 3. Store Screenshot 1 (1280x800) — Studio Workspace Showcase
const shot1Svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800">
  <defs>
    <linearGradient id="sbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070b14"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="btnGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f97316"/>
      <stop offset="100%" stop-color="#ea580c"/>
    </linearGradient>
  </defs>
  <rect width="1280" height="800" fill="url(#sbg)"/>

  <!-- Header caption -->
  <text x="56" y="64" fill="#f8fafc" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="34" font-weight="800">Annotate Bugs + Auto-Collect Console &amp; API Errors Locally</text>
  <text x="56" y="96" fill="#94a3b8" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="18">Copy annotated PNG &amp; clean Markdown straight into GitHub, Jira, GitLab, Linear, or Slack — zero cloud upload.</text>

  <!-- Browser Studio Mock Frame -->
  <rect x="56" y="124" width="1168" height="632" rx="16" fill="#0f172a" stroke="#334155" stroke-width="2"/>
  <!-- Top studio bar -->
  <rect x="56" y="124" width="1168" height="54" rx="16" fill="#111827"/>
  <rect x="56" y="160" width="1168" height="18" fill="#111827"/>
  <line x1="56" y1="178" x2="1224" y2="178" stroke="#1e293b" stroke-width="1.5"/>

  <rect x="78" y="137" width="380" height="28" rx="7" fill="#1e293b"/>
  <text x="92" y="156" fill="#f8fafc" font-family="-apple-system, Helvetica, sans-serif" font-size="14" font-weight="600">POST /api/v2/checkout failed (500)</text>

  <rect x="470" y="137" width="76" height="28" rx="7" fill="#3f1d24" stroke="#ef4444" stroke-width="1"/>
  <text x="508" y="156" text-anchor="middle" fill="#fca5a5" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="700">HIGH</text>

  <rect x="920" y="136" width="118" height="30" rx="7" fill="#1e293b" stroke="#334155"/>
  <text x="979" y="156" text-anchor="middle" fill="#e2e8f0" font-family="-apple-system, Helvetica, sans-serif" font-size="13" font-weight="600">Copy PNG</text>
  <rect x="1048" y="136" width="154" height="30" rx="7" fill="url(#btnGrad)"/>
  <text x="1125" y="156" text-anchor="middle" fill="#ffffff" font-family="-apple-system, Helvetica, sans-serif" font-size="13" font-weight="700">Copy Markdown</text>

  <!-- Toolbar -->
  <rect x="56" y="178" width="772" height="44" fill="#0f172a"/>
  <line x1="56" y1="222" x2="828" y2="222" stroke="#1e293b" stroke-width="1.5"/>
  <rect x="74" y="187" width="72" height="26" rx="6" fill="#f97316" fill-opacity="0.2" stroke="#f97316"/>
  <text x="110" y="204" text-anchor="middle" fill="#fb923c" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="700">Arrow</text>
  <text x="172" y="204" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="600">Box</text>
  <text x="224" y="204" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="600">Step 1-2-3</text>
  <text x="314" y="204" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="600">Text</text>
  <text x="366" y="204" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="600">Blur PII</text>
  <text x="440" y="204" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="600">Crop</text>
  <circle cx="520" cy="200" r="8" fill="#ef4444" stroke="#ffffff" stroke-width="2"/>
  <circle cx="546" cy="200" r="8" fill="#f97316"/>
  <circle cx="572" cy="200" r="8" fill="#22c55e"/>
  <circle cx="598" cy="200" r="8" fill="#38bdf8"/>

  <!-- Left Canvas Stage -->
  <rect x="56" y="222" width="772" height="484" fill="#030712"/>
  <!-- Simulated webpage screenshot inside canvas -->
  <rect x="96" y="252" width="692" height="424" rx="10" fill="#ffffff"/>
  <rect x="96" y="252" width="692" height="46" rx="10" fill="#f8fafc"/>
  <text x="122" y="281" fill="#0f172a" font-family="-apple-system, Helvetica, sans-serif" font-size="16" font-weight="700">Checkout — Acme SaaS Billing</text>

  <!-- Simulated blurred PII field -->
  <text x="126" y="336" fill="#475569" font-family="-apple-system, Helvetica, sans-serif" font-size="13" font-weight="600">Customer Email (Redacted with Blur)</text>
  <rect x="126" y="348" width="286" height="36" rx="6" fill="#e2e8f0"/>
  <g fill="#94a3b8">
    <rect x="134" y="356" width="20" height="20"/><rect x="158" y="356" width="20" height="20" fill="#cbd5e1"/>
    <rect x="182" y="356" width="20" height="20" fill="#64748b"/><rect x="206" y="356" width="20" height="20" fill="#94a3b8"/>
    <rect x="230" y="356" width="20" height="20" fill="#cbd5e1"/><rect x="254" y="356" width="20" height="20" fill="#64748b"/>
    <rect x="278" y="356" width="20" height="20" fill="#94a3b8"/><rect x="302" y="356" width="20" height="20" fill="#cbd5e1"/>
    <rect x="326" y="356" width="20" height="20" fill="#64748b"/><rect x="350" y="356" width="20" height="20" fill="#94a3b8"/>
    <rect x="374" y="356" width="20" height="20" fill="#cbd5e1"/>
  </g>
  <rect x="126" y="348" width="286" height="36" rx="6" fill="none" stroke="#334155" stroke-dasharray="6 4" stroke-width="2"/>

  <!-- Simulated broken checkout button -->
  <rect x="126" y="420" width="356" height="52" rx="8" fill="#fef2f2" stroke="#fca5a5" stroke-width="1.5"/>
  <text x="142" y="451" fill="#b91c1c" font-family="Menlo, monospace" font-size="13.5" font-weight="700">Error 500: discountCents is undefined</text>

  <rect x="126" y="502" width="190" height="44" rx="8" fill="#2563eb"/>
  <text x="221" y="529" text-anchor="middle" fill="#ffffff" font-family="-apple-system, Helvetica, sans-serif" font-size="15" font-weight="700">Complete Payment</text>

  <!-- Vector annotations drawn on top -->
  <rect x="116" y="410" width="376" height="72" rx="10" fill="none" stroke="#ef4444" stroke-width="4.5"/>
  <!-- Red arrow -->
  <line x1="575" y1="362" x2="504" y2="420" stroke="#ef4444" stroke-width="5.5" stroke-linecap="round"/>
  <polygon points="494,428 518,424 506,408" fill="#ef4444"/>
  <!-- Callout pill -->
  <rect x="556" y="330" width="212" height="38" rx="8" fill="#ef4444"/>
  <text x="572" y="354" fill="#ffffff" font-family="-apple-system, Helvetica, sans-serif" font-size="14" font-weight="700">Crashes after coupon click</text>

  <!-- Step numbered badges -->
  <circle cx="332" cy="500" r="18" fill="#f97316" stroke="#ffffff" stroke-width="3"/>
  <text x="332" y="506" text-anchor="middle" fill="#ffffff" font-family="-apple-system, Helvetica, sans-serif" font-size="17" font-weight="800">1</text>
  <circle cx="504" cy="476" r="18" fill="#ef4444" stroke="#ffffff" stroke-width="3"/>
  <text x="504" y="482" text-anchor="middle" fill="#ffffff" font-family="-apple-system, Helvetica, sans-serif" font-size="17" font-weight="800">2</text>

  <!-- Bottom export bar -->
  <rect x="56" y="706" width="772" height="50" fill="#0f172a"/>
  <line x1="56" y1="706" x2="828" y2="706" stroke="#1e293b" stroke-width="1.5"/>
  <text x="76" y="736" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="13">1440x900 · 1 console err · 1 failed req · 100% local</text>
  <rect x="530" y="717" width="132" height="28" rx="6" fill="#1e293b" stroke="#334155"/>
  <text x="596" y="735" text-anchor="middle" fill="#f8fafc" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="600">Export Offline HTML</text>
  <rect x="672" y="717" width="136" height="28" rx="6" fill="#1e293b" stroke="#334155"/>
  <text x="740" y="735" text-anchor="middle" fill="#f8fafc" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="600">Download PNG</text>

  <!-- Right Inspector Pane -->
  <line x1="828" y1="178" x2="828" y2="756" stroke="#1e293b" stroke-width="2"/>
  <text x="860" y="206" fill="#f97316" font-family="-apple-system, Helvetica, sans-serif" font-size="13" font-weight="700">Report</text>
  <line x1="836" y1="220" x2="928" y2="220" stroke="#f97316" stroke-width="2.5"/>
  <text x="954" y="206" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="13" font-weight="600">Console (1)</text>
  <text x="1054" y="206" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="13" font-weight="600">Network (1)</text>
  <text x="1156" y="206" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="13" font-weight="600">Env</text>
  <line x1="828" y1="222" x2="1224" y2="222" stroke="#1e293b" stroke-width="1.5"/>

  <!-- Live Markdown preview box -->
  <text x="848" y="250" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="700">LIVE MARKDOWN OUTPUT</text>
  <rect x="848" y="262" width="356" height="474" rx="10" fill="#070b14" stroke="#1e293b"/>
  <g font-family="Menlo, Monaco, monospace" font-size="11.5" fill="#cbd5e1">
    <text x="862" y="288" fill="#fb923c" font-weight="700">## [HIGH] POST /api/v2/checkout (500)</text>
    <text x="862" y="318" fill="#38bdf8" font-weight="700">### Steps to Reproduce</text>
    <text x="862" y="338">1. Clicked "Apply Coupon" (#coupon)</text>
    <text x="862" y="356">2. Clicked "Complete Payment"</text>
    <text x="862" y="386" fill="#38bdf8" font-weight="700">### Environment</text>
    <text x="862" y="406">| URL      | /checkout?token=[REDACTED]</text>
    <text x="862" y="424">| Browser  | Chrome 131 · macOS</text>
    <text x="862" y="442">| Viewport | 1440x900 (DPR 2)</text>
    <text x="862" y="460">| Timing   | TTFB 112ms · Load 910ms</text>
    <text x="862" y="490" fill="#fca5a5" font-weight="700">### Console Errors (1)</text>
    <text x="862" y="510" fill="#fca5a5">TypeError: Cannot read properties</text>
    <text x="862" y="528" fill="#fca5a5">  of undefined ('discountCents')</text>
    <text x="862" y="546" fill="#94a3b8">  at applyCoupon (checkout.js:418)</text>
    <text x="862" y="576" fill="#fca5a5" font-weight="700">### Failed Network Requests (1)</text>
    <text x="862" y="596">| POST | 500 | 342ms | /api/v2/checkout</text>
    <text x="862" y="636" fill="#86efac">✓ Auto-masked URL secrets &amp; JWTs</text>
    <text x="862" y="656" fill="#86efac">✓ Ready for GitHub / Jira / Slack</text>
  </g>
</svg>`;

const shot1SvgPath = path.join(ASSETS_DIR, 'screenshot-1.svg');
fs.writeFileSync(shot1SvgPath, shot1Svg);
renderSvgToPng(shot1SvgPath, path.join(ASSETS_DIR, 'screenshot-1-1280x800.png'), 1280, 800);
fs.unlinkSync(shot1SvgPath);
console.log('Generated store-assets/screenshot-1-1280x800.png (1280x800)');

// 4. Store Screenshot 2 (1280x800) — Privacy & Features Highlight
const shot2Svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800">
  <defs>
    <linearGradient id="s2bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070b14"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <linearGradient id="s2acc" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f97316"/>
      <stop offset="100%" stop-color="#ea580c"/>
    </linearGradient>
  </defs>
  <rect width="1280" height="800" fill="url(#s2bg)"/>

  <text x="640" y="88" text-anchor="middle" fill="#f8fafc" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="38" font-weight="800">Privacy-First Bug Reporting Without Cloud Subscriptions</text>
  <text x="640" y="124" text-anchor="middle" fill="#94a3b8" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="19">Everything stays inside your browser. Zero account walls. Minimal permissions.</text>

  <!-- 3 Feature Cards -->
  <rect x="72" y="176" width="356" height="530" rx="18" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>
  <rect x="98" y="206" width="84" height="30" rx="15" fill="#22c55e" fill-opacity="0.16"/>
  <text x="140" y="226" text-anchor="middle" fill="#86efac" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="700">100% LOCAL</text>
  <text x="98" y="274" fill="#f8fafc" font-family="-apple-system, Helvetica, sans-serif" font-size="24" font-weight="800">Zero Cloud Upload</text>
  <text x="98" y="308" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="15">Safe for internal dashboards,</text>
  <text x="98" y="330" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="15">staging apps &amp; client NDAs.</text>
  <g font-family="-apple-system, Helvetica, sans-serif" font-size="15" fill="#e2e8f0">
    <text x="98" y="392">✓ Active-tab permission only</text>
    <text x="98" y="428">✓ No &lt;all_urls&gt; spying</text>
    <text x="98" y="464">✓ Auto-masks URL tokens</text>
    <text x="98" y="500">✓ Redacts Bearer JWTs</text>
    <text x="98" y="536">✓ Never reads storage values</text>
    <text x="98" y="572">✓ Never logs password fields</text>
  </g>

  <rect x="462" y="176" width="356" height="530" rx="18" fill="#0f172a" stroke="#f97316" stroke-width="2"/>
  <rect x="488" y="206" width="118" height="30" rx="15" fill="#f97316" fill-opacity="0.2"/>
  <text x="547" y="226" text-anchor="middle" fill="#fdba74" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="700">LIVE RECORDER</text>
  <text x="488" y="274" fill="#f8fafc" font-family="-apple-system, Helvetica, sans-serif" font-size="24" font-weight="800">Full Diagnostics</text>
  <text x="488" y="308" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="15">Arm recording in 1 click, repro</text>
  <text x="488" y="330" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="15">your bug, then hit Alt+Shift+B.</text>
  <g font-family="-apple-system, Helvetica, sans-serif" font-size="15" fill="#e2e8f0">
    <text x="488" y="392">✓ Console errors &amp; stacks</text>
    <text x="488" y="428">✓ Failed fetch &amp; XHR (4xx/5xx)</text>
    <text x="488" y="464">✓ Auto click Repro Steps</text>
    <text x="488" y="500">✓ Broken image detector</text>
    <text x="488" y="536">✓ TTFB / DOM / Load timings</text>
    <text x="488" y="572">✓ Viewport, DPR, OS &amp; Browser</text>
  </g>

  <rect x="852" y="176" width="356" height="530" rx="18" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>
  <rect x="878" y="206" width="112" height="30" rx="15" fill="#38bdf8" fill-opacity="0.18"/>
  <text x="934" y="226" text-anchor="middle" fill="#7dd3fc" font-family="-apple-system, Helvetica, sans-serif" font-size="12" font-weight="700">FAST EXPORTS</text>
  <text x="878" y="274" fill="#f8fafc" font-family="-apple-system, Helvetica, sans-serif" font-size="24" font-weight="800">Paste Anywhere</text>
  <text x="878" y="308" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="15">Ship clean tickets to your team</text>
  <text x="878" y="330" fill="#94a3b8" font-family="-apple-system, Helvetica, sans-serif" font-size="15">in the format they already use.</text>
  <g font-family="-apple-system, Helvetica, sans-serif" font-size="15" fill="#e2e8f0">
    <text x="878" y="392">✓ Clipboard PNG (Cmd/Ctrl+V)</text>
    <text x="878" y="428">✓ GitHub &amp; GitLab Markdown</text>
    <text x="878" y="464">✓ Jira Wiki &amp; Linear / Notion</text>
    <text x="878" y="500">✓ Slack formatted summaries</text>
    <text x="878" y="536">✓ Offline interactive HTML file</text>
    <text x="878" y="572">✓ Structured JSON export</text>
  </g>

  <rect x="488" y="630" width="304" height="44" rx="10" fill="url(#s2acc)"/>
  <text x="640" y="658" text-anchor="middle" fill="#ffffff" font-family="-apple-system, Helvetica, sans-serif" font-size="15" font-weight="700">Free Forever · Optional $9 Pro</text>
</svg>`;

const shot2SvgPath = path.join(ASSETS_DIR, 'screenshot-2.svg');
fs.writeFileSync(shot2SvgPath, shot2Svg);
renderSvgToPng(shot2SvgPath, path.join(ASSETS_DIR, 'screenshot-2-1280x800.png'), 1280, 800);
fs.unlinkSync(shot2SvgPath);
console.log('Generated store-assets/screenshot-2-1280x800.png (1280x800)');
