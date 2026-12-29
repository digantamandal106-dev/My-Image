import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useImages } from '../hooks/useImages';
import { logoutUser } from '../services/authService';
import { deleteImage, updateImageMetadata } from '../services/imageService';
import ImageUpload from '../components/images/ImageUpload';
import ImageGallery from '../components/images/ImageGallery';
import ImagePreviewModal from '../components/images/ImagePreviewModal';
import DeleteImageDialog from '../components/images/DeleteImageDialog';

export default function Dashboard() {
  const {
    currentUser,
    userProfile,
    profileLoading,
    profileError,
    refreshProfile,
  } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const {
    images,
    loading: imagesLoading,
    loadingMore,
    hasMore,
    error: imagesError,
    refresh: refreshImages,
    loadMore,
    prependImage,
    replaceImage,
    removeImage,
  } = useImages(currentUser?.uid);

  const [previewImage, setPreviewImage] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const publicCount = images.filter((img) => img.visibility === 'public').length;
  const privateCount = images.filter((img) => img.visibility === 'private').length;
  const userLabel =
    userProfile?.displayName || currentUser?.displayName || currentUser?.email || 'Account';

  async function handleLogout() {
    setError('');
    setLoggingOut(true);
    try {
      await logoutUser();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message);
      setLoggingOut(false);
    }
  }

  async function handleRenameImage(image, nextName) {
    setError('');
    const updated = await updateImageMetadata(image.imageId, {
      name: nextName,
    });
    if (updated) {
      replaceImage(updated);
      if (previewImage?.imageId === updated.imageId) {
        setPreviewImage(updated);
      }
      setToast('Image renamed successfully.');
    }
  }

  async function handleConfirmDelete(image) {
    setDeleteError('');
    setDeleting(true);
    try {
      await deleteImage(image);
      removeImage(image.imageId);
      if (previewImage?.imageId === image.imageId) {
        setPreviewImage(null);
      }
      setDeleteTarget(null);
      setToast(`Deleted "${image.name}".`);
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="app-page">
      <header className="top-nav">
        <div className="top-nav-inner">
          <Link to="/" className="nav-brand">
            <span className="nav-brand-mark" aria-hidden="true">M</span>
            <span>My_Image</span>
          </Link>

          <div className="nav-actions">
            <span className="nav-user-pill" title={currentUser?.email || ''}>
              {userLabel}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
        </div>
      </header>

      <main className="dashboard-shell">
        <div className="dashboard-heading-row">
          <div>
            <h1>Dashboard</h1>
            <p className="muted-text">
              Manage your account profile, upload new images, and organize your gallery.
            </p>
          </div>
        </div>

        {toast && (
          <div className="toast-banner" role="status" aria-live="polite">
            {toast}
          </div>
        )}

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {profileError && (
          <div className="alert alert-error" role="alert">
            <strong>Firestore Profile Error:</strong> {profileError}{' '}
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={refreshProfile}
              disabled={profileLoading}
            >
              {profileLoading ? 'Retrying...' : 'Retry'}
            </button>
          </div>
        )}

        <section className="stats-strip" aria-label="Workspace summary">
          <div className="stat-card">
            <span className="stat-label">Loaded Images</span>
            <strong className="stat-value">{images.length}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Public</span>
            <strong className="stat-value">{publicCount}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Private</span>
            <strong className="stat-value">{privateCount}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Plan</span>
            <strong className="stat-value stat-cap">
              {userProfile?.plan || '—'}
            </strong>
          </div>
        </section>

        <section className="dashboard-grid">
          <article className="foundation-card">
            <h2>Account Profile</h2>
            {profileLoading ? (
              <div className="auth-loading" role="status" aria-live="polite">
                <div className="spinner" aria-hidden="true" />
                <p>Loading Firestore profile...</p>
              </div>
            ) : userProfile ? (
              <dl className="profile-list">
                <div>
                  <dt>Display Name</dt>
                  <dd>{userProfile.displayName ?? '—'}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{userProfile.email || '—'}</dd>
                </div>
                <div>
                  <dt>Firebase UID</dt>
                  <dd className="mono">{userProfile.uid}</dd>
                </div>
                <div>
                  <dt>Plan</dt>
                  <dd>{userProfile.plan}</dd>
                </div>
                <div>
                  <dt>Role</dt>
                  <dd>{userProfile.role}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>{userProfile.status}</dd>
                </div>
              </dl>
            ) : (
              <div className="alert alert-error" role="alert">
                No Firestore profile document found for UID{' '}
                <span className="mono">{currentUser?.uid || 'unknown'}</span>.
              </div>
            )}
          </article>

          <ImageUpload
            onUploadSuccess={(metadata) => {
              prependImage(metadata);
              setToast(`Uploaded "${metadata.name}".`);
            }}
          />
        </section>

        <div className="dashboard-gallery-wrap">
          <ImageGallery
            images={images}
            loading={imagesLoading}
            loadingMore={loadingMore}
            hasMore={hasMore}
            error={imagesError}
            onRetry={refreshImages}
            onLoadMore={loadMore}
            onView={setPreviewImage}
            onDelete={(img) => {
              setDeleteError('');
              setDeleteTarget(img);
            }}
          />
        </div>

        <ImagePreviewModal
          image={previewImage}
          onClose={() => setPreviewImage(null)}
          onRename={handleRenameImage}
        />

        <DeleteImageDialog
          image={deleteTarget}
          deleting={deleting}
          error={deleteError}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </main>
    </div>
  );
}
