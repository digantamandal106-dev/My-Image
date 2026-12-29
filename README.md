# Multi-User Image Hosting SaaS Platform

Phase 1 foundational repository for a production-oriented, multi-user image hosting SaaS platform built on React, Vite, and Firebase (Cloud Functions Gen 2, Firestore, Storage, Authentication, and Hosting).

> **Current Status:** Phase 1 — Project Initialization & Firebase Foundation. Business logic, UI flows, and production deployments are intentionally deferred to subsequent phases.

---

## Technology Stack

- **Frontend:** React, Vite, JavaScript, CSS, React Router, Firebase Web SDK
- **Backend:** Firebase Cloud Functions Gen 2, Node.js (v22 runtime), TypeScript, Firebase Admin SDK
- **Firebase Services:** Authentication (Email/Password & Google), Cloud Firestore, Firebase Storage, Firebase Hosting, Local Emulator Suite
- **Tooling:** Firebase CLI (`firebase-tools`), ESLint, npm, Git

---

## Folder Structure

```text
IMAGE-HOSTING-PLATFORM/
├── frontend/                  # React + Vite SPA
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/          # Firebase client initialization
│   │   ├── hooks/
│   │   ├── context/
│   │   ├── routes/            # Foundational SPA routing
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── functions/                 # Firebase Cloud Functions Gen 2 (TypeScript)
│   ├── src/
│   │   ├── index.ts           # Entry point & healthCheck
│   │   ├── config/            # Firebase Admin SDK & Gen 2 env params
│   │   ├── middleware/
│   │   ├── services/
│   │   ├── api/
│   │   ├── processors/
│   │   ├── triggers/
│   │   └── utils/
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── shared/                    # Shared types, constants, and schemas
│   ├── types/
│   ├── constants/
│   └── schemas/
├── docs/                      # Architecture, schema, security, setup guides
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── SECURITY.md
│   └── DEVELOPMENT_SETUP.md
├── firebase.json              # Firebase CLI & Emulator Suite configuration
├── .firebaserc                # Target Firebase Project ID
├── firestore.rules            # Default-deny Firestore security rules
├── firestore.indexes.json     # Firestore composite indexes
├── storage.rules              # Restrictive Storage security rules
├── .gitignore
├── package.json               # Root scripts
└── README.md
```

---

## Installation

1. Clone the repository and navigate to the project root.
2. Install dependencies for root, frontend, and functions:
   ```bash
   npm install
   ```
3. Copy environment variable templates:
   ```bash
   cp frontend/.env.example frontend/.env
   cp functions/.env.example functions/.env
   ```
4. Fill in `frontend/.env` with your Firebase Web App configuration from the Firebase Console.

---

## Development Commands

| Command | Description |
| :--- | :--- |
| `npm install` | Installs root, `frontend`, and `functions` dependencies |
| `npm run dev` | Starts the Vite frontend development server |
| `npm run build` | Builds both `frontend` and `functions` |
| `npm run lint` | Runs ESLint on both `frontend` and `functions` |
| `npm run functions:build` | Compiles TypeScript in `functions/` |
| `npm run emulators` | Starts the Firebase Local Emulator Suite |
| `npm run emulators:export` | Exports emulator state to `./emulator-data` |
| `npm run emulators:import` | Starts emulators importing/exporting `./emulator-data` |

---

## Firebase Setup

1. Authenticate Firebase CLI:
   ```bash
   npx firebase login
   ```
2. Verify the configured project in `.firebaserc` (`my-image-3468a`):
   ```bash
   npx firebase use
   ```
3. Enable **Authentication** (Email/Password and Google providers), **Cloud Firestore**, and **Firebase Storage** in the Firebase Console when ready for Phase 2.

For detailed guides, see [docs/DEVELOPMENT_SETUP.md](docs/DEVELOPMENT_SETUP.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md), and [docs/SECURITY.md](docs/SECURITY.md).
