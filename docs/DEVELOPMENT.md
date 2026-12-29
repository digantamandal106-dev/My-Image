# Local Development Guide

## 1. Prerequisites

- **Node.js:** v20+ (Functions Gen 2 targets Node.js `22`)
- **npm:** v10+
- **Java (JDK 17+):** Required by Firebase Local Emulator Suite
- **Git:** For version control

---

## 2. Environment Setup

```bash
npm install
cp frontend/.env.example frontend/.env
cp functions/.env.example functions/.env
```

Fill in:
- `frontend/.env`: Your Firebase Web App configuration + `VITE_FUNCTIONS_BASE_URL=http://127.0.0.1:5001/<project-id>/us-central1`.
- `functions/.env`: `CLOUDINARY_CLOUD_NAME`, numeric `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and `ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`.

---

## 3. Running Locally

### Mode A — Real Google Auth + Live Firestore + Local Functions Emulator
1. Set `VITE_USE_FIREBASE_EMULATORS=false` in `frontend/.env`.
2. Terminal 1: `npx firebase emulators:start --only functions`
3. Terminal 2: `npm run dev`
4. Open `http://localhost:5173`.

### Mode B — Fully Offline Auth & Firestore Emulators
1. Set `VITE_USE_FIREBASE_EMULATORS=true` in `frontend/.env`.
2. Terminal 1: `npm run emulators`
3. Terminal 2: `npm run dev`
4. Emulator UI: `http://127.0.0.1:4000`.

---

## 4. Quality & Test Commands

```bash
npm run lint
npm run build
npx firebase emulators:exec --only auth,firestore "node --test tests/phase2.emulator.test.mjs && node --test tests/phase3.emulator.test.mjs"
node --test tests/cloudinary.integration.test.mjs
```

See [docs/DEVELOPMENT_SETUP.md](DEVELOPMENT_SETUP.md) for the original Phase 1 emulator port reference.
