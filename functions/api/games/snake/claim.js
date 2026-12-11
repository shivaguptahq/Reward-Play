import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { creditUserBalance } from '../../../_lib/ledger.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import {
  MAX_SNAKE_SESSION_BASE_REWARD_UNITS,
  MAX_SNAKE_SESSION_EATEN,
  computeSnakeSessionTotalUnits,
  fromUnits,
} from '../../../_lib/units.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : '';
  if (!sessionId) {
    return errorJson('INVALID_SESSION', 'Snake session ID is required.', 400);
  }
  if (mode !== 'normal' && mode !== 'x2') {
    return errorJson('INVALID_CLAIM_MODE', 'Claim mode must be normal or x2.', 400);
  }

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `snake_claim:${tgUser.telegramId}`, 20, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many Snake claim requests. Please wait.');
  }

  const session = await db
    .prepare('SELECT * FROM snake_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  if (!session) {
    return errorJson('SESSION_NOT_FOUND', 'Snake session not found.', 404);
  }
  if (session.status === 'claimed_normal' || session.status === 'claimed_x2') {
    return errorJson('ALREADY_CLAIMED', 'This Snake game session was already claimed.', 409);
  }
  if (session.status !== 'active' && session.status !== 'gameover') {
    return errorJson('ALREADY_CLAIMED', 'This Snake game session is no longer claimable.', 409);
  }

  const eatenCount = Number(session.eaten_count || 0);
  if (!Number.isInteger(eatenCount) || eatenCount <= 0 || eatenCount > MAX_SNAKE_SESSION_EATEN) {
    return errorJson('NO_REWARD', 'No eligible collected diamonds in this Snake session.', 400);
  }

  // Strictly compute & verify authoritative base reward from DB state — never trust client amounts
  const recomputedUnits = computeSnakeSessionTotalUnits(eatenCount);
  const storedUnits = Number(session.total_reward_units || 0);
  const baseRewardUnits = Math.min(
    recomputedUnits,
    storedUnits > 0 ? storedUnits : recomputedUnits,
    MAX_SNAKE_SESSION_BASE_REWARD_UNITS
  );
  if (!Number.isSafeInteger(baseRewardUnits) || baseRewardUnits <= 0) {
    return errorJson('NO_REWARD', 'No eligible reward for this Snake session.', 400);
  }

  const payoutUnits = mode === 'x2' ? baseRewardUnits * 2 : baseRewardUnits;
  const nextStatus = mode === 'x2' ? 'claimed_x2' : 'claimed_normal';
  const prevStatus = session.status;

  // Atomic conditional state lock: prevents normal + x2 double payout and concurrent claims
  const lockRes = await db
    .prepare(
      `UPDATE snake_sessions
       SET status = ?, updated_at = ?
       WHERE session_id = ? AND telegram_id = ? AND status IN ('active', 'gameover') AND eaten_count > 0`
    )
    .bind(nextStatus, now, sessionId, tgUser.telegramId)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('ALREADY_CLAIMED', 'This Snake game session was already claimed.', 409);
  }

  const today = getServerDayString();
  const payoutDiamonds = fromUnits(payoutUnits);
  const baseDiamonds = fromUnits(baseRewardUnits);
  const desc =
    mode === 'x2'
      ? `Snake Game x2 Reward (${payoutDiamonds} ${payoutDiamonds === 1 ? 'diamond' : 'diamonds'})`
      : `Snake Game Reward (${payoutDiamonds} ${payoutDiamonds === 1 ? 'diamond' : 'diamonds'})`;

  let creditRes;
  try {
    creditRes = await creditUserBalance(db, {
      telegramId: tgUser.telegramId,
      amountUnits: payoutUnits,
      source: 'snake',
      description: desc,
      idempotencyKey: `snake_claim:${tgUser.telegramId}:${sessionId}`,
      sessionKey: sessionId,
      bypassDailyLimit: true,
      extraStatements: [
        db
          .prepare(
            `INSERT OR IGNORE INTO task_completions (telegram_id, task_id, completion_key, reward_units, claim_date, created_at)
             VALUES (?, 'play_snake', ?, ?, ?, ?)`
          )
          .bind(tgUser.telegramId, `snake:play_snake:${today}`, payoutUnits, today, now),
      ],
    });
  } catch (err) {
    await db
      .prepare('UPDATE snake_sessions SET status = ?, updated_at = ? WHERE session_id = ? AND telegram_id = ?')
      .bind(prevStatus, Date.now(), sessionId, tgUser.telegramId)
      .run()
      .catch(() => {});
    throw err;
  }

  if (!creditRes.ok) {
    await db
      .prepare('UPDATE snake_sessions SET status = ?, updated_at = ? WHERE session_id = ? AND telegram_id = ?')
      .bind(prevStatus, Date.now(), sessionId, tgUser.telegramId)
      .run()
      .catch(() => {});
    if (creditRes.error === 'DUPLICATE_CLAIM') {
      return errorJson('ALREADY_CLAIMED', 'This Snake game session was already claimed.', 409);
    }
    return errorJson('CLAIM_FAILED', 'Unable to credit Snake game reward.', 400);
  }

  return json({
    ok: true,
    sessionId,
    mode,
    eatenCount,
    baseReward: baseDiamonds,
    payout: payoutDiamonds,
    payoutUnits,
    balance: creditRes.balance,
    balanceUnits: creditRes.balanceUnits,
  });
}
