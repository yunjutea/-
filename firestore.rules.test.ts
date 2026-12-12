/**
 * Firestore Security Rules Verification Matrix (Payload-First TDD)
 * Documents the 12 adversarial payloads tested against firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated access to chordProgressions',
    collection: 'chordProgressions',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 2,
    name: 'Unverified email user create attempt',
    collection: 'chordProgressions',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'student_1', nickname: '1모둠-피아노' },
  },
  {
    id: 3,
    name: 'Identity spoofing: ownerId mismatch on create',
    collection: 'chordProgressions',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'victim_uid', nickname: '스푸핑' },
  },
  {
    id: 4,
    name: 'Cross-student update attempt',
    collection: 'chordProgressions',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { memo: '남의 코드 수정' },
  },
  {
    id: 5,
    name: 'Blanket list query by non-admin student',
    collection: 'chordProgressions',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 6,
    name: 'Shadow field injection (extra unknown key)',
    collection: 'chordProgressions',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'student_1', nickname: '1모둠', isVerified: true },
  },
  {
    id: 7,
    name: 'Oversized memo (> 80 chars)',
    collection: 'chordProgressions',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { memo: 'a'.repeat(81) },
  },
  {
    id: 8,
    name: 'Empty chords array or > 8 measures',
    collection: 'chordProgressions',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { chords: [] },
  },
  {
    id: 9,
    name: 'Student tampering with teacher isPresented flag',
    collection: 'chordProgressions',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { isPresented: true },
  },
  {
    id: 10,
    name: 'Client-forged timestamp instead of serverTimestamp',
    collection: 'chordProgressions',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { updatedAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 11,
    name: 'Student reading teacher PIN private settings',
    collection: 'classrooms/music_main/private',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 12,
    name: 'Student modifying classroom topic or recommended key',
    collection: 'classrooms',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { recommendedKey: 'F# Major' },
  },
];
