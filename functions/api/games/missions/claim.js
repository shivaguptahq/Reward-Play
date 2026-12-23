import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { buildCreditStatements } from '../../../_lib/ledger.js';
import { fromUnits } from '../../../_lib/units.js';
import {
  DAILY_MISSIONS_DEF,
  WEEKLY_CHALLENGES_DEF,
  getUtcWeekKey,
} from '../../../_lib/gamePlatform.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `mission_claim:${tgUser.telegramId}`, 20, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many mission claims. Please wait.');
  }

  const periodType = body.periodType === 'weekly' ? 'weekly' : 'daily';
  const missionId = typeof body.missionId === 'string' ? body.missionId.trim() : '';
  const def =
    periodType === 'weekly'
      ? WEEKLY_CHALLENGES_DEF.find((m) => m.id === missionId)
      : DAILY_MISSIONS_DEF.find((m) => m.id === missionId);

  if (!def) {
    return errorJson('INVALID_MISSION', 'Mission not found.', 404);
  }

  const dayUtc = getServerDayString(new Date(now));
  const weekKey = getUtcWeekKey(new Date(now));
  const periodKey = periodType === 'weekly' ? weekKey : dayUtc;

  // Dynamic check for wc_variety_3 if not already stored at target
  if (missionId === 'wc_variety_3') {
    const distinctRow = await db
      .prepare(
        `SELECT COUNT(DISTINCT game_id) AS cnt FROM game_sessions
         WHERE telegram_id = ? AND week_key = ? AND validation_status = 'verified'`
      )
      .bind(tgUser.telegramId, weekKey)
      .first();
    const count = Number(distinctRow?.cnt || 0);
    if (count >= def.target) {
      await db
        .prepare(
          `INSERT INTO user_missions (telegram_id, period_type, period_key, mission_id, progress, target, reward_units, updated_at)
           VALUES (?, 'weekly', ?, 'wc_variety_3', ?, 3, ?, ?)
           ON CONFLICT(telegram_id, period_type, period_key, mission_id) DO UPDATE SET
             progress = MAX(user_missions.progress, excluded.progress),
             updated_at = excluded.updated_at`
        )
        .bind(tgUser.telegramId, weekKey, count, def.rewardUnits, now)
        .run();
    }
  }

  const row = await db
    .prepare(
      `SELECT * FROM user_missions
       WHERE telegram_id = ? AND period_type = ? AND period_key = ? AND mission_id = ? LIMIT 1`
    )
    .bind(tgUser.telegramId, periodType, periodKey, missionId)
    .first();

  if (!row || Number(row.progress || 0) < def.target) {
    return errorJson('MISSION_INCOMPLETE', 'Mission target not completed yet.', 400);
  }
  if (row.claimed_at) {
    return errorJson('ALREADY_CLAIMED', 'Mission reward already claimed.', 409);
  }

  // Atomic lock: conditional update ensures single claim per period
  const lockRes = await db
    .prepare(
      `UPDATE user_missions
       SET claimed_at = ?, updated_at = ?
       WHERE telegram_id = ? AND period_type = ? AND period_key = ? AND mission_id = ?
         AND claimed_at IS NULL AND progress >= ?`
    )
    .bind(now, now, tgUser.telegramId, periodType, periodKey, missionId, def.target)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('ALREADY_CLAIMED', 'Mission reward already claimed.', 409);
  }

  const sourceId = `${periodType}:${periodKey}:${missionId}`;
  const ledgerId = crypto.randomUUID ? crypto.randomUUID() : `mis_${tgUser.telegramId}_${sourceId}`;
  const desc = `${periodType === 'weekly' ? 'Weekly Challenge' : 'Daily Mission'} Reward (+${fromUnits(def.rewardUnits)} Diamonds)`;

  await db.batch([
    db
      .prepare(
        `INSERT INTO reward_ledger (
          ledger_id, telegram_id, source_type, source_id, amount_units, day_utc, description, created_at
        ) VALUES (?, ?, 'mission_reward', ?, ?, ?, ?, ?)`
      )
      .bind(ledgerId, tgUser.telegramId, sourceId, def.rewardUnits, dayUtc, desc, now),
    ...buildCreditStatements(db, {
      telegramId: tgUser.telegramId,
      amountUnits: def.rewardUnits,
      source: 'mission',
      description: desc,
      idempotencyKey: `mission:${sourceId}`,
      sessionKey: sourceId,
    }),
  ]);

  const updated = await db
    .prepare('SELECT balance FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(tgUser.telegramId)
    .first();

  return json({
    ok: true,
    missionId,
    periodType,
    periodKey,
    credited: fromUnits(def.rewardUnits),
    creditedUnits: def.rewardUnits,
    balance: fromUnits(updated?.balance || 0),
    balanceUnits: Number(updated?.balance || 0),
  });
}
