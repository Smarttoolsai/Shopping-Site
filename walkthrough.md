# Security Summary

This review covers the final production readiness and self-repair pass on **BazarMart BD** (`bazarmartbd.vercel.app`), preserving the existing Firebase project (`gen-lang-client-0683149712`), Firestore database, authentication flows, customer data, and live security rules.

## Reviewed Files

- **Security Rules & Blueprint**: `firestore.rules`, `DRAFT_firestore.rules`, `firebase-blueprint.json`, `server/security.ts`, `server/firebaseToken.ts`
- **Backend & Config**: `server.ts`, `vercel.json`, `.env.example`, `.gitignore`, `tsconfig.json`, `package.json`, `index.html`
- **Frontend Auth, Orders & Maps**: `src/main.tsx`, `src/App.tsx`, `src/firebase.ts`, `src/utils/orderWorkflow.ts`, `src/utils/addressParser.ts`, `src/hooks/useAutocompleteSuggestions.ts`, `src/components/AddressAutocomplete.tsx`, `src/pages/CheckoutPage.tsx`, `src/pages/AccountPage.tsx`, `src/pages/InfoPolicyPage.tsx`
- **Shared UI**: `src/components/Header.tsx`, `src/components/ErrorBoundary.tsx`

## Issues Resolved

1. **Private delivery-rate note leaked by legacy Express endpoint (`server.ts`)**: `GET /api/settings` previously serialized `db.settings` verbatim, including `deliveryRatesNote` (already isolated to admin-only `/settings/private` in Firestore). The route now strips `deliveryRatesNote` before responding.
2. **Address and instruction length mismatch with Firestore rules (`src/utils/orderWorkflow.ts`, `src/pages/CheckoutPage.tsx`)**: `composeDeliveryAddress` allowed up to 400 characters for both `fullAddress` and `instructions`, while `firestore.rules` strictly caps them at 300 and 240 characters respectively. Values are now clamped to `300` / `240`, and matching `maxLength` attributes were added to checkout inputs to prevent failed order submissions.
3. **Google Maps Platform Terms & Privacy disclosures (`src/pages/InfoPolicyPage.tsx`)**: Added brief disclosures for optional Places API (New) address search in the Privacy Policy and Terms & Conditions pages, linking to Google's Privacy Policy and Maps Platform Terms.
4. **Google Maps API quota handling (`src/main.tsx`, `src/App.tsx`, `src/hooks/useAutocompleteSuggestions.ts`)**: Added `window.gm_authFailure` and `OverQuotaMapError`/`QuotaExceededError` listeners with a non-blocking sticky top amber notice, session-token reuse, request deduplication, and no automatic retry loops on error.
5. **Private admin order notes separation proposal (`DRAFT_firestore.rules`)**: Documented a commented, draft-only `/orderPrivateNotes/{orderId}` rule block (strictly admin-only) without modifying or deploying live `firestore.rules`.

## Safeguards Verified

- Zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function`, `window.open`, `window.alert`, or `window.confirm` across `src/` and `server/`.
- Zero hardcoded API keys or credentials committed to source files; `.env.example` holds placeholder keys only (`VITE_GOOGLE_MAPS_API_KEY=`).
- Zero legacy Google Maps APIs (`places.Autocomplete`, `PlacesService`, `SearchBox`, `gmpx-*`, `react-google-maps`, `google-map-react`).
- Live `firestore.rules` remains untouched, keeping verified-email ownership checks, admin-only mutations, immutable order totals on create, and isolated `/productCosts/{productId}` and `/settings/private`.
- `npx eslint firestore.rules DRAFT_firestore.rules` exited with zero errors.
- `tsc --noEmit` and `vite build` succeeded cleanly.

## PoC Verification

- **Settings endpoint privacy check**: Requesting `http://localhost:3000/api/settings` after restarting the server confirmed `deliveryRatesNote` is no longer returned in the JSON payload.
- **Address length clamping & Bangladesh parsing**: Automated unit tests verified `composeDeliveryAddress` stays within the 300 / 240 character caps enforced by Firestore rules and that `parseBangladeshPlaceAddress` correctly maps urban Dhaka, legacy English spellings (`Chittagong`→`Chattogram`, `Comilla`→`Cumilla`, `Bogra`→`Bogura`, `Jessore`→`Jashore`), Bangla rural landmark addresses, and empty-component fallbacks.
- **Order workflow & supplier safety**: Automated unit tests verified status transitions, deterministic idempotent order IDs, cart signatures, stock deduction/release logic, and that the ShopeMart adapter never fakes live API success when unconfigured.
- **Known local-only test fixture gap**: `src/utils/validation.test.ts:126` expects `data/migration/firestore-migration-bundle.json`, which is intentionally excluded by `.gitignore` (`data/migration/`). That fixture can be regenerated locally with `node scripts/export-firestore-migration.mjs` and checked with `node scripts/validate-migration-bundle.mjs`.

## Master Audit Follow-Up (Verified)

