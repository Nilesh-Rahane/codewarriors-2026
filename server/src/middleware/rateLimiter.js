import { AppError } from "../utils/AppError.js";

const DEFAULT_MAX_BUCKETS = 10000;

/**
 * Process-local, in-memory fixed-window rate limiter for AI endpoints.
 *
 * Limitations:
 * - State is stored in this Node.js process only (not shared across multiple
 *   instances/workers and cleared on server restart).
 * - Suitable for single-instance MVP/hackathon deployments (e.g., single Render instance).
 * - For multi-instance horizontal scaling, replace with a shared store such as Redis.
 */
export function createRateLimiter({
  windowMs = 60000,
  maxRequests = 15,
  maxBuckets = DEFAULT_MAX_BUCKETS,
  keyGenerator = (req) => req.ip || req.socket?.remoteAddress || "unknown",
  skip = () => false,
  message = "Too many AI requests. Please wait a moment and try again.",
} = {}) {
  const buckets = new Map();

  function pruneExpired(now) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }

  const cleanupInterval = setInterval(() => {
    pruneExpired(Date.now());
  }, Math.max(windowMs, 10000));
  if (typeof cleanupInterval.unref === "function") {
    cleanupInterval.unref();
  }

  function middleware(req, res, next) {
    if (skip(req)) {
      return next();
    }

    const now = Date.now();
    const key = keyGenerator(req);
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      if (!bucket && buckets.size >= maxBuckets) {
        pruneExpired(now);
        // If still full, evict oldest inserted entry to keep memory bounded
        if (buckets.size >= maxBuckets) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey !== undefined) buckets.delete(oldestKey);
        }
      }
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(maxRequests - bucket.count, 0);
    const resetSeconds = Math.max(Math.ceil((bucket.resetAt - now) / 1000), 1);

    res.setHeader("RateLimit-Limit", String(maxRequests));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(resetSeconds));

    if (bucket.count > maxRequests) {
      res.setHeader("Retry-After", String(resetSeconds));
      return next(new AppError(429, "RATE_LIMIT_EXCEEDED", message));
    }

    return next();
  }

  middleware.reset = () => {
    buckets.clear();
  };

  middleware.stop = () => {
    clearInterval(cleanupInterval);
  };

  return middleware;
}
