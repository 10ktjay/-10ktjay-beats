type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function prune(now: number) {
  if (buckets.size < 5000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** Best-effort per-instance limiter. Stops bursts on one server; pair with the edge if you need a global cap. */
export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  prune(now);
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true as const, retryAfter: 0 };
  }
  if (existing.count >= limit) {
    return { ok: false as const, retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
  }
  existing.count += 1;
  return { ok: true as const, retryAfter: 0 };
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 80);
  }
  return request.headers.get("x-real-ip")?.trim().slice(0, 80) || "unknown";
}

export function tooManyRequests(retryAfter: number) {
  return Response.json(
    { ok: false, error: "Too many requests. Try again shortly." },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

export function enforceRateLimit(request: Request, bucket: string, limit: number, windowMs: number) {
  const result = rateLimit(`${bucket}:${clientIp(request)}`, limit, windowMs);
  if (!result.ok) return tooManyRequests(result.retryAfter);
  return null;
}
