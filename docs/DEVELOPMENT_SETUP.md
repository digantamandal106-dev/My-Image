# Development Setup Guide

## 1. Prerequisites

- **Node.js:** v20 or v22+ (Functions Gen 2 targets Node.js `22`)
- **npm:** v10+
- **Java (JDK 17+):** Required by Firebase Local Emulator Suite (Firestore & Storage emulators)
- **Git:** For version control

---

## 2. Installation

From the repository root:

```bash
npm install
```

This installs root devDependencies (`firebase-tools`) and automatically installs `frontend/` and `functions/` dependencies via the `postinstall` script.

---

## 3. Environment Variables

### Frontend
1. Copy the template:
   ```bash
   cp frontend/.env.example frontend/.env
   ```
2. Populate `VITE_FIREBASE_*` values from **Firebase Console -> Project Settings -> Your apps (Web)**.
3. To connect the frontend to the Firebase Local Emulator Suite, set:
   ```env
   VITE_USE_FIREBASE_EMULATORS=true
   ```

### Backend (`functions/`)
1. Copy the template for local emulation:
   ```bash
   cp functions/.env.example functions/.env
   ```
2. Never put production secrets in `.env` files committed to Git. Use Google Cloud Secret Manager for production secrets.

---

## 4. Firebase CLI Setup

1. Log in to Firebase:
   ```bash
   npx firebase login
   ```
2. Confirm the active project (configured in `.firebaserc`):
   ```bash
   npx firebase use
   ```

---

## 5. Local Emulator Suite

Configured ports in `firebase.json`:

| Emulator | Port |
| :--- | :--- |
| Emulator UI | `4000` |
| Hosting | `5000` |
| Functions | `5001` |
| Firestore | `8080` |
| Authentication | `9099` |
| Storage | `9199` |

### Commands
- **Start emulators:**
  ```bash
  npm run emulators
  ```
- **Export emulator state:**
  ```bash
  npm run emulators:export
  ```
- **Start emulators with persisted state:**
  ```bash
  npm run emulators:import
  ```

---

## 6. Build & Lint Commands

- **Run frontend dev server:** `npm run dev`
- **Build frontend & functions:** `npm run build`
- **Build functions only:** `npm run functions:build`
- **Lint frontend & functions:** `npm run lint`
