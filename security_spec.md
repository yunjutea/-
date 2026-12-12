# Security Specification (Payload-First Security TDD)

## 1. Data Invariants
1. A `ChordProgression` document must belong to its creator (`ownerId == request.auth.uid` for students), use a non-PII nickname (1–20 chars), 1–8 chord measures, memo <= 80 chars, and valid enum status (`draft`, `submitted`, `help_needed`).
2. Students can only read, list, create, update, or delete their own `ChordProgression` record (`resource.data.ownerId == request.auth.uid`). Students cannot set or toggle `isPresented` or `isDemo`.
3. Only verified teacher admins (`isAdmin()`) can list all student chord progressions, toggle `isPresented`, modify classroom topic/recommended key/hints (`/classrooms/{classroomId}`), read/update `/classrooms/{classroomId}/private/{settingId}`, or delete test/demo records.
4. Unauthenticated users (`request.auth == null`) and unverified accounts are completely blocked from all reads and writes.
5. No PII (real name, student ID, phone, email) is stored in any Firestore document.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `chordProgressions` -> DENIED
2. Unverified email user (`email_verified: false`) attempting create -> DENIED
3. Student spoofing `ownerId` of another student on `create` -> DENIED
4. Student updating another student's `chordProgressions` doc -> DENIED
5. Student listing all `chordProgressions` docs without `ownerId == uid` filter -> DENIED
6. Shadow field injection (`isAdmin: true` or `extraField: "hack"`) -> DENIED
7. Oversized `nickname` (> 20 chars) or `memo` (> 80 chars) -> DENIED
8. Empty `chords` array (`[]`) or > 8 chords -> DENIED
9. Student tampering with `isPresented: true` -> DENIED
10. Client-forged timestamp (`updatedAt` != `request.time`) -> DENIED
11. Student reading `/classrooms/music_main/private/settings` (teacher PIN) -> DENIED
12. Student updating `/classrooms/music_main` topic/hints -> DENIED
