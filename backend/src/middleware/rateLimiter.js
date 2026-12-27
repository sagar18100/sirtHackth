/**
 * Lightweight in-memory fixed-window per-IP rate limiter (zero external dependencies).
 * Protects Gemini-backed and live-fetch endpoints from accidental flooding on public deployments.
 */
export function createRateLimiter(options = {}) {
  const windowMs = Number(options.windowMs) || 60_000;
  const max = Number(options.max) || 20;
  const message =
    options.message || 'Too many requests. Please wait a moment and try again.';
  const nowFn = options.now || (() => Date.now());
  const hits = new Map();
  let lastPruneAt = nowFn();

  function pruneExpired(now) {
    if (now - lastPruneAt < windowMs && hits.size < 500) return;
    lastPruneAt = now;
    for (const [key, entry] of hits.entries()) {
      if (now >= entry.resetAt) hits.delete(key);
    }
  }

  return function rateLimitMiddleware(req, res, next) {
    const now = nowFn();
    pruneExpired(now);

    const key =
      options.keyGenerator?.(req) ||
      req.ip ||
      req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'unknown';

    let entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: message,
        retryAfterSeconds: retryAfterSec,
      });
    }

    return next();
  };
}
