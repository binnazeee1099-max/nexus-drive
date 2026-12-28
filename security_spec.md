# Security Specification — NEXUS DRIVE Firebase Rules

## Data Invariants
1. **PII Isolation**: Email addresses live exclusively in `/users/{userId}` which is readable and writable only by `request.auth.uid == userId`. `/users` cannot be listed.
2. **Public Presence Without PII**: `/presence/{userId}` stores only non-PII live gameplay state. Any list query must explicitly enforce `resource.data.online == true`.
3. **Scoped Invites**: `/invites/{inviteId}` can only be read/listed by `fromUid` or `toUid`. Recipients must exist in `/presence`. Only the recipient can transition `pending -> accepted|declined`, and terminal states are permanently locked.
4. **Temporal & Identity Integrity**: All `createdAt`/`updatedAt` fields must equal `request.time`. Owner/sender/recipient/room fields are immutable after creation.
5. **Strict Key & Size Enforcement**: Every document rejects extra ghost fields (`hasOnly`), caps every string and ID length, and validates formats with regexes.

## Dirty Dozen Payloads (Must All Be Denied)
1. **PII Read Attack**: User B calls `get /users/userA` -> `PERMISSION_DENIED`.
2. **User Enumeration Attack**: User B calls `list /users` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Presence**: User A writes `/presence/userB` with `uid: "userB"` -> `PERMISSION_DENIED`.
4. **Ghost Field / Shadow Update**: User A writes `/presence/userA` adding `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Email Leak into Public Presence**: User A writes `/presence/userA` adding `email: "a@b.com"` -> `PERMISSION_DENIED`.
6. **Unscoped List Scraping**: User A queries `/presence` without `where('online', '==', true)` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: User A writes `/invites/` with a 200-char or symbol-filled ID -> `PERMISSION_DENIED`.
8. **Fake Timestamp**: User A creates `/users/userA` with client timestamp `createdAt: "2020-01-01"` -> `PERMISSION_DENIED`.
9. **Invite Spoofing**: User A creates `/invites/inv1` with `fromUid: "userB"` -> `PERMISSION_DENIED`.
10. **Self-Invite**: User A creates `/invites/inv2` with `fromUid: "userA", toUid: "userA"` -> `PERMISSION_DENIED`.
11. **Non-Recipient Accept**: Sender (User A) updates `/invites/inv1` to `status: "accepted"` -> `PERMISSION_DENIED`.
12. **Terminal State Reopen**: User B updates `/invites/inv1` from `accepted` back to `pending` -> `PERMISSION_DENIED`.
