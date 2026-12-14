# SAKVO AI Security Specification

## 1. Data Invariants
1. **User Isolation**: Every document under `/users/{userId}` (profiles, chats, messages, studio projects, usage logs) can only be read, created, updated, or deleted by the authenticated owner (`request.auth.uid == userId` with verified email) or a verified platform admin (`sakilahmed01576@gmail.com` or doc in `/admins/{uid}`).
2. **Identity Integrity**: `ownerId` / `uid` in any created document MUST equal `request.auth.uid` and remain immutable on update.
3. **Parent Relational Integrity**: A `ChatMessage` under `/users/{userId}/chats/{chatId}/messages/{messageId}` requires the parent `ChatThread` at `/users/{userId}/chats/{chatId}` to exist and belong to `userId`.
4. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
5. **Size & Type Bounds**: Every string field enforces strict `.size()` bounds and IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars).

## 2. Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1`
2. Authenticated non-owner (`u2`) reading `/users/u1`
3. Authenticated user creating `/users/u1/chats/c1` with `ownerId: "u2"` (Identity Spoofing)
4. Unverified email user (`email_verified: false`) writing `/users/u1/chats/c1`
5. Shadow field injection on `/users/u1` create: `{ uid: "u1", ..., isAdmin: true }`
6. Oversized ID path `/users/u1/chats/${"a".repeat(200)}` (Resource Poisoning)
7. Invalid ID characters `/users/u1/chats/bad$id`
8. Spoofed past timestamp `createdAt` not equal to `request.time`
9. Updating immutable `ownerId` or `createdAt` on `/users/u1/chats/c1`
10. Non-admin writing `/adminConfig/platform`
11. Unauthenticated user listing `/users/u1/projects`
12. Creating a `ChatMessage` referencing a non-existent `chatId` parent document