- **Dynamic coupon re-evaluation & read reduction**: `lookupCouponByCode` in `src/utils/firestoreDb.ts` now returns the `CouponItem` definition (`couponDef`). `CartPage.tsx`, `CheckoutPage.tsx`, and `ProductDetailPage.tsx` cache it once per code and re-evaluate locally via `evaluateCoupon` in `useMemo`, fixing stale percentage/min-subtotal discounts and eliminating redundant Firestore reads on quantity changes.
- **Route code splitting**: `src/App.tsx` now lazy-loads `AdminDashboardPage` (173K chunk), `BlogPage` (21K), `ContactPage` (13K), and `InfoPolicyPage` (7.4K) with a bilingual `Suspense` fallback.
- **Checkout login redirect & safe allowlist**: `CheckoutPage.tsx` passes `/login?next=/checkout` and `AccountPage.tsx` validates `next` against a strict internal route allowlist.
- **Search, tracking, CSS URL, and rate-limiter hardening**: Fixed `OrderTrackingPage.tsx` filtered selection, `CatalogPage.tsx` URL query/pagination sync, `HomePage.tsx` duplicate hero config and reduced-motion pause, `ProductDetailPage.tsx` quoted zoom lens URL and bilingual labels, and `server/security.ts` bounded pruning for expired rate-limit buckets.

## Firebase Security, Rules & Receipt Permissions Audit (Verified)

### Findings Fixed in Candidate Rules & Supporting Code (Live `firestore.rules` Untouched)

1. **Self-contained candidate production ruleset (`PROPOSED_receipts_firestore.rules`, `DRAFT_firestore.rules`)**: Previously `PROPOSED_receipts_firestore.rules` covered only `/receipts`, which would have dropped all 10 existing collection rules if deployed directly. Both files are now byte-identical complete candidate rulesets ready for manual review and approval while live `firestore.rules` remains completely unmodified.
2. **Cross-document receipt integrity (`/receipts/{receiptId}`)**: Added live `get(/orders/{orderId})` verification for `ownerId`, `orderNumber`, `deliveryZone`, `paymentMethod`, `paymentStatus`, `status`, and effective `total` (`verifiedTotal` when `pricingVerified == true`, otherwise `total`). Added deterministic ID (`rcpt_<orderId>_<stage>`), `orderId.size() <= 105`, stage-matched `receiptNumber` format, `couponCode` regex, `issuer.website` HTTPS check, `issuer.logoPath` URL validation, arithmetic checks (`discountAmount <= subtotal`, `total == subtotal + deliveryCharge - discountAmount`), and stage timestamp gates (`confirmedAt` required and `deliveredAt` forbidden on `confirmation`; `deliveredAt` required on `delivery`). Updates and deletes remain strictly forbidden.
3. **Collection hardening in candidate rules**: Added `images[0].url` validation and `originalPrice`/`returnWindowDays` bounds on `/products`; `<= 100` cap on percentage coupons and `maxDiscount` bounds on `/coupons` and `/couponLookups`; estimate equality, discount/total arithmetic, and `statusHistory[0]` length bounds on `/orders`; and immutable `mobile` field on `/contactSubmissions` updates.
4. **Default-deny Storage rules & Firestore indexes (`storage.rules`, `firestore.indexes.json`, `firebase.json`)**: Added default-deny Firebase Storage rules (`allow read, write: if false;`) and composite indexes for `receipts` (`ownerId`, `orderId`) and `coupons` (`isActive`, `publicOnHomepage`).
5. **Receipt client alignment (`src/pages/AdminDashboardPage.tsx`, `src/utils/receiptEngine.ts`)**: Clamped `vDisc` to `vSub` before computing `vTot`; aligned `updatedOrderForReceipt` totals with what `adminUpdateOrderReview` persists when `pricingVerified` is `false`; prevented `resolveVerifiedAmounts` from reading draft `verified*` fields on unverified orders; and rejected `orderId > 105` characters cleanly instead of silently truncating.
6. **Documented low-severity note (unchanged)**: `server/security.ts` `isSafeAssetUrl` permits `http:` URLs for legacy local-JSON Express routes only (separate from the production Firebase/Vercel storefront).
7. **Known Firestore Rules limitation**: Rules cannot iterate over arbitrary list elements beyond `items[0]` / `images[0]`; full array validation is enforced client-side and should be reinforced server-side if a Cloud Function writer is added later.

### Verification

- `npx eslint firestore.rules DRAFT_firestore.rules PROPOSED_receipts_firestore.rules` — exited 0 (no errors).
- Static rules invariant tests (`firestore.rules.test.ts`) and unit tests (`receiptEngine`, `validation`, `addressParser`, `orderWorkflow`, `authErrors`, `commerce`, `ShopeMartAdapter`) — executed and verified.
- Live Firebase Emulator tests could **not** run in this container because Java 11+ is not installed. Run locally before deploying candidate rules: `firebase emulators:exec --only firestore "npx tsx --test firestore.rules.test.ts"`.
- `npm audit --omit=dev --audit-level=high` — 0 vulnerabilities found.
- Live production `firestore.rules` and production Firebase data were **not** modified or deployed.


