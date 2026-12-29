# System Architecture

This document describes the **actual current architecture** of **My_Image** alongside planned future extensions.

---

## 1. High-Level Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend (frontend/)"]
    UI["React 18 + Vite 6 SPA\n(Lazy-loaded routes)"]
    ENV["src/config/env.js\n(Env validation)"]
    AuthSvc["src/services/authService.js"]
    ImgSvc["src/services/imageService.js"]
  end

  subgraph Firebase["Firebase Services (my-image-3468a)"]
    FAuth["Firebase Authentication\n(Email/Password & Google OAuth)"]
    FDb["Cloud Firestore\n(users, images)"]
    Fn["Cloud Functions Gen 2\n(TypeScript, Node 22)"]
  end

  subgraph Media["External Media Provider"]
    Cld["Cloudinary\n(users/{uid}/images/{imageId})"]
  end

  UI --> AuthSvc
  UI --> ImgSvc
  AuthSvc --> ENV
  ImgSvc --> ENV
  AuthSvc --> FAuth
  AuthSvc --> FDb
  ImgSvc -->|"POST + Bearer ID Token"| Fn
  Fn -->|"adminAuth.verifyIdToken()"| FAuth
  Fn -->|"adminDb ownership check"| FDb
  Fn -->|"api_sign_request / destroy"| Cld
  ImgSvc -->|"Direct signed XHR upload"| Cld
  ImgSvc -->|"Owner-scoped metadata CRUD"| FDb
```

---

## 2. Frontend Architecture (`frontend/src/`)

- **Configuration (`config/env.js`):** Centralizes `VITE_FIREBASE_*`, `VITE_USE_FIREBASE_EMULATORS`, and `VITE_FUNCTIONS_BASE_URL` validation. Production builds fail loudly if `VITE_FUNCTIONS_BASE_URL` is unset rather than falling back to `127.0.0.1:5001`.
- **Routing (`routes/AppRouter.jsx`):** Uses `React.lazy` and `Suspense` code splitting for `/login`, `/register`, `/forgot-password`, and protected `/dashboard`.
- **Authentication (`context/AuthContext.jsx`, `services/authService.js`, `hooks/useAuth.js`, `routes/ProtectedRoute.jsx`):**
  - Single shared `app`, `auth`, and `db` instances (`services/firebase.js`) guarded against HMR duplicate initialization.
  - Synchronous `signInWithPopup` invocation for Google OAuth with startup `browserLocalPersistence`.
  - Idempotent `ensureUserDocument()` transaction that avoids unnecessary `updatedAt` writes when profile fields have not changed.
  - Separate `authLoading`, `profileLoading`, and `profileError` states so Firestore errors are never silently masked.
- **Image Management (`services/imageService.js`, `hooks/useImages.js`, `utils/imageValidation.js`, `components/images/*`):**
  - Direct XHR upload to Cloudinary with progress, cancel, retry, duplicate prevention, and rollback deletion if Firestore metadata write fails.
  - Paginated gallery (`limit(12)` + `startAfter`), Cloudinary thumbnail transformation helper (`f_auto,q_auto,w_480,c_fill`), preview modal with rename & `Escape` support, delete confirmation dialog, and toast notifications.

---

## 3. Backend Architecture (`functions/src/`)

- **Runtime:** Firebase Cloud Functions Gen 2 (`us-central1`, `maxInstances: 10`), TypeScript targeting CommonJS (`engines.node: "22"`).
- **Config & Middleware:**
  - `config/firebase.ts`: Singleton Firebase Admin SDK initialization.
  - `config/cloudinary.ts`: Configures Cloudinary v2 SDK from backend env vars (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`).
  - `config/cors.ts`: Reads explicit comma-separated `ALLOWED_ORIGINS` (defaults to localhost Vite dev origins).
  - `middleware/authMiddleware.ts`: Verifies `Authorization: Bearer <idToken>` with `adminAuth.verifyIdToken()`.
- **HTTP Endpoints (`api/cloudinary.ts`):**
  - `GET /healthCheck`: Basic runtime check.
  - `GET /checkCloudinaryConnection`: Authenticated `cloudinary.api.ping()` diagnostic.
  - `POST /getCloudinaryUploadSignature`: Validates MIME/size, generates UUID `imageId`, signs `{ allowed_formats, folder, overwrite: false, public_id, timestamp }` scoped to `users/{uid}/images`.
  - `POST /deleteCloudinaryImage`: Verifies `publicId` ownership prefix and exact `imageId` match (+ Firestore `ownerId` cross-check when `imageId` is provided), then calls `cloudinary.uploader.destroy(..., { invalidate: true })`.

---

## 4. Active Firestore Collections

- **`users/{uid}`:** `uid`, `email`, `displayName`, `photoURL`, `plan`, `role`, `status`, `createdAt`, `updatedAt`.
- **`images/{imageId}`:** `imageId`, `ownerId`, `name`, `publicId`, `url`, `contentType`, `size`, `visibility`, `provider` (`'cloudinary'`), `createdAt`, `updatedAt`.
- Composite index: `images` (`ownerId ASC, createdAt DESC`).

*(Planned collections in [docs/DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) — `apiKeys`, `uploadSessions`, `usage`, `usageEvents`, `importJobs`, `deletionJobs`, `systemConfig` — are not yet implemented.)*
