import { setGlobalOptions } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import './config/firebase';
import { appEnv } from './config/env';

// Set global defaults for Gen 2 Cloud Functions to control concurrency and cost.
setGlobalOptions({
  region: 'us-central1',
  maxInstances: 10,
});

/**
 * Foundational health-check endpoint for verifying Cloud Functions Gen 2 runtime.
 */
export const healthCheck = onRequest((req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  logger.info('Health check invoked', { env: appEnv.value() });
  res.status(200).json({
    status: 'ok',
    service: 'image-hosting-platform-functions',
    environment: appEnv.value(),
    timestamp: new Date().toISOString(),
  });
});

export {
  checkCloudinaryConnection,
  getCloudinaryUploadSignature,
  verifyAndFinalizeUpload,
  getPrivateImageUrl,
  deleteCloudinaryImage,
} from './api/cloudinary';
