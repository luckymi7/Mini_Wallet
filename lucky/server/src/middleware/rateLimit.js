import { config } from '../config.js';

// In-memory sliding-window rate limiter keyed by user id (or IP for anon routes).
const buckets = new Map();

export function rateLimiter(req, res, next) {
  const key = req.user ? `user:${req.user.id}` : `ip:${req.ip}`;
  const now = Date.now();
  const windowStart = now - config.rateLimitWindowMs;

  const hits = (buckets.get(key) || []).filter((t) => t > windowStart);
  hits.push(now);
  buckets.set(key, hits);

  const remaining = Math.max(0, config.rateLimitMax - hits.length);
  res.set('X-RateLimit-Limit', String(config.rateLimitMax));
  res.set('X-RateLimit-Remaining', String(remaining));

  if (hits.length > config.rateLimitMax) {
    const retryAfter = Math.ceil((hits[0] + config.rateLimitWindowMs - now) / 1000);
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({
      error: 'Too many requests. Please slow down.',
      retryAfterSeconds: retryAfter,
    });
  }
  next();
}

// Periodically clean up empty buckets to avoid unbounded memory growth.
setInterval(() => {
  const windowStart = Date.now() - config.rateLimitWindowMs;
  for (const [key, hits] of buckets) {
    const fresh = hits.filter((t) => t > windowStart);
    if (fresh.length === 0) buckets.delete(key);
    else buckets.set(key, fresh);
  }
}, config.rateLimitWindowMs).unref?.();
