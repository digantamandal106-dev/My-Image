import { useEffect, useRef, useState } from 'react';
import {
  ALLOWED_IMAGE_EXTENSIONS,
  validateImageFile,
} from '../../utils/imageValidation';
import { uploadImage } from '../../services/imageService';
import UploadProgress from './UploadProgress';

export default function ImageUpload({ onUploadSuccess }) {
  const fileInputRef = useRef(null);
  const itemsRef = useRef([]);
  const [items, setItems] = useState([]);
  const [visibility, setVisibility] = useState('public');
  const [isDragging, setIsDragging] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  itemsRef.current = items;

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, []);

  function updateItem(id, patch) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }

  function enqueueFiles(fileList) {
    setBannerError('');
    setBannerSuccess('');
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const validationErrors = [];
    const newItems = [];

    files.forEach((file) => {
      const err = validateImageFile(file);
      if (err) {
        validationErrors.push(`${file.name}: ${err}`);
        return;
      }

      const duplicate = itemsRef.current.some(
        (existing) =>
          existing.file.name === file.name &&
          existing.file.size === file.size &&
          existing.file.lastModified === file.lastModified &&
          (existing.status === 'queued' || existing.status === 'uploading')
      );
      if (duplicate) {
        validationErrors.push(`${file.name}: Already queued or uploading.`);
        return;
      }

      newItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        visibility,
        previewUrl: URL.createObjectURL(file),
        progress: 0,
        status: 'queued',
        error: '',
        task: null,
      });
    });

    if (validationErrors.length > 0) {
      setBannerError(validationErrors.join(' '));
    }

    if (newItems.length > 0) {
      setItems((prev) => [...newItems, ...prev]);
    }
  }

  async function startUpload(item) {
    updateItem(item.id, { status: 'uploading', progress: 0, error: '' });
    try {
      const metadata = await uploadImage({
        file: item.file,
        visibility: item.visibility,
        onProgress: (percent) => {
          updateItem(item.id, { progress: percent });
        },
        onTaskCreated: (task) => {
          updateItem(item.id, { task });
        },
      });

      updateItem(item.id, {
        status: 'completed',
        progress: 100,
        task: null,
      });
      setBannerSuccess(`Uploaded "${item.file.name}" successfully.`);
      if (typeof onUploadSuccess === 'function') {
        onUploadSuccess(metadata);
      }
    } catch (err) {
      const wasCancelled = err.message === 'Upload was cancelled.';
      updateItem(item.id, {
        status: wasCancelled ? 'cancelled' : 'error',
        error: wasCancelled ? 'Cancelled by user.' : err.message,
        task: null,
      });
    }
  }

  function handleUploadAll() {
    setBannerError('');
    setBannerSuccess('');
    const queued = items.filter((item) => item.status === 'queued');
    queued.forEach((item) => {
      startUpload(item);
    });
  }

  function handleCancel(id) {
    const target = items.find((item) => item.id === id);
    if (target?.task) {
      target.task.cancel();
    }
  }

  function handleRetry(id) {
    const target = items.find((item) => item.id === id);
    if (target && target.status !== 'uploading') {
      startUpload(target);
    }
  }

  function handleRemove(id) {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    enqueueFiles(e.dataTransfer.files);
  }

  const queuedCount = items.filter((item) => item.status === 'queued').length;

  return (
    <section className="foundation-card upload-card" aria-labelledby="upload-heading">
      <div className="upload-header">
        <div>
          <h2 id="upload-heading">Upload Images</h2>
          <p className="muted-text">
            Supports JPG, PNG, and WebP up to 5 MB per image.
          </p>
        </div>

        <div className="visibility-picker">
          <label htmlFor="upload-visibility">Visibility</label>
          <select
            id="upload-visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value)}
          >
            <option value="public">Public (Direct URL)</option>
            <option value="private">Private (Signed owner-only)</option>
          </select>
        </div>
      </div>

      {visibility === 'private' && (
        <div className="alert alert-warning" role="status">
          Private uploads use Cloudinary delivery type <code>private</code>; no
          permanent public URL is stored in Firestore, and previews require an
          expiring owner-authenticated signed URL.
        </div>
      )}

      {bannerError && (
        <div className="alert alert-error" role="alert">
          {bannerError}
        </div>
      )}
      {bannerSuccess && (
        <div className="alert alert-success" role="status">
          {bannerSuccess}
        </div>
      )}

      <div
        className={`dropzone ${isDragging ? 'dropzone-active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={ALLOWED_IMAGE_EXTENSIONS}
          multiple
          hidden
          onChange={(e) => {
            enqueueFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <p className="dropzone-title">
          Drag and drop images here, or click to select files
        </p>
        <p className="dropzone-sub">JPG, PNG, WebP · Max 5 MB each</p>
      </div>

      {queuedCount > 0 && (
        <div className="upload-actions-bar">
          <button
            type="button"
            className="btn btn-primary btn-inline"
            onClick={handleUploadAll}
          >
            Upload {queuedCount} {queuedCount === 1 ? 'image' : 'images'}
          </button>
        </div>
      )}

      <UploadProgress
        items={items}
        onCancel={handleCancel}
        onRetry={handleRetry}
        onRemove={handleRemove}
      />
    </section>
  );
}
