# Deployment & Vercel Guide (Windows PowerShell)

> **Status:** Vercel Serverless API (`api/index.js`) and root `vercel.json` are implemented and locally tested. **Do NOT deploy to production until exposed Cloudinary credentials are rotated.**

---

## 1. Vercel Project Configuration (`vercel.json`)

Repository-root [vercel.json](../vercel.json) configures a **single Vercel project** (Root Directory: `.`) containing both the Vite SPA and 1 bundled Node.js serverless function (`api/index.js`):

- **Root Directory:** `.` (repository root)
- **Build Command:** `npm --prefix frontend run build`
- **Output Directory:** `frontend/dist`
- **API Rewrite:** `/api/(.*)` → `/api/index.js`
- **SPA Rewrite:** `/((?!api/).*)` → `/index.html`

> *(Note: `frontend/vercel.json` was left untouched from Phase 7; configure Vercel Root Directory as `.` so root `vercel.json` and `api/index.js` are used.)*

---

## 2. Required Vercel Environment Variables

### A. Frontend (Public — `VITE_*`)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN` (`my-image-3468a.firebaseapp.com`)
- `VITE_FIREBASE_PROJECT_ID` (`my-image-3468a`)
- `VITE_FIREBASE_STORAGE_BUCKET` (`my-image-3468a.firebasestorage.app`)
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_USE_FIREBASE_EMULATORS` = `false`
- `VITE_API_BASE_URL` = `/api` *(optional — defaults to `/api` in production builds)*

### B. Backend-Only (Serverless — NEVER prefix with `VITE_`)
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY` *(newly rotated)*
- `CLOUDINARY_API_SECRET` *(newly rotated)*
- `FIREBASE_PROJECT_ID` (`my-image-3468a`)
- `FIREBASE_CLIENT_EMAIL` *(from Firebase Admin service account)*
- `FIREBASE_PRIVATE_KEY` *(from Firebase Admin service account, keep `\n` escapes)*
  - *Alternative:* `FIREBASE_SERVICE_ACCOUNT_KEY` (raw or base64-encoded service account JSON)
- `ALLOWED_ORIGINS` (`https://<your-project>.vercel.app`)

---

## 3. Windows PowerShell Deployment Workflow

*(Only after rotating Cloudinary keys, setting Vercel env vars, and approving deployment):*

```powershell
# 1. Install dependencies & verify build locally
npm install
npm run lint
npm run build

# 2. Preview deployment
npx vercel

# 3. Production deployment
npx vercel --prod
```

---

## 4. Post-Deployment Checklist

1. Add the deployed `https://<your-project>.vercel.app` domain in **Firebase Console → Authentication → Settings → Authorized domains**.
2. Set `ALLOWED_ORIGINS=https://<your-project>.vercel.app` in Vercel and redeploy if needed.
3. Deploy hardened [firestore.rules](../firestore.rules) (`npx firebase deploy --only firestore:rules --project my-image-3468a`).
4. Verify `/api/health`, Google Sign-In, Email/Password login, JPG/PNG/WebP public & private uploads, search, Copy URL, and delete.

> **Vercel Hobby Policy Note:** Vercel Hobby is restricted to personal / non-commercial use. Upgrade to Vercel Pro (or deploy `functions/` on Firebase Blaze) before operating as a commercial SaaS.
