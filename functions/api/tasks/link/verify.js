import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { creditUserBalance } from '../../../_lib/ledger.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { TASKS_META, toUnits } from '../../../_lib/units.js';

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
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  const awayObserved = Boolean(body.awayObserved);

  if ((taskId !== 'link_1' && taskId !== 'link_2') || !sessionId) {
    return errorJson('INVALID_PARAMS', 'Invalid task or session ID.', 400);
  }

  const meta = TASKS_META[taskId];
  if (!meta || meta.enabled === false) {
    return errorJson('TASK_DISABLED', 'This task is temporarily unavailable.', 410);
  }
  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `link_verify:${tgUser.telegramId}`, 20, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl);
  }

  const today = getServerDayString();

  const sessionRow = await db
    .prepare('SELECT * FROM link_verifications WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  if (!sessionRow || sessionRow.task_id !== taskId) {
    return errorJson('SESSION_NOT_FOUND', 'Verification session not found.', 404);
  }

  if (sessionRow.claimed) {
    return errorJson('ALREADY_CLAIMED', 'Task reward already claimed.', 409);
  }

  const elapsed = now - Number(sessionRow.started_at);
  const requiredMs = Number(sessionRow.required_duration_ms || meta.waitSeconds * 1000);

  if (!awayObserved) {
    await db
      .prepare("UPDATE link_verifications SET status = 'interrupted' WHERE session_id = ?")
      .bind(sessionId)
      .run();
    return errorJson('INTERRUPTED', 'Destination link was not kept active outside the app.', 400);
  }

  if (elapsed < requiredMs) {
    await db
      .prepare("UPDATE link_verifications SET status = 'interrupted', away_observed = 1 WHERE session_id = ?")
      .bind(sessionId)
      .run();
    return errorJson('TOO_EARLY', 'Returned before completing the required 30 seconds.', 400);
  }

  const claimDate = sessionRow.claim_date || today;
  const completionKey = `link:${taskId}:${claimDate}`;
  const rewardUnits = toUnits(meta.reward);

  const claimRes = await db
    .prepare(
      `UPDATE link_verifications
       SET status = 'completed', away_observed = 1, verified_at = ?, claimed = 1
       WHERE session_id = ? AND telegram_id = ? AND claimed = 0`
    )
    .bind(now, sessionId, tgUser.telegramId)
    .run();

  if (Number(claimRes?.meta?.changes || 0) !== 1) {
    return errorJson('ALREADY_CLAIMED', 'Link verification already claimed.', 409);
  }

  let creditRes;
  try {
    creditRes = await creditUserBalance(db, {
      telegramId: tgUser.telegramId,
      amountUnits: rewardUnits,
      source: 'task',
      description: 'Task: Open Link',
      idempotencyKey: `task:${tgUser.telegramId}:${completionKey}`,
      bypassDailyLimit: true,
      extraStatements: [
        db
          .prepare(
            `INSERT INTO task_completions (telegram_id, task_id, completion_key, reward_units, claim_date, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .bind(tgUser.telegramId, taskId, completionKey, rewardUnits, claimDate, now),
      ],
    });
  } catch (err) {
    await db
      .prepare(
        `UPDATE link_verifications
         SET status = 'verifying', verified_at = NULL, claimed = 0
         WHERE session_id = ? AND telegram_id = ? AND claimed = 1`
      )
      .bind(sessionId, tgUser.telegramId)
      .run()
      .catch(() => {});
    throw err;
  }

  if (!creditRes.ok) {
    if (creditRes.error === 'DUPLICATE_CLAIM') {
      return errorJson('ALREADY_COMPLETED', 'Link task already credited today.', 409);
    }
    return errorJson('CREDIT_FAILED', 'Unable to credit task reward.', 400);
  }

  return json({
    ok: true,
    taskId,
    reward: meta.reward,
    balance: creditRes.balance,
    balanceUnits: creditRes.balanceUnits,
  });
}
