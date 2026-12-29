const { randomUUID } = require('node:crypto');
const { FieldValue } = require('firebase-admin/firestore');
const { adminDb } = require('./_lib/firebaseAdmin');
const { getCloudinaryConfig, getThumbnailUrl } = require('./_lib/cloudinary');
const { verifyFirebaseAuth } = require('./_lib/auth');
const { applyCors } = require('./_lib/cors');
const { checkRateLimit, getClientRateKey } = require('./_lib/rateLimit');

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_FORMAT_SET = new Set(['jpg', 'jpeg', 'png', 'webp']);
const ALLOWED_FORMATS = 'jpg,jpeg,png,webp';
const PRIVATE_URL_TTL_SECONDS = 300;

function mimeFromFormat(format) {
  switch (String(format || '').toLowerCase()) {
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

function formatFromMime(contentType) {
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

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function enforceRateLimit(req, res, scope, uid, maxRequests, windowMs = 60_000) {
  const rl = checkRateLimit(getClientRateKey(req, scope, uid), maxRequests, windowMs);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSeconds));
    sendJson(res, 429, { error: 'Rate limit exceeded. Please try again shortly.' });
    return false;
  }
  return true;
}

async function handleSignUpload(req, res) {
  const decoded = await verifyFirebaseAuth(req);
  const uid = decoded.uid;
  if (!enforceRateLimit(req, res, 'upload-sig', uid, 20)) return;

  const { contentType, size, visibility } = await readJsonBody(req);
  if (!ALLOWED_MIME_TYPES.has(contentType)) {
    sendJson(res, 400, {
      error: 'Unsupported file type. Only JPG, PNG, and WebP are allowed.',
    });
    return;
  }

  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0 || size > MAX_IMAGE_SIZE_BYTES) {
    sendJson(res, 400, { error: 'File size must be between 1 byte and 5 MB.' });
    return;
  }

  const normalizedVisibility = visibility === 'private' ? 'private' : 'public';
  const deliveryType = normalizedVisibility === 'private' ? 'private' : 'upload';
  const { cloudinary, cloudName, apiKey, apiSecret } = getCloudinaryConfig();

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

  sendJson(res, 200, {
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
}

async function handleConfirmUpload(req, res) {
  const decoded = await verifyFirebaseAuth(req);
  const uid = decoded.uid;
  if (!enforceRateLimit(req, res, 'finalize', uid, 20)) return;

  const { imageId, publicId, name, visibility } = await readJsonBody(req);
  if (
    typeof imageId !== 'string' ||
    !imageId.trim() ||
    imageId.includes('/') ||
    typeof publicId !== 'string' ||
    !publicId.trim()
  ) {
    sendJson(res, 400, { error: 'imageId and publicId are required.' });
    return;
  }

  const expectedPublicId = `users/${uid}/images/${imageId}`;
  if (publicId !== expectedPublicId) {
    sendJson(res, 403, { error: 'You do not have permission to finalize this upload.' });
    return;
  }

  const imageRef = adminDb.collection('images').doc(imageId);
  const existingSnap = await imageRef.get();
  if (existingSnap.exists && existingSnap.data()?.ownerId !== uid) {
    sendJson(res, 403, { error: 'You do not have permission to overwrite this image metadata.' });
    return;
  }

  const normalizedVisibility = visibility === 'private' ? 'private' : 'public';
  const deliveryType = normalizedVisibility === 'private' ? 'private' : 'upload';
  const { cloudinary } = getCloudinaryConfig();

  let resource;
  try {
    resource = await cloudinary.api.resource(publicId, {
      resource_type: 'image',
      type: deliveryType,
    });
  } catch {
    sendJson(res, 404, { error: 'Uploaded image could not be verified on Cloudinary.' });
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
    await cloudinary.uploader
      .destroy(publicId, { invalidate: true, resource_type: 'image', type: deliveryType })
      .catch((err) => console.error('[Cleanup Error]', err.message));
    sendJson(res, 400, {
      error: 'Uploaded file failed server-side format or 5 MB size verification and was removed.',
    });
    return;
  }

  const safeName =
    typeof name === 'string' && name.trim() ? name.trim().slice(0, 255) : `${imageId}.${actualFormat}`;
  const publicUrl = normalizedVisibility === 'private' ? null : resource.secure_url || '';
  const thumbnailUrl = normalizedVisibility === 'private' ? null : getThumbnailUrl(publicUrl, 480);

  const docPayload = {
    imageId,
    ownerId: uid,
    name: safeName,
    publicId,
    url: publicUrl,
    thumbnailUrl,
    format: actualFormat,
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
  sendJson(res, 201, { image: saved.exists ? saved.data() : docPayload });
}

async function handlePrivateUrl(req, res, imageIdFromPath) {
  res.setHeader('Cache-Control', 'private, no-store');
  const decoded = await verifyFirebaseAuth(req);
  const uid = decoded.uid;
  if (!enforceRateLimit(req, res, 'private-url', uid, 60)) return;

  const body = req.method === 'POST' ? await readJsonBody(req) : {};
  const imageId = imageIdFromPath || body.imageId;
  if (typeof imageId !== 'string' || !imageId.trim() || imageId.includes('/')) {
    sendJson(res, 400, { error: 'Invalid imageId.' });
    return;
  }

  const snap = await adminDb.collection('images').doc(imageId).get();
  if (!snap.exists) {
    sendJson(res, 404, { error: 'Image not found.' });
    return;
  }

  const data = snap.data();
  if (data?.ownerId !== uid) {
    sendJson(res, 403, { error: 'You do not have permission to access this private image.' });
    return;
  }

  const publicId = String(data.publicId || '');
  if (!publicId.startsWith(`users/${uid}/images/`)) {
    sendJson(res, 403, { error: 'Invalid image ownership path.' });
    return;
  }

  const deliveryType = data.deliveryType === 'private' ? 'private' : 'upload';
  if (deliveryType !== 'private') {
    sendJson(res, 200, { url: data.url || null, expiresAt: null, deliveryType: 'upload' });
    return;
  }

  const format = data.format || formatFromMime(String(data.contentType || '')) || 'png';
  const expiresAt = Math.floor(Date.now() / 1000) + PRIVATE_URL_TTL_SECONDS;
  const { cloudinary } = getCloudinaryConfig();
  const signedUrl = cloudinary.utils.private_download_url(publicId, format, {
    resource_type: 'image',
    type: 'private',
    expires_at: expiresAt,
  });

  sendJson(res, 200, { url: signedUrl, expiresAt, deliveryType: 'private' });
}

async function handleDelete(req, res, imageIdFromPath) {
  const decoded = await verifyFirebaseAuth(req);
  const uid = decoded.uid;
  if (!enforceRateLimit(req, res, 'delete', uid, 30)) return;

  const body = req.method === 'POST' ? await readJsonBody(req) : {};
  const imageId = imageIdFromPath || body.imageId;
  let publicId = body.publicId;
  let resolvedType = body.deliveryType === 'private' ? 'private' : 'upload';

  const expectedPrefix = `users/${uid}/images/`;

  if (typeof imageId === 'string' && imageId.trim()) {
    if (imageId.includes('/')) {
      sendJson(res, 400, { error: 'Invalid imageId.' });
      return;
    }
    const snap = await adminDb.collection('images').doc(imageId).get();
    if (snap.exists) {
      const data = snap.data();
      if (data?.ownerId !== uid) {
        sendJson(res, 403, { error: 'You do not have permission to delete this image.' });
        return;
      }
      publicId = data.publicId;
      resolvedType = data.deliveryType === 'private' ? 'private' : 'upload';
    } else if (publicId && publicId !== `${expectedPrefix}${imageId}`) {
      sendJson(res, 403, { error: 'Image identifier does not match asset public ID.' });
      return;
    }
  }

  if (typeof publicId !== 'string' || !publicId.trim()) {
    sendJson(res, 400, { error: 'publicId or existing imageId is required.' });
    return;
  }

  if (!publicId.startsWith(expectedPrefix)) {
    sendJson(res, 403, { error: 'You do not have permission to delete this image.' });
    return;
  }

  const { cloudinary } = getCloudinaryConfig();
  const result = await cloudinary.uploader.destroy(publicId, {
    invalidate: true,
    resource_type: 'image',
    type: resolvedType,
  });

  if (result.result !== 'ok' && result.result !== 'not found') {
    sendJson(res, 502, { error: `Cloudinary deletion failed (${result.result || 'unknown'}).` });
    return;
  }

  // Delete Firestore metadata directly when called via REST DELETE /api/images/:id
  if (req.method === 'DELETE' && imageId) {
    await adminDb.collection('images').doc(imageId).delete();
  }

  sendJson(res, 200, { deleted: true, result: result.result, deliveryType: resolvedType });
}

async function handlePing(req, res) {
  const decoded = await verifyFirebaseAuth(req);
  if (!enforceRateLimit(req, res, 'ping', decoded.uid, 10)) return;
  const { cloudinary, cloudName } = getCloudinaryConfig();
  const pingResult = await cloudinary.api.ping();
  sendJson(res, 200, {
    connected: pingResult?.status === 'ok',
    status: pingResult?.status || 'unknown',
    cloudName,
  });
}

module.exports = async function handler(req, res) {
  if (applyCors(req, res)) return;

  const urlObj = new URL(req.url || '/', 'http://localhost');
  const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, {
        status: 'ok',
        service: 'my-image-vercel-api',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/cloudinary/ping') {
      await handlePing(req, res);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/images/sign-upload') {
      await handleSignUpload(req, res);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/images/confirm-upload') {
      await handleConfirmUpload(req, res);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/images/private-url') {
      await handlePrivateUrl(req, res);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/images/delete') {
      await handleDelete(req, res);
      return;
    }

    const privateMatch = pathname.match(/^\/api\/images\/([^/]+)\/private$/);
    if (req.method === 'GET' && privateMatch) {
      await handlePrivateUrl(req, res, decodeURIComponent(privateMatch[1]));
      return;
    }

    const deleteMatch = pathname.match(/^\/api\/images\/([^/]+)$/);
    if (req.method === 'DELETE' && deleteMatch) {
      await handleDelete(req, res, decodeURIComponent(deleteMatch[1]));
      return;
    }

    sendJson(res, 404, { error: 'API route not found.' });
  } catch (error) {
    const status = error?.statusCode || 500;
    console.error('[API Error]', { pathname, method: req.method, status, message: error?.message });
    sendJson(res, status, {
      error: status === 401 ? error.message : 'Internal server error.',
    });
  }
};
