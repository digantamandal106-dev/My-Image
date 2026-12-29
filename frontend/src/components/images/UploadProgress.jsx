import { formatFileSize } from '../../utils/imageValidation';

export default function UploadProgress({ items, onCancel, onRetry, onRemove }) {
  if (!items || items.length === 0) return null;

  return (
    <div className="upload-queue" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className={`upload-item upload-status-${item.status}`}>
          <div className="upload-item-info">
            {item.previewUrl && (
              <img
                src={item.previewUrl}
                alt={item.file.name}
                className="upload-thumb"
              />
            )}
            <div className="upload-meta">
              <div className="upload-name">{item.file.name}</div>
              <div className="upload-sub">
                {formatFileSize(item.file.size)} · {item.visibility} ·{' '}
                <span className="upload-state-label">{item.status}</span>
                {item.status === 'uploading' ? ` (${item.progress}%)` : ''}
              </div>
              {item.error && <div className="upload-error">{item.error}</div>}
            </div>
          </div>

          <div className="upload-progress-track">
            <div
              className="upload-progress-bar"
              style={{ width: `${item.progress}%` }}
            />
          </div>

          <div className="upload-item-actions">
            {item.status === 'uploading' && (
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => onCancel(item.id)}
              >
                Cancel
              </button>
            )}
            {(item.status === 'error' || item.status === 'cancelled') && (
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={() => onRetry(item.id)}
              >
                Retry
              </button>
            )}
            {item.status !== 'uploading' && (
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => onRemove(item.id)}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
