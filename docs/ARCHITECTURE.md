# System Architecture

This document outlines the foundational architecture of the Multi-User Image Hosting SaaS Platform.

---

## 1. Frontend Architecture

- **Framework:** React 18 with Vite for fast local HMR and optimized static builds (`frontend/dist`).
- **Routing:** `react-router-dom` manages client-side SPA routes (`frontend/src/routes/AppRouter.jsx`), backed by Firebase Hosting rewrite rules (`** -> /index.html`).
- **Firebase Client SDK:** Initialized in `frontend/src/services/firebase.js` using modular imports (`firebase/app`, `firebase/auth`, `firebase/firestore`, `firebase/storage`).
- **Environment Separation:** Client configuration is injected solely via `VITE_FIREBASE_*` environment variables. No Firebase Admin SDK credentials or secrets exist in the frontend.
- **Directory Roles:**
  - `components/`: Reusable UI building blocks.
  - `pages/`: Route-level views.
  - `services/`: Firebase SDK wrappers and backend API clients.
  - `hooks/` & `context/`: Auth state, upload state, and shared React hooks.
  - `utils/`: Client-side formatting and validation helpers.

---

## 2. Backend Architecture (Cloud Functions Gen 2)

- **Runtime:** Node.js 22 with TypeScript (`functions/src/`), compiled to `functions/lib/`.
- **Admin SDK:** Initialized once in `functions/src/config/firebase.ts` using `firebase-admin/app`, `firebase-admin/auth`, `firebase-admin/firestore`, and `firebase-admin/storage`.
- **Global Controls:** `setGlobalOptions({ region: 'us-central1', maxInstances: 10 })` in `functions/src/index.ts` provides baseline cost and concurrency protection.
- **Planned Module Separation:**
  - `api/`: HTTP REST endpoints (image management, API key management, signed URL issuance).
  - `middleware/`: Firebase ID token verification, API key authentication, rate limiting, and quota checks.
  - `services/`: Business logic for storage accounting, image metadata, and URL imports.
  - `processors/`: Image validation, MIME/magic-byte inspection, and thumbnail/variant generation.
  - `triggers/`: Firestore and Storage event-driven background jobs (cleanup, async import jobs, deletion jobs).
  - `utils/`: Shared error types, logging helpers, and validators.

---

## 3. Firebase Services

| Service | Role in Platform |
| :--- | :--- |
| **Firebase Authentication** | Identity provider supporting Email/Password and Google OAuth. |
| **Cloud Firestore** | Primary metadata store for users, images, API keys, usage counters, and async jobs. |
| **Firebase Storage** | Durable object storage backed by Google Cloud Storage buckets. |
| **Cloud Functions Gen 2** | Serverless API layer, webhook/import processors, and privileged Admin SDK operations. |
| **Firebase Hosting** | Global static hosting for the React SPA with rewrite support. |
| **Local Emulator Suite** | Offline local development environment for Auth, Firestore, Storage, Functions, and Hosting. |

---

## 4. Future Cloud CDN & Image Delivery Concept

In later phases, image delivery will separate **public** and **private** access patterns:

### Public Images
- Stored under a dedicated public prefix or served through a Cloud Run / Cloud Functions origin behind **Google Cloud CDN** (via Cloud Load Balancing / Backend Bucket or Serverless NEG).
- Immutable cache headers (`Cache-Control: public, max-age=31536000, immutable`) with content-hashed object keys enable high cache-hit ratios and low egress cost.
- Permanent public URLs map cleanly to CDN-backed paths without exposing raw bucket listings.

### Private Images
- Stored in non-public Storage paths with `allow read, write: if false` for direct client access.
- Access requires authorization via Cloud Functions (validating Firebase Auth session or scoped API key).
- Authorized requests receive short-lived **V4 Signed URLs** or proxied responses with `Cache-Control: private, no-store` so private assets are never cached at shared CDN edges.
