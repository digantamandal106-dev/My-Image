import { defineString } from 'firebase-functions/params';

/**
 * Non-secret runtime parameters for Firebase Cloud Functions Gen 2.
 * Sensitive credentials must use `defineSecret` backed by Google Cloud Secret Manager.
 */
export const appEnv = defineString('APP_ENV', { default: 'development' });
export const logLevel = defineString('LOG_LEVEL', { default: 'info' });
