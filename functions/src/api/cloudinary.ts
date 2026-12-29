import { randomUUID } from 'node:crypto';
import { onRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyFirebaseAuth } from '../middleware/authMiddleware';
import { checkRateLimit, getClientRateKey } from '../middleware/rateLimit';
import { getCloudinaryConfig } from '../config/cloudinary';
import { getAllowedOrigins } from '../config/cors';
import { adminDb } from '../config/firebase';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_FORMAT_SET = new Set(['jpg', 'jpeg', 'png', 'webp']);
const ALLOWED_FORMATS = 'jpg,jpeg,png,webp';
const PRIVATE_URL_TTL_SECONDS = 300; // 5 minutes

function mimeFromFormat(format: string): string {
  switch (format.toLowerCase()) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    default:
      return '';
  }
}

function formatFromMime(contentType: string): string {
  switch (contentType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    default:
      return '';
  }
}

/**
 * Authenticated diagnostic endpoint that verifies Cloudinary credentials via api.ping()
 * without exposing any API keys or secrets.
 */
export const checkCloudinaryConnection = onRequest(
  { cors: getAllowedOrigins() },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }

    try {
      const decoded = await verifyFirebaseAuth(req);
      const rl = checkRateLimit(
        getClientRateKey(req, 'ping', decoded.uid),
        10,
        60_000
      );
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSeconds));
        res.status(429).json({ error: 'Too many requests. Try again later.' });
        return;
      }

      const { cloudinary, cloudName } = getCloudinaryConfig();
      const pingResult = await cloudinary.api.ping();
      res.status(200).json({
        connected: pingResult?.status === 'ok',
        status: pingResult?.status || 'unknown',
        cloudName,
      });
    } catch (error) {
      const authStatus = (error as Error & { statusCode?: number }).statusCode;
      if (authStatus === 401) {
        res.status(401).json({ error: (error as Error).message });
        return;
      }

      const httpCode =
        (error as { error?: { http_code?: number } })?.error?.http_code || 500;
      logger.error('checkCloudinaryConnection failed', {
        httpCode,
        message: (error as Error).message,
      });
      res.status(httpCode === 401 ? 401 : 500).json({
        connected: false,
        error:
          httpCode === 401
            ? 'Cloudinary authentication failed. Verify backend Cloudinary credentials.'
            : 'Cloudinary connection check failed.',
      });
    }
  }
);

/**
 * Generates a short-lived Cloudinary signed-upload payload scoped to the authenticated user's UID.
 * Uses delivery type 'private' for private visibility so Cloudinary blocks unauthenticated access.
 */
export const getCloudinaryUploadSignature = onRequest(
  { cors: getAllowedOrigins() },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }

    try {
      const decodedToken = await verifyFirebaseAuth(req);
      const uid = decodedToken.uid;

      const rl = checkRateLimit(
        getClientRateKey(req, 'upload-sig', uid),
        20,
        60_000
      );
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSeconds));
        res.status(429).json({
          error: 'Upload rate limit exceeded. Please wait before trying again.',
        });
        return;
      }

      const { contentType, size, visibility } = req.body || {};
      if (!ALLOWED_MIME_TYPES.has(contentType)) {
        res.status(400).json({
          error: 'Unsupported file type. Only JPG, PNG, and WebP are allowed.',
        });
        return;
      }

      if (
        typeof size !== 'number' ||
        !Number.isFinite(size) ||
        size <= 0 ||
        size > MAX_IMAGE_SIZE_BYTES
      ) {
        res.status(400).json({
          error: 'File size must be between 1 byte and 5 MB.',
        });
        return;
      }

      const normalizedVisibility =
        visibility === 'private' ? 'private' : 'public';
      const deliveryType =
        normalizedVisibility === 'private' ? 'private' : 'upload';

      const { cloudinary, cloudName, apiKey, apiSecret } =
        getCloudinaryConfig();
      const imageId = randomUUID();
      const folder = `users/${uid}/images`;
      const publicId = imageId;
      const timestamp = Math.floor(Date.now() / 1000);
      const overwrite = false;

      const signature = cloudinary.utils.api_sign_request(
        {
          allowed_formats: ALLOWED_FORMATS,
          folder,
          overwrite,
          public_id: publicId,
          timestamp,
          type: deliveryType,
        },
        apiSecret
      );

      res.status(200).json({
        signature,
        timestamp,
        cloudName,
        apiKey,
        folder,
        publicId,
        fullPublicId: `${folder}/${publicId}`,
        imageId,
        allowedFormats: ALLOWED_FORMATS,
        overwrite,
        type: deliveryType,
        visibility: normalizedVisibility,
      });
    } catch (error) {
      const status =
        (error as Error & { statusCode?: number }).statusCode || 500;
      logger.error('getCloudinaryUploadSignature failed', {
        status,
        message: (error as Error).message,
      });
      res.status(status).json({
        error:
          status === 401
            ? (error as Error).message
            : 'Failed to generate upload signature.',
      });
    }
  }
);

