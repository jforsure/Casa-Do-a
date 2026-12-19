# Security Specification — Pearl of Morong

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified collection or document path is denied by default.
2. **Photo Slot Integrity**: `/photo_slots/{slotId}` documents are publicly readable for resort visitors, but only verified resort admins (`isAdmin()`) can create, update, or delete them. All `imageUrl` payloads are bounded to `<= 350000` characters, `updatedBy == request.auth.uid`, and `updatedAt == request.time`.
3. **Resort Settings Protection**: `/resort_settings/{settingId}` is readable via `get` by visitors (to obtain the Google Apps Script Web App URL and resort check-in hours) and modifiable strictly by `isAdmin()`.
4. **Booking PII Isolation**: `/bookings/{bookingId}` contains guest PII (`guestName`, `guestEmail`, `guestPhone`). Unauthenticated users can **never** `get`, `list`, `update`, or `delete` any booking. Public visitors may `create` a booking only when `status == 'pending'`, `createdAt == request.time`, `updatedAt == request.time`, `userId == ''` (or `request.auth.uid` if signed in), and every field satisfies strict type, regex, and length bounds. Only `isAdmin()` or the authenticated verified owner (`existing().userId == request.auth.uid`) can read their bookings, and only `isAdmin()` can update booking status or delete records.
5. **Terminal State & Immutability**: On `/bookings/{bookingId}` updates, `createdAt`, `bookingRef`, and `userId` are immutable; once `status` is `'cancelled'`, non-admin transitions are impossible (and only `isAdmin()` can update bookings).
6. **Payment Receipt Protection**: `/payment_receipts/{receiptId}` isolates payment settlement data (`paymentMethod`, `payerAccountName`, `paymentReference`, `receiptImageUrl`, `verificationStatus`) from guest contact PII. Visitors may only `create` a receipt with `verificationStatus == 'pending'`, matching `receiptId == bookingRef`, `existsAfter(/databases/$(database)/documents/bookings/$(receiptId))` (or valid atomic creation), and strict size limits (`receiptImageUrl.size() <= 350000`). Only `isAdmin()` can `get`, `list`, `update`, or `delete` receipts.

## 2. The "Dirty Dozen" Payloads (Attack Vectors)
1. **Unauthenticated Photo Slot Tampering**: Anonymous user attempts `setDoc('/photo_slots/hero_main', ...)` -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: User with unverified email token matching admin email attempts write to `/photo_slots/hero_main` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Booking**: Visitor creates booking with extra ghost field `isPaid: true` or `role: 'admin'` -> `PERMISSION_DENIED` (`hasOnly` check).
4. **Booking Status Shortcutting**: Visitor creates booking with `status: 'confirmed'` instead of `'pending'` -> `PERMISSION_DENIED`.
5. **Client Timestamp Forgery**: Visitor submits booking with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
6. **Public Booking PII Scrape (`list`)**: Non-admin authenticated user tries `getDocs(collection(db, 'bookings'))` without scoping to `userId == auth.uid` -> `PERMISSION_DENIED`.
7. **Cross-User Booking Read (`get`)**: Authenticated user A attempts `getDoc('/bookings/userB_booking')` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Attacker attempts `create` on `/bookings/<1500-char-invalid-id>` -> `PERMISSION_DENIED` (`isValidId`).
9. **Oversized Special Requests / Payload Bomb**: Visitor sends 100KB `specialRequests` string in booking -> `PERMISSION_DENIED` (`.size() <= 600`).
10. **Array Bomb in Add-ons**: Visitor sends 50 elements in `addons` array -> `PERMISSION_DENIED` (`.size() <= 10`).
11. **Self-Assigned Admin Escalation**: Non-admin user attempts `setDoc('/admins/' + uid, { role: 'owner', ... })` -> `PERMISSION_DENIED`.
12. **Immutability Violation on Update**: Admin or user tries to alter `bookingRef` or `createdAt` during booking update -> `PERMISSION_DENIED`.
13. **Receipt Status Tampering**: Visitor attempts to create `/payment_receipts/POM-2026-0006` with `verificationStatus: 'verified'` -> `PERMISSION_DENIED`.
