import { useEffect, useState } from 'react';
import {
  formatFileSize,
  formatImageFormat,
  formatTimestamp,
  getThumbnailUrl,
} from '../../utils/imageValidation';
import { getPrivateImageSignedUrl } from '../../services/imageService';

export default function ImageCard({ image, onView, onDelete }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [imgError, setImgError] = useState(false);
  const [signedSrc, setSignedSrc] = useState('');
  const [loadingPrivate, setLoadingPrivate] = useState(
    image.visibility === 'private'
  );

  const isPrivate = image.visibility === 'private';
  const publicUrl = !isPrivate ? image.url || '' : '';
  const thumbUrl = isPrivate
    ? signedSrc
    : image.thumbnailUrl || getThumbnailUrl(publicUrl, 480);

  useEffect(() => {
    setImgError(false);
    if (!isPrivate) {
      setSignedSrc('');
      setLoadingPrivate(false);
      return undefined;
    }

    let active = true;
    setLoadingPrivate(true);
    getPrivateImageSignedUrl(image.imageId)
      .then((res) => {
        if (active) setSignedSrc(res.url);
      })
      .catch(() => {
        if (active) setImgError(true);
      })
      .finally(() => {
        if (active) setLoadingPrivate(false);
      });

    return () => {
      active = false;
    };
  }, [image.imageId, isPrivate, image.url]);

  async function handleCopyUrl() {
    setCopyError('');
    if (isPrivate || !publicUrl) {
      setCopyError('Private images do not have a permanent public URL.');
      return;
    }

    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError('Clipboard permission denied.');
    }
  }

  return (
    <article className="image-card">
      <button
        type="button"
        className="image-thumb-wrap"
        onClick={() => onView(image)}
        aria-label={`Preview ${image.name}`}
      >
        {loadingPrivate ? (
          <div className="image-thumb-fallback">Loading private image...</div>
        ) : imgError || !thumbUrl ? (
          <div className="image-thumb-fallback">Preview unavailable</div>
        ) : (
          <img
            src={thumbUrl}
            alt={image.name}
            loading="lazy"
            className="image-thumb"
            onError={() => setImgError(true)}
          />
        )}
        <span className={`vis-badge vis-${image.visibility}`}>
          {image.visibility}
        </span>
      </button>

      <div className="image-card-body">
        <h3 className="image-title" title={image.name}>
          {image.name}
        </h3>
        <p className="image-meta-line">
          {formatImageFormat(image.contentType)} · {formatFileSize(image.size)}
        </p>
        <p className="image-meta-line">{formatTimestamp(image.createdAt)}</p>

        {copyError && <p className="upload-error">{copyError}</p>}

        <div className="image-card-actions">
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => onView(image)}
          >
            View
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={handleCopyUrl}
            disabled={isPrivate}
            title={
              isPrivate
                ? 'Private images use expiring signed URLs only'
                : 'Copy direct image URL'
            }
          >
            {copied ? 'Copied!' : 'Copy URL'}
          </button>
          <button
            type="button"
            className="btn btn-danger btn-xs"
            onClick={() => onDelete(image)}
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
