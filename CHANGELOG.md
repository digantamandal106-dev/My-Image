# Changelog

All notable changes to **My_Image** are documented in this file.

## [Unreleased] — Phase 7 (Project Upgrade & GitHub Readiness)
### Added
- Centralized frontend environment validation in `frontend/src/config/env.js` (prevents silent `127.0.0.1` fallback in production builds).
- Explicit CORS origin allowlist helper (`functions/src/config/cors.ts`) driven by `ALLOWED_ORIGINS`.
- `frontend/vercel.json` SPA routing configuration.
- Route-level code splitting (`React.lazy` + `Suspense`) in `AppRouter.jsx`.
- Inline image renaming in `ImagePreviewModal.jsx`, optimized Cloudinary thumbnail URLs (`getThumbnailUrl()`), workspace summary stats bar, and toast notifications in `Dashboard.jsx`.
- `Escape` key closing in `ImagePreviewModal.jsx` and `DeleteImageDialog.jsx`.
- Modern SaaS landing page (`HomePage.jsx`) and sticky top navigation bar.
- Documentation suite: upgraded `README.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, new `docs/DEVELOPMENT.md`, `docs/DEPLOYMENT.md`, `CONTRIBUTING.md`, and `LICENSE`.

### Security
- Protected `checkCloudinaryConnection` with Firebase ID token verification.
- Signed `allowed_formats: 'jpg,jpeg,png,webp'` and `overwrite: false` in `getCloudinaryUploadSignature`.
- Enforced exact `imageId`/`publicId` matching in `deleteCloudinaryImage`.
- Tightened `firestore.rules` (`url` must match `https://res.cloudinary.com/...`, `name` type/length re-validated on update, profile string/null types checked on update).
- Avoided unnecessary `updatedAt` Firestore writes in `ensureUserDocument()` when profile fields are unchanged.

### Removed
- Removed unused `firebase/storage` initialization from `frontend/src/services/firebase.js`.

## [0.1.0] — Phase 1–3 (Local Development)
- Initialized React + Vite frontend, Firebase Cloud Functions Gen 2 (TypeScript), shared directory, and docs.
- Implemented Email/Password auth, Google Sign-In, password reset, `ProtectedRoute`, and `users/{uid}` profile management.
- Implemented Cloudinary signed-upload and deletion endpoints, `images/{imageId}` Firestore rules/index, drag-and-drop uploader, progress/cancel/retry, gallery, preview modal, and delete confirmation.
