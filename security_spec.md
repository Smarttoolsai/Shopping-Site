# BazarMart BD — Option 1 Security Specification (`DRAFT_firestore.rules`)

> **Status:** DRAFT — NOT DEPLOYED. Existing deployed `firestore.rules` remains untouched until you review and approve deployment.

## 1. Data Invariants
1. **Default-Deny Baseline:** Every path not explicitly matched returns `PERMISSION_DENIED`.
2. **Zero Client Admin Escalation:** `/admins/{adminId}` is locked (`allow read, write: if false`). Only an existing Firebase Console entry grants `isAdmin()`.
3. **Private Margin Isolation:** `supplierCost` and `applicableExpenses` are forbidden inside `/products/{productId}` and isolated in `/productCosts/{productId}` (admin-only).
4. **Archived Record Preservation:** Archived items (`prod-ebook-101`, `prod-ebook-102`) and category (`cat-ebooks`) remain preserved in Firestore with `isArchived: true`, invisible to public queries.
5. **Private Coupon Protection:** Hidden coupons cannot be `list`-enumerated publicly (`publicOnHomepage == true` required). Shared private codes validate only via exact-code `getDoc(/couponLookups/{CODE})`.
6. **Zero-Trust Order Intake:** Customers must be signed in with a verified email. Every new order MUST initialize with `status: 'pending_manual_review'`, `pricingVerified: false`, `paymentStatus: 'unpaid_cod_pending'`, `paymentMethod: 'COD'`, `ownerId == request.auth.uid`, and `stockDeductedManually: false`.
7. **Customer Order Privacy:** Customers can read/list only orders where `ownerId == request.auth.uid`. Guests cannot query orders publicly.
8. **No Customer Order Mutation:** Customers cannot update prices, totals, `pricingVerified`, `paymentStatus`, `status`, or delete orders after creation. Only `isAdmin()` may verify/update orders.
9. **No Base64 / Insecure Image URLs:** Image URLs accept only `https://` or bundled `/assets/` / `/src/assets/` paths (`<= 500` chars, no `..` traversal).
10. **Strict Timestamps:** User profiles, addresses, orders, and contact submissions require server timestamps (`request.time`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Self-Promote Admin:** Customer writes `/admins/{uid}` with `{ enabled: true }`.
2. **Spoof Order Verification:** Customer creates `/orders/o1` with `pricingVerified: true`.
3. **Bypass Manual Review:** Customer creates `/orders/o1` with `status: 'Confirmed'`.
4. **Forged Paid Status:** Customer creates `/orders/o1` with `paymentStatus: 'paid'`.
5. **Cross-User Order Spoof:** User A creates `/orders/o1` with `ownerId: userB`.
6. **Shadow Field Injection:** Customer creates `/orders/o1` with extra key `verifiedTotal: 1`.
7. **Customer Price Tamper:** Customer updates existing `/orders/o1` to set `total: 10`.
8. **Read Another Customer's Order:** User B runs `getDoc(/orders/orderOwnedByA)`.
9. **Unbounded Order Scraping:** Signed-in customer runs `getDocs(collection(db, 'orders'))` without `where('ownerId', '==', uid)`.
10. **Public Wholesale Cost Leak:** Public or regular customer reads `/productCosts/prod-101`.
11. **Hidden Coupon Enumeration:** Shopper lists `/couponLookups` or `/coupons` with `publicOnHomepage: false`.
12. **Unverified Email Spoofing:** User with `email_verified: false` writes `/users/{uid}` or `/orders/{id}`.

## 3. Emulator / Unit Verification Status
- Run `npx eslint DRAFT_firestore.rules` (static security lint).
- Run `npx --yes tsx --test src/utils/validation.test.ts` (payload, URL, migration bundle, and invariant checks).
- Run `firestore.rules.test.ts` against the Firebase Local Emulator Suite once Java + `firebase-tools` emulator are available in your local environment.
