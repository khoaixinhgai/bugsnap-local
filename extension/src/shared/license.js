/**
 * BugSnap Local — Gumroad v2 License Verification & Pro Entitlement Engine
 *
 * Uses Gumroad's public POST /v2/licenses/verify endpoint directly from the extension.
 * No custom backend server required. Zero monthly infrastructure cost.
 */

import { APP_CONFIG, PRO_FEATURES } from './config.js';
import {
  clearStoredLicense,
  getStoredLicense,
  saveStoredLicense,
} from './storage.js';

/**
 * Normalizes a Gumroad license key string.
 * @param {string} rawKey
 * @returns {string}
 */
export function normalizeLicenseKey(rawKey) {
  return String(rawKey || '').trim().toUpperCase();
}

/**
 * Verifies a license key against Gumroad API v2.
 * Accepts optional `fetchImpl` and `config` for deterministic unit testing.
 *
 * @param {string} rawKey
 * @param {{ incrementUses?: boolean, fetchImpl?: typeof fetch, config?: typeof APP_CONFIG }} [opts]
 */
export async function verifyGumroadLicense(rawKey, opts = {}) {
  const {
    incrementUses = true,
    fetchImpl = globalThis.fetch,
    config = APP_CONFIG,
  } = opts;

  const licenseKey = normalizeLicenseKey(rawKey);
  if (!licenseKey || licenseKey.length < 8) {
    return { valid: false, error: 'Please enter a valid Gumroad license key.' };
  }

  const productId = config.gumroad.productId;
  if (!productId || productId === 'REPLACE_WITH_GUMROAD_PRODUCT_ID') {
    return {
      valid: false,
      error:
        'Gumroad Product ID is not configured yet. Update APP_CONFIG.gumroad.productId in src/shared/config.js before activating live keys.',
    };
  }

  try {
    const body = new URLSearchParams({
      product_id: productId,
      license_key: licenseKey,
      increment_uses_count: incrementUses ? 'true' : 'false',
    });

    const response = await fetchImpl(config.gumroad.verifyEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok || !payload?.success) {
      const msg = payload?.message || `License verification failed (HTTP ${response.status}).`;
      return { valid: false, error: msg };
    }

    const purchase = payload.purchase || {};
    if (purchase.refunded) {
      return { valid: false, error: 'This license key was refunded and is no longer active.' };
    }
    if (purchase.chargebacked) {
      return { valid: false, error: 'This license key was disputed/chargebacked and is revoked.' };
    }
    if (purchase.subscription_cancelled_at || purchase.subscription_failed_at) {
      return { valid: false, error: 'This subscription license is no longer active.' };
    }

    return {
      valid: true,
      license: {
        key: licenseKey,
        tier: 'pro',
        email: purchase.email || '',
        productName: purchase.product_name || `${config.appName} Pro`,
        uses: payload.uses ?? 1,
        purchasedAt: purchase.created_at || new Date().toISOString(),
        verifiedAt: Date.now(),
        test: Boolean(purchase.test),
      },
    };
  } catch (err) {
    return {
      valid: false,
      networkError: true,
      error: `Could not reach Gumroad to verify license (${err?.message || 'network error'}). Check your internet connection and retry.`,
    };
  }
}

/**
 * Activates and persists a Pro license key locally.
 * @param {string} rawKey
 */
export async function activateLicenseKey(rawKey) {
  const result = await verifyGumroadLicense(rawKey, { incrementUses: true });
  if (!result.valid) {
    return result;
  }
  await saveStoredLicense(result.license);
  return result;
}

/**
 * Removes the stored Pro license key from this browser.
 */
export async function deactivateLicense() {
  await clearStoredLicense();
}

/**
 * Returns current license status from local storage.
 * Silently re-validates online once every 7 days without burning activation count;
 * gracefully stays active offline if Gumroad cannot be reached.
 */
export async function getLicenseStatus(opts = {}) {
  const { allowBackgroundReverify = true } = opts;
  const stored = await getStoredLicense();
  if (!stored || stored.tier !== 'pro' || !stored.key) {
    return { isPro: false, license: null };
  }

  const ageMs = Date.now() - (stored.verifiedAt || 0);
  if (
    allowBackgroundReverify &&
    ageMs > APP_CONFIG.gumroad.reverifyIntervalMs &&
    APP_CONFIG.gumroad.productId !== 'REPLACE_WITH_GUMROAD_PRODUCT_ID'
  ) {
    const check = await verifyGumroadLicense(stored.key, { incrementUses: false });
    if (check.valid) {
      await saveStoredLicense(check.license);
      return { isPro: true, license: check.license };
    }
    // Revoke only if Gumroad explicitly rejected/refunded (not on temporary offline network failure)
    if (!check.networkError) {
      await clearStoredLicense();
      return { isPro: false, license: null, revokedReason: check.error };
    }
  }

  return { isPro: true, license: stored };
}

/**
 * Checks whether a specific Pro feature is unlocked.
 * @param {string} feature
 * @param {boolean} isPro
 */
export function hasFeatureAccess(feature, isPro) {
  if (isPro) return true;
  return !Object.values(PRO_FEATURES).includes(feature);
}
