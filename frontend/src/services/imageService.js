import {
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, isConfigured } from './firebase';
import { getApiBaseUrl } from '../config/env';
import { validateImageFile } from '../utils/imageValidation';

const activeUploads = new Set();

function assertImageServicesReady() {
  if (!isConfigured || !auth || !db) {
    throw new Error('Firebase services are not configured.');
  }
  const user = auth.currentUser;
  if (!user?.uid) {
    throw new Error('You must be signed in to manage images.');
  }
  return user;
}

function mapImageError(error, fallbackMessage) {
  const code = error?.code || '';
  if (import.meta.env.DEV) {
    console.error('[ImageService Error]', {
      code,
      message: error?.message,
    });
  }

  switch (code) {
    case 'permission-denied':
      return 'You do not have permission to perform this operation.';
    default:
      return error?.message || fallbackMessage || 'An unexpected error occurred.';
  }
}

function resolveEndpointUrl(baseUrl, action) {
  const isFunctionsHost =
    baseUrl.includes('cloudfunctions.net') || baseUrl.includes(':5001/');

  if (isFunctionsHost) {
    const map = {
      signUpload: 'getCloudinaryUploadSignature',
      confirmUpload: 'verifyAndFinalizeUpload',
      privateUrl: 'getPrivateImageUrl',
      delete: 'deleteCloudinaryImage',
    };
    return `${baseUrl}/${map[action] || action}`;
  }

  const vercelMap = {
    signUpload: 'images/sign-upload',
    confirmUpload: 'images/confirm-upload',
    privateUrl: 'images/private-url',
    delete: 'images/delete',
  };
  return `${baseUrl}/${vercelMap[action] || action}`;
}

async function callBackendJson(user, action, body) {
  const idToken = await user.getIdToken();
  const url = resolveEndpointUrl(getApiBaseUrl(), action);
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || `Backend request failed (${action}).`);
    err.status = response.status;
    throw err;
  }
  return data;
}

