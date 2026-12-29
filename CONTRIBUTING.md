# Contributing to My_Image

Thank you for your interest in contributing!

## Development Workflow

1. Fork the repository and create a feature branch from `main`.
2. Install dependencies: `npm install`.
3. Copy `frontend/.env.example` to `frontend/.env` and `functions/.env.example` to `functions/.env`.
4. Never commit `.env` files, API secrets, or service account JSON files.
5. Make focused changes following existing conventions (modular Firebase SDK, separated service layer vs UI components).

## Verification Before Opening a PR

```bash
npm run lint
npm run build
npx firebase emulators:exec --only auth,firestore "node --test tests/phase2.emulator.test.mjs && node --test tests/phase3.emulator.test.mjs"
```

Include a clear description of changes and actual verification results in your pull request.
