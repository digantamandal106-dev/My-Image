const buckets = new Map();

/**
 * Best-effort per-instance sliding window rate limiter.
 * Resets on serverless cold starts and is not shared across instances.
 */
function checkRateLimit(key, maxRequests, windowMs) {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function getClientRateKey(req, scope, uid) {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = Array.isArray(forwarded)
    ? forwarded[0]
    : String(forwarded || req.socket?.remoteAddress || 'unknown')
        .split(',')[0]
        .trim();
  return `${scope}:${uid || ip}`;
}

module.exports = { checkRateLimit, getClientRateKey };
