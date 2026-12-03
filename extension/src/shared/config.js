/**
 * BugSnap Local — Central App & Monetization Configuration
 *
 * BEFORE PUBLISHING:
 * 1. Create a $9 Lifetime product on Gumroad (https://gumroad.com).
 * 2. Enable "Generate a unique license key per sale" in the product Content tab.
 * 3. Paste your Gumroad product_id and checkout URL below.
 * 4. Update WEBSITE_URL after enabling GitHub Pages / Cloudflare Pages for `site/`.
 */

export const APP_CONFIG = Object.freeze({
  appName: 'BugSnap Local',
  version: '1.0.0',

  // Public landing page & links (GitHub Pages)
  websiteUrl: 'https://khoaixinhgai.github.io/bugsnap-local/',
  privacyUrl: 'https://khoaixinhgai.github.io/bugsnap-local/privacy.html',
  supportEmail: 'tienthanh.phamm@gmail.com',

  // Gumroad Pro License Configuration ($9 Lifetime Early Bird)
  gumroad: Object.freeze({
    verifyEndpoint: 'https://api.gumroad.com/v2/licenses/verify',
    // Gumroad Product ID for BugSnap Local Pro — Lifetime License
    productId: 'rrks8ehj2AgbhE7_F-Juzg==',
    // Live Gumroad Checkout URL
    checkoutUrl: 'https://tienthanh55.gumroad.com/l/bugsnap-local-pro',
    priceDisplay: '$9 one-time',
    reverifyIntervalMs: 7 * 24 * 60 * 60 * 1000, // Re-check active licenses once every 7 days
  }),

  // Free vs Pro Limits
  limits: Object.freeze({
    freeMaxHistorySnaps: 3,
    proMaxHistorySnaps: 50,
    freeMaxConsoleInReport: 3,
    freeMaxNetworkInReport: 2,
    freeMaxStepsInReport: 3,
    maxRecorderEvents: 150,
    maxBreadcrumbs: 30,
  }),
});

export const PRO_FEATURES = Object.freeze({
  BLUR_REDACT: 'blur_redact',
  HTML_EXPORT: 'html_export',
  JSON_EXPORT: 'json_export',
  MULTI_TEMPLATES: 'multi_templates',
  FULL_LOGS: 'full_logs',
  UNBRANDED_EXPORT: 'unbranded_export',
  EXTENDED_HISTORY: 'extended_history',
});
