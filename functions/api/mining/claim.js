import { errorJson, json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { creditUserBalance } from '../../_lib/ledger.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import {
  MAX_MINING_LEVEL,
  MINING_DURATION_MS,
  MINING_RATE,
  MINING_UPGRADE_COST,
  fromUnits,
  getMiningRewardUnitsForLevel,
} from '../../_lib/units.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser, userRow } = auth;
  const now = Date.now();

  const rl = await checkRateLimit(db, `mining_claim:${tgUser.telegramId}`, 15, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many mining claim attempts. Please wait.');
  }

  const active = await db
    .prepare(
      `SELECT * FROM mining_sessions
       WHERE telegram_id = ? AND status = 'active'
       ORDER BY created_at DESC LIMIT 1`
    )
    .bind(tgUser.telegramId)
    .first();

  if (!active) {
    return errorJson('NOT_CLAIMABLE', 'No completed mining session is available to claim.', 400);
  }

  if (now < Number(active.end_time)) {
    return errorJson('SESSION_IN_PROGRESS', 'Mining session has not finished yet.', 400);
  }

  const level = Number(active.mining_level || userRow.mining_level || 1);
  const rewardUnits = getMiningRewardUnitsForLevel(level);

  // Atomic claim guard: only one concurrent request can flip status from 'active' -> 'claimed'
  const lockRes = await db
    .prepare(
      `UPDATE mining_sessions
       SET status = 'claimed', claimed_at = ?, reward_units = ?
       WHERE id = ? AND telegram_id = ? AND status = 'active' AND end_time <= ?`
    )
    .bind(now, rewardUnits, active.id, tgUser.telegramId, now)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('ALREADY_CLAIMED', 'Mining reward has already been claimed.', 409);
  }

  let creditRes;
  try {
    creditRes = await creditUserBalance(db, {
      telegramId: tgUser.telegramId,
      amountUnits: rewardUnits,
      source: 'mining',
      description: 'Diamond mining reward',
      idempotencyKey: `mining_claim:${active.id}`,
      bypassDailyLimit: true,
    });
  } catch (err) {
    await db
      .prepare(
        `UPDATE mining_sessions
         SET status = 'active', claimed_at = NULL, reward_units = 0
         WHERE id = ? AND telegram_id = ? AND status = 'claimed'`
      )
      .bind(active.id, tgUser.telegramId)
      .run()
      .catch(() => {});
    throw err;
  }

  if (!creditRes.ok) {
    return errorJson('CLAIM_FAILED', 'Unable to credit mining reward.', 400);
  }

  const userLevel = Number(userRow.mining_level || 1);
  return json({
    ok: true,
    credited: creditRes.credited,
    creditedUnits: creditRes.creditedUnits,
    balance: creditRes.balance,
    balanceUnits: creditRes.balanceUnits,
    mining: {
      sessionId: active.id,
      startTime: null,
      endTime: null,
      duration: MINING_DURATION_MS,
      miningRate: MINING_RATE,
      miningLevel: userLevel,
      status: 'claimed',
      pendingReward: 0,
      claimed: true,
      lastClaimTimestamp: now,
      effectiveRatePer4h: fromUnits(getMiningRewardUnitsForLevel(userLevel)),
      nextUpgradeCost: userLevel >= MAX_MINING_LEVEL ? 0 : MINING_UPGRADE_COST,
      serverTime: now,
    },
  });
}