function uploadToCloudinaryWithProgress({
  file,
  signaturePayload,
  onProgress,
  onTaskCreated,
}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', signaturePayload.apiKey);
    formData.append('timestamp', String(signaturePayload.timestamp));
    formData.append('signature', signaturePayload.signature);
    formData.append('folder', signaturePayload.folder);
    formData.append('public_id', signaturePayload.publicId);
    if (signaturePayload.allowedFormats) {
      formData.append('allowed_formats', signaturePayload.allowedFormats);
    }
    if (signaturePayload.overwrite !== undefined) {
      formData.append('overwrite', String(signaturePayload.overwrite));
    }
    if (signaturePayload.type) {
      formData.append('type', signaturePayload.type);
    }

    if (typeof onTaskCreated === 'function') {
      onTaskCreated({
        cancel: () => xhr.abort(),
      });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      let parsed = {};
      try {
        parsed = JSON.parse(xhr.responseText || '{}');
      } catch {
        parsed = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && parsed.public_id) {
        resolve(parsed);
      } else {
        reject(
          new Error(
            parsed?.error?.message ||
              `Cloudinary upload failed (HTTP ${xhr.status}).`
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error occurred while uploading to Cloudinary.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload was cancelled.'));
    };

    xhr.open(
      'POST',
      `https://api.cloudinary.com/v1_1/${signaturePayload.cloudName}/image/upload`
    );
    xhr.send(formData);
  });
}

/**
 * Queries paginated image metadata owned by the authenticated user.
 */
export async function getUserImages({ pageSize = 12, cursor = null } = {}) {
  const user = assertImageServicesReady();

  try {
    const constraints = [
      where('ownerId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(pageSize),
    ];

    if (cursor) {
      constraints.push(startAfter(cursor));
    }

    const q = query(collection(db, 'images'), ...constraints);
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((d) => d.data());
    const lastDoc =
      snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;

    return {
      items,
      lastCursor: lastDoc,
      hasMore: snapshot.docs.length === pageSize,
    };
  } catch (error) {
    const err = new Error(
      mapImageError(error, 'Failed to load your uploaded images.')
    );
    err.code = error?.code || null;
    throw err;
  }
}

export async function getImageById(imageId) {
  const user = assertImageServicesReady();
  try {
    const snap = await getDoc(doc(db, 'images', imageId));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data.ownerId !== user.uid) {
      throw new Error('You do not have permission to view this image.');
    }
    return data;
  } catch (error) {
    const err = new Error(
      mapImageError(error, 'Failed to load image details.')
    );
    err.code = error?.code || null;
    throw err;
  }
}

/**
 * Updates permitted client-side metadata fields (name only).
 * Visibility and deliveryType are immutable from the client.
 */
export async function updateImageMetadata(imageId, updates) {
  const user = assertImageServicesReady();
  const imageRef = doc(db, 'images', imageId);

  try {
    const existingSnap = await getDoc(imageRef);
    if (!existingSnap.exists()) {
      throw new Error('Image metadata not found.');
    }
    const existing = existingSnap.data();
    if (existing.ownerId !== user.uid) {
      throw new Error('You do not have permission to update this image.');
    }

    if (typeof updates.name !== 'string' || !updates.name.trim()) {
      throw new Error('A valid image name is required.');
    }

    await updateDoc(imageRef, {
      name: updates.name.trim().slice(0, 255),
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(imageRef);
    return updatedSnap.exists() ? updatedSnap.data() : null;
  } catch (error) {
    const err = new Error(
      mapImageError(error, 'Failed to update image metadata.')
    );
    err.code = error?.code || null;
    throw err;
  }
}

export async function deleteImageMetadata(imageId) {
  assertImageServicesReady();
  try {
    await deleteDoc(doc(db, 'images', imageId));
  } catch (error) {
    const err = new Error(
      mapImageError(error, 'Failed to delete image metadata.')
    );
    err.code = error?.code || null;
    throw err;
  }
}

/**
 * Fetches a short-lived (5-minute) signed delivery URL for a private image owned by the current user.
 */
export async function getPrivateImageSignedUrl(imageId) {
  const user = assertImageServicesReady();
  const data = await callBackendJson(user, 'privateUrl', { imageId });
  if (!data?.url) {
    throw new Error('Signed URL was not returned by backend.');
  }
  return data;
}

/**
 * Uploads a single validated image using:
 *   1) backend signature (with delivery type 'private' or 'upload')
 *   2) direct Cloudinary XHR upload (with progress/cancellation)
 *   3) server-side verification & metadata persistence (/verifyAndFinalizeUpload)
 */
export async function uploadImage({
  file,
  visibility = 'public',
  onProgress,
  onTaskCreated,
}) {
  const user = assertImageServicesReady();
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const normalizedVisibility =
    visibility === 'private' ? 'private' : 'public';
  const dedupeKey = `${user.uid}:${file.name}:${file.size}:${file.lastModified}`;
  if (activeUploads.has(dedupeKey)) {
    throw new Error(`"${file.name}" is already being uploaded.`);
  }

  activeUploads.add(dedupeKey);

  try {
    const signaturePayload = await callBackendJson(user, 'signUpload', {
      contentType: file.type,
      size: file.size,
      visibility: normalizedVisibility,
    });

    const cloudinaryResult = await uploadToCloudinaryWithProgress({
      file,
      signaturePayload,
      onProgress,
      onTaskCreated,
    });

    try {
      const finalized = await callBackendJson(user, 'confirmUpload', {
        imageId: signaturePayload.imageId,
        publicId: cloudinaryResult.public_id,
        name: file.name,
        visibility: normalizedVisibility,
      });
      return finalized.image;
    } catch (finalizeError) {
      // Attempt cleanup of uploaded Cloudinary asset if server finalization fails
      try {
        await callBackendJson(user, 'delete', {
          publicId: cloudinaryResult.public_id,
          imageId: signaturePayload.imageId,
          deliveryType: signaturePayload.type,
        });
      } catch (cleanupError) {
        if (import.meta.env.DEV) {
          console.error('[Cloudinary Rollback Cleanup Failed]', {
            publicId: cloudinaryResult.public_id,
            cleanupError,
          });
        }
        throw new Error(
          `${finalizeError.message} Additionally, Cloudinary cleanup failed for ${cloudinaryResult.public_id}.`
        );
      }
      throw finalizeError;
    }
  } finally {
    activeUploads.delete(dedupeKey);
  }
}

/**
 * Deletes both the Cloudinary asset (via backend signed endpoint) and Firestore metadata.
 */
export async function deleteImage(imageRecord) {
  const user = assertImageServicesReady();
  if (!imageRecord?.imageId || !imageRecord?.publicId) {
    throw new Error('Invalid image record.');
  }
  if (imageRecord.ownerId !== user.uid) {
    throw new Error('You do not have permission to delete this image.');
  }

  const deliveryType =
    imageRecord.deliveryType ||
    (imageRecord.visibility === 'private' ? 'private' : 'upload');

  await callBackendJson(user, 'delete', {
    publicId: imageRecord.publicId,
    imageId: imageRecord.imageId,
    deliveryType,
  });

  try {
    await deleteImageMetadata(imageRecord.imageId);
  } catch (error) {
    throw new Error(
      `Image was removed from Cloudinary, but deleting Firestore metadata failed (${error.message}). Retry deletion for image ID ${imageRecord.imageId}.`
    );
  }
}
