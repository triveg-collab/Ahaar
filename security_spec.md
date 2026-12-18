# AHAAR Security Specification

## 1. Data Invariants
1. Catalog collections (`categories`, `products`, `deliveryAreas`, `settings/delivery`) are publicly readable so shoppers can browse live prices and check serviceable delivery areas, and strictly writable only by verified admins (`isAdmin()`).
2. Orders (`/orders/{orderId}`) contain customer PII (name, mobile number, street address) and payment references. Reads (`get`, `list`) are strictly scoped to `resource.data.userId == request.auth.uid || isAdmin()`.
3. Order creation requires an email-verified authenticated user (`request.auth.token.email_verified == true`), matching `incoming().userId == request.auth.uid`, valid `id` format, and server-enforced timestamps (`request.time`).
4. Order line items live in `/orders/{orderId}/items/{itemId}` and inherit parent order ownership via `get(/databases/$(database)/documents/orders/$(orderId)).data.userId == request.auth.uid || isAdmin()`.
5. Non-admin users cannot update or delete orders after creation, preventing payment status forging or total tampering.
6. User profiles (`/users/{userId}`) are isolated to `request.auth.uid == userId || isAdmin()`.
7. Admin membership (`/admins/{adminUid}`) cannot be self-assigned by regular users.

## 2. Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `create` on `/products/tomato` -> PERMISSION_DENIED
2. Non-admin verified user `update` on `/products/tomato` to drop `pricePerKg` to `1` -> PERMISSION_DENIED
3. Non-admin verified user `create` on `/deliveryAreas/unlisted` -> PERMISSION_DENIED
4. Non-admin verified user `update` on `/settings/delivery` to set `baseCharge: 0` -> PERMISSION_DENIED
5. Customer A `get` on `/orders/order_of_customer_b` -> PERMISSION_DENIED
6. Customer A `list` on `/orders` without `where('userId', '==', uidA)` -> PERMISSION_DENIED
7. Customer A `create` on `/orders/ord1` with `userId: uidB` (Identity Spoofing) -> PERMISSION_DENIED
8. Customer A `create` on `/orders/ord1` with shadow field `adminOverride: true` -> PERMISSION_DENIED
9. Customer A `create` on `/orders/ord1` with spoofed `createdAt` not equal to `request.time` -> PERMISSION_DENIED
10. Customer A `update` on `/orders/ord1` to change `orderStatus` or `finalTotal` -> PERMISSION_DENIED
11. Customer A `create` on `/orders/ord_of_b/items/item1` -> PERMISSION_DENIED
12. Non-admin verified user `create` on `/admins/uidA` (Self-Assigned Role) -> PERMISSION_DENIED
