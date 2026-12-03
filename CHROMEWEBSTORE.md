# Chrome Web Store Listing — BugSnap Local — Local Bug Reporter

> Last Updated: 2026-12-03

## Store Listing

**Extension Name** [REQUIRED]
BugSnap Local — Local Bug Reporter

**Short Description** [REQUIRED]
Capture annotated screenshots, console errors, failed network requests, and browser info into Markdown or HTML — 100% local.

**Detailed Description** [REQUIRED]
Capture complete, developer-ready bug reports in one click without uploading screenshots or logs to any cloud server.

BugSnap Local combines visual screenshot annotation with automatic page diagnostics so developers, QA engineers, and product managers can file clear, reproducible issues in seconds.

Key features:
One-click bug capture of the active tab with screenshot, page URL, viewport size, browser/OS details, and page load timings.
Built-in annotation editor with arrows, highlight boxes, numbered step badges, text callouts, freehand drawing, cropping, and undo/redo.
Optional on-demand log recording for the current tab to capture console errors, warnings, failed network requests, and interaction steps.
Automatic masking of common sensitive URL parameters and bearer tokens before export.
Copy annotated screenshots directly to your clipboard or download crisp PNG files.
Generate clean, structured Markdown ready to paste into GitHub and GitLab issues.
Optional Pro Lifetime upgrade unlocks blur/pixelate redaction for sensitive information, unlimited console and network logs in exports, Jira Wiki / Linear / Notion / Slack templates, self-contained offline interactive HTML and JSON bug reports, and expanded local history.

How to use:
1. Open any webpage where you spot an issue.
2. (Optional) Click the BugSnap Local icon and choose "Record Logs" before reproducing the bug to capture live console errors, failed requests, and click steps.
3. Click "Snap Bug Now" (or press Alt+Shift+B) to capture the page and open BugSnap Studio.
4. Annotate the screenshot, review the captured diagnostics, and click "Copy PNG" or "Copy Markdown" to paste directly into your issue tracker.

Privacy first:
Everything runs locally in your browser. No account or login is required, and no screenshots, browsing history, or diagnostic logs are ever uploaded to external servers. The only network request happens if you voluntarily enter a Pro license key to verify your purchase.

Support & feedback:
Questions or feature requests? Contact tienthanh.phamm@gmail.com or visit our homepage.

**Category** [REQUIRED]
Developer Tools

**Single Purpose** [REQUIRED]
Captures local annotated screenshots and page diagnostics on the active tab to generate shareable bug reports.

**Primary Language** [REQUIRED]
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `extension/icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 PNG | ✅ Ready | `store-assets/screenshot-1-1280x800.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 PNG | ✅ Ready | `store-assets/screenshot-2-1280x800.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 PNG | ✅ Ready | `store-assets/small-promo-440x280.png` |

### Screenshot Notes
- Screenshot 1: Shows BugSnap Studio workspace with annotated checkout bug screenshot, numbered steps, redaction box, and live GitHub/Jira Markdown preview alongside Console & Network error tabs.
- Screenshot 2: Shows the 100% local privacy value proposition, one-click popup controls (Snap Bug Now, Snap & Crop, Record Logs), and self-contained offline HTML report export.
- Small Promo Tile: Clean brand tile highlighting "BugSnap Local — 1-Click Local Bug Reporter".

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `activeTab` | permissions | Grants temporary access strictly to the currently active tab when the user clicks the extension icon, uses the context menu, or presses the keyboard shortcut (Alt+Shift+B) so the extension can capture a screenshot and collect page diagnostics without requesting broad access to all websites. |
| `scripting` | permissions | Used exclusively when the user explicitly clicks "Snap Bug Now" or "Record Logs" on the active tab to read page viewport/performance diagnostics and optionally collect console errors, failed network requests, and click steps during bug reproduction. |
| `storage` | permissions | Stores user preferences (dark/light theme, secret masking toggle, preferred output format), recent captured bug snaps locally on the user's device, and the user's optional Pro license verification state. Uses local storage only and never syncs captured data off-device. |
| `contextMenus` | permissions | Adds right-click menu options ("Snap Bug with BugSnap Local" and "Start Recording Console & Network Logs") so users can capture or arm diagnostics directly from the page context menu. |
| `https://api.gumroad.com/*` | host_permissions | Used solely when a user enters a purchased Pro license key to verify validity against Gumroad's public license verification endpoint. No screenshots, page URLs, or diagnostics are ever sent to this endpoint. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | No | No | N/A | No |
| Health info | No | No | N/A | No |
| Financial info | No | No | N/A | No |
| Authentication info | No | No | Optional user-entered Gumroad license key is sent only to Gumroad's verify API upon explicit activation | Only Gumroad for license verification |
| Personal communications | No | No | N/A | No |
| Location | No | No | N/A | No |
| Web history | No | No | N/A | No |
| User activity | No | No | Captured strictly locally on active tab when user clicks Record/Snap; never transmitted off-device | No |
| Website content | No | No | Captured strictly locally on active tab when user clicks Snap; never transmitted off-device | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
`https://khoaixinhgai.github.io/bugsnap-local/privacy.html`

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]
Tien Thanh Pham (BugSnap Local)

**Contact Email** [REQUIRED]
tienthanh.phamm@gmail.com

**Support URL / Email** [RECOMMENDED]
`https://khoaixinhgai.github.io/bugsnap-local/`

**Homepage URL** [RECOMMENDED]
`https://khoaixinhgai.github.io/bugsnap-local/`

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-03 | Initial release: 1-click screenshot & diagnostics capture, canvas annotation editor, on-demand console/network/repro recorder, Markdown/Jira/Linear/Slack/HTML/JSON exports, and Gumroad Pro license verification. Extension ID: `blalcgpaphpkmnpamhipbjanbcnegedb` | In Review |

## Review Notes

### Known Issues / Limitations
- Chrome restricts extensions from capturing or running scripts on internal browser pages (`chrome://`, `edge://`, Chrome Web Store). The extension detects these pages and displays a clear user-facing explanation.
- Live console and fetch/XHR recording runs only when explicitly armed by the user on the active tab; without arming, instant snap still captures screenshot, environment info, broken images, and retroactive performance resource timings.
