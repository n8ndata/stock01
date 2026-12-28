# Security Specification — StockPulse Inventory System

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unlisted Firestore path denies both `read` and `write`.
2. **Identity Integrity**: Every user profile's `uid` must match `request.auth.uid` and the document path `{userId}`. Every stock movement's `recordedByUid` and report log's `sentByUid` must match `request.auth.uid`.
3. **Zero Self-Assigned Privilege**: New users cannot assign themselves `admin` or `manager` roles on signup; only the verified bootstrapped admin email (`Sarawut193543@gmail.com` with `email_verified == true`) receives `admin` at initial registration. All role changes require an existing `admin`.
4. **PII Isolation**: `/users/{userId}` contains email addresses and can only be read by the document owner or an `admin`. List queries on `/users` are restricted to `admin`.
5. **Email Verification Gate**: All writes require `request.auth.token.email_verified == true`.
6. **Strict Schema & No Shadow Fields**: Every `create` verifies `keys().hasAll(...) && keys().hasOnly(...)`. Every `update` validates `isValid[Entity](incoming())` and `affectedKeys().hasOnly(...)`.
7. **Tiered Identity Logic**: `staff` can only update `['quantity', 'updatedBy', 'updatedAt']` on `/products/{productId}` (cannot alter `unitCost`, `sku`, `minStock`, or delete products). `manager` and `admin` can manage catalog items.
8. **Relational Existence**: Creating a `/movements/{movementId}` requires that `/products/$(incoming().productId)` exists.
9. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and remain unchanged on update. `updatedAt` must equal `request.time`.
10. **Bounded Arrays & String Limits**: All strings enforce `.size()` bounds. `alertRecipients` and `recipients` arrays enforce `.size() <= 10` and element type checks on index 0 when non-empty.
11. **Path Variable Hardening**: Every single-document operation validates `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
12. **Secure List Queries**: `/movements` and `/reportLogs` allow `list` only for `admin`/`manager`, or where `resource.data.recordedByUid == request.auth.uid` / `resource.data.sentByUid == request.auth.uid`.

## 2. Dirty Dozen Malicious Payloads
1. **Self-Admin Escalation**: Staff sends `CREATE /users/{uid}` with `{ role: "admin" }`. -> `PERMISSION_DENIED`
2. **Role Tampering Update**: Staff sends `UPDATE /users/{uid}` with `{ role: "manager" }`. -> `PERMISSION_DENIED`
3. **Unverified Admin Spoof**: Attacker sends `READ /users` with `token.email == "Sarawut193543@gmail.com"` and `email_verified: false`. -> `PERMISSION_DENIED`
4. **Cross-User PII Read**: Staff sends `GET /users/{otherUid}`. -> `PERMISSION_DENIED`
5. **Shadow Field Injection**: Manager sends `CREATE /products/{id}` with extra field `{ isVerified: true }`. -> `PERMISSION_DENIED`
6. **Value Poisoning on Update**: Staff sends `UPDATE /products/{id}` with `{ quantity: "not-a-number" }`. -> `PERMISSION_DENIED`
7. **Unauthorized Cost Tampering**: Staff sends `UPDATE /products/{id}` with `{ unitCost: 0 }`. -> `PERMISSION_DENIED`
8. **Orphan Movement Record**: Staff sends `CREATE /movements/{id}` with nonexistent `productId: "ghost_999"`. -> `PERMISSION_DENIED`
9. **Impersonated Movement Log**: Staff sends `CREATE /movements/{id}` with `recordedByUid: "other_uid"`. -> `PERMISSION_DENIED`
10. **Forged Timestamp**: Manager sends `CREATE /movements/{id}` with client timestamp in the past. -> `PERMISSION_DENIED`
11. **ID Poisoning**: Attacker sends `CREATE /products/<1500-char-id>`. -> `PERMISSION_DENIED`
12. **Unbounded Array DoW**: Admin/Manager sends `UPDATE /settings/app` with `alertRecipients` containing 50 emails. -> `PERMISSION_DENIED`
