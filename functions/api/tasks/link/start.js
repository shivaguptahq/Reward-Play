import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { TASKS_META } from '../../../_lib/units.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const taskId = typeof body.taskId === 'string' ? body.taskId.trim() : '';
  if (taskId !== 'link_1' && taskId !== 'link_2') {
    return errorJson('INVALID_TASK', 'Unsupported link task.', 400);
  }

  const meta = TASKS_META[taskId];
  if (!meta || meta.enabled === false) {
    return errorJson('TASK_DISABLED', 'This task is temporarily unavailable.', 410);
  }
  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `link_start:${tgUser.telegramId}`, 20, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl);
  }

  const today = getServerDayString();

  const alreadyClaimed = await db
    .prepare(
      `SELECT 1 FROM task_completions
       WHERE telegram_id = ? AND completion_key = ? LIMIT 1`
    )
    .bind(tgUser.telegramId, `link:${taskId}:${today}`)
    .first();

  if (alreadyClaimed) {
    return errorJson('ALREADY_COMPLETED', 'Link task already completed today.', 409);
  }

  const sessionId =
    typeof body.sessionId === 'string' && /^lv_[a-zA-Z0-9_-]{6,64}$/.test(body.sessionId)
      ? body.sessionId
      : `lv_${now}_${crypto.randomUUID().slice(0, 8)}`;

  const requiredDurationMs = meta.waitSeconds * 1000;

  await db
    .prepare(
      `INSERT INTO link_verifications (
        session_id, telegram_id, task_id, url, started_at, required_duration_ms, away_observed, status, claim_date
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 'verifying', ?)
      ON CONFLICT(session_id) DO NOTHING`
    )
    .bind(sessionId, tgUser.telegramId, taskId, meta.url, now, requiredDurationMs, today)
    .run();

  return json({
    ok: true,
    session: {
      sessionId,
      taskId,
      url: meta.url,
      startedAt: now,
      requiredDuration: requiredDurationMs,
      status: 'verifying',
    },
  });
}
