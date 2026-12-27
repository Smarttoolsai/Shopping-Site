# BazarMart BD — Production Deployment & Integration Guide

Zero-cost architecture: **React + TypeScript + Vite (static SPA on Vercel)** + **Firebase Spark / Starter Tier** (Authentication + Cloud Firestore).
**No billing upgrade, no Cloud Functions, no Firebase Storage, no `firebase-admin`, no service-account keys.**

- Firebase Project ID: `gen-lang-client-0683149712`
- Firestore Database ID: `ai-studio-bazarmartbd-ae3b439f-7ecf-45d1-8ac8-217acdd75ac4`
- Target Domain: `bazarmartbd.com`

---

## 1. Firebase Console Setup (Manual Owner Actions)

1. Confirm database `ai-studio-bazarmartbd-ae3b439f-7ecf-45d1-8ac8-217acdd75ac4` is active on **Spark / Starter Tier** (do **not** enable billing or Storage).
2. Under **Authentication → Sign-in method**, confirm **Google** and **Email/Password** are enabled.
3. Under **Authentication → Settings → Authorized domains**, add:
   - `bazarmartbd.com`
   - `www.bazarmartbd.com`
   - Your Vercel preview/production domain (e.g. `*.vercel.app`)
4. Under **Google Cloud / OAuth Consent Screen**, set App Name to **BazarMart BD**, upload the existing BazarMart logo, set a verified support email, and set the Privacy Policy URL (`https://bazarmartbd.com/privacy-policy`).

## 2. Add Authorized Admin UIDs to `/admins/{uid}`

Both admin login methods (**Google Sign-In** and **Email/Password**) share identical permissions enforced server-side by `firestore.rules` checking `/admins/{uid}.enabled == true`. Never hardcode passwords in source code.

1. **Primary Google Admin (`rofiqulalompromax@gmail.com`):**
   - Sign in at `/admin` via **Continue with Google**.
2. **Additional Email/Password Admin (`login@bazarmartbd.com`):**
   - In **Firebase Console → Authentication → Sign-in method**, confirm **Email/Password** is enabled.
   - In **Firebase Console → Authentication → Users**, click **Add user**, enter `login@bazarmartbd.com`, and set a strong, unique password.
   - Email verification is **not** required for UID-allowlisted admins to sign in to `/admin` (customer accounts still require verified emails). Still, verifying the address and enabling multi-factor authentication if available is recommended as defense in depth.
3. For **each** admin account, copy its exact **User UID** from **Firebase Console → Authentication → Users** (or from the `/admin` screen after signing in).
4. Open **Firestore Database → `ai-studio-bazarmartbd-ae3b439f-7ecf-45d1-8ac8-217acdd75ac4`**.
5. Create document `/admins/{EXACT_UID}` with fields:
   - `enabled` (`boolean`) = `true`
   - `email` (`string`, optional) = the account's email address

## 3. Production Firestore Rules (Published Live)

Production `firestore.rules` (591 lines, byte-identical to `DRAFT_firestore.rules`) were **published live** to `gen-lang-client-0683149712` / `ai-studio-bazarmartbd-ae3b439f-7ecf-45d1-8ac8-217acdd75ac4` via AI Studio `DeployRules` RPC and verified with live unauthenticated REST probes (`productCosts`, `orders`, `users`, `admins`, `settings/private`, unfiltered `products`, and `isArchived == true` return `HTTP 403`; public catalog queries return `HTTP 200`).

*(Recommended on a machine with Java 11+)* Run full Emulator rules tests anytime you edit rules:
`firebase emulators:exec --only firestore "npx tsx --test firestore.rules.test.ts"`

To redeploy manually in the future:
`firebase deploy --only firestore:rules --project gen-lang-client-0683149712`
*(Or paste `firestore.rules` in Firebase Console → Firestore Database → Rules → Publish for database `ai-studio-bazarmartbd-ae3b439f-7ecf-45d1-8ac8-217acdd75ac4`.)*

## 4. Dry-Run Validation & One-Time Live Data Migration

1. Run local read-only dry-run validator:
   `node scripts/validate-migration-bundle.mjs`
2. Once `/admins/{uid}` (`enabled: true`) and `firestore.rules` are live:
   - Sign in at `/admin` (refresh email verification status / sign out & back in if just verified).
   - Open **`/admin → Data Migration`**.
   - Select `data/migration/firestore-migration-bundle.json`.
   - Click **Run Non-Destructive Import** (skips existing IDs; never overwrites; keeps archived eBooks hidden).
3. Verify counts: `14 products`, `14 productCosts`, `11 categories`, `3 coupons`, `3 couponLookups`, `2 blogPosts`, `2 settings`.
4. Keep `data/store.json` and `data/backups/*` until fully verified.

## 5. Vercel Static Hosting Deployment

- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Config File:** `vercel.json` (SPA rewrites to `/index.html`, security headers, immutable `/assets/*` cache)
- **Secrets Hygiene:** Do **not** add `SHOPEMART_*`, `ADMIN_*`, `SESSION_SECRET`, or `GEMINI_API_KEY` to Vercel frontend env vars or `VITE_*` prefixes. Firebase client config (`firebase-applet-config.json`) contains only public client identifiers.

## 6. Custom Domain DNS (`bazarmartbd.com`)

After connecting `bazarmartbd.com` in **Vercel → Project Settings → Domains**, configure these records at your DNS registrar (exact values are shown by Vercel at setup time):

| Type | Name / Host | Value |
|---|---|---|
| `A` | `@` | `76.76.21.21` (confirm value inside Vercel Domains UI) |
| `CNAME` | `www` | `cname.vercel-dns.com` (confirm value inside Vercel Domains UI) |

Wait for SSL certificate provisioning, then add `bazarmartbd.com` to Firebase **Authorized domains**.

## 7. ShopeMart Supplier API Requirements (Server-Side Only)

No real supplier calls are made yet. Before enabling live integration inside a secure server-side runtime, obtain from ShopeMart:
1. Official API documentation (endpoint URLs, HTTP methods, request/response JSON schemas, rate limits).
2. Authentication method & required headers (API key, HMAC signature, OAuth token, etc.).
3. Official credentials (`SHOPEMART_API_BASE_URL`, `SHOPEMART_API_KEY`, `SHOPEMART_API_SECRET`, plus optional `SHOPEMART_RESELLER_ID` / `SHOPEMART_WEBHOOK_SECRET`).
4. Product SKU mapping sheet & official Dhaka / Outside Dhaka delivery charge table.
5. Webhook verification spec for automated order status updates (if offered).
