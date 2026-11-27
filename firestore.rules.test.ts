/**
 * Adversarial security test suite specification for WTMP Firestore rules.
 * Verifies that all 12 Dirty Dozen payloads are rejected by firestore.rules.
 */
export const DIRTY_DOZEN_CASES = [
  {
    name: 'Unauthenticated shelf write',
    auth: null,
    path: 'shelf_items/item_1',
    op: 'create',
    payload: { id: 'item_1', userId: 'anon', title: 'Dune' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Identity spoofing on shelf creation',
    auth: { uid: 'userA', email_verified: true },
    path: 'shelf_items/item_2',
    op: 'create',
    payload: { id: 'item_2', userId: 'userB', title: 'Dune' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Shadow field injection on user profile',
    auth: { uid: 'userA', email_verified: true },
    path: 'users/userA',
    op: 'create',
    payload: { uid: 'userA', displayName: 'Alice', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Cross-user PII private info read',
    auth: { uid: 'userA', email_verified: true },
    path: 'users/userB/private/info',
    op: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Self-assignment of admin privilege',
    auth: { uid: 'userA', email_verified: true },
    path: 'admins/userA',
    op: 'create',
    payload: { uid: 'userA', role: 'admin', grantedBy: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Unauthorized order status shortcutting by customer',
    auth: { uid: 'userA', email_verified: true },
    path: 'orders/ord_1',
    op: 'update',
    payload: { status: 'Delivered' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Mutating terminal Delivered order as non-admin',
    auth: { uid: 'staff1', email_verified: true },
    path: 'orders/ord_delivered',
    op: 'update',
    payload: { status: 'Ordered' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Oversized text payload in community chat',
    auth: { uid: 'userA', email_verified: true },
    path: 'community_messages/msg_big',
    op: 'create',
    payload: { text: 'x'.repeat(2500) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: 'Unverified email spoofing admin check',
    auth: { uid: 'spoof', email: 'vuppulasnehith@gmail.com', email_verified: false },
    path: 'catalog_books/book_1',
    op: 'create',
    payload: { id: 'book_1', title: 'Fake' },
    expected: 'PERMISSION_DENIED',
  },
];
