# BazarMart BD — Firestore Security Spec

## 1. Data Invariants
1. **Default-Deny Baseline:** Every collection path outside explicit `users/{userId}` and `users/{userId}/addresses/{addressId}` denies all client reads and writes.
2. **PII Isolation:** `users/{userId}` contains `email` and `mobile`, and `users/{userId}/addresses/{addressId}` contains recipient name, mobile, and street address. Only the owning verified Firebase Auth user (`request.auth.uid == userId`) can `get`, `list`, `create`, `update`, or `delete` their own documents.
3. **Immutable Ownership & Timestamps:** `uid`, `ownerId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **Master Gate on Subcollections:** Every operation under `users/{userId}/addresses/{addressId}` verifies that the parent `users/{userId}` document exists and belongs to `request.auth.uid`.
5. **No Self-Assigned Roles:** Client writes to `/admins/{adminId}` are unconditionally forbidden. No `role` or `isAdmin` field is permitted inside `UserProfile`.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated `get` on `/users/u1`
2. Authenticated user `u2` attempting `get` on `/users/u1`
3. Unverified user (`email_verified: false`) attempting `create` on `/users/u1`
4. User `u1` creating `/users/u1` with spoofed `uid: "u2"`
5. User `u1` creating `/users/u1` with shadow field `isAdmin: true`
6. User `u1` creating `/users/u1` with client-forged `createdAt` instead of `request.time`
7. User `u1` updating `/users/u1` attempting to mutate immutable `uid` or `createdAt`
8. User `u1` creating `/users/u1/addresses/a1` when `fullAddress` exceeds 300 chars
9. User `u1` creating `/users/u1/addresses/a1` with spoofed `ownerId: "u2"`
10. User `u2` attempting `list` on `/users/u1/addresses`
11. User `u1` attempting `create` on `/users/u1/addresses/bad$id!` (invalid ID regex)
12. User `u1` attempting `create` on `/admins/u1` (`{ "enabled": true }`)
