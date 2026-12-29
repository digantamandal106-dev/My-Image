import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import {
  firebaseConfig,
  isFirebaseConfigured,
  useFirebaseEmulators,
} from '../config/env';

let app = null;
let auth = null;
let db = null;
let googleProvider = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);

  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  // Connect emulators exactly once (safe across Vite HMR reloads)
  if (useFirebaseEmulators && !globalThis.__FIREBASE_EMULATORS_CONNECTED__) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    globalThis.__FIREBASE_EMULATORS_CONNECTED__ = true;
  }

  // Configure persistence once at startup so signInWithPopup stays synchronous in click handlers
  setPersistence(auth, browserLocalPersistence).catch((err) => {
    if (import.meta.env.DEV) {
      console.error('[Firebase Persistence Error]', err);
    }
  });
}

export { app, auth, db, googleProvider, isFirebaseConfigured as isConfigured };
