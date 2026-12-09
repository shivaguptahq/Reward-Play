import { json } from '../../_lib/response.js';
import { requireAdminRequest, serializeUser } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';

export async function onRequestGet(context) {
  const auth = await requireAdminRequest(context);
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit(auth.db, `admin_read:${auth.tgUser.telegramId}`, 60, 60_000, Date.now(), {
    failClosed: true,
  });
  if (!rl.allowed) return rateLimitErrorResponse(rl);

  const url = new URL(context.request.url);
  const query = (url.searchParams.get('q') || '').trim().slice(0, 64);
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '20', 10) || 20));
  const offset = (page - 1) * limit;

  const { db } = auth;

  let usersRes;
  let countRow;

  if (query.length > 0) {
    const likePattern = `%${query}%`;
    [usersRes, countRow] = await Promise.all([
      db
        .prepare(
          `SELECT * FROM users
           WHERE telegram_id LIKE ? OR unique_id LIKE ? OR username LIKE ? OR first_name LIKE ?
           ORDER BY id DESC LIMIT ? OFFSET ?`
        )
        .bind(likePattern, likePattern, likePattern, likePattern, limit, offset)
        .all(),
      db
        .prepare(
          `SELECT COUNT(*) AS total FROM users
           WHERE telegram_id LIKE ? OR unique_id LIKE ? OR username LIKE ? OR first_name LIKE ?`
        )
        .bind(likePattern, likePattern, likePattern, likePattern)
        .first(),
    ]);
  } else {
    [usersRes, countRow] = await Promise.all([
      db.prepare('SELECT * FROM users ORDER BY id DESC LIMIT ? OFFSET ?').bind(limit, offset).all(),
      db.prepare('SELECT COUNT(*) AS total FROM users').first(),
    ]);
  }

  const total = Number(countRow?.total || 0);
  const users = (Array.isArray(usersRes?.results) ? usersRes.results : []).map((row) =>
    serializeUser(row, false)
  );

  return json({
    ok: true,
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
