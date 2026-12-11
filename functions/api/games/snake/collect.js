import { errorJson, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import {
  MAX_SNAKE_SESSION_BASE_REWARD_UNITS,
  MAX_SNAKE_SESSION_EATEN,
  fromUnits,
  getSnakeDiamondRewardUnits,
} from '../../../_lib/units.js';

const MIN_DIAMOND_INTERVAL_MS = 320; // Prevent automated instant bursts faster than Snake physics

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
  const eventIndex = Number(body.eventIndex);
  if (!sessionId || !Number.isInteger(eventIndex) || eventIndex < 1) {
    return errorJson('INVALID_PARAMS', 'Invalid snake session or diamond event index.', 400);
  }
  if (eventIndex > MAX_SNAKE_SESSION_EATEN) {
    return errorJson('SESSION_REWARD_CAP', 'Maximum session reward cap reached.', 400);
  }

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `snake_collect:${tgUser.telegramId}`, 120, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Snake collection rate limit exceeded.');
  }

  const session = await db
    .prepare('SELECT * FROM snake_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  if (!session) {
    return errorJson('SESSION_NOT_FOUND', 'Snake session not found.', 404);
  }
  if (session.status !== 'active') {
    return errorJson('SESSION_CLOSED', 'This Snake session has already ended or been claimed.', 409);
  }

  const currentEaten = Number(session.eaten_count || 0);
  if (eventIndex <= currentEaten) {
    return errorJson('DUPLICATE_EVENT', 'Diamond event already recorded.', 409);
  }
  if (eventIndex !== currentEaten + 1) {
    return errorJson('OUT_OF_ORDER', 'Unexpected diamond sequence.', 400);
  }
  if (now - Number(session.last_eaten_at || 0) < MIN_DIAMOND_INTERVAL_MS) {
    return errorJson('RATE_LIMITED', 'Diamond collection rate exceeded.', 429);
  }

  const rewardUnits = getSnakeDiamondRewardUnits(currentEaten);
  const nextTotalUnits = Number(session.total_reward_units || 0) + rewardUnits;
  if (nextTotalUnits > MAX_SNAKE_SESSION_BASE_REWARD_UNITS) {
    return errorJson('SESSION_REWARD_CAP', 'Maximum session reward cap reached.', 400);
  }

  // Record collected diamonds and authoritative pending session reward; actual payout
  // happens once on Game Over via /api/games/snake/claim (Normal Claim or Claim x2).
  const lockRes = await db
    .prepare(
      `UPDATE snake_sessions
       SET eaten_count = ?, total_reward_units = ?, last_eaten_at = ?, updated_at = ?
       WHERE session_id = ? AND telegram_id = ? AND eaten_count = ? AND status = 'active'`
    )
    .bind(eventIndex, nextTotalUnits, now, now, sessionId, tgUser.telegramId, currentEaten)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('CONCURRENT_EVENT', 'Concurrent snake update rejected.', 409);
  }

  return json({
    ok: true,
    sessionId,
    eatenCount: eventIndex,
    reward: fromUnits(rewardUnits),
    rewardTenths: Math.round(rewardUnits / 100_000),
    pendingTotal: fromUnits(nextTotalUnits),
    pendingTotalUnits: nextTotalUnits,
    nextReward: fromUnits(getSnakeDiamondRewardUnits(eventIndex)),
  });
}
