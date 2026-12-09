import { json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import {
  MAX_MINING_LEVEL,
  MINING_DURATION_MS,
  MINING_RATE,
  MINING_UPGRADE_COST,
  fromUnits,
  getMiningRewardUnitsForLevel,
} from '../../_lib/units.js';

function computeMiningPayload(userRow, sessionRow, now = Date.now()) {
  const miningLevel = Number(userRow?.mining_level || 1);
  const fullRewardUnits = getMiningRewardUnitsForLevel(
    sessionRow ? Number(sessionRow.mining_level || miningLevel) : miningLevel
  );

  if (!sessionRow) {
    return {
      sessionId: null,
      startTime: null,
      endTime: null,
      duration: MINING_DURATION_MS,
      miningRate: MINING_RATE,
      miningLevel,
      status: 'idle',
      pendingReward: 0,
      claimed: false,
      effectiveRatePer4h: fromUnits(getMiningRewardUnitsForLevel(miningLevel)),
      nextUpgradeCost: miningLevel >= MAX_MINING_LEVEL ? 0 : MINING_UPGRADE_COST,
      serverTime: now,
    };
  }

  const startTime = Number(sessionRow.start_time);
  const endTime = Number(sessionRow.end_time);
  const duration = Number(sessionRow.duration_ms || MINING_DURATION_MS);
  const completed = now >= endTime;
  const elapsed = Math.min(duration, Math.max(0, now - startTime));
  const rewardUnits = completed
    ? fullRewardUnits
    : Math.floor((elapsed / duration) * fullRewardUnits);

  return {
    sessionId: sessionRow.id,
    startTime,
    endTime,
    duration,
    miningRate: MINING_RATE,
    miningLevel: Number(sessionRow.mining_level || miningLevel),
    status: completed ? 'completed' : 'mining',
    pendingReward: fromUnits(rewardUnits),
    claimed: false,
    effectiveRatePer4h: fromUnits(getMiningRewardUnitsForLevel(miningLevel)),
    nextUpgradeCost: miningLevel >= MAX_MINING_LEVEL ? 0 : MINING_UPGRADE_COST,
    serverTime: now,
  };
}

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser, userRow } = auth;
  const activeSession = await db
    .prepare(
      `SELECT * FROM mining_sessions
       WHERE telegram_id = ? AND status = 'active'
       ORDER BY created_at DESC LIMIT 1`
    )
    .bind(tgUser.telegramId)
    .first();

  return json({
    ok: true,
    mining: computeMiningPayload(userRow, activeSession, Date.now()),
  });
}
