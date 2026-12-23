import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { fromUnits } from '../../../_lib/units.js';
import {
  DEFAULT_GAME_CONFIGS,
  getDailyCountersForUser,
  getGameProgressRow,
  loadGameConfigs,
  settleVerifiedGameReward,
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

  const { db, tgUser, userRow } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `game_ad_bonus:${tgUser.telegramId}`, 20, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many bonus claims. Please wait.');
  }

  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  const placement = typeof body.placement === 'string' ? body.placement.trim() : 'result_double';
  if (!sessionId) {
    return errorJson('MISSING_SESSION', 'Session ID is required.', 400);
  }

  const sessionRow = await db
    .prepare('SELECT * FROM game_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  if (!sessionRow) {
    return errorJson('SESSION_NOT_FOUND', 'Session not found.', 404);
  }
  if (sessionRow.status !== 'completed') {
    return errorJson('SESSION_NOT_SETTLED', 'Complete the round before claiming x2 boost.', 400);
  }

  // Idempotent if already doubled (never pay 3x!)
  if (sessionRow.reward_status === 'doubled' || Number(sessionRow.bonus_units || 0) > 0) {
    return json({
      ok: true,
      alreadyDoubled: true,
      sessionId,
      extraCredited: fromUnits(sessionRow.bonus_units || 0),
      totalSessionReward: fromUnits(Number(sessionRow.reward_units || 0) + Number(sessionRow.bonus_units || 0)),
      balance: fromUnits(userRow.balance || 0),
    });
  }

  const baseRewardUnits = Number(sessionRow.reward_units || 0);
  if (baseRewardUnits <= 0) {
    return errorJson('NO_BASE_REWARD', 'No base reward available to double for this session.', 400);
  }

  const gameId = sessionRow.game_id;
  const configs = await loadGameConfigs(db);
  const gameCfg = configs[gameId] || DEFAULT_GAME_CONFIGS[gameId];
  const dayUtc = getServerDayString(new Date(now));
  const { counters } = await getDailyCountersForUser(db, tgUser.telegramId, dayUtc);
  const gameCounter = counters[gameId] || { diamondsEarnedUnits: 0, rewardedSessions: 0, adCounts: {} };
  const usedPlacementToday = Number(gameCounter.adCounts?.[placement] || 0);
  const placementLimit = Number(gameCfg?.adLimits?.[placement] ?? 5);

  if (usedPlacementToday >= placementLimit) {
    return errorJson('AD_LIMIT_REACHED', 'Daily ad boost limit reached for this game.', 400);
  }

  // Lock bonus slot atomically before crediting
  const lockRes = await db
    .prepare(
      `UPDATE game_sessions
       SET reward_status = 'settling_double', boosted = 1
       WHERE session_id = ? AND telegram_id = ? AND status = 'completed' AND reward_status != 'doubled' AND bonus_units = 0`
    )
    .bind(sessionId, tgUser.telegramId)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('ALREADY_DOUBLED', 'Bonus already claimed for this session.', 409);
  }

  const progress = await getGameProgressRow(db, tgUser.telegramId, gameId);
  const settlement = await settleVerifiedGameReward({
    db,
    telegramId: tgUser.telegramId,
    gameId,
    sessionId,
    sessionRow,
    configs,
    progress,
    evalRes: {
      won: sessionRow.result === 'win',
      score: Number(sessionRow.score || 0),
      stars: Number(sessionRow.stars || 0),
      baseRewardUnits,
      unlockedLevel: progress.unlockedLevel,
      replayableReward: false,
      isFirstClear: true, // Bypass session-count limit since x2 belongs to the already verified session
    },
    sourceType: 'game_ad_double',
    sourceId: sessionId,
    description: `${gameId.replace('_', ' ')} x2 Ad Bonus`,
    boosted: true,
    updateStats: false,
    now,
  });

  const nextAdCounts = { ...(gameCounter.adCounts || {}) };
  nextAdCounts[placement] = usedPlacementToday + 1;

  await db.batch([
    db
      .prepare(
        `UPDATE game_sessions
         SET reward_status = 'doubled', bonus_units = ?, boosted = 1
         WHERE session_id = ? AND telegram_id = ?`
      )
      .bind(settlement.creditedUnits, sessionId, tgUser.telegramId),
    db
      .prepare(
        `INSERT INTO daily_counters (telegram_id, day_utc, scope, diamonds_earned_units, rewarded_sessions, ad_counts_json, updated_at)
         VALUES (?, ?, ?, 0, 0, ?, ?)
         ON CONFLICT(telegram_id, day_utc, scope) DO UPDATE SET
           ad_counts_json = excluded.ad_counts_json,
           updated_at = excluded.updated_at`
      )
      .bind(telegramIdFallback(tgUser), dayUtc, gameId, JSON.stringify(nextAdCounts), now),
  ]);

  // Note: Ensure total global daily remaining cap returned accurately
  return json({
    ok: true,
    sessionId,
    extraCredited: settlement.credited,
    extraCreditedUnits: settlement.creditedUnits,
    totalSessionReward: fromUnits(baseRewardUnits + settlement.creditedUnits),
    balance: settlement.balance,
    balanceUnits: settlement.balanceUnits,
    remainingGlobalDaily: settlement.remainingGlobalDaily,
    capReason: settlement.capReason,
    adCounts: nextAdCounts,
  });
}

function telegramIdFallback(tgUser) {
  return tgUser.telegramId;
}
