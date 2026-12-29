import { useMemo, useState } from 'react';
import ImageCard from './ImageCard';

export default function ImageGallery({
  images,
  loading,
  loadingMore,
  hasMore,
  error,
  onRetry,
  onLoadMore,
  onView,
  onDelete,
}) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredImages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return images;
    return images.filter(
      (img) =>
        (img.name || '').toLowerCase().includes(q) ||
        (img.publicId || '').toLowerCase().includes(q)
    );
  }, [images, searchQuery]);

  const isSearching = Boolean(searchQuery.trim());

  return (
    <section className="foundation-card gallery-card" aria-labelledby="gallery-heading">
      <div className="gallery-header">
        <div>
          <h2 id="gallery-heading">Your Images</h2>
          <p className="muted-text">
            {isSearching
              ? `${filteredImages.length} match${filteredImages.length === 1 ? '' : 'es'} in ${images.length} loaded image${images.length === 1 ? '' : 's'}`
              : `${images.length} ${images.length === 1 ? 'image' : 'images'} loaded`}
          </p>
        </div>

        <div className="gallery-controls">
          <div className="gallery-search-wrap">
            <label htmlFor="gallery-search" className="sr-only">
              Search loaded images by name
            </label>
            <input
              id="gallery-search"
              type="search"
              className="gallery-search-input"
              placeholder="Search loaded images..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {isSearching && (
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => setSearchQuery('')}
              >
                Clear
              </button>
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={onRetry}
            disabled={loading}
          >
            Refresh
          </button>
        </div>
      </div>

      {isSearching && hasMore && (
        <p className="muted-text gallery-search-hint">
          Showing client-side matches from currently loaded pages only. Load
          more images to search older uploads.
        </p>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          {error}{' '}
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={onRetry}
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="gallery-grid" aria-label="Loading images">
          {[1, 2, 3].map((n) => (
            <div key={n} className="skeleton-card" />
          ))}
        </div>
      ) : images.length === 0 ? (
        <div className="empty-state">
          <p>No images uploaded yet.</p>
          <p className="muted-text">
            Use the uploader above to add your first JPG, PNG, or WebP image.
          </p>
        </div>
      ) : filteredImages.length === 0 ? (
        <div className="empty-state">
          <p>No images match &ldquo;{searchQuery.trim()}&rdquo;.</p>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => setSearchQuery('')}
          >
            Clear search
          </button>
        </div>
      ) : (
        <>
          <div className="gallery-grid">
            {filteredImages.map((image) => (
              <ImageCard
                key={image.imageId}
                image={image}
                onView={onView}
                onDelete={onDelete}
              />
            ))}
          </div>

          {hasMore && (
            <div className="gallery-load-more">
              <button
                type="button"
                className="btn btn-secondary btn-inline"
                onClick={onLoadMore}
                disabled={loadingMore}
              >
                {loadingMore ? 'Loading...' : 'Load more images'}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
