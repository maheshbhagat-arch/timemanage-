# Security Specification (Payload-First TDD)

## 1. Data Invariants
- A user profile document at `/users/{userId}` can only be read (`get`), created, or updated by `request.auth.uid == userId`. Listing `/users` is forbidden to prevent PII scraping.
- A task document at `/users/{userId}/tasks/{taskId}` cannot exist without a valid parent profile document at `/users/{userId}`.
- Every task's `userId` field must match both the path wildcard `{userId}` and `request.auth.uid`, and is immutable after creation.
- Every string field has strict `.size()` bounds synchronized verbatim with `firebase-blueprint.json`.
- Timestamps (`createdAt`, `updatedAt`, and transition timestamps `completedAt`/`deletedAt`) must equal `request.time`.
- Shadow/extra fields are rejected on create (`hasOnly`) and on update (`affectedKeys().hasOnly(...)`).
- Only `isDeleted: true` tasks or owner-confirmed deletions can be permanently removed (`allow delete`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user task read**: User B attempts `get /users/{userA}/tasks/t1`.
2. **Cross-user profile read**: User B attempts `get /users/{userA}`.
3. **Unauthenticated list**: Unauthenticated client queries `collection(db, 'users/u1/tasks')`.
4. **Profile listing/PII scrape**: User A attempts `list /users`.
5. **Identity spoofing on create**: User A writes `userId: "userB"` inside `/users/{userA}/tasks/t1`.
6. **Shadow field injection on create**: User A adds `isAdmin: true` to `/users/{userA}`.
7. **Shadow field injection on update**: User A adds `role: "superadmin"` when updating `/users/{userA}`.
8. **ID poisoning**: User A writes `/users/{userA}/tasks/bad$id!with*spaces` or a >128 char ID.
9. **Value poisoning (oversized title)**: User A sets `title` to a 500-character string.
10. **Value poisoning (invalid date/priority)**: User A sets `priority: "URGENT"` or `date: "tomorrow"`.
11. **Timestamp spoofing**: User A sets `createdAt` to a past client timestamp (`new Date('2020-01-01')`) on create or mutates `createdAt` on update.
12. **Orphaned task creation / immutable `userId` tamper**: User A creates a task when `/users/{userA}` does not exist, or changes `userId` on update.

## 3. Master Source of Truth
- Root ownership is anchored at `request.auth.uid == userId` for both `/users/{userId}` and `/users/{userId}/tasks/{taskId}`.
- Every `allow list` on tasks explicitly validates `resource.data.userId == request.auth.uid`.
