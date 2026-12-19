/**
 * Firestore Security Rules Test Specification (Dirty Dozen Verification)
 * Run against Firebase Emulator Suite (`@firebase/rules-unit-testing`) when testing locally.
 */

export const DIRTY_DOZEN_TESTS = [
  {
    name: '1. Unauthenticated Photo Slot Tampering',
    path: 'photo_slots/hero_main',
    operation: 'create',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified Admin Email Spoof',
    path: 'photo_slots/hero_main',
    operation: 'create',
    auth: { uid: 'spoof', token: { email: 'jamesgabriel.1120@gmail.com', email_verified: false } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Shadow Field Injection on Booking',
    path: 'bookings/POM-2026-0001',
    operation: 'create',
    payloadOverride: { isPaid: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Booking Status Shortcutting',
    path: 'bookings/POM-2026-0002',
    operation: 'create',
    payloadOverride: { status: 'confirmed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Client Timestamp Forgery',
    path: 'bookings/POM-2026-0003',
    operation: 'create',
    payloadOverride: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Public Booking PII Scrape (unscoped list)',
    path: 'bookings',
    operation: 'list',
    auth: { uid: 'guest_1', token: { email: 'guest@example.com', email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Cross-User Booking Read (get)',
    path: 'bookings/POM-2026-OTHER',
    operation: 'get',
    auth: { uid: 'guest_1', token: { email: 'guest@example.com', email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. ID Poisoning on Booking',
    path: 'bookings/' + 'x'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Oversized Special Requests Payload Bomb',
    path: 'bookings/POM-2026-0004',
    operation: 'create',
    payloadOverride: { specialRequests: 'A'.repeat(601) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Array Bomb in Add-ons',
    path: 'bookings/POM-2026-0005',
    operation: 'create',
    payloadOverride: { addons: Array(11).fill('item') },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Self-Assigned Admin Escalation',
    path: 'admins/attacker_uid',
    operation: 'create',
    auth: { uid: 'attacker_uid', token: { email: 'attacker@example.com', email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Immutability Violation on Booking Update',
    path: 'bookings/POM-2026-0001',
    operation: 'update',
    payloadOverride: { bookingRef: 'TAMPERED-REF' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Receipt Verification Status Shortcutting',
    path: 'payment_receipts/POM-2026-0006',
    operation: 'create',
    payloadOverride: { verificationStatus: 'verified' },
    expected: 'PERMISSION_DENIED',
  },
];
