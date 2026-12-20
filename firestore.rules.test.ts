/**
 * Flora AI — Firestore Security Rules Static & Policy Verification Checklist
 *
 * Verifies the "Dirty Dozen" payloads documented in security_spec.md against
 * the deployed ruleset logic in firestore.rules.
 *
 * To execute live emulator tests locally:
 *   npm install -D @firebase/rules-unit-testing vitest
 *   firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
 */
export interface RuleCase {
  id: number;
  name: string;
  actor: { uid: string | null; emailVerified: boolean };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'DENY' | 'ALLOW';
}

export const DIRTY_DOZEN_CASES: RuleCase[] = [
  { id: 1, name: 'Unauthenticated read', actor: { uid: null, emailVerified: false }, operation: 'get', path: 'users/alice/plants/plant-1', expected: 'DENY' },
  { id: 2, name: 'Cross-user plant read', actor: { uid: 'bob', emailVerified: true }, operation: 'get', path: 'users/alice/plants/plant-1', expected: 'DENY' },
  { id: 3, name: 'Cross-user analysis list', actor: { uid: 'bob', emailVerified: true }, operation: 'list', path: 'users/alice/analyses', expected: 'DENY' },
  { id: 4, name: 'Cross-user reminder delete', actor: { uid: 'bob', emailVerified: true }, operation: 'delete', path: 'users/alice/reminders/rem-1', expected: 'DENY' },
  { id: 5, name: 'Unverified email write', actor: { uid: 'alice', emailVerified: false }, operation: 'create', path: 'users/alice/profile/info', expected: 'DENY' },
  { id: 6, name: 'Owner UID spoofing', actor: { uid: 'bob', emailVerified: true }, operation: 'create', path: 'users/bob/plants/p1', payload: { userId: 'alice' }, expected: 'DENY' },
  { id: 7, name: 'Shadow field injection', actor: { uid: 'alice', emailVerified: true }, operation: 'create', path: 'users/alice/reminders/r1', payload: { isAdmin: true }, expected: 'DENY' },
  { id: 8, name: 'Immutable userId change', actor: { uid: 'alice', emailVerified: true }, operation: 'update', path: 'users/alice/plants/p1', payload: { userId: 'bob' }, expected: 'DENY' },
  { id: 9, name: 'Client timestamp forgery', actor: { uid: 'alice', emailVerified: true }, operation: 'create', path: 'users/alice/reminders/r1', payload: { createdAt: '1999-01-01T00:00:00Z' }, expected: 'DENY' },
  { id: 10, name: 'Path ID poisoning', actor: { uid: 'alice', emailVerified: true }, operation: 'create', path: 'users/alice/plants/bad$id..space', expected: 'DENY' },
  { id: 11, name: 'Oversized title poisoning', actor: { uid: 'alice', emailVerified: true }, operation: 'update', path: 'users/alice/reminders/r1', payload: { title: 'x'.repeat(5000) }, expected: 'DENY' },
  { id: 12, name: 'Orphaned growth photo write', actor: { uid: 'alice', emailVerified: true }, operation: 'create', path: 'users/alice/plants/nonexistent/photos/ph1', expected: 'DENY' },
];
