import { json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { serializeTransaction } from '../../_lib/ledger.js';

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const url = new URL(context.request.url);
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '20', 10) || 20));
  const offset = (page - 1) * limit;

  const { db, tgUser } = auth;

  const [rowsRes, countRow] = await Promise.all([
    db
      .prepare('SELECT * FROM transactions WHERE telegram_id = ? ORDER BY id DESC LIMIT ? OFFSET ?')
      .bind(tgUser.telegramId, limit, offset)
      .all(),
    db
      .prepare('SELECT COUNT(*) AS total FROM transactions WHERE telegram_id = ?')
      .bind(tgUser.telegramId)
      .first(),
  ]);

  const total = Number(countRow?.total || 0);
  const items = (Array.isArray(rowsRes?.results) ? rowsRes.results : []).map(serializeTransaction);

  return json({
    ok: true,
    transactions: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