/**
 * Verifies the uploaded Cloudinary asset server-side (actual byte size, format, and delivery type),
 * deletes invalid uploads immediately, and persists verified metadata to Firestore via Admin SDK.
 * Private images NEVER persist a public delivery URL.
 */
export const verifyAndFinalizeUpload = onRequest(
  { cors: getAllowedOrigins() },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }

    try {
      const decodedToken = await verifyFirebaseAuth(req);
      const uid = decodedToken.uid;

      const rl = checkRateLimit(
        getClientRateKey(req, 'finalize', uid),
        20,
        60_000
      );
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSeconds));
        res.status(429).json({ error: 'Too many requests. Try again later.' });
        return;
      }

      const { imageId, publicId, name, visibility } = req.body || {};
      if (
        typeof imageId !== 'string' ||
        !imageId.trim() ||
        typeof publicId !== 'string' ||
        !publicId.trim()
      ) {
        res.status(400).json({ error: 'imageId and publicId are required.' });
        return;
      }

      const expectedPublicId = `users/${uid}/images/${imageId}`;
      if (publicId !== expectedPublicId) {
        res.status(403).json({
          error: 'You do not have permission to finalize this upload.',
        });
        return;
      }

      const normalizedVisibility =
        visibility === 'private' ? 'private' : 'public';
      const deliveryType =
        normalizedVisibility === 'private' ? 'private' : 'upload';

      const { cloudinary } = getCloudinaryConfig();

      let resource: {
        bytes?: number;
        format?: string;
        secure_url?: string;
        width?: number;
        height?: number;
        resource_type?: string;
        type?: string;
      };

      try {
        resource = await cloudinary.api.resource(publicId, {
          resource_type: 'image',
          type: deliveryType,
        });
      } catch {
        res.status(404).json({
          error: 'Uploaded image could not be verified on Cloudinary.',
        });
        return;
      }

      const actualBytes = Number(resource.bytes || 0);
      const actualFormat = String(resource.format || '').toLowerCase();
      const verifiedMime = mimeFromFormat(actualFormat);

      if (
        resource.resource_type !== 'image' ||
        !ALLOWED_FORMAT_SET.has(actualFormat) ||
        !verifiedMime ||
        actualBytes <= 0 ||
        actualBytes > MAX_IMAGE_SIZE_BYTES
      ) {
        // Immediately remove invalid or oversized asset uploaded via bypassed client checks
        await cloudinary.uploader
          .destroy(publicId, {
            invalidate: true,
            resource_type: 'image',
            type: deliveryType,
          })
          .catch((cleanupErr) =>
            logger.error('Failed to destroy rejected upload', {
              publicId,
              message: (cleanupErr as Error).message,
            })
          );

        res.status(400).json({
          error:
            'Uploaded file failed server-side format or 5 MB size verification and was removed.',
        });
        return;
      }

      const safeName =
        typeof name === 'string' && name.trim()
          ? name.trim().slice(0, 255)
          : `${imageId}.${actualFormat}`;

      const imageRef = adminDb.collection('images').doc(imageId);
      const docPayload = {
        imageId,
        ownerId: uid,
        name: safeName,
        publicId,
        url: normalizedVisibility === 'private' ? null : resource.secure_url || '',
        contentType: verifiedMime,
        size: actualBytes,
        visibility: normalizedVisibility,
        deliveryType,
        provider: 'cloudinary',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      await imageRef.set(docPayload);
      const saved = await imageRef.get();
      res.status(201).json({
        image: saved.exists ? saved.data() : docPayload,
      });
    } catch (error) {
      const status =
        (error as Error & { statusCode?: number }).statusCode || 500;
      logger.error('verifyAndFinalizeUpload failed', {
        status,
        message: (error as Error).message,
      });
      res.status(status).json({
        error:
          status === 401
            ? (error as Error).message
            : 'Failed to verify and save image metadata.',
      });
    }
  }
);

/**
 * Issues a short-lived (5-minute) HMAC-signed Cloudinary delivery URL for a private image
 * only after verifying Firebase authentication and Firestore ownership.
 */
