# WTMP Firestore Security Specification

## 1. Data Invariants
1. A user profile at `/users/{userId}` can only be created or updated by the authenticated owner (`request.auth.uid == userId`), and never stores PII (`email`, `shippingAddress`, `phone`), which is strictly isolated in `/users/{userId}/private/info`.
2. Users cannot self-assign `admin` or `staff` privileges; `/admins/{userId}` and `/staff/{userId}` can only be written by an existing verified Admin (`vuppulasnehith@gmail.com` or an existing `/admins/{uid}` member).
3. A `shelf_item` in `/shelf_items/{itemId}` belongs strictly to `userId == request.auth.uid`, and `list` queries require `resource.data.userId == request.auth.uid`.
4. An `order` in `/orders/{orderId}` can only be created by its owner with `status == 'Ordered'` and `repurchased == false`, and can only be read by its owner or verified Staff/Admin. Customers cannot advance shipping stages (`Packed`, `Dispatched`, `Delivered`) — only Staff or Admin can. Customers can only repurchase an active `rental` into permanent ownership (`orderType` / `repurchased`).
5. Once an order reaches `status == 'Delivered'`, non-admins cannot mutate its `status`.
6. All `createdAt` / `updatedAt` timestamps on protected writes must equal `request.time`.
7. Every string and array is strictly bounded by `.size()` and valid document IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating a shelf item with `request.auth == null`.
2. **Identity Spoofing on Shelf**: User A creating `/shelf_items/item1` with `userId: "userB"`.
3. **Shadow Field Injection on Profile**: Creating `/users/userA` with extra field `isAdmin: true`.
4. **PII Leak Attempt**: User A reading `/users/userB/private/info`.
5. **Privilege Escalation**: Non-admin User A writing `/admins/userA` or `/staff/userA`.
6. **Blanket Order List Scrape**: Non-staff User A listing `/orders` without filtering `userId == userA`.
7. **Order Status Shortcutting**: Customer updating their own `/orders/ord1` `status` directly to `"Delivered"`.
8. **Terminal Order Mutation**: Non-admin attempting to alter `status` on an order where `existing().status == "Delivered"`.
9. **ID Poisoning**: Creating `/shelf_items/` with a 200-char or invalid-character ID (`../../admin`).
10. **Oversized String Exhaustion**: Posting a `community_messages` document with a 5,000-character `text` field.
11. **Client Timestamp Forgery**: Creating an order with backdated `createdAt` (`!= request.time`).
12. **Unverified Email Spoofing**: Writing with `email: "vuppulasnehith@gmail.com"` when `email_verified == false`.
