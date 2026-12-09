import { errorJson, json, readJsonBody } from '../../_lib/response.js';
import { requireAdminRequest, serializeUser } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { fromUnits, toUnits } from '../../_lib/units.js';

export async function onRequestPost(context) {
  const auth = await requireAdminRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `admin_write:${tgUser.telegramId}`, 30, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) return rateLimitErrorResponse(rl);

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const targetTelegramId =
    typeof body.telegramId === 'string' ? body.telegramId.trim() : '';
  const field = body.field === 'coins' ? 'coins' : 'balance';
  const delta = Number(body.delta);
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 240) : '';

  if (!targetTelegramId) {
    return errorJson('INVALID_USER', 'Target telegramId is required.', 400);
  }
  if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 1_000_000) {
    return errorJson('INVALID_DELTA', 'Adjustment delta must be non-zero within bounds.', 400);
  }
  if (reason.length < 3) {
    return errorJson('REASON_REQUIRED', 'A written reason (minimum 3 characters) is required.', 400);
  }

  const deltaUnits = toUnits(delta);
  if (deltaUnits === 0) {
    return errorJson('INVALID_DELTA', 'Adjustment delta is too small.', 400);
  }

  const existing = await db
    .prepare('SELECT * FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(targetTelegramId)
    .first();

  if (!existing) {
    return errorJson('USER_NOT_FOUND', 'Target user not found.', 404);
  }

  const column = field === 'coins' ? 'coins' : 'balance';
  const txType = deltaUnits > 0 ? 'earn' : 'spend';
  const absUnits = Math.abs(deltaUnits);
  const label = field === 'coins' ? 'Coins' : 'Balance';
  const desc = `Admin ${label} Adjustment: ${reason}`;

  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO transactions (telegram_id, type, amount, description, source)
           VALUES (
             (SELECT telegram_id FROM users WHERE telegram_id = ? AND ${column} + ? >= 0),
             ?, ?, ?, 'admin'
           )`
        )
        .bind(targetTelegramId, deltaUnits, txType, absUnits, desc),
      db
        .prepare(
          `UPDATE users
           SET ${column} = ${column} + ?, updated_at = CURRENT_TIMESTAMP
           WHERE telegram_id = ? AND ${column} + ? >= 0`
        )
        .bind(deltaUnits, targetTelegramId, deltaUnits),
      db
        .prepare(
          `INSERT INTO admin_logs (
            admin_telegram_id, target_telegram_id, action, delta_balance_units, delta_coins_units, reason, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          tgUser.telegramId,
          targetTelegramId,
          `adjust_${field}`,
          field === 'balance' ? deltaUnits : 0,
          field === 'coins' ? deltaUnits : 0,
          reason,
          now
        ),
    ]);
  } catch (err) {
    if (String(err?.message || '').includes('NOT NULL')) {
      return errorJson(
        'NEGATIVE_RESULT',
        `Adjustment would reduce user ${field} below 0.`,
        400
      );
    }
    throw err;
  }

  const updated = await db
    .prepare('SELECT * FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(targetTelegramId)
    .first();

  return json({
    ok: true,
    user: serializeUser(updated, false),
    adjustedField: field,
    delta: fromUnits(deltaUnits),
  });
}
