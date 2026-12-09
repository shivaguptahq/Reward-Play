import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { fromUnits, getSnakeDiamondRewardUnits } from '../../../_lib/units.js';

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

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `snake_collect:${tgUser.telegramId}`, 120, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Snake collection rate limit exceeded.');
  }

  const today = getServerDayString();

  const session = await db
    .prepare('SELECT * FROM snake_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  if (!session) {
    return errorJson('SESSION_NOT_FOUND', 'Snake session not found.', 404);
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

  const lockRes = await db
    .prepare(
      `UPDATE snake_sessions
       SET eaten_count = ?, total_reward_units = ?, last_eaten_at = ?, updated_at = ?
       WHERE session_id = ? AND telegram_id = ? AND eaten_count = ?`
    )
    .bind(eventIndex, nextTotalUnits, now, now, sessionId, tgUser.telegramId, currentEaten)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('CONCURRENT_EVENT', 'Concurrent snake update rejected.', 409);
  }

  const cleanLabel = fromUnits(nextTotalUnits);
  const desc = `Snake (${cleanLabel} ${cleanLabel === 1 ? 'diamond' : 'diamonds'})`;
  const existingTx = await db
    .prepare(
      `SELECT id FROM transactions
       WHERE telegram_id = ? AND session_key = ? AND source = 'snake' LIMIT 1`
    )
    .bind(tgUser.telegramId, sessionId)
    .first();

  const statements = [
    db
      .prepare('UPDATE users SET balance = balance + ?, updated_at = CURRENT_TIMESTAMP WHERE telegram_id = ?')
      .bind(rewardUnits, tgUser.telegramId),
    db
      .prepare(
        `INSERT OR IGNORE INTO task_completions (telegram_id, task_id, completion_key, reward_units, claim_date, created_at)
         VALUES (?, 'play_snake', ?, 0, ?, ?)`
      )
      .bind(tgUser.telegramId, `snake:play_snake:${today}`, today, now),
  ];

  if (existingTx) {
    statements.push(
      db
        .prepare('UPDATE transactions SET amount = ?, description = ? WHERE id = ?')
        .bind(nextTotalUnits, desc, existingTx.id)
    );
  } else {
    statements.push(
      db
        .prepare(
          `INSERT INTO transactions (telegram_id, type, amount, description, source, session_key)
           VALUES (?, 'earn', ?, ?, 'snake', ?)`
        )
        .bind(tgUser.telegramId, nextTotalUnits, desc, sessionId)
    );
  }

  try {
    await db.batch(statements);
  } catch (err) {
    // Revert session counter on transient batch failure so diamond progression stays consistent
    await db
      .prepare(
        `UPDATE snake_sessions
         SET eaten_count = ?, total_reward_units = ?, last_eaten_at = ?, updated_at = ?
         WHERE session_id = ? AND telegram_id = ? AND eaten_count = ?`
      )
      .bind(
        currentEaten,
        Number(session.total_reward_units || 0),
        Number(session.last_eaten_at || 0),
        Date.now(),
        sessionId,
        tgUser.telegramId,
        eventIndex
      )
      .run()
      .catch(() => {});
    throw err;
  }

  const userRow = await db
    .prepare('SELECT balance FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(tgUser.telegramId)
    .first();

  return json({
    ok: true,
    sessionId,
    eatenCount: eventIndex,
    reward: fromUnits(rewardUnits),
    rewardTenths: Math.round(rewardUnits / 100_000),
    nextReward: fromUnits(getSnakeDiamondRewardUnits(eventIndex)),
    balance: fromUnits(userRow?.balance || 0),
    balanceUnits: Number(userRow?.balance || 0),
  });
}
