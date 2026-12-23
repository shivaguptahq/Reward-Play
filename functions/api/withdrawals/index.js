import { json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { serializeWithdrawalForUser } from '../../_lib/withdrawals.js';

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

  const items = (Array.isArray(res?.results) ? res.results : []).map(serializeWithdrawalForUser);

  return json({ ok: true, withdrawals: items });
}
