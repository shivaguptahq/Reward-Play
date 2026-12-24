import { errorJson, json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';

const SEARCH_DIGITS_REGEX = /^\d{3,20}$/;

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `wallet_search:${tgUser.telegramId}`, 40, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many search requests. Please wait a moment.');
  }

  const url = new URL(context.request.url);
  const rawQuery = (url.searchParams.get('q') || '').trim();

  if (!/^\d+$/.test(rawQuery)) {
    return errorJson('INVALID_SEARCH_QUERY', 'Enter digits only for Unique ID search.', 400);
  }
  if (!SEARCH_DIGITS_REGEX.test(rawQuery)) {
    return errorJson('QUERY_TOO_SHORT', 'Enter at least 3 digits to search.', 400);
  }

  const prefixPattern = `${rawQuery}%`;
  const rowsRes = await db
    .prepare(
      `SELECT unique_id, first_name, username, avatar_id
       FROM users
       WHERE telegram_id != ?
         AND unique_id LIKE ?
       ORDER BY CASE WHEN unique_id = ? THEN 0 ELSE 1 END, unique_id ASC
       LIMIT 10`
    )
    .bind(tgUser.telegramId, prefixPattern, rawQuery)
    .all();

  const results = (rowsRes?.results || []).map((row) => {
    const rawName =
      (typeof row.first_name === 'string' && row.first_name.trim()) ||
      (typeof row.username === 'string' && row.username.trim()) ||
      'Player';
    return {
      uniqueId: String(row.unique_id),
      name: rawName.slice(0, 40),
      avatarId: typeof row.avatar_id === 'string' && row.avatar_id.trim() ? row.avatar_id : 'leaf_1',
    };
  });

  return json({
    ok: true,
    results,
  });
}
