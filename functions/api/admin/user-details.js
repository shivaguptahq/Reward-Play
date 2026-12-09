import { errorJson, json } from '../../_lib/response.js';
import { requireAdminRequest, serializeUser } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { serializeTransaction } from '../../_lib/ledger.js';
import { fromUnits } from '../../_lib/units.js';

export async function onRequestGet(context) {
  const auth = await requireAdminRequest(context);
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit(auth.db, `admin_read:${auth.tgUser.telegramId}`, 60, 60_000, Date.now(), {
    failClosed: true,
  });
  if (!rl.allowed) return rateLimitErrorResponse(rl);

  const url = new URL(context.request.url);
  const telegramId = (url.searchParams.get('telegramId') || '').trim();
  if (!telegramId) {
    return errorJson('MISSING_TELEGRAM_ID', 'telegramId query parameter is required.', 400);
  }

  const { db } = auth;
  const userRow = await db
    .prepare('SELECT * FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(telegramId)
    .first();

  if (!userRow) {
    return errorJson('USER_NOT_FOUND', 'User not found.', 404);
  }

  const [txRes, wdRes, logsRes, miningCountRow] = await Promise.all([
    db
      .prepare('SELECT * FROM transactions WHERE telegram_id = ? ORDER BY id DESC LIMIT 50')
      .bind(telegramId)
      .all(),
    db
      .prepare('SELECT * FROM withdrawals WHERE telegram_id = ? ORDER BY created_at DESC LIMIT 25')
      .bind(telegramId)
      .all(),
    db
      .prepare('SELECT * FROM admin_logs WHERE target_telegram_id = ? ORDER BY created_at DESC LIMIT 25')
      .bind(telegramId)
      .all(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM mining_sessions WHERE telegram_id = ? AND status = 'claimed'")
      .bind(telegramId)
      .first(),
  ]);

  return json({
    ok: true,
    user: serializeUser(userRow, false),
    miningClaimsCount: Number(miningCountRow?.cnt || 0),
    transactions: (Array.isArray(txRes?.results) ? txRes.results : []).map(serializeTransaction),
    withdrawals: (Array.isArray(wdRes?.results) ? wdRes.results : []).map((w) => ({
      id: w.id,
      method: w.method,
      destination: w.destination,
      diamonds: Number(w.diamonds),
      rupees: Number(w.rupees),
      status: w.status,
      createdAt: w.created_at,
      reviewedAt: w.reviewed_at || null,
    })),
    adminLogs: (Array.isArray(logsRes?.results) ? logsRes.results : []).map((l) => ({
      id: l.id,
      adminTelegramId: l.admin_telegram_id,
      action: l.action,
      deltaBalance: fromUnits(l.delta_balance_units),
      deltaCoins: fromUnits(l.delta_coins_units),
      reason: l.reason,
      createdAt: l.created_at,
    })),
  });
}
