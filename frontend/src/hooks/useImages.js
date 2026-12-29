import { useCallback, useEffect, useState } from 'react';
import { getUserImages } from '../services/imageService';

export function useImages(uid, pageSize = 12) {
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(Boolean(uid));
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);

  const loadInitial = useCallback(async () => {
    if (!uid) {
      setImages([]);
      setLoading(false);
      setHasMore(false);
      setCursor(null);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await getUserImages({ pageSize });
      setImages(result.items);
      setCursor(result.lastCursor);
      setHasMore(result.hasMore);
    } catch (err) {
      setError(err.message || 'Failed to load images.');
    } finally {
      setLoading(false);
    }
  }, [uid, pageSize]);

  const loadMore = useCallback(async () => {
    if (!uid || !hasMore || loadingMore || !cursor) return;
    setLoadingMore(true);
    setError('');
    try {
      const result = await getUserImages({ pageSize, cursor });
      setImages((prev) => {
        const existingIds = new Set(prev.map((item) => item.imageId));
        const nextItems = result.items.filter(
          (item) => !existingIds.has(item.imageId)
        );
        return [...prev, ...nextItems];
      });
      setCursor(result.lastCursor);
      setHasMore(result.hasMore);
    } catch (err) {
      setError(err.message || 'Failed to load more images.');
    } finally {
      setLoadingMore(false);
    }
  }, [uid, pageSize, cursor, hasMore, loadingMore]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const prependImage = useCallback((newImage) => {
    if (!newImage?.imageId) return;
    setImages((prev) => {
      if (prev.some((item) => item.imageId === newImage.imageId)) {
        return prev;
      }
      return [newImage, ...prev];
    });
  }, []);

  const replaceImage = useCallback((updatedImage) => {
    if (!updatedImage?.imageId) return;
    setImages((prev) =>
      prev.map((item) =>
        item.imageId === updatedImage.imageId ? updatedImage : item
      )
    );
  }, []);

  const removeImage = useCallback((imageId) => {
    setImages((prev) => prev.filter((item) => item.imageId !== imageId));
  }, []);

  return {
    images,
    loading,
    loadingMore,
    hasMore,
    error,
    refresh: loadInitial,
    loadMore,
    prependImage,
    replaceImage,
    removeImage,
  };
}