export const getPrivateImageUrl = onRequest(
  { cors: getAllowedOrigins() },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }

    res.setHeader('Cache-Control', 'private, no-store');

    try {
      const decodedToken = await verifyFirebaseAuth(req);
      const uid = decodedToken.uid;

      const rl = checkRateLimit(
        getClientRateKey(req, 'private-url', uid),
        60,
        60_000
      );
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSeconds));
        res.status(429).json({ error: 'Too many requests. Try again later.' });
        return;
      }

      const { imageId } = req.body || {};
      if (typeof imageId !== 'string' || !imageId.trim()) {
        res.status(400).json({ error: 'imageId is required.' });
        return;
      }

      const snap = await adminDb.collection('images').doc(imageId).get();
      if (!snap.exists) {
        res.status(404).json({ error: 'Image not found.' });
        return;
      }

      const data = snap.data();
      if (data?.ownerId !== uid) {
        res.status(403).json({
          error: 'You do not have permission to access this private image.',
        });
        return;
      }

      const publicId = String(data.publicId || '');
      if (!publicId.startsWith(`users/${uid}/images/`)) {
        res.status(403).json({
          error: 'Invalid image ownership path.',
        });
        return;
      }

      const deliveryType =
        data.deliveryType === 'private' ? 'private' : 'upload';
      if (deliveryType !== 'private') {
        res.status(200).json({
          url: data.url || null,
          expiresAt: null,
          deliveryType: 'upload',
        });
        return;
      }

      const format = formatFromMime(String(data.contentType || '')) || 'png';
      const expiresAt =
        Math.floor(Date.now() / 1000) + PRIVATE_URL_TTL_SECONDS;
      const { cloudinary } = getCloudinaryConfig();

      const signedUrl = cloudinary.utils.private_download_url(
        publicId,
        format,
        {
          resource_type: 'image',
          type: 'private',
          expires_at: expiresAt,
        }
      );

      res.status(200).json({
        url: signedUrl,
        expiresAt,
        deliveryType: 'private',
      });
    } catch (error) {
      const status =
        (error as Error & { statusCode?: number }).statusCode || 500;
      logger.error('getPrivateImageUrl failed', {
        status,
        message: (error as Error).message,
      });
      res.status(status).json({
        error:
          status === 401
            ? (error as Error).message
            : 'Failed to generate signed private image URL.',
      });
    }
  }
);

/**
 * Verifies ownership and deletes an image asset from Cloudinary (supporting both public and private delivery types).
 */
export const deleteCloudinaryImage = onRequest(
  { cors: getAllowedOrigins() },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }

    try {
      const decodedToken = await verifyFirebaseAuth(req);
      const uid = decodedToken.uid;

      const rl = checkRateLimit(
        getClientRateKey(req, 'delete', uid),
        30,
        60_000
      );
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSeconds));
        res.status(429).json({ error: 'Too many requests. Try again later.' });
        return;
      }

      const { publicId, imageId, deliveryType: requestedType } = req.body || {};
      if (typeof publicId !== 'string' || !publicId.trim()) {
        res.status(400).json({ error: 'publicId is required.' });
        return;
      }

      const expectedPrefix = `users/${uid}/images/`;
      if (!publicId.startsWith(expectedPrefix)) {
        res.status(403).json({
          error: 'You do not have permission to delete this image.',
        });
        return;
      }

      let resolvedType: 'upload' | 'private' =
        requestedType === 'private' ? 'private' : 'upload';

      // If imageId is supplied, enforce exact match and verify Firestore ownership
      if (typeof imageId === 'string' && imageId.trim()) {
        if (publicId !== `${expectedPrefix}${imageId}`) {
          res.status(403).json({
            error: 'Image identifier does not match asset public ID.',
          });
          return;
        }

        const snap = await adminDb.collection('images').doc(imageId).get();
        if (snap.exists) {
          const data = snap.data();
          if (data?.ownerId !== uid) {
            res.status(403).json({
              error: 'You do not have permission to delete this image.',
            });
            return;
          }
          if (data?.deliveryType === 'private') {
            resolvedType = 'private';
          } else if (data?.deliveryType === 'upload') {
            resolvedType = 'upload';
          }
        }
      }

      const { cloudinary } = getCloudinaryConfig();
      const result = await cloudinary.uploader.destroy(publicId, {
        invalidate: true,
        resource_type: 'image',
        type: resolvedType,
      });

      if (result.result !== 'ok' && result.result !== 'not found') {
        res.status(502).json({
          error: `Cloudinary deletion failed (${result.result || 'unknown'}).`,
        });
        return;
      }

      res.status(200).json({
        deleted: true,
        result: result.result,
        deliveryType: resolvedType,
      });
    } catch (error) {
      const status =
        (error as Error & { statusCode?: number }).statusCode || 500;
      logger.error('deleteCloudinaryImage failed', {
        status,
        message: (error as Error).message,
      });
      res.status(status).json({
        error:
          status === 401
            ? (error as Error).message
            : 'Failed to delete image from Cloudinary.',
      });
    }
  }
);
