interface BucketEntry {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  cleanlyRateLimitBuckets?: Map<string, BucketEntry>;
};

const buckets =
  globalForRateLimit.cleanlyRateLimitBuckets ?? new Map<string, BucketEntry>();
globalForRateLimit.cleanlyRateLimitBuckets = buckets;

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const windowStart = now - params.windowMs;
  const entry = buckets.get(params.key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > windowStart);

  if (entry.timestamps.length >= params.limit) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + params.windowMs - now) / 1000)
    );
    buckets.set(params.key, entry);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  entry.timestamps.push(now);
  buckets.set(params.key, entry);

  // Opportunistic pruning
  if (buckets.size > 2000) {
    for (const [k, v] of buckets.entries()) {
      if (v.timestamps.length === 0 || (v.timestamps[v.timestamps.length - 1] ?? 0) < now - 600_000) {
        buckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, params.limit - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function getClientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return headers.get("x-real-ip")?.trim() || "127.0.0.1";
}
