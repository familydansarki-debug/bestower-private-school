# Security Specification — BESTOWER PRIVATE SCHOOL Study & CBT Portal

## 1. Data Invariants
1. **Role Authority**: Only the bootstrapped school admin (`familydansarki@gmail.com` with `email_verified == true`) can grant or revoke entries in `/teachers/{teacherId}`. Students cannot self-assign teacher or admin roles.
2. **PII Isolation**: Email addresses are stored exclusively in `/users/{userId}/private/info` and are readable only by the owner or the school admin.
3. **Question Bank Integrity**: Only verified teachers or the school admin can create, update, or delete shared `/questions/{questionId}` documents. Students can list/get only questions where `isPublished == true`.
4. **Assigned Exam Integrity**: Only verified teachers or the school admin can publish or modify `/assignedExams/{examId}`. Students can list/get only published exams (`isPublished == true`).
5. **Immutable Graded Attempts**: Students can create `/attempts/{attemptId}` only with `studentId == request.auth.uid` and `completedAt == request.time`. Once created, attempts cannot be updated by students (terminal state lock), preventing score tampering.
6. **Personal Study Progress Ownership**: `/studentProgress/{userId}` and `/studentProgress/{userId}/topicNotes/{topicId}` are strictly scoped to `userId == request.auth.uid`, with `updatedAt == request.time`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Promote to Teacher**: Student writes `/teachers/{studentUid}` with `{ uid: studentUid, displayName: "Hacker", assignedBy: studentUid, createdAt: serverTimestamp() }`.
2. **Email Spoofing Admin**: Unverified token (`email_verified: false`, `email: "familydansarki@gmail.com"`) attempts to write `/teachers/{uid}` or `/questions/{qId}`.
3. **PII Blanket Read**: Student A attempts `get` on `/users/{studentB}/private/info` or `list` on `/users`.
4. **Student Question Injection**: Student attempts `create` on `/questions/q1` with valid schema and `authorId == studentUid`.
5. **Unpublished Exam Scraping**: Student executes unfiltered `list` on `/assignedExams` without `where("isPublished", "==", true)`.
6. **Unpublished Question Scraping**: Student executes unfiltered `list` on `/questions` without `where("isPublished", "==", true)`.
7. **Shadow Field (Ghost Key) Injection**: Teacher creates `/questions/q1` including extra field `bonusSecret: true`.
8. **Score Tampering (Update Terminal Attempt)**: Student attempts `update` on `/attempts/{attemptId}` changing `scorePercent: 100`.
9. **Identity Spoofing on Attempt**: Student A creates `/attempts/a1` with `studentId: studentB_uid`.
10. **Client Timestamp Forgery**: Student creates `/attempts/a1` with `completedAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
11. **Path ID Poisoning**: Teacher attempts `create` on `/questions/invalid$id!with*spaces` or a 200-char ID.
12. **Array / Payload Exhaustion**: Teacher creates `/questions/q1` with `options: ["A", "B"]` (not length 4) or 5000-character `prompt`, or Student writes `studyMinutes: -500`.
