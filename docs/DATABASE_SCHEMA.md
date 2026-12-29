# Planned Firestore Database Schema

> **Phase 1 Note:** This document defines the planned Cloud Firestore data model. **No collections or documents are created in production during Phase 1.**

---

## Collections Overview

### 1. `users/{userId}`
Stores user profile, plan tier, and account status.
- `uid` (`string`): Firebase Auth UID.
- `email` (`string`): Primary email address.
- `displayName` (`string | null`): User display name.
- `plan` (`string`): Subscription tier (`free`, `pro`, `enterprise`).
- `status` (`string`): Account state (`active`, `suspended`).
- `createdAt` (`timestamp`)
- `updatedAt` (`timestamp`)

### 2. `images/{imageId}`
Stores metadata for every uploaded or imported image.
- `imageId` (`string`): Unique image identifier.
- `ownerId` (`string`): Owner's Firebase Auth UID.
- `visibility` (`string`): `public` | `private`.
- `storagePath` (`string`): Internal Cloud Storage object path.
- `publicUrl` (`string | null`): Permanent CDN/public URL when `visibility == "public"`.
- `originalFilename` (`string`)
- `mimeType` (`string`): Verified MIME type (e.g., `image/webp`, `image/png`).
- `sizeBytes` (`number`)
- `width` (`number | null`)
- `height` (`number | null`)
- `sha256` (`string`): Content hash for integrity/deduplication.
- `status` (`string`): `active` | `processing` | `deleting` | `deleted`.
- `createdAt` (`timestamp`)
- `updatedAt` (`timestamp`)

### 3. `apiKeys/{keyId}`
Stores hashed API keys and scoped permissions for programmatic REST API access.
- `keyId` (`string`): Public key identifier prefix.
- `ownerId` (`string`): Owner's Firebase Auth UID.
- `name` (`string`): User-defined label.
- `keyHash` (`string`): SHA-256 / HMAC hash of the secret key (raw key is never stored).
- `scopes` (`string[]`): Allowed operations (e.g., `images:read`, `images:write`, `images:delete`).
- `revoked` (`boolean`)
- `lastUsedAt` (`timestamp | null`)
- `expiresAt` (`timestamp | null`)
- `createdAt` (`timestamp`)

### 4. `uploadSessions/{sessionId}`
Tracks short-lived direct upload intents before Storage objects are finalized.
- `sessionId` (`string`)
- `ownerId` (`string`)
- `targetStoragePath` (`string`)
- `expectedMimeType` (`string`)
- `maxSizeBytes` (`number`)
- `visibility` (`string`): `public` | `private`.
- `status` (`string`): `pending` | `completed` | `expired` | `failed`.
- `expiresAt` (`timestamp`)
- `createdAt` (`timestamp`)

### 5. `usage/{userId}`
Aggregated current storage and bandwidth usage per user for quota enforcement.
- `ownerId` (`string`)
- `storageBytesUsed` (`number`)
- `storageBytesLimit` (`number`)
- `imageCount` (`number`)
- `monthlyBandwidthBytes` (`number`)
- `periodKey` (`string`): Billing/usage period (e.g., `2026-12`).
- `updatedAt` (`timestamp`)

### 6. `usageEvents/{eventId}`
Append-only audit log of quota-affecting operations.
- `eventId` (`string`)
- `ownerId` (`string`)
- `imageId` (`string | null`)
- `type` (`string`): `upload` | `import` | `delete` | `egress`.
- `deltaBytes` (`number`)
- `createdAt` (`timestamp`)

### 7. `importJobs/{jobId}`
Tracks asynchronous external URL image import tasks.
- `jobId` (`string`)
- `ownerId` (`string`)
- `sourceUrl` (`string`)
- `visibility` (`string`): `public` | `private`.
- `status` (`string`): `queued` | `fetching` | `completed` | `failed`.
- `resultImageId` (`string | null`)
- `errorMessage` (`string | null`)
- `createdAt` (`timestamp`)
- `updatedAt` (`timestamp`)

### 8. `deletionJobs/{jobId}`
Tracks asynchronous cleanup of Storage objects and derived variants.
- `jobId` (`string`)
- `ownerId` (`string`)
- `imageId` (`string`)
- `storagePaths` (`string[]`)
- `status` (`string`): `queued` | `processing` | `completed` | `failed`.
- `attempts` (`number`)
- `createdAt` (`timestamp`)
- `updatedAt` (`timestamp`)

### 9. `systemConfig/{configId}`
Global platform limits, feature flags, and maintenance controls (Admin SDK read/write only).
- `configId` (`string`): e.g., `limits`, `features`.
- `maxUploadSizeBytes` (`number`)
- `allowedMimeTypes` (`string[]`)
- `maintenanceMode` (`boolean`)
- `updatedAt` (`timestamp`)
