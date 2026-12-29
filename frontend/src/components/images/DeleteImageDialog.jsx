import { useEffect } from 'react';

export default function DeleteImageDialog({
  image,
  deleting,
  error,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!image) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !deleting) {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [image, deleting, onCancel]);

  if (!image) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      onClick={() => !deleting && onCancel()}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2 id="delete-dialog-title">Delete Image</h2>
        <p>
          Are you sure you want to permanently delete{' '}
          <strong>{image.name}</strong>? This removes both the asset from
          Cloudinary and its metadata record from Firestore.
        </p>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="modal-footer-actions">
          <button
            type="button"
            className="btn btn-secondary btn-inline"
            onClick={onCancel}
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger btn-inline"
            onClick={() => onConfirm(image)}
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Delete Permanently'}
          </button>
        </div>
      </div>
    </div>
  );
}
