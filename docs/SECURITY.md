# Security Architecture & Baseline

This document defines the security assumptions and baseline controls established in Phase 1.

---

## 1. Authentication Security

- **Providers:** Configured for **Email/Password** and **Google OAuth** via Firebase Authentication.
- **Token Verification:** All privileged backend endpoints in Cloud Functions Gen 2 must verify Firebase ID tokens (`adminAuth.verifyIdToken(token)`) or hashed API keys before accessing user data.
- **Session Separation:** Client-side Firebase SDK tokens are short-lived; administrative operations are strictly isolated to the backend Firebase Admin SDK.

---

## 2. Firestore Security Rules (`firestore.rules`)

- **Default-Deny Posture:** In Phase 1, all client reads and writes are explicitly denied:
  ```text
  allow read, write: if false;
  ```
- **Principle of Least Privilege:** Future phases will introduce narrow, owner-scoped read rules where needed, while sensitive mutations (quota updates, API key creation, billing/plan changes, `systemConfig`) remain exclusively server-mediated via Cloud Functions.

---

## 3. Storage Security Rules (`storage.rules`)

- **No Public Bucket Access:** The Cloud Storage bucket is never made globally public (`allUsers` is never granted access).
- **Default-Deny Posture:** All paths deny read and write by default (`match /{allPaths=**} { allow read, write: if false; }`).
- **Scoped Development Path:** Only `/dev-uploads/{userId}/{allPaths=**}` is permitted for authenticated users matching `request.auth.uid == userId`, preventing cross-user access or anonymous uploads.
- **No Unrestricted Public Write or Delete:** Unauthenticated writes and deletes are blocked at the rules layer.

---

## 4. Secret Management & Credential Hygiene

- **Client vs. Admin Separation:**
  - Frontend uses only public Firebase Web App config (`VITE_FIREBASE_*`).
  - Private keys, service account JSONs, and Admin SDK credentials are **never** placed in `frontend/` or `VITE_*` variables.
- **Backend Secrets:**
  - Non-secret runtime parameters use `defineString()` in `functions/src/config/env.ts`.
  - Sensitive credentials (API signing secrets, third-party tokens) must use **Google Cloud Secret Manager** (`defineSecret()` in `firebase-functions/params`).
- **Git Hygiene (`.gitignore`):**
  - `.env`, `.env.local`, `frontend/.env`, `functions/.env`, `*service-account*.json`, `firebase-adminsdk-*.json`, `*.pem`, and `*.key` are ignored by Git.

---

## 5. API Security Principles (Future Phases)

- **API Keys:** Raw API keys will be shown once at creation and stored only as cryptographic hashes (`apiKeys.keyHash`).
- **SSRF Protection for URL Imports:** External image URL imports must validate DNS/IPs to block private/loopback/metadata IP ranges (e.g., `169.254.169.254`, `10.0.0.0/8`, `127.0.0.1`), enforce strict timeouts, and verify content-length and image magic bytes.
- **Rate Limiting & Quotas:** Endpoints will enforce per-user storage quotas and request rate limits.

---

## 6. Public vs. Private Image Access

- **Public Images:** Delivered via controlled public paths or Cloud CDN without exposing bucket-level directory listings.
- **Private Images:** Never exposed via public URLs; served only after backend authorization using short-lived signed URLs or authenticated proxy responses with `Cache-Control: private, no-store`.
