import { AppError } from "./errors";

interface RateLimitBucket {
  timestamps: number[];
  expiresAt: number;
}

const MAX_BUCKETS = 10_000;

const globalRateStore = globalThis as unknown as {
  rateLimitBuckets?: Map<string, RateLimitBucket>;
};

const buckets = globalRateStore.rateLimitBuckets ?? new Map<string, RateLimitBucket>();
if (process.env.NODE_ENV !== "production") {
  globalRateStore.rateLimitBuckets = buckets;
}

function pruneExpiredBuckets(now: number) {
  for (const [k, v] of buckets.entries()) {
    if (v.expiresAt <= now) {
      buckets.delete(k);
    }
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

export function enforceRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): void {
  const now = Date.now();
  const cutoff = now - windowMs;

  if (buckets.size >= MAX_BUCKETS) {
    pruneExpiredBuckets(now);
  }

  const bucket = buckets.get(key) ?? { timestamps: [], expiresAt: now + windowMs };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    throw new AppError(
      "RATE_LIMITED",
      "Too many requests. Please wait a moment and try again."
    );
  }

  bucket.timestamps.push(now);
  bucket.expiresAt = now + windowMs;
  buckets.set(key, bucket);
}

export function clearRateLimitBuckets() {
  buckets.clear();
}
