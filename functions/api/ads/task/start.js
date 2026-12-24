import { errorJson, getServerDayString, json } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { TASKS_META } from '../../../_lib/units.js';

async function getCooldownStatus(db, telegramId, now) {
  const row = await db
    .prepare(
      `SELECT completed_at FROM ad_sessions
       WHERE telegram_id = ? AND task_id = 'adsgram_task' AND status = 'completed'
       ORDER BY completed_at DESC
       LIMIT 1`
    )
    .bind(telegramId)
    .first();

  const lastCompletedAt = Number(row?.completed_at || 0);
  const cooldownMs = TASKS_META.adsgram_task.cooldownMs;
  const cooldownEndsAt = lastCompletedAt > 0 ? lastCompletedAt + cooldownMs : 0;
  const remainingMs = Math.max(0, cooldownEndsAt - now);
  return {
    lastCompletedAt,
    cooldownEndsAt,
    remainingMs,
    onCooldown: remainingMs > 0,
  };
}

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, env, tgUser } = auth;
  const now = Date.now();
  const status = await getCooldownStatus(db, tgUser.telegramId, now);
  const verificationConfigured = Boolean(
    typeof env?.ADSGRAM_REWARD_SECRET === 'string' && env.ADSGRAM_REWARD_SECRET.trim()
  );

  return json({
    ok: true,
    blockId: 'task-67559',
    verificationConfigured,
    reward: TASKS_META.adsgram_task.rewardPerTask,
    cooldownMs: TASKS_META.adsgram_task.cooldownMs,
    ...status,
  });
}

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, env, tgUser } = auth;
  const hasRewardSecret = Boolean(
    typeof env?.ADSGRAM_REWARD_SECRET === 'string' && env.ADSGRAM_REWARD_SECRET.trim()
  );
  if (!hasRewardSecret) {
    return errorJson(
      'ADSGRAM_VERIFICATION_UNAVAILABLE',
      'Server-side task verification is not configured yet.',
      503
    );
  }

  const now = Date.now();
  const today = getServerDayString();

  const rl = await checkRateLimit(db, `adsgram_task_start:${tgUser.telegramId}`, 20, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many task requests. Please wait.');
  }

  const status = await getCooldownStatus(db, tgUser.telegramId, now);
  if (status.onCooldown) {
    return errorJson(
      'TASK_COOLDOWN',
      'Task is on cooldown. Please wait before starting another task.',
      429,
      {
        cooldownEndsAt: status.cooldownEndsAt,
        remainingMs: status.remainingMs,
      }
    );
  }

  const nonce = `adtask_${now}_${crypto.randomUUID()}`;
  await db
    .prepare(
      `INSERT INTO ad_sessions (nonce, telegram_id, task_id, started_at, status, claim_date)
       VALUES (?, ?, 'adsgram_task', ?, 'started', ?)`
    )
    .bind(nonce, tgUser.telegramId, now, today)
    .run();

  return json({
    ok: true,
    nonce,
    blockId: 'task-67559',
    reward: TASKS_META.adsgram_task.rewardPerTask,
    cooldownMs: TASKS_META.adsgram_task.cooldownMs,
    onCooldown: false,
    cooldownEndsAt: 0,
    remainingMs: 0,
  });
}
