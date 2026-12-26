import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractFirebaseAuthCode,
  formatFirebaseAuthError,
  isAuthPopupCancelled,
  shouldOfferRedirectFallback,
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

test('popup-blocked, unauthorized-domain, operation-not-allowed, and invalid-api-key include exact error codes', () => {
  const blocked = formatFirebaseAuthError({ code: 'auth/popup-blocked' }, 'en', 'google');
  assert.match(blocked.message, /auth\/popup-blocked/);
  assert.equal(blocked.offerRedirectFallback, true);

  const domain = formatFirebaseAuthError(
    { code: 'auth/unauthorized-domain' },
    'en',
    'google',
    'bazarmartbd.vercel.app'
  );
  assert.match(domain.message, /auth\/unauthorized-domain/);
  assert.match(domain.message, /bazarmartbd\.vercel\.app/);
  assert.equal(domain.offerRedirectFallback, false);

  const disabledGoogle = formatFirebaseAuthError({ code: 'auth/operation-not-allowed' }, 'en', 'google');
  assert.match(disabledGoogle.message, /auth\/operation-not-allowed/);
  assert.match(disabledGoogle.message, /Google Sign-In/i);

  const disabledEmail = formatFirebaseAuthError({ code: 'auth/operation-not-allowed' }, 'en', 'email');
  assert.match(disabledEmail.message, /Email\/Password/i);

  const badKey = formatFirebaseAuthError({ code: 'auth/invalid-api-key' }, 'bn', 'google');
  assert.match(badKey.message, /auth\/invalid-api-key/);
});

test('unknown error surfaces exact code or message instead of hiding it', () => {
  const withCode = formatFirebaseAuthError({ code: 'auth/custom-failure' }, 'en', 'google');
  assert.match(withCode.message, /auth\/custom-failure/);

  const withMsg = formatFirebaseAuthError(new Error('Something broke badly'), 'en', 'google');
  assert.match(withMsg.message, /Something broke badly/);
});

test('redirect fallback codes match popup-blocked and unsupported environments', () => {
  assert.equal(shouldOfferRedirectFallback('auth/popup-blocked'), true);
  assert.equal(shouldOfferRedirectFallback('auth/web-storage-unsupported'), true);
  assert.equal(shouldOfferRedirectFallback('auth/operation-not-supported-in-this-environment'), true);
  assert.equal(shouldOfferRedirectFallback('auth/unauthorized-domain'), false);
});
