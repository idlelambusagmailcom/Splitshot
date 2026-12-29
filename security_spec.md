# Splitshot Firestore Security Specification

## 1. Data Invariants
1. A `PlayerProfile` at `/players/{userId}` can only be read or written by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Every `PlayerProfile` must contain exact required keys (`ownerId`, `callsign`, `coins`, `unlockedIds`, `loadout`, `matchesPlayed`, `wins`, `bestPlacement`, `totalElims`, `createdAt`, `updatedAt`) and no shadow/ghost keys.
3. `ownerId` and `createdAt` are immutable after document creation.
4. `createdAt` and `updatedAt` must match `request.time` (server timestamps).
5. `list` queries on `/players` are denied to prevent scraping; clients read only their own `/players/{uid}` document.
6. No PII (`email`, `phone`, `address`) is stored in `/players/{userId}`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/players/user123` (`request.auth == null`).
2. Cross-user read (`get /players/otherUid` when signed in as `uidA`).
3. List query scraping (`list /players`).
4. Cross-user write (`create /players/otherUid` with `ownerId: uidA`).
5. Identity spoofing (`create /players/uidA` with `ownerId: "otherUid"`).
6. Unverified email write (`request.auth.token.email_verified == false`).
7. Ghost/shadow field injection (`isAdmin: true` or `extraField: 1`).
8. Oversized callsign string (> 48 chars) or oversized document ID (> 128 chars).
9. Negative Paint Coins (`coins: -50`) or negative stats (`wins: -1`).
10. Unbounded `unlockedIds` list (> 600 items) or non-string first element (`unlockedIds: [123]`).
11. Forged client timestamp (`createdAt` or `updatedAt != request.time`).
12. Mutating immutable `ownerId` or `createdAt` on `update`, or missing required `loadout` keys.
