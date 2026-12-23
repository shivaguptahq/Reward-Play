import { errorJson, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { fromUnits } from '../../../_lib/units.js';
import {
  GAME_IDS,
  evaluateGameSubmission,
  getGameProgressRow,
  loadGameConfigs,
  safeJsonParse,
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
  const rl = await checkRateLimit(db, `game_submit:${tgUser.telegramId}`, 30, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many game submissions. Please slow down.');
  }

  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  if (!sessionId) {
    return errorJson('MISSING_SESSION', 'Session ID is required.', 400);
  }

  const sessionRow = await db
    .prepare('SELECT * FROM game_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  if (!sessionRow) {
    return errorJson('SESSION_NOT_FOUND', 'Game session not found.', 404);
  }

  // Idempotent return if session already settled
  if (sessionRow.status === 'completed' || sessionRow.status === 'rejected') {
    return json({
      ok: sessionRow.status === 'completed',
      alreadySettled: true,
      sessionId,
      score: Number(sessionRow.score || 0),
      stars: Number(sessionRow.stars || 0),
      result: sessionRow.result || 'completed',
      validationStatus: sessionRow.validation_status,
      rewardStatus: sessionRow.reward_status,
      creditedUnits: Number(sessionRow.reward_units || 0),
      credited: fromUnits(sessionRow.reward_units || 0),
      balanceUnits: Number(userRow.balance || 0),
      balance: fromUnits(userRow.balance || 0),
      boosted: Boolean(sessionRow.boosted),
    });
  }

  const gameId = sessionRow.game_id;
  if (!GAME_IDS.includes(gameId) || gameId === 'brain_battle') {
    return errorJson('UNSUPPORTED_SUBMIT', 'Use dedicated quiz endpoint for Brain Battle.', 400);
  }

  // Atomic conditional lock to prevent double payout on concurrent submissions
  const lockRes = await db
    .prepare(
      `UPDATE game_sessions
       SET status = 'settling'
       WHERE session_id = ? AND telegram_id = ? AND status = 'active'`
    )
    .bind(sessionId, tgUser.telegramId)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    const refetched = await db
      .prepare('SELECT * FROM game_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
      .bind(sessionId, tgUser.telegramId)
      .first();
    return json({
      ok: refetched?.status === 'completed',
      alreadySettled: true,
      sessionId,
      score: Number(refetched?.score || 0),
      stars: Number(refetched?.stars || 0),
      credited: fromUnits(refetched?.reward_units || 0),
      balance: fromUnits(userRow.balance || 0),
    });
  }

  const configs = await loadGameConfigs(db);
  const progress = await getGameProgressRow(db, tgUser.telegramId, gameId);
  const evalRes = evaluateGameSubmission({
    gameId,
    config: configs[gameId],
    sessionRow,
    progress,
    body,
    now,
  });

  if (!evalRes.valid) {
    await db
      .prepare(
        `UPDATE game_sessions
         SET status = 'rejected', ended_at = ?, validation_status = ?, reward_status = 'rejected', payload_json = ?
         WHERE session_id = ? AND telegram_id = ?`
      )
      .bind(
        now,
        evalRes.suspicious ? 'suspicious' : 'rejected',
        JSON.stringify({ reason: evalRes.reason, body }),
        sessionId,
        tgUser.telegramId
      )
      .run();

    return errorJson('VALIDATION_REJECTED', evalRes.reason || 'Score could not be verified.', 422);
  }

  const boosted = Boolean(sessionRow.boosted || sessionRow.ad_pregame_used || body.boosted);

  try {
    const settlement = await settleVerifiedGameReward({
      db,
      telegramId: tgUser.telegramId,
      gameId,
      sessionId,
      sessionRow,
      configs,
      progress,
      evalRes,
      sourceType: 'game_session',
      sourceId: sessionId,
      boosted,
      now,
    });

    const rewardStatus =
      settlement.creditedUnits > 0
        ? 'credited'
        : evalRes.baseRewardUnits > 0
        ? 'capped'
        : 'none';

    await db
      .prepare(
        `UPDATE game_sessions
         SET status = 'completed',
             ended_at = ?,
             duration_ms = ?,
             score = ?,
             stars = ?,
             result = ?,
             is_valid_game = 1,
             reward_units = ?,
             validation_status = 'verified',
             reward_status = ?,
             boosted = ?,
             ad_revives_used = ?,
             metrics_json = ?
         WHERE session_id = ? AND telegram_id = ?`
      )
      .bind(
        now,
        Math.max(0, now - Number(sessionRow.started_at || now)),
        Number(evalRes.score || 0),
        Number(evalRes.stars || 0),
        evalRes.won ? 'win' : 'loss',
        settlement.creditedUnits,
        rewardStatus,
        boosted ? 1 : 0,
        Math.min(3, Math.max(0, Number(body.revivesUsed || 0))),
        JSON.stringify({ ...safeJsonParse(sessionRow.metrics_json, {}), ...body }),
        sessionId,
        tgUser.telegramId
      )
      .run();

    const updatedProgress = await getGameProgressRow(db, tgUser.telegramId, gameId);

    return json({
      ok: true,
      sessionId,
      gameId,
      result: evalRes.won ? 'win' : 'loss',
      score: Number(evalRes.score || 0),
      stars: Number(evalRes.stars || 0),
      baseRewardUnits: evalRes.baseRewardUnits,
      creditedUnits: settlement.creditedUnits,
      credited: settlement.credited,
      balanceUnits: settlement.balanceUnits,
      balance: settlement.balance,
      remainingGlobalDaily: settlement.remainingGlobalDaily,
      isNewRecord: settlement.isNewRecord,
      capReason: settlement.capReason,
      rewardStatus,
      boosted,
      progress: updatedProgress,
    });
  } catch (err) {
    // Release settling lock on unexpected failure
    await db
      .prepare("UPDATE game_sessions SET status = 'active' WHERE session_id = ? AND status = 'settling'")
      .bind(sessionId)
      .run()
      .catch(() => {});
    return errorJson('SUBMIT_FAILED', err?.message || 'Unable to settle game session.', 500);
  }
}
