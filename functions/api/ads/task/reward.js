import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest, verifyHmacSha256Hex } from '../../../_lib/telegramAuth.js';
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

  const { db, env, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `adsgram_task_reward:${tgUser.telegramId}`, 15, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many task reward requests. Please wait.');
  }

  const nonce = typeof body.nonce === 'string' ? body.nonce.trim() : '';
  if (!nonce) {
    return errorJson('MISSING_NONCE', 'Task session nonce is required.', 400);
  }

  const hasPostbackSecret = Boolean(
    env?.AD_POSTBACK_SECRET && String(env.AD_POSTBACK_SECRET).trim()
  );
  if (hasPostbackSecret) {
    const postbackSig =
      typeof body.postbackSignature === 'string' ? body.postbackSignature.trim() : '';
    if (!postbackSig) {
      return errorJson(
        'MISSING_AD_SIGNATURE',
        'Server-signed task verification signature is required.',
        403
      );
    }
    const sigValid = await verifyHmacSha256Hex(
      env.AD_POSTBACK_SECRET,
      `${tgUser.telegramId}:${nonce}`,
      postbackSig
    );
    if (!sigValid) {
      return errorJson('INVALID_AD_SIGNATURE', 'Invalid task verification signature.', 403);
    }
  }

  const session = await db
    .prepare(
      `SELECT * FROM ad_sessions
       WHERE nonce = ? AND telegram_id = ? AND task_id = 'adsgram_task'
       LIMIT 1`
    )
    .bind(nonce, tgUser.telegramId)
    .first();

  if (!session) {
    return errorJson('TASK_SESSION_NOT_FOUND', 'Task session not found.', 404);
  }
  if (session.status !== 'started') {
    return errorJson('DUPLICATE_TASK_REWARD', 'Task reward already credited.', 409);
  }

  if (now - Number(session.started_at) < TASKS_META.adsgram_task.minDurationMs) {
    return errorJson('TASK_TOO_SHORT', 'Task completion duration requirement not met.', 400);
  }

  // Enforce strict 30-minute server-side cooldown across all completed AdsGram tasks
  const cooldownMs = TASKS_META.adsgram_task.cooldownMs;
  const lastRow = await db
    .prepare(
      `SELECT completed_at FROM ad_sessions
       WHERE telegram_id = ? AND task_id = 'adsgram_task' AND status = 'completed'
       ORDER BY completed_at DESC
       LIMIT 1`
    )
    .bind(tgUser.telegramId)
    .first();

  const lastCompletedAt = Number(lastRow?.completed_at || 0);
  if (lastCompletedAt > 0 && now - lastCompletedAt < cooldownMs) {
    const cooldownEndsAt = lastCompletedAt + cooldownMs;
    return errorJson(
      'TASK_COOLDOWN',
      'Task is still on cooldown. Please wait before claiming another.',
      429,
      { cooldownEndsAt, remainingMs: Math.max(0, cooldownEndsAt - now) }
    );
  }

  const rewardDiamonds = TASKS_META.adsgram_task.rewardPerTask;
  const rewardUnits = toUnits(rewardDiamonds);
  const claimDate = session.claim_date || getServerDayString();

  const lockRes = await db
    .prepare(
      `UPDATE ad_sessions
       SET status = 'completed', completed_at = ?, reward_units = ?
       WHERE nonce = ? AND telegram_id = ? AND task_id = 'adsgram_task' AND status = 'started'`
    )
    .bind(now, rewardUnits, nonce, tgUser.telegramId)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('DUPLICATE_TASK_REWARD', 'Task reward already claimed.', 409);
  }

  const revertLock = async () => {
    await db
      .prepare(
        `UPDATE ad_sessions SET status = 'started', completed_at = NULL, reward_units = 0
         WHERE nonce = ? AND telegram_id = ? AND status = 'completed'`
      )
      .bind(nonce, tgUser.telegramId)
      .run()
      .catch(() => {});
  };

  let creditRes;
  try {
    creditRes = await creditUserBalance(db, {
      telegramId: tgUser.telegramId,
      amountUnits: rewardUnits,
      source: 'ad_task',
      description: 'Complete Task to Earn',
      idempotencyKey: `adsgram_task:${tgUser.telegramId}:${nonce}`,
      bypassDailyLimit: true,
      extraStatements: [
        db
          .prepare(
            `INSERT INTO task_completions (telegram_id, task_id, completion_key, reward_units, claim_date, created_at)
             VALUES (?, 'adsgram_task', ?, ?, ?, ?)`
          )
          .bind(tgUser.telegramId, `adsgram_task:${nonce}`, rewardUnits, claimDate, now),
      ],
    });
  } catch (err) {
    await revertLock();
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') || msg.includes('PRIMARY')) {
      return errorJson('DUPLICATE_TASK_REWARD', 'Task reward already claimed.', 409);
    }
    throw err;
  }

  if (!creditRes.ok) {
    await revertLock();
    return errorJson('TASK_CREDIT_FAILED', 'Unable to credit task reward.', 400);
  }

  const cooldownEndsAt = now + cooldownMs;
  return json({
    ok: true,
    reward: rewardDiamonds,
    cooldownEndsAt,
    remainingMs: cooldownMs,
    balance: creditRes.balance,
    balanceUnits: creditRes.balanceUnits,
  });
}
