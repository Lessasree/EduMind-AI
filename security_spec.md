# Study AI Security Specification

## 1. Data Invariants
1. Every document lives strictly under `/users/{userId}` and is readable, writable, and deletable solely by the authenticated, email-verified owner matching `request.auth.uid == userId`.
2. Every document ID matches `^[a-zA-Z0-9_\-]+$` and has length `<= 128`.
3. Every `ownerId` / `uid` field strictly matches `request.auth.uid` on create and is immutable on update.
4. Every `createdAt` field equals `request.time` on create and is immutable on update; every `updatedAt` equals `request.time` on update.
5. `quizAttempts` are append-only historical records (no client mutation after submission, owner may delete their own record).
6. All string fields enforce explicit `.size()` bounds and all array fields enforce explicit `.size()` caps to stay well under Firestore limits.

## 2. Adversarial Scenarios Covered ("Dirty Dozen")
1. Unauthenticated read/write to `/users/{userId}/materials/{id}` -> Denied by `isOwner()`.
2. Cross-user read of another student's `/users/{otherUid}/notes/{id}` -> Denied by `request.auth.uid == userId`.
3. Unverified email account attempt to write study material -> Denied by `isEmailVerified()`.
4. Owner creates material with spoofed `ownerId` pointing to another student -> Denied by `data.ownerId == request.auth.uid`.
5. Owner updates `ownerId` or `createdAt` on an existing material -> Denied by immutability check.
6. Shadow/ghost field injection (`isAdmin: true`, `planTier: 'pro'`) on user profile creation -> Denied by `hasOnly()`.
7. Resource poisoning with oversized `extractedText` (> 80,000 chars) -> Denied by `.size() <= 80000`.
8. Document ID poisoning with special chars or 1.5KB ID -> Denied by `isValidId()`.
9. Mutating a completed `quizAttempt` score after submission -> Denied (`allow update: if false;`).
10. Blank/invalid `fileType` enum (e.g., `"exe"`) -> Denied by enum allowlist.
11. Unbounded `cards` array (> 40 flashcards) or `questions` array (> 25 questions) -> Denied by `.size()` cap.
12. Client-spoofed `createdAt` timestamp -> Denied by `incoming().createdAt == request.time`.

## 3. Server-Side API Safeguards
- All `/api/materials/parse` and `/api/ai/*` endpoints require a cryptographically verified Firebase ID token (`RS256` verified against Google's public x509 certs) with `aud`, `iss`, `exp`, and `email_verified` checks.
- Uploaded files enforce strict extension allowlist (`.pdf`, `.docx`, `.txt`, `.md`), magic-byte checks (`%PDF-`, `PK`), and a 12 MB ceiling via in-memory `multer`.
- All AI calls run exclusively on the server using `process.env.GEMINI_API_KEY` and strict Zod input validation.
