# BugSnap Local — 1-Click Local Bug Reporter

100% local Manifest V3 Chrome Extension for developers, QA engineers, and product teams.
Capture annotated screenshots, redact PII, collect console errors, failed network requests, and browser environment diagnostics into clean Markdown (GitHub/GitLab/Jira/Linear/Slack) or self-contained offline HTML reports — with zero backend server costs.

## Project Structure

- `extension/` — Unpacked Manifest V3 Chrome Extension (load directly in `chrome://extensions`)
- `site/` — Static Landing Page + Chrome Web Store Privacy Policy (deploy free on GitHub Pages / Cloudflare Pages)
- `store-assets/` — Generated Chrome Web Store icons, screenshots (1280×800), and promo tile (440×280)
- `scripts/` — Asset generator (`generate-assets.mjs`) and Chrome Web Store ZIP packager (`package-extension.sh`)
- `tests/` — Automated Node.js unit test suite (`node --test`)
- `CHROMEWEBSTORE.md` — Complete Chrome Web Store listing, permission justifications & privacy disclosure
- `LAUNCH_KIT.md` — Gumroad setup guide, store submission checklist, and launch post templates

## Quick Start

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `extension/` folder.
4. Click the BugSnap Local icon on any webpage to snap a bug or arm live log recording.

## Configure Gumroad Monetization

Edit `extension/src/shared/config.js`:
- Set `APP_CONFIG.gumroad.productId` to your Gumroad Product ID.
- Set `APP_CONFIG.gumroad.checkoutUrl` to your Gumroad Checkout URL.
- Set `APP_CONFIG.websiteUrl` and `APP_CONFIG.privacyUrl` to your hosted `site/` URLs.

## Run Tests & Build Store Package

```bash
# Run unit tests
node --test tests/*.test.mjs

# Regenerate PNG icons & store showcase graphics
node scripts/generate-assets.mjs

# Build clean Chrome Web Store ZIP (dist/bugsnap-local-v1.0.0.zip)
bash scripts/package-extension.sh
```
