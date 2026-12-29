export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

export const ALLOWED_IMAGE_EXTENSIONS = '.jpg,.jpeg,.png,.webp';

export function validateImageFile(file) {
  if (!file) {
    return 'No file selected.';
  }

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return `Unsupported file type (${file.type || 'unknown'}). Only JPG, PNG, and WebP images are allowed.`;
  }

  if (file.size <= 0) {
    return 'Selected file is empty.';
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return `File exceeds the 5 MB limit (${formatFileSize(file.size)}).`;
  }

  return '';
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatImageFormat(contentType) {
  switch (contentType) {
    case 'image/jpeg':
      return 'JPEG';
    case 'image/png':
      return 'PNG';
    case 'image/webp':
      return 'WebP';
    default:
      return contentType || 'Unknown';
  }
}

export function formatTimestamp(ts) {
  if (!ts) return 'Just now';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Generates an optimized Cloudinary thumbnail URL without mutating non-Cloudinary URLs.
 */
export function getThumbnailUrl(url, width = 480) {
  if (!url || typeof url !== 'string') return '';
  if (!url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
    return url;
  }
  return url.replace(
    '/image/upload/',
    `/image/upload/f_auto,q_auto,w_${width},c_fill/`
  );
}
