import { errorJson, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { fromUnits, getSnakeDiamondRewardUnits } from '../../../_lib/units.js';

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
  const rl = await checkRateLimit(db, `snake_start:${tgUser.telegramId}`, 20, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many Snake game sessions started. Please wait.');
  }
  const sessionId =
    typeof body.sessionId === 'string' && /^snake_[a-zA-Z0-9_-]{6,64}$/.test(body.sessionId)
      ? body.sessionId
      : `snake_${now}_${crypto.randomUUID().slice(0, 8)}`;

  await db
    .prepare(
      `INSERT INTO snake_sessions (
        session_id, telegram_id, eaten_count, total_reward_units, status, last_eaten_at, created_at, updated_at
      ) VALUES (?, ?, 0, 0, 'active', 0, ?, ?)
      ON CONFLICT(session_id) DO NOTHING`
    )
    .bind(sessionId, tgUser.telegramId, now, now)
    .run();

  return json({
    ok: true,
    sessionId,
    currentReward: fromUnits(getSnakeDiamondRewardUnits(0)),
  });
}
