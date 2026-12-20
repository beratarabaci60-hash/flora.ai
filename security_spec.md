# Flora AI — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document lives under `/users/{userId}/...`. Only an authenticated user with `request.auth.uid == userId` and `request.auth.token.email_verified == true` can read, create, update, or delete records under their own subtree.
2. **Ownership Integrity**: Every document includes a `userId` field strictly matching both the `{userId}` path wildcard and `request.auth.uid`. `userId` and `createdAt` are immutable on update.
3. **Parent Reference Integrity (Master Gate)**: A growth photo record under `/users/{userId}/plants/{plantId}/photos/{photoId}` cannot be created unless the parent `/users/{userId}/plants/{plantId}` exists and belongs to `request.auth.uid`.
4. **No Shadow Fields**: Every `create` verifies `keys().hasAll(...)` and `keys().hasOnly(...)`. Every `update` verifies `affectedKeys().hasOnly(...)` inside named action branches wrapped by `isValid[Entity](incoming())`.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must equal `request.time`.
6. **ID & Size Hardening**: All path IDs match `^[a-zA-Z0-9_\-]+$` and are `<= 128` chars. Every string and array enforces explicit upper bounds.
7. **PII Isolation**: User email is stored solely under `/users/{userId}/profile/info` and readable/writable only by that exact verified owner.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/alice/plants/plant-1` -> DENIED (`request.auth == null`).
2. **Cross-user read** of `/users/alice/plants/plant-1` by `bob` -> DENIED (`uid != userId`).
3. **Cross-user list** on `/users/alice/analyses` by `bob` -> DENIED.
4. **Cross-user delete** of `/users/alice/reminders/rem-1` by `bob` -> DENIED.
5. **Unverified email spoof**: `alice` with `email_verified: false` writing `/users/alice/profile/info` -> DENIED.
6. **Owner UID spoofing**: `bob` creating `/users/bob/plants/p1` with `{ userId: "alice", ... }` -> DENIED.
7. **Shadow field injection**: `alice` creating `/users/alice/reminders/r1` with extra `{ isAdmin: true }` -> DENIED.
8. **Immortal field mutation**: `alice` updating `/users/alice/plants/p1` changing `userId` or `createdAt` -> DENIED.
9. **Client timestamp forgery**: `alice` creating `/users/alice/reminders/r1` with fake `createdAt` != `request.time` -> DENIED.
10. **Path ID poisoning**: `alice` creating `/users/alice/plants/bad$id..with spaces!` -> DENIED.
11. **Value poisoning (oversized string)**: `alice` updating `/users/alice/reminders/r1` with `title` length 5000 -> DENIED.
12. **Orphaned growth photo**: `alice` creating `/users/alice/plants/nonexistent-plant/photos/ph1` -> DENIED (`exists` parent check fails).
