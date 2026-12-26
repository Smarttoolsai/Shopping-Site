/**
 * Firestore Security Rules Static Invariant & Audit Test Suite (BazarMart BD — Option 1)
 *
 * IMPORTANT:
 *   This environment does NOT have Java 11+ installed (`which java` -> not found),
 *   so live Firebase Emulator rule evaluation (`@firebase/rules-unit-testing`) CANNOT
 *   run inside this container. These tests statically verify all required security
 *   invariants directly against `DRAFT_firestore.rules`.
 *
 * To execute live emulator tests on a machine with Java 11+:
 *   firebase emulators:exec --only firestore "npx tsx --test firestore.rules.test.ts"
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync('firestore.rules', 'utf8');

test('Global default-deny safety net is declared first', () => {
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('Authentication helpers require signed-in and verified email claims', () => {
  assert.match(rulesText, /function isSignedIn\(\)\s*\{\s*return request\.auth != null;/);
  assert.match(
    rulesText,
    /function isVerified\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;/
  );
  assert.match(rulesText, /function isOwner\(userId\)\s*\{\s*return isVerified\(\) && request\.auth\.uid == userId;/);
});

test('Admin authorization checks existence AND enabled == true AND verified email', () => {
  assert.match(rulesText, /function isAdmin\(\)\s*\{[\s\S]*isVerified\(\)[\s\S]*exists\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)[\s\S]*get\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)\.data\.enabled == true;/);
});

test('/admins allows self-get only and denies list, create, update, delete from clients', () => {
  assert.match(
    rulesText,
    /match \/admins\/\{adminId\}\s*\{[\s\S]*allow get: if isSignedIn\(\) && isValidId\(adminId\) && request\.auth\.uid == adminId;[\s\S]*allow list, create, update, delete: if false;/
  );
});

test('Public catalog gates archived products/categories and unpublished blog posts', () => {
  assert.match(rulesText, /match \/products\/\{productId\}[\s\S]*existing\(\)\.isArchived == false \|\| isAdmin\(\)/);
  assert.match(rulesText, /match \/products\/\{productId\}[\s\S]*resource\.data\.isArchived == false \|\| isAdmin\(\)/);
  assert.match(rulesText, /match \/products\/\{productId\}[\s\S]*allow create, update: if isAdmin\(\)/);
  assert.match(rulesText, /match \/products\/\{productId\}[\s\S]*allow delete: if isAdmin\(\)/);

  assert.match(rulesText, /match \/categories\/\{categoryId\}[\s\S]*existing\(\)\.isArchived == false \|\| isAdmin\(\)/);
  assert.match(rulesText, /match \/categories\/\{categoryId\}[\s\S]*allow create, update: if isAdmin\(\)/);

  assert.match(rulesText, /match \/blogPosts\/\{postId\}[\s\S]*existing\(\)\.published == true \|\| isAdmin\(\)/);
  assert.match(rulesText, /match \/blogPosts\/\{postId\}[\s\S]*resource\.data\.published == true \|\| isAdmin\(\)/);
});

test('Private supplier fields are forbidden inside public /products and isolated in /productCosts', () => {
  assert.match(rulesText, /!\('supplierCost' in data\)/);
  assert.match(rulesText, /!\('applicableExpenses' in data\)/);
  assert.match(rulesText, /!\('supplierSku' in data\)/);
  assert.match(rulesText, /!\('supplierSource' in data\)/);
  assert.match(rulesText, /match \/productCosts\/\{productId\}\s*\{[\s\S]*allow get: if isAdmin\(\)/);
  assert.match(rulesText, /match \/productCosts\/\{productId\}[\s\S]*allow list: if isAdmin\(\)/);
});

test('Coupons restrict list to active homepage coupons and disable listing on couponLookups', () => {
  assert.match(rulesText, /match \/coupons\/\{couponId\}[\s\S]*existing\(\)\.isActive == true && existing\(\)\.publicOnHomepage == true/);
  assert.match(rulesText, /match \/couponLookups\/\{code\}[\s\S]*allow list: if false;/);
  assert.match(rulesText, /match \/couponLookups\/\{code\}[\s\S]*allow create, update: if isAdmin\(\)/);
  assert.match(rulesText, /match \/couponLookups\/\{code\}[\s\S]*allow delete: if isAdmin\(\)/);
});

test('Settings allow public get on store only, forbid list/delete, and block deliveryRatesNote in public store', () => {
  const settingsSec = rulesText.slice(rulesText.indexOf('match /settings/{settingId}'));
  assert.match(settingsSec, /allow get: if isValidId\(settingId\) && \(settingId == 'store' \|\| isAdmin\(\)\);/);
  assert.match(settingsSec, /allow list: if false;/);
  assert.match(settingsSec, /allow delete: if false;/);
  assert.match(rulesText, /!\('deliveryRatesNote' in data\)/);
});

test('User profiles enforce exact auth token email match, uid/createdAt immutability, and HTTPS photoURL', () => {
  assert.match(rulesText, /data\.email == request\.auth\.token\.email/);
  assert.match(rulesText, /data\.uid == request\.auth\.uid/);
  assert.match(rulesText, /data\.photoURL\.matches\('\^https:\/\/\.\*'\)/);
  assert.match(rulesText, /incoming\(\)\.uid == existing\(\)\.uid/);
  assert.match(rulesText, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*allow list: if isAdmin\(\);/);
  assert.match(rulesText, /match \/addresses\/\{addressId\}[\s\S]*allow list: if isOwner\(userId\) && resource\.data\.ownerId == request\.auth\.uid;/);
  assert.match(rulesText, /data\.preferredLanguage in \['bn', 'en'\]/);
});

test('Orders lock new requests to pending_manual_review, unverified pricing, COD pending, and no stock deduction', () => {
  assert.match(rulesText, /data\.ownerId == request\.auth\.uid/);
  assert.match(rulesText, /data\.customerId == request\.auth\.uid/);
  assert.match(rulesText, /data\.pricingVerified == false/);
  assert.match(rulesText, /data\.paymentMethod == 'COD'/);
  assert.match(rulesText, /data\.paymentStatus == 'unpaid_cod_pending'/);
  assert.match(rulesText, /data\.status == 'pending_manual_review'/);
  assert.match(rulesText, /data\.stockDeductedManually == false/);
  assert.match(rulesText, /isValidOrderItem\(data\.items\[0\]\)/);
});

test('Order updates and deletes are restricted strictly to enabled admins preserving immutable ownership', () => {
  const orderSec = rulesText.slice(rulesText.indexOf('match /orders/{orderId}'));
  assert.match(orderSec, /allow list: if isAdmin\(\) \|\| \(isVerified\(\) && resource\.data\.ownerId == request\.auth\.uid\);/);
  assert.match(orderSec, /allow update: if isAdmin\(\)/);
  assert.match(orderSec, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(orderSec, /incoming\(\)\.customerId == existing\(\)\.customerId/);
  assert.match(orderSec, /incoming\(\)\.orderNumber == existing\(\)\.orderNumber/);
  assert.match(orderSec, /allow delete: if isAdmin\(\)/);
});

test('Contact submissions allow public create-only and restrict read/update/delete to enabled admins', () => {
  const contactSec = rulesText.slice(rulesText.indexOf('match /contactSubmissions/{submissionId}'));
  assert.match(contactSec, /allow get: if isAdmin\(\)/);
  assert.match(contactSec, /allow list: if isAdmin\(\);/);
  assert.match(contactSec, /allow create: if isValidId\(submissionId\) && isValidContactSubmission/);
  assert.match(contactSec, /allow update: if isAdmin\(\)/);
  assert.match(contactSec, /allow delete: if isAdmin\(\)/);
});

test('URL validator blocks path traversal and enforces https or bundled asset paths', () => {
  assert.match(rulesText, /!url\.matches\('\.\*\\\\\.\\\\\.\.\*'\)/);
  assert.match(rulesText, /url\.matches\('\^https:\/\/\.\*'\)/);
});

test('Local firestore.rules matches DRAFT_firestore.rules verbatim (ready for owner approval before publish)', () => {
  const draftRules = fs.readFileSync('DRAFT_firestore.rules', 'utf8');
  assert.equal(rulesText, draftRules);
});

test('Order statusHistory[0], admin verification metadata, and contact update fields are strictly typed', () => {
  assert.match(rulesText, /data\.statusHistory\[0\]\.keys\(\)\.hasOnly\(\['status', 'timestamp', 'note', 'source'\]\)/);
  assert.match(rulesText, /data\.statusHistory\[0\]\.status == 'pending_manual_review'/);
  assert.match(rulesText, /data\.statusHistory\[0\]\.source == 'system'/);
  assert.match(rulesText, /!\('verifiedBy' in data\) \|\| \(data\.verifiedBy is string && data\.verifiedBy\.size\(\) <= 128\)/);
  assert.match(rulesText, /!\('verifiedAt' in data\) \|\| \(data\.verifiedAt is string && data\.verifiedAt\.size\(\) <= 40\)/);
  assert.match(rulesText, /!\('handled' in incoming\(\)\) \|\| incoming\(\)\.handled is bool/);
  assert.match(rulesText, /!\('adminNote' in incoming\(\)\) \|\| \(incoming\(\)\.adminNote is string && incoming\(\)\.adminNote\.size\(\) <= 500\)/);
  assert.match(rulesText, /!\('updatedAt' in incoming\(\)\) \|\| incoming\(\)\.updatedAt == request\.time/);
});

