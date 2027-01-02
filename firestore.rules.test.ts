/**
 * Firestore & Storage Security Rules Static Invariant Test Suite (BazarMart BD)
 *
 * IMPORTANT:
 *   This environment does NOT have Java 11+ installed (`which java` -> not found),
 *   so live Firebase Emulator rule evaluation (`@firebase/rules-unit-testing`) CANNOT
 *   run inside this container. These tests statically verify all required security
 *   invariants against live `firestore.rules`, candidate `PROPOSED_receipts_firestore.rules`
 *   / `DRAFT_firestore.rules`, `storage.rules`, `firestore.indexes.json`, and `firebase.json`.
 *
 * To execute live emulator tests on a machine with Java 11+:
 *   firebase emulators:exec --only firestore "npx tsx --test firestore.rules.test.ts"
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync('firestore.rules', 'utf8');
const candidateRulesText = fs.readFileSync('PROPOSED_receipts_firestore.rules', 'utf8');
const draftRulesText = fs.readFileSync('DRAFT_firestore.rules', 'utf8');
const storageRulesText = fs.readFileSync('storage.rules', 'utf8');

test('Global default-deny safety net is declared first', () => {
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(candidateRulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('Authentication helpers require signed-in and verified email or valid BD phone account claims', () => {
  assert.match(rulesText, /function isSignedIn\(\)\s*\{\s*return request\.auth != null;/);
  assert.match(
    rulesText,
    /function isPhoneAccount\(\)\s*\{\s*return isSignedIn\(\) &&\s*request\.auth\.token\.email is string &&\s*request\.auth\.token\.email\.matches\('\^8801\[3-9\]\[0-9\]\{8\}@phone\\\\\.bazarmartbd\\\\\.com\$'\);/
  );
  assert.match(
    rulesText,
    /function isVerified\(\)\s*\{\s*return isSignedIn\(\) && \(request\.auth\.token\.email_verified == true \|\| isPhoneAccount\(\)\);/
  );
  assert.match(rulesText, /function isOwner\(userId\)\s*\{\s*return isVerified\(\) && request\.auth\.uid == userId;/);
});

test('Admin authorization checks signed-in UID, existence, AND enabled == true (no email_verified gate)', () => {
  const adminFnMatch = rulesText.match(/function isAdmin\(\)\s*\{[\s\S]*?\}/);
  assert.ok(adminFnMatch, 'isAdmin() helper must exist');
  const adminFn = adminFnMatch[0];
  assert.match(adminFn, /isSignedIn\(\)/);
  assert.match(adminFn, /exists\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)/);
  assert.match(adminFn, /get\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)\.data\.enabled == true;/);
  assert.doesNotMatch(adminFn, /isVerified\(/);
  assert.doesNotMatch(adminFn, /email_verified/);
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
  assert.match(
    rulesText,
    /url\.matches\('\^\(\|https:\/\/\.\*\|\(\/src\)\?\/assets\/\[a-zA-Z0-9_\\\\-\.\/\]\+\)\$'\)/
  );
});

test('Order statusHistory[0], admin verification metadata, and contact update fields are strictly typed', () => {
  assert.match(rulesText, /function isValidInitialStatusHistory\(entry\)/);
  assert.match(rulesText, /entry\.keys\(\)\.hasOnly\(\['status', 'timestamp', 'note', 'source'\]\)/);
  assert.match(rulesText, /entry\.status == 'pending_manual_review'/);
  assert.match(rulesText, /entry\.source == 'system'/);
  assert.match(rulesText, /isValidInitialStatusHistory\(data\.statusHistory\[0\]\)/);
  assert.match(rulesText, /!\('verifiedBy' in data\) \|\| \(data\.verifiedBy is string && data\.verifiedBy\.size\(\) <= 128\)/);
  assert.match(rulesText, /!\('verifiedAt' in data\) \|\| \(data\.verifiedAt is string && data\.verifiedAt\.size\(\) <= 40\)/);
  assert.match(rulesText, /!\('handled' in incoming\(\)\) \|\| incoming\(\)\.handled is bool/);
  assert.match(rulesText, /!\('adminNote' in incoming\(\)\) \|\| \(incoming\(\)\.adminNote is string && incoming\(\)\.adminNote\.size\(\) <= 500\)/);
  assert.match(rulesText, /!\('updatedAt' in incoming\(\)\) \|\| incoming\(\)\.updatedAt == request\.time/);
});

test('firestore.rules, DRAFT_firestore.rules, and PROPOSED_receipts_firestore.rules are byte-identical', () => {
  assert.equal(draftRulesText, candidateRulesText);
  assert.equal(rulesText, candidateRulesText);
});

test('Candidate /receipts rules enforce owner-only read, admin create-only, immutability, and cross-document order checks', () => {
  const receiptSec = candidateRulesText.slice(candidateRulesText.indexOf('match /receipts/{receiptId}'));
  assert.match(receiptSec, /allow get: if isValidId\(receiptId\)\s*&&\s*\(isAdmin\(\) \|\| \(isVerified\(\) && existing\(\)\.ownerId == request\.auth\.uid\)\);/);
  assert.match(receiptSec, /allow list: if isAdmin\(\) \|\| \(isVerified\(\) && resource\.data\.ownerId == request\.auth\.uid\);/);
  assert.match(receiptSec, /allow create: if isAdmin\(\)\s*&&\s*isValidId\(receiptId\)\s*&&\s*!exists\(\/databases\/\$\(database\)\/documents\/receipts\/\$\(receiptId\)\)\s*&&\s*isValidReceiptCreate\(incoming\(\), receiptId\);/);
  assert.match(receiptSec, /allow update, delete: if false;/);

  const fnSec = candidateRulesText.slice(
    candidateRulesText.indexOf('function isValidReceiptIssuer('),
    candidateRulesText.indexOf('match /admins/{adminId}')
  );
  assert.match(fnSec, /data\.orderId\.size\(\) <= 105/);
  assert.match(fnSec, /data\.id == 'rcpt_' \+ data\.orderId \+ '_' \+ data\.stage/);
  assert.match(fnSec, /data\.receiptNumber\.matches\('\^BM-\(CFM\|DLV\)-\[A-Z0-9\\\\-\]\{1,40\}\$'\)/);
  assert.match(fnSec, /data\.stage == 'confirmation' &&\s+data\.receiptNumber\.matches\('\^BM-CFM-\.\*'\)/);
  assert.match(fnSec, /data\.stage == 'delivery' &&\s+data\.receiptNumber\.matches\('\^BM-DLV-\.\*'\)/);
  assert.match(fnSec, /data\.discountAmount <= data\.subtotal/);
  assert.match(fnSec, /data\.total == data\.subtotal \+ data\.deliveryCharge - data\.discountAmount/);
  assert.match(fnSec, /!\('couponCode' in data\) \|\| isValidCouponCode\(data\.couponCode\)/);
  assert.match(fnSec, /'confirmedAt' in data/);
  assert.match(fnSec, /!\('deliveredAt' in data\)/);
  assert.match(fnSec, /data\.orderStatus == 'Delivered' &&\s+'deliveredAt' in data/);
  assert.match(fnSec, /exists\(orderPath\)/);
  assert.match(fnSec, /orderData\.ownerId == data\.ownerId/);
  assert.match(fnSec, /orderData\.orderNumber == data\.orderNumber/);
  assert.match(fnSec, /orderData\.deliveryZone == data\.deliveryZone/);
  assert.match(fnSec, /orderData\.paymentMethod == data\.paymentMethod/);
  assert.match(fnSec, /orderData\.paymentStatus == data\.paymentStatus/);
  assert.match(fnSec, /orderData\.status == data\.orderStatus/);
  assert.match(fnSec, /orderData\.pricingVerified == true &&\s*data\.pricingVerified == true/);
  assert.match(fnSec, /orderData\.get\('verifiedTotal', orderData\.total\) == data\.total/);
  assert.match(fnSec, /issuer\.website\.matches\('\^https:\/\/\.\*'\)/);
  assert.match(fnSec, /isValidOptionalUrl\(issuer\.logoPath\)/);
});

test('Candidate rules harden products, coupons, orders, and contactSubmissions beyond live baseline', () => {
  // Product image URL and numeric bounds (validated via isValidProductImage helper across indices 0..5)
  assert.match(candidateRulesText, /function isValidProductImage\(img\)[\s\S]*isValidOptionalUrl\(img\.url\)/);
  assert.match(candidateRulesText, /isValidProductImage\(data\.images\[0\]\)/);
  assert.match(candidateRulesText, /isNonNegNumber\(data\.originalPrice, 10000000\)/);
  assert.match(candidateRulesText, /isNonNegNumber\(data\.returnWindowDays, 365\)/);

  // Coupon percent cap <= 100 on both coupons and couponLookups
  const percentCaps = candidateRulesText.match(/\(data\.type != 'percent' \|\| data\.value <= 100\)/g) || [];
  assert.equal(percentCaps.length, 2);

  // Order create arithmetic and estimate equality + statusHistory bounds
  assert.match(candidateRulesText, /data\.estimatedSubtotal == data\.subtotal/);
  assert.match(candidateRulesText, /data\.estimatedDiscountAmount == data\.discountAmount/);
  assert.match(candidateRulesText, /data\.estimatedDeliveryCharge == data\.deliveryCharge/);
  assert.match(candidateRulesText, /data\.estimatedTotal == data\.total/);
  assert.match(candidateRulesText, /isValidInitialStatusHistory\(data\.statusHistory\[0\]\)/);
  assert.match(candidateRulesText, /entry\.note\.size\(\) <= 400/);
  assert.match(candidateRulesText, /entry\.timestamp\.size\(\) <= 40/);

  // Hardened order status transitions, pricingVerified, arithmetic, verifiedBy, and receipt item checks
  assert.match(candidateRulesText, /function isAllowedOrderStatusTransition\(fromStatus, toStatus\)/);
  assert.match(candidateRulesText, /isAllowedOrderStatusTransition\(existing\(\)\.status, incoming\(\)\.status\)/);
  assert.match(candidateRulesText, /!\(data\.status in \['Confirmed', 'Processing', 'Shipped', 'Delivered'\]\) \|\| data\.pricingVerified == true/);
  assert.match(candidateRulesText, /incoming\(\)\.verifiedBy == request\.auth\.uid/);
  assert.match(candidateRulesText, /orderData\.customerName == data\.customerName/);
  assert.match(candidateRulesText, /orderData\.mobile == data\.customerMobile/);
  assert.match(candidateRulesText, /orderData\.items\.size\(\) == data\.items\.size\(\)/);
  assert.match(candidateRulesText, /item\.lineTotal == item\.unitPrice \* item\.quantity/);

  // All 6 product image indices validated
  for (let i = 0; i < 6; i += 1) {
    assert.match(candidateRulesText, new RegExp(`data\\.images\\[${i}\\]`));
  }

  // Contact submission mobile field locked immutable on admin update
  assert.match(candidateRulesText, /incoming\(\)\.get\('mobile', ''\) == existing\(\)\.get\('mobile', ''\)/);
});

test('Storage rules enforce default deny and firebase.json targets named DB and synchronized rules', () => {
  assert.match(storageRulesText, /service firebase\.storage/);
  assert.match(storageRulesText, /allow read, write: if false;/);

  const firebaseJson = JSON.parse(fs.readFileSync('firebase.json', 'utf8'));
  assert.equal(firebaseJson.firestore.database, 'ai-studio-bazarmartbd-ae3b439f-7ecf-45d1-8ac8-217acdd75ac4');
  assert.equal(firebaseJson.firestore.rules, 'firestore.rules');
  assert.equal(firebaseJson.firestore.indexes, 'firestore.indexes.json');
  assert.equal(firebaseJson.storage.rules, 'storage.rules');

  const indexes = JSON.parse(fs.readFileSync('firestore.indexes.json', 'utf8'));
  const collections = indexes.indexes.map((i: { collectionGroup: string }) => i.collectionGroup);
  assert.ok(collections.includes('receipts'));
  assert.ok(collections.includes('coupons'));
  assert.ok(collections.includes('productReviews'));
});

test('/productReviews enforces deterministic ID, verified Delivered purchase check, HTTPS photos, and atomic helpful votes', () => {
  assert.match(rulesText, /function isValidVerifiedOrderForReview\(orderId, ownerUid\)/);
  assert.match(rulesText, /get\(orderPath\)\.data\.ownerId == ownerUid/);
  assert.match(rulesText, /get\(orderPath\)\.data\.status == 'Delivered'/);
  assert.match(rulesText, /data\.id == 'rev_' \+ data\.productId \+ '_' \+ request\.auth\.uid/);
  assert.match(rulesText, /data\.status == 'pending'/);
  const revSec = rulesText.slice(rulesText.indexOf('match /productReviews/{reviewId}'));
  assert.match(revSec, /match \/helpfulVotes\/\{voterId\}/);
  assert.match(revSec, /existsAfter\(/);
  assert.match(revSec, /getAfter\(/);
});

test('Sections 15-17 harden productQuestions, returnRequests, and stockNotifications with strict ownership and indexes', () => {
  assert.match(rulesText, /match \/productQuestions\/\{questionId\}/);
  assert.match(rulesText, /function isValidQuestionCreate\(/);
  assert.match(rulesText, /match \/returnRequests\/\{requestId\}/);
  assert.match(rulesText, /data\.id == 'ret_' \+ data\.orderId \+ '_' \+ request\.auth\.uid/);
  assert.match(rulesText, /match \/stockNotifications\/\{notifId\}/);
  assert.match(rulesText, /incoming\(\)\.id == 'stk_' \+ incoming\(\)\.productId \+ '_' \+ request\.auth\.uid/);

  const indexes = JSON.parse(fs.readFileSync('firestore.indexes.json', 'utf8'));
  const collections = indexes.indexes.map((i: { collectionGroup: string }) => i.collectionGroup);
  assert.ok(collections.includes('productQuestions'));
  assert.ok(collections.includes('returnRequests'));
  assert.ok(collections.includes('stockNotifications'));
});

