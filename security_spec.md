# Security Specification — Apex Corsa Account System

## 1. Data Invariants
1. **Strict Ownership**: Only the authenticated, email-verified user whose `request.auth.uid` matches `{userId}` and `data.uid` may `get`, `create`, `update`, or `delete` `/users/{userId}`.
2. **No Enumeration**: `allow list` on `/users/{userId}` is strictly `false`.
3. **No PII Storage**: Only `uid`, `username`, `records`, `customLiveries`, `storyState`, `championship`, `createdAt`, and `updatedAt` are allowed. Email, phone, or address fields are rejected by `hasOnly(...)`.
4. **Immutable Identity & Creation Timestamp**: `uid` and `createdAt` can never change on update.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must strictly equal `request.time`.
6. **Bounded Payloads**:
   - `userId` / `uid`: `1..128` chars matching `^[a-zA-Z0-9_\-]+$`
   - `username`: `1..18` chars matching `^[a-zA-Z0-9 _\-]+$`
   - `records`: map with `size() <= 16`
   - `customLiveries`: map with `size() <= 20`
   - `storyState`: strict keys `['playerUsername', 'loyalty', 'respect', 'selectedEpisode', 'episodes']`, `loyalty`/`respect` in `0..100`, `selectedEpisode` int in `1..15`, `episodes` map `size() <= 15`
   - `championship`: `null` or map with `size() <= 16`

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with `PERMISSION_DENIED`)
1. **Unauthenticated read/write** to `/users/user_abc` (`request.auth == null`).
2. **Unverified email write** (`request.auth.token.email_verified == false`).
3. **Cross-user get/update/delete** (Alice reading/updating `/users/bob_uid`).
4. **Collection enumeration** (`list` query on `/users`).
5. **Identity spoofing on create** (`docId: 'alice_uid'`, `data.uid: 'bob_uid'`).
6. **Identity mutation on update** (changing `uid` from `'alice_uid'` to `'bob_uid'`).
7. **Shadow / Ghost field injection** (adding `isAdmin: true` or `email: 'a@b.com'` on create or update).
8. **Invalid / oversized ID poisoning** (`userId` = 200-char string or containing spaces/symbols).
9. **Username overflow / XSS chars** (`username: '<script>alert(1)</script>'` or 50 chars).
10. **Forged client timestamp** (`createdAt` or `updatedAt` != `request.time`).
11. **Story state bounds violation** (`loyalty: 999`, `selectedEpisode: 99`, or extra key in `storyState`).
12. **Oversized map DoS** (`records` with > 16 keys or `customLiveries` with > 20 keys).
