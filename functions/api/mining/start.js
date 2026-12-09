import { errorJson, json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import {
  MINING_DURATION_MS,
  MINING_RATE,
  MINING_RATE_UNITS,
  MAX_MINING_LEVEL,
  MINING_UPGRADE_COST,
  fromUnits,
  getMiningRewardUnitsForLevel,
} from '../../_lib/units.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser, userRow } = auth;
  const now = Date.now();

  const rl = await checkRateLimit(db, `mining_start:${tgUser.telegramId}`, 15, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many mining start requests. Please wait.');
  }

  const existing = await db
    .prepare(
      `SELECT * FROM mining_sessions
       WHERE telegram_id = ? AND status = 'active'
       ORDER BY created_at DESC LIMIT 1`
    )
    .bind(tgUser.telegramId)
    .first();

  if (existing) {
    const endTime = Number(existing.end_time);
    const level = Number(existing.mining_level || userRow.mining_level || 1);
    const fullRewardUnits = getMiningRewardUnitsForLevel(level);
    const completed = now >= endTime;
    const elapsed = Math.min(Number(existing.duration_ms), Math.max(0, now - Number(existing.start_time)));
    const rewardUnits = completed
      ? fullRewardUnits
      : Math.floor((elapsed / Number(existing.duration_ms)) * fullRewardUnits);

    return json({
      ok: true,
      alreadyActive: true,
      mining: {
        sessionId: existing.id,
        startTime: Number(existing.start_time),
        endTime,
        duration: Number(existing.duration_ms),
        miningRate: MINING_RATE,
        miningLevel: level,
        status: completed ? 'completed' : 'mining',
        pendingReward: fromUnits(rewardUnits),
        claimed: false,
        effectiveRatePer4h: fromUnits(getMiningRewardUnitsForLevel(Number(userRow.mining_level || 1))),
        nextUpgradeCost: Number(userRow.mining_level || 1) >= MAX_MINING_LEVEL ? 0 : MINING_UPGRADE_COST,
        serverTime: now,
      },
    });
  }

  const level = Number(userRow.mining_level || 1);
  const sessionId = crypto.randomUUID();
  const endTime = now + MINING_DURATION_MS;

  try {
    await db
      .prepare(
        `INSERT INTO mining_sessions (
          id, telegram_id, start_time, end_time, duration_ms, mining_rate_units, mining_level, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`
      )
      .bind(
        sessionId,
        tgUser.telegramId,
        now,
        endTime,
        MINING_DURATION_MS,
        MINING_RATE_UNITS,
        level,
        now
      )
      .run();
  } catch {
    return errorJson('MINING_START_FAILED', 'Unable to start mining session.', 500);
  }

  return json({
    ok: true,
    alreadyActive: false,
    mining: {
      sessionId,
      startTime: now,
      endTime,
      duration: MINING_DURATION_MS,
      miningRate: MINING_RATE,
      miningLevel: level,
      status: 'mining',
      pendingReward: 0,
      claimed: false,
      effectiveRatePer4h: fromUnits(getMiningRewardUnitsForLevel(level)),
      nextUpgradeCost: level >= MAX_MINING_LEVEL ? 0 : MINING_UPGRADE_COST,
      serverTime: now,
    },
  });
}
