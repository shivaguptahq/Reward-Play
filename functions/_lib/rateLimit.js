import { errorJson } from './response.js';

const RATE_LIMIT_RETENTION_MS = 24 * 60 * 60 * 1000;
const IDEMPOTENCY_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export function getClientIp(request) {
  try {
    const cfIp = request?.headers?.get('CF-Connecting-IP');
    if (cfIp && cfIp.trim()) return cfIp.trim().slice(0, 64);
    const xff = request?.headers?.get('X-Forwarded-For');
    if (xff && xff.trim()) return xff.split(',')[0].trim().slice(0, 64);
  } catch {
    // Ignore header parse errors
  }
  return 'unknown';
}

export async function pruneSecurityTables(db, now = Date.now()) {
  const rlCutoff = now - RATE_LIMIT_RETENTION_MS;
  const idemCutoff = now - IDEMPOTENCY_RETENTION_MS;
  try {
    await db.batch([
      db
        .prepare(
          `DELETE FROM rate_limits
           WHERE bucket_key IN (
             SELECT bucket_key FROM rate_limits WHERE window_start < ? LIMIT 100
           )`
        )
        .bind(rlCutoff),
      db
        .prepare(
          `DELETE FROM idempotency_keys
           WHERE key IN (
             SELECT key FROM idempotency_keys WHERE created_at < ? LIMIT 100
           )`
        )
        .bind(idemCutoff),
    ]);
  } catch {
    // Cleanup is strictly best-effort and must never fail caller requests
  }
}

export async function checkRateLimit(
  db,
  bucketKey,
  maxRequests,
  windowMs,
  now = Date.now(),
  { failClosed = true } = {}
) {
  try {
    const existing = await db
      .prepare('SELECT count, window_start FROM rate_limits WHERE bucket_key = ? LIMIT 1')
      .bind(bucketKey)
      .first();

    if (!existing || now - Number(existing.window_start) >= windowMs) {
      await db
        .prepare(
          `INSERT INTO rate_limits (bucket_key, count, window_start)
           VALUES (?, 1, ?)
           ON CONFLICT(bucket_key) DO UPDATE SET count = 1, window_start = excluded.window_start`
        )
        .bind(bucketKey, now)
        .run();

      if (now % 50 === 0) {
        await pruneSecurityTables(db, now);
      }

      return { allowed: true, remaining: maxRequests - 1 };
    }

    if (Number(existing.count) >= maxRequests) {
      return {
        allowed: false,
        unavailable: false,
        remaining: 0,
        retryAfterMs: windowMs - (now - Number(existing.window_start)),
      };
    }

    await db
      .prepare('UPDATE rate_limits SET count = count + 1 WHERE bucket_key = ?')
      .bind(bucketKey)
      .run();
    return { allowed: true, remaining: maxRequests - Number(existing.count) - 1 };
  } catch {
    if (failClosed) {
      return { allowed: false, unavailable: true, remaining: 0 };
    }
    return { allowed: true, remaining: maxRequests };
  }
}

export function rateLimitErrorResponse(rlResult, tooManyMessage = 'Too many requests. Please wait a moment.') {
  if (rlResult?.unavailable) {
    return errorJson(
      'RATE_LIMIT_UNAVAILABLE',
      'Security rate limiter is temporarily unavailable. Please try again shortly.',
      503
    );
  }
  return errorJson('RATE_LIMITED', tooManyMessage, 429);
}
