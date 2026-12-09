import { errorJson, json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import {
  MAX_MINING_LEVEL,
  MINING_UPGRADE_COST,
  MINING_UPGRADE_COST_UNITS,
  fromUnits,
  getMiningRewardUnitsForLevel,
} from '../../_lib/units.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser, userRow } = auth;
  const now = Date.now();

  const rl = await checkRateLimit(db, `mining_upgrade:${tgUser.telegramId}`, 10, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many mining upgrade requests. Please wait.');
  }

  const currentLevel = Number(userRow.mining_level || 1);
  if (currentLevel >= MAX_MINING_LEVEL) {
    return errorJson('MAX_LEVEL', 'Mining is already at maximum level.', 400);
  }

  const nextLevel = currentLevel + 1;
  const idempotencyKey = `mining_upgrade:${tgUser.telegramId}:lvl_${nextLevel}`;

  // Single atomic D1 batch: SQLite/D1 rolls back the entire transaction if
  // balance < cost, mining_level changed concurrently (scalar subquery returns NULL),
  // or idempotency_key already exists (UNIQUE constraint fails).
  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO transactions (telegram_id, type, amount, description, source, idempotency_key)
           VALUES (
             (SELECT telegram_id FROM users WHERE telegram_id = ? AND balance >= ? AND mining_level = ?),
             'spend', ?, 'Mining upgrade', 'shop', ?
           )`
        )
        .bind(
          tgUser.telegramId,
          MINING_UPGRADE_COST_UNITS,
          currentLevel,
          MINING_UPGRADE_COST_UNITS,
          idempotencyKey
        ),
      db
        .prepare(
          `UPDATE users
           SET balance = balance - ?, mining_level = ?, updated_at = CURRENT_TIMESTAMP
           WHERE telegram_id = ? AND balance >= ? AND mining_level = ?`
        )
        .bind(
          MINING_UPGRADE_COST_UNITS,
          nextLevel,
          tgUser.telegramId,
          MINING_UPGRADE_COST_UNITS,
          currentLevel
        ),
    ]);
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE')) {
      return errorJson('ALREADY_UPGRADED', 'Mining upgrade already processed.', 409);
    }
    if (msg.includes('NOT NULL')) {
      const latest = await db
        .prepare('SELECT balance, mining_level FROM users WHERE telegram_id = ? LIMIT 1')
        .bind(tgUser.telegramId)
        .first();
      if (Number(latest?.mining_level || 1) >= MAX_MINING_LEVEL || Number(latest?.mining_level || 1) !== currentLevel) {
        return errorJson('MAX_LEVEL', 'Mining was already upgraded.', 409);
      }
      return errorJson(
        'INSUFFICIENT_BALANCE',
        `Need ${MINING_UPGRADE_COST} diamonds to upgrade mining.`,
        400
      );
    }
    throw err;
  }

  const updated = await db
    .prepare('SELECT balance, mining_level FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(tgUser.telegramId)
    .first();

  const updatedLevel = Number(updated?.mining_level || nextLevel);
  return json({
    ok: true,
    miningLevel: updatedLevel,
    effectiveRatePer4h: fromUnits(getMiningRewardUnitsForLevel(updatedLevel)),
    nextUpgradeCost: updatedLevel >= MAX_MINING_LEVEL ? 0 : MINING_UPGRADE_COST,
    balance: fromUnits(updated?.balance || 0),
    balanceUnits: Number(updated?.balance || 0),
  });
}
