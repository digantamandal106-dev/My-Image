import { useEffect, useState } from 'react';
import {
  formatFileSize,
  formatImageFormat,
  formatTimestamp,
} from '../../utils/imageValidation';
import { getPrivateImageSignedUrl } from '../../services/imageService';

export default function ImagePreviewModal({ image, onClose, onRename }) {
  const [loadError, setLoadError] = useState('');
  const [copied, setCopied] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [displayUrl, setDisplayUrl] = useState('');
  const [loadingSigned, setLoadingSigned] = useState(false);

  const isPrivate = image?.visibility === 'private';

  useEffect(() => {
    setLoadError('');
    setCopied(false);
    setDraftName(image?.name || '');

    if (!image) {
      setDisplayUrl('');
      setLoadingSigned(false);
      return undefined;
    }

    if (!isPrivate) {
      setDisplayUrl(image.url || '');
      setLoadingSigned(false);
      return undefined;
    }

    let active = true;
    setDisplayUrl('');
    setLoadingSigned(true);
    getPrivateImageSignedUrl(image.imageId)
      .then((res) => {
        if (active) setDisplayUrl(res.url);
      })
      .catch((err) => {
        if (active) setLoadError(err.message || 'Unable to load private image.');
      })
      .finally(() => {
        if (active) setLoadingSigned(false);
      });

    return () => {
      active = false;
    };
  }, [image, isPrivate]);

  useEffect(() => {
    if (!image) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [image, onClose]);

  if (!image) return null;

  async function handleCopy() {
    if (isPrivate || !displayUrl) return;
    try {
      await navigator.clipboard.writeText(displayUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setLoadError('Clipboard permission denied.');
    }
  }

  async function handleRenameSubmit(e) {
    e.preventDefault();
    if (!onRename) return;
    const trimmed = draftName.trim();
    if (!trimmed || trimmed === image.name) return;
    setLoadError('');
    setSavingName(true);
    try {
      await onRename(image, trimmed);
    } catch (err) {
      setLoadError(err.message || 'Failed to rename image.');
    } finally {
      setSavingName(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      onClick={onClose}
    >
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="preview-modal-title">{image.name}</h2>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <div className="modal-preview-area">
          {loadingSigned ? (
            <p className="muted-text">Requesting signed private URL...</p>
          ) : loadError ? (
            <div className="alert alert-error">{loadError}</div>
          ) : displayUrl ? (
            <img
              src={displayUrl}
              alt={image.name}
              className="modal-full-image"
              onError={() =>
                setLoadError('Image file is missing or cannot be loaded.')
              }
            />
          ) : (
            <p className="muted-text">No image URL available.</p>
          )}
        </div>

        {onRename && (
          <form onSubmit={handleRenameSubmit} className="rename-form">
            <label htmlFor="rename-image-input" className="sr-only">
              Rename image
            </label>
            <input
              id="rename-image-input"
              type="text"
              maxLength={255}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              disabled={savingName}
              placeholder="Image name"
            />
            <button
              type="submit"
              className="btn btn-secondary btn-xs"
              disabled={
                savingName ||
                !draftName.trim() ||
                draftName.trim() === image.name
              }
            >
              {savingName ? 'Saving...' : 'Rename'}
            </button>
          </form>
        )}

        <dl className="profile-list">
          <div>
            <dt>Image ID</dt>
            <dd className="mono">{image.imageId}</dd>
          </div>
          <div>
            <dt>Public ID</dt>
            <dd className="mono">{image.publicId || '—'}</dd>
          </div>
          <div>
            <dt>Format</dt>
            <dd>{formatImageFormat(image.contentType)}</dd>
          </div>
          <div>
            <dt>Size</dt>
            <dd>{formatFileSize(image.size)}</dd>
          </div>
          <div>
            <dt>Uploaded</dt>
            <dd>{formatTimestamp(image.createdAt)}</dd>
          </div>
          <div>
            <dt>Delivery</dt>
            <dd>
              {isPrivate ? 'Private (5-min signed URL)' : 'Public (Direct URL)'}
            </dd>
          </div>
        </dl>

        {!isPrivate && displayUrl ? (
          <div className="modal-footer-actions">
            <button
              type="button"
              className="btn btn-primary btn-inline"
              onClick={handleCopy}
            >
              {copied ? 'URL Copied!' : 'Copy Direct URL'}
            </button>
          </div>
        ) : (
          <div className="alert alert-warning modal-private-note">
            Private images are stored with Cloudinary delivery type{' '}
            <code>private</code> and accessed only via short-lived (5-minute)
            owner-authenticated signed URLs. Permanent public URLs are not
            stored in Firestore.
          </div>
        )}
      </div>
    </div>
  );
}
