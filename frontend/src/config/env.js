/**
 * Centralized frontend environment configuration.
 * Keeps development emulator settings strictly separated from production.
 * Never place private secrets or API secrets in VITE_* variables.
 */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

export const useFirebaseEmulators =
  import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

/**
 * Resolves the backend API base URL.
 * - Production default: same-origin Vercel Serverless API (`/api`).
 * - Override with VITE_API_BASE_URL or legacy VITE_FUNCTIONS_BASE_URL.
 * - Dev fallback: local Functions Emulator only when in DEV mode.
 */
export function getApiBaseUrl() {
  const configured =
    import.meta.env.VITE_API_BASE_URL?.trim() ||
    import.meta.env.VITE_FUNCTIONS_BASE_URL?.trim();

  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  if (import.meta.env.PROD) {
    return '/api';
  }

  const projectId = firebaseConfig.projectId || 'my-image-3468a';
  console.warn(
    '[Config] VITE_API_BASE_URL / VITE_FUNCTIONS_BASE_URL not set; using local Functions Emulator in dev mode.'
  );
  return `http://127.0.0.1:5001/${projectId}/us-central1`;
}

export function getFunctionsBaseUrl() {
  return getApiBaseUrl();
}
