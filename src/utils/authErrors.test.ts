import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractFirebaseAuthCode,
  formatFirebaseAuthError,
  isAuthPopupCancelled,
  shouldOfferRedirectFallback,
  toCustomerSafeError,
} from './authErrors';

test('extractFirebaseAuthCode reads code property or auth/ token from message', () => {
  assert.equal(extractFirebaseAuthCode({ code: 'auth/unauthorized-domain' }), 'auth/unauthorized-domain');
  assert.equal(
    extractFirebaseAuthCode(new Error('Firebase: Error (auth/invalid-api-key).')),
    'auth/invalid-api-key'
  );
  assert.equal(extractFirebaseAuthCode(new Error('Random failure')), '');
});

test('popup cancellation codes are detected cleanly', () => {
  assert.equal(isAuthPopupCancelled('auth/popup-closed-by-user'), true);
  assert.equal(isAuthPopupCancelled('auth/cancelled-popup-request'), true);
  assert.equal(isAuthPopupCancelled('auth/popup-blocked'), false);

  const res = formatFirebaseAuthError({ code: 'auth/popup-closed-by-user' }, 'en', 'google');
  assert.equal(res.isCancelled, true);
  assert.equal(res.message, '');
});

test('customer-facing auth errors preserve internal .code without exposing Firebase, API keys, or raw codes', () => {
  const blocked = formatFirebaseAuthError({ code: 'auth/popup-blocked' }, 'en', 'google');
  assert.equal(blocked.code, 'auth/popup-blocked');
  assert.equal(blocked.offerRedirectFallback, true);
  assert.doesNotMatch(blocked.message, /auth\/|Firebase|API/i);

  const domain = formatFirebaseAuthError(
    { code: 'auth/unauthorized-domain' },
    'en',
    'google',
    'bazarmartbd.vercel.app'
  );
  assert.equal(domain.code, 'auth/unauthorized-domain');
  assert.doesNotMatch(domain.message, /auth\/|Firebase|Console|Authorized domains/i);
  assert.equal(domain.offerRedirectFallback, false);

  const disabledGoogle = formatFirebaseAuthError({ code: 'auth/operation-not-allowed' }, 'en', 'google');
  assert.equal(disabledGoogle.code, 'auth/operation-not-allowed');
  assert.match(disabledGoogle.message, /Google Sign-In/i);
  assert.doesNotMatch(disabledGoogle.message, /Firebase|Console|auth\//i);

  const badKey = formatFirebaseAuthError({ code: 'auth/invalid-api-key' }, 'bn', 'google');
  assert.equal(badKey.code, 'auth/invalid-api-key');
  assert.doesNotMatch(badKey.message, /Firebase|API|auth\//i);
});

test('unknown auth errors show friendly copy and never leak raw technical strings', () => {
  const withCode = formatFirebaseAuthError({ code: 'auth/custom-failure' }, 'en', 'google');
  assert.equal(withCode.code, 'auth/custom-failure');
  assert.doesNotMatch(withCode.message, /auth\/|Error code/i);

  const withMsg = formatFirebaseAuthError(new Error('Internal stack trace boom'), 'en', 'google');
  assert.doesNotMatch(withMsg.message, /stack trace|boom/i);
});

test('toCustomerSafeError masks raw Firestore JSON and network errors while keeping validation messages', () => {
  const jsonErr = new Error('{"error":"Missing or insufficient permissions.","authInfo":{"userId":"abc"}}');
  assert.equal(
    toCustomerSafeError(jsonErr, 'bn', 'অনুরোধ সম্পন্ন হয়নি।', 'Could not complete request.'),
    'অনুরোধ সম্পন্ন হয়নি।'
  );

  const netErr = new Error('Failed to fetch');
  assert.equal(
    toCustomerSafeError(netErr, 'en', 'ত্রুটি', 'Fallback'),
    'Please check your internet connection and try again.'
  );

  const stockErr = new Error('Not enough stock remaining for this item.');
  assert.equal(
    toCustomerSafeError(stockErr, 'en', 'ত্রুটি', 'Fallback'),
    'Not enough stock remaining for this item.'
  );
});

test('redirect fallback codes match popup-blocked and unsupported environments', () => {
  assert.equal(shouldOfferRedirectFallback('auth/popup-blocked'), true);
  assert.equal(shouldOfferRedirectFallback('auth/web-storage-unsupported'), true);
  assert.equal(shouldOfferRedirectFallback('auth/operation-not-supported-in-this-environment'), true);
  assert.equal(shouldOfferRedirectFallback('auth/unauthorized-domain'), false);
});
