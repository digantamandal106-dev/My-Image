import { getApps, initializeApp, App } from 'firebase-admin/app';
import { getAuth, Auth } from 'firebase-admin/auth';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import { getStorage, Storage } from 'firebase-admin/storage';

/**
 * Initialize Firebase Admin SDK once per function instance.
 * Uses Application Default Credentials (ADC) in Cloud Functions
 * and emulator environment variables when running locally.
 */
const adminApp: App =
  getApps().length > 0 ? getApps()[0] : initializeApp();

export const adminAuth: Auth = getAuth(adminApp);
export const adminDb: Firestore = getFirestore(adminApp);
export const adminStorage: Storage = getStorage(adminApp);
export { adminApp };
