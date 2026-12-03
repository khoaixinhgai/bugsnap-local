import assert from 'node:assert/strict';
import test from 'node:test';
import { APP_CONFIG, PRO_FEATURES } from '../extension/src/shared/config.js';
import { hasFeatureAccess, verifyGumroadLicense } from '../extension/src/shared/license.js';

const TEST_CONFIG = {
  ...APP_CONFIG,
  gumroad: {
    ...APP_CONFIG.gumroad,
    productId: 'TEST_PRODUCT_ID_123==',
  },
};

test('verifyGumroadLicense rejects blank or too-short keys locally without network call', async () => {
  let called = false;
  const res = await verifyGumroadLicense('abc', {
    config: TEST_CONFIG,
    fetchImpl: async () => {
      called = true;
      throw new Error('Should not be called');
    },
  });
  assert.equal(res.valid, false);
  assert.equal(called, false);
});

test('verifyGumroadLicense accepts active non-refunded Gumroad purchase', async () => {
  let capturedBody = '';
  const mockFetch = async (_url, init) => {
    capturedBody = init.body;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        uses: 1,
        purchase: {
          email: 'buyer@devteam.io',
          product_name: 'BugSnap Local Pro',
          created_at: '2026-12-03T09:00:00Z',
          refunded: false,
          chargebacked: false,
          test: false,
        },
      }),
    };
  };

  const res = await verifyGumroadLicense('  abcd1234-ef567890  ', {
    config: TEST_CONFIG,
    fetchImpl: mockFetch,
    incrementUses: true,
  });

  assert.equal(res.valid, true);
  assert.equal(res.license.key, 'ABCD1234-EF567890');
  assert.equal(res.license.email, 'buyer@devteam.io');
  assert.match(capturedBody, /increment_uses_count=true/);
  assert.match(capturedBody, /product_id=TEST_PRODUCT_ID_123/);
});

test('verifyGumroadLicense blocks refunded and chargebacked licenses', async () => {
  const refundedFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      uses: 1,
      purchase: { refunded: true, chargebacked: false },
    }),
  });
  const res1 = await verifyGumroadLicense('AAAA-BBBB-CCCC-DDDD', {
    config: TEST_CONFIG,
    fetchImpl: refundedFetch,
  });
  assert.equal(res1.valid, false);
  assert.match(res1.error, /refunded/i);

  const chargebackFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      uses: 1,
      purchase: { refunded: false, chargebacked: true },
    }),
  });
  const res2 = await verifyGumroadLicense('AAAA-BBBB-CCCC-DDDD', {
    config: TEST_CONFIG,
    fetchImpl: chargebackFetch,
  });
  assert.equal(res2.valid, false);
  assert.match(res2.error, /chargebacked/i);
});

test('verifyGumroadLicense flags network failures cleanly so offline Pro keeps working', async () => {
  const res = await verifyGumroadLicense('AAAA-BBBB-CCCC-DDDD', {
    config: TEST_CONFIG,
    fetchImpl: async () => {
      throw new Error('ENOTFOUND');
    },
  });
  assert.equal(res.valid, false);
  assert.equal(res.networkError, true);
});

test('hasFeatureAccess enforces Pro gates properly', () => {
  assert.equal(hasFeatureAccess(PRO_FEATURES.BLUR_REDACT, false), false);
  assert.equal(hasFeatureAccess(PRO_FEATURES.HTML_EXPORT, false), false);
  assert.equal(hasFeatureAccess(PRO_FEATURES.BLUR_REDACT, true), true);
  assert.equal(hasFeatureAccess('basic_arrow', false), true);
});
