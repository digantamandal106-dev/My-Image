# Security Architecture & Known Limitations

This document accurately reflects the implemented security controls and remaining hardening items in **My_Image**.

---

## 1. Authentication & Authorization

- **Providers:** Email/Password and Google OAuth via Firebase Authentication.
- **Backend Token Verification:** `checkCloudinaryConnection`, `getCloudinaryUploadSignature`, and `deleteCloudinaryImage` all require `Authorization: Bearer <Firebase_ID_Token>`, verified via `adminAuth.verifyIdToken()`.
- **CORS Allowlist:** `functions/src/config/cors.ts` restricts origins via `ALLOWED_ORIGINS` instead of wildcard `*`.

---

## 2. Firestore Security Rules (`firestore.rules`)

- **Default Deny:** `match /{document=**} { allow read, write: if false; }`.
- **`users/{uid}`:**
  - Owner-only `get`; `list` and `delete` denied.
  - `create` enforces exact 9 keys, `uid == request.auth.uid`, `plan == 'free'`, `role == 'user'`, `status == 'active'`, and server timestamps.
  - `update` limits edits to `displayName`, `photoURL`, `email`, `updatedAt` with type checks and keeps `uid`, `plan`, `role`, `status`, and `createdAt` immutable.
- **`images/{imageId}`:**
  - Owner-only `get` (including `resource == null` check), `list`, and `delete`.
  - `create` enforces `ownerId == request.auth.uid`, `publicId == 'users/' + request.auth.uid + '/images/' + imageId`, `url` matching `^https://res\.cloudinary\.com/.*`, MIME in `['image/jpeg', 'image/png', 'image/webp']`, `size` in `1..5242880`, `provider == 'cloudinary'`, and server timestamps.
  - `update` restricts changes to `name` (1–255 chars), `visibility` (`public` | `private`), and `updatedAt`, preserving all ownership and asset fields.

---

## 3. Cloudinary Signed Uploads & Secret Hygiene

- **Backend-Only Secrets:** `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` live only in `functions/.env` (gitignored) and must never appear in `frontend/.env` or `VITE_*` variables.
- **Signed Upload Constraints:** `getCloudinaryUploadSignature` signs `allowed_formats: 'jpg,jpeg,png,webp'`, `overwrite: false`, `folder: 'users/<uid>/images'`, `public_id: '<imageId>'`, and `timestamp`.
- **Action Required Before Production:** Previously shared Cloudinary API secrets must be rotated in Cloudinary Console and stored in Google Cloud Secret Manager (`defineSecret()`) before deploying Functions to production.

---

## 4. Known Security Limitations (Do Not Overstate)

1. **Private Visibility Is Currently Metadata-Only:** Setting `visibility: 'private'` disables Copy URL in the UI and records the flag in Firestore, but Cloudinary currently uploads assets with default public delivery (`type: 'upload'`). True private delivery requires switching private uploads to `type: 'authenticated'` (or `private`) and issuing short-lived signed delivery URLs from the backend.
2. **Post-Upload Byte/Magic-Byte Verification Not Yet Implemented:** While `allowed_formats` is signed and client/request-body checks reject `> 5 MB`, true server-side enforcement of byte size and image content requires a post-upload verification endpoint (`cloudinary.api.resource()`) or Cloudinary upload preset limits.
3. **Client-Written Metadata:** Metadata creation currently executes from the frontend Client SDK after Cloudinary returns `secure_url`. Moving creation to a backend Admin SDK finalization endpoint is recommended for stronger integrity.
4. **No Rate Limiting Yet:** Endpoint rate limiting and per-user storage quotas (`usage` / `usageEvents`) are planned future improvements.
