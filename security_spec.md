# Security Specification — Josh FX Book

## 1. Data Invariants
1. **Strict Owner Isolation**: Every trade (`/users/{userId}/trades/{tradeId}`) and JK chat message (`/users/{userId}/jkMessages/{messageId}`) belongs exclusively to `userId`. No user may read, list, create, update, or delete another user's records.
2. **Verified Email Gate**: All authenticated operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Creation Time**: On `update`, `userId` and `createdAt` must equal `existing().userId` and `existing().createdAt`, and `updatedAt` must equal `request.time`.
4. **Strict Payload Schema & Size Caps**: Unknown shadow fields are blocked via `hasAll` and `hasOnly`. Every string, number, enum, and screenshot data URL is bounded (`maxLength` <= 350,000 bytes per screenshot, `notes` <= 2,000 chars, `text` <= 25,000 chars).
5. **Append-Only Chat History**: `jkMessages` allows `create`, `get`, `list`, and `delete`, while denying `update` to preserve conversation integrity.

## 2. Adversarial Test Vectors ("Dirty Dozen")
1. Cross-user `get` on `/users/victimUid/trades/trade1` as `attackerUid`.
2. Cross-user `list` on `/users/victimUid/trades` as `attackerUid`.
3. Unverified email token attempting `create` on own `/users/uid/trades/t1`.
4. Shadow field injection (`isAdmin: true` or `verified: true`) on `create` of a Trade.
5. Identity spoofing (`userId: "victimUid"`) inside payload on `/users/attackerUid/trades/t1`.
6. Oversized document ID (`> 128` chars or invalid characters like `../`) on `tradeId`.
7. Client-forged `createdAt` timestamp (not `request.time`) on `create`.
8. Update attempt mutating immutable `createdAt` or `userId`.
9. Value poisoning (`entryPrice: "not-a-number"` or `pnl: "1000"`).
10. Oversized screenshot payload (`> 350000` chars) causing storage exhaustion.
11. Invalid SMC enum (`setupTag: "RandomGuess"` or `direction: "Hold"`).
12. Attempted `update` on `/users/uid/jkMessages/m1` (chat history tampering).
