# My_Image — Multi-User Cloud Image Hosting SaaS

A multi-user image hosting SaaS application built with **React + Vite**, **Firebase Authentication**, **Cloud Firestore**, **Firebase Cloud Functions Gen 2 (TypeScript)**, and **Cloudinary**.

> **Status:** Local development and end-to-end verification are complete. Production deployment is currently pending credential rotation and backend hosting selection (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

**Suggested GitHub Repository Description:**  
`Multi-user cloud image hosting SaaS with React, Firebase Auth, Cloud Firestore, Cloud Functions Gen 2, and signed Cloudinary uploads.`

**Suggested Topics:**  
`react` `vite` `firebase` `firestore` `cloud-functions` `cloudinary` `image-hosting` `saas` `typescript`

---

## Key Features

- **Authentication & User Profiles:** Email/Password signup/login, Google Sign-In popup, password reset, persistent sessions, protected routes, and idempotent owner-scoped `users/{uid}` Firestore profiles.
- **Signed Cloud Uploads:** Direct-to-Cloudinary uploads authorized via a Firebase-authenticated Gen 2 backend (`getCloudinaryUploadSignature`) with `allowed_formats` (`jpg,jpeg,png,webp`), `overwrite: false`, and user-scoped folders (`users/{uid}/images`).
- **Upload UX:** Drag-and-drop and multi-file selection, client-side previews (with Object URL cleanup), progress bars, cancellation, retry, duplicate-upload prevention, and rollback cleanup if Firestore metadata creation fails.
- **Image Gallery & Management:** Paginated gallery (`limit(12)` + cursor), optimized Cloudinary thumbnails, preview modal with `Escape` key support, inline renaming, Clipboard API URL copying, visibility metadata toggle, and coordinated Cloudinary + Firestore deletion.
- **Security Baseline:** Default-deny Firestore rules, strict owner isolation, immutable ownership/plan/role/status fields, explicit backend CORS origin allowlist, and zero secrets in frontend builds.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, React Router DOM 7, CSS3, Firebase Web SDK 11 |
| **Backend** | Firebase Cloud Functions Gen 2 (Node.js 22 target, TypeScript), Firebase Admin SDK 13, Cloudinary Node SDK 2 |
| **Auth & Database** | Firebase Authentication (Email/Password, Google OAuth), Cloud Firestore |
| **Media Storage** | Cloudinary (signed uploads & authenticated backend deletion) |
| **Tooling** | Firebase CLI (`firebase-tools`), ESLint 9, Node.js built-in test runner (`node --test`), Git |

---

## Architecture Overview

```mermaid
flowchart LR
  User["Browser (React + Vite SPA)"]
  Auth["Firebase Auth (Email / Google)"]
  Fn["Cloud Functions Gen 2 (TypeScript)"]
  Cld["Cloudinary API & Delivery"]
  Db["Cloud Firestore (users, images)"]

  User -->|"Sign in / ID Token"| Auth
  User -->|"POST + Bearer ID Token"| Fn
  Fn -->|"verifyIdToken()"| Auth
  Fn -->|"Signed params / destroy()"| Cld
  User -->|"Direct signed upload (XHR)"| Cld
  User -->|"Owner-scoped metadata CRUD"| Db
  Fn -->|"Ownership cross-check (Admin SDK)"| Db
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for full details.

---

## Screenshots

- *Landing page:* `[Screenshot placeholder — capture http://localhost:5173/]`
- *Authentication:* `[Screenshot placeholder — capture http://localhost:5173/login]`
- *Dashboard & Gallery:* `[Screenshot placeholder — capture http://localhost:5173/dashboard]`

---

## Installation & Environment Setup

### Prerequisites
- Node.js 20+ (Cloud Functions Gen 2 targets Node.js 22)
- npm 10+
- Java JDK 17+ (required for Firebase Auth/Firestore Local Emulators)
- A Firebase project and a Cloudinary account

### 1. Install Dependencies
```bash
npm install
```
The root `postinstall` script automatically installs dependencies for both `frontend/` and `functions/`.

### 2. Configure Frontend Environment
Copy `frontend/.env.example` to `frontend/.env` and fill in your Firebase Web App values:
```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_USE_FIREBASE_EMULATORS=false
VITE_FUNCTIONS_BASE_URL=http://127.0.0.1:5001/<project-id>/us-central1
```

### 3. Configure Backend Environment (Cloudinary)
Copy `functions/.env.example` to `functions/.env`:
```env
APP_ENV=development
LOG_LEVEL=info
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
CLOUDINARY_CLOUD_NAME=<your-cloud-name>
CLOUDINARY_API_KEY=<your-numeric-api-key>
CLOUDINARY_API_SECRET=<your-api-secret>
```
> **Never** place `CLOUDINARY_API_SECRET` or Firebase Admin credentials in `frontend/.env` or any `VITE_*` variable.

---

## Local Development & Firebase Emulators

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Vite frontend dev server (`http://localhost:5173`) |
| `npm run build` | Build both `frontend/dist` and `functions/lib` |
| `npm run lint` | Run ESLint on both `frontend` and `functions` |
| `npm run functions:build` | Compile TypeScript in `functions/` |
| `npm run emulators` | Start Auth, Firestore, Functions, Hosting & Storage emulators |
| `npm run emulators:export` | Export emulator data to `./emulator-data` |
| `npm run emulators:import` | Start emulators with imported/persisted state |

For real Google Sign-In alongside the local Functions backend:
1. Keep `VITE_USE_FIREBASE_EMULATORS=false` in `frontend/.env`.
2. Start the Functions Emulator standalone: `npx firebase emulators:start --only functions`.
3. Start Vite: `npm run dev`.

Full guide: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

---

## Testing

```bash
# ESLint (frontend + functions)
npm run lint

# Production build (frontend + functions)
npm run build

# Auth, User Profile & Firestore Rules Emulator Tests
npx firebase emulators:exec --only auth,firestore "node --test tests/phase2.emulator.test.mjs && node --test tests/phase3.emulator.test.mjs"

# Live Cloudinary SDK Integration Test (requires valid functions/.env)
node --test tests/cloudinary.integration.test.mjs
```

---

## Security Architecture

- All privileged backend endpoints require a valid `Authorization: Bearer <Firebase_ID_Token>` verified via `adminAuth.verifyIdToken()`.
- CORS uses an explicit `ALLOWED_ORIGINS` allowlist instead of wildcard `*`.
- Firestore denies all access by default except owner-scoped `users/{uid}` and `images/{imageId}` rules.
- `users/{uid}` prevents client tampering with `uid`, `plan`, `role`, `status`, and `createdAt`.
- `images/{imageId}` enforces `ownerId == request.auth.uid`, Cloudinary HTTPS URL prefix, 5 MB max size, JPG/PNG/WebP content types, and immutable ownership fields.

See [docs/SECURITY.md](docs/SECURITY.md).

---

## Deployment

Production deployment requires:
1. Rotating Cloudinary API keys if ever exposed locally.
2. Hosting the backend endpoints (Firebase Cloud Functions Gen 2 on Blaze plan, **or** migrating signing/delete endpoints to Vercel Serverless Functions).
3. Deploying the React frontend from `frontend/` (`dist`) to Vercel with `VITE_FUNCTIONS_BASE_URL` pointing to the live backend.
4. Adding the Vercel domain to Firebase Authentication Authorized Domains.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Known Limitations

- **Private Image Delivery:** The `private` visibility option currently stores a metadata flag in Firestore and disables the UI Copy URL button. Cloudinary uploads still use standard public delivery (`type: 'upload'`); true signed/authenticated private delivery is planned.
- **Server-Side Content/Size Verification:** The backend validates declared `contentType`/`size` and signs `allowed_formats` + `overwrite: false`, but does not yet run post-upload magic-byte or byte-size verification via `cloudinary.api.resource()`.
- **Local Standalone Functions Emulator:** When running `functions` without Firestore Emulator, `deleteCloudinaryImage`'s `adminDb` ownership lookup requires local ADC credentials or running the Firestore Emulator together.
- **Legacy Firebase Storage Files:** `storage.rules` remains in the repository from Phase 1/3.1 but is not used by the active Cloudinary flow.

---

## Future Roadmap

- True private asset delivery (`type: 'authenticated'` + short-lived signed URLs)
- Server-verified upload finalization (`finalizeImageUpload`) & per-user quota accounting (`usage` / `usageEvents`)
- Developer REST API with hashed API keys (`apiKeys`) and rate limiting
- External URL image import (`importJobs`) with SSRF protection
- Automated CI checks and component/E2E browser test coverage

---

## Contributing & License

See [CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md). Licensed under the [MIT License](LICENSE).
