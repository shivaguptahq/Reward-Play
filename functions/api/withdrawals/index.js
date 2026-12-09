import { json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { fromUnits } from '../../_lib/units.js';

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit(auth.db, `wd_list:${auth.tgUser.telegramId}`, 30, 60_000, Date.now(), {
    failClosed: true,
  });
  if (!rl.allowed) return rateLimitErrorResponse(rl);

  const res = await auth.db
    .prepare(
      `SELECT * FROM withdrawals
       WHERE telegram_id = ?
       ORDER BY created_at DESC LIMIT 50`
    )
    .bind(auth.tgUser.telegramId)
    .all();

  const items = (Array.isArray(res?.results) ? res.results : []).map((w) => ({
    id: w.id,
    method: w.method,
    destination: w.destination,
    diamonds: Number(w.diamonds),
    amount: fromUnits(w.amount_units),
    rupees: Number(w.rupees),
    status: w.status,
    adminNote: w.admin_note || null,
    createdAt: w.created_at,
    reviewedAt: w.reviewed_at || null,
  }));

  return json({ ok: true, withdrawals: items });
}
