import { errorJson, getServerDayString, json } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { creditUserBalance } from '../../../_lib/ledger.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { TASKS_META, toUnits } from '../../../_lib/units.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `task_bonus:${tgUser.telegramId}`, 10, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl);
  }

  const today = getServerDayString();
  const bonusKey = `bonus:${today}`;
  const requiredTasks = TASKS_META.bonus.requiredTasks;
  const rewardDiamonds = TASKS_META.bonus.reward;
  const rewardUnits = toUnits(rewardDiamonds);

  const completionsRes = await db
    .prepare(
      `SELECT completion_key FROM task_completions
       WHERE telegram_id = ? AND claim_date = ?`
    )
    .bind(tgUser.telegramId, today)
    .all();

  const rows = Array.isArray(completionsRes?.results) ? completionsRes.results : [];
  if (rows.some((r) => r.completion_key === bonusKey)) {
    return errorJson('ALREADY_CLAIMED', 'Daily 5/5 task bonus already claimed today.', 409);
  }

  const eligibleCount = rows.filter((r) => r.completion_key !== bonusKey).length;
  if (eligibleCount < requiredTasks) {
    return errorJson(
      'NOT_ELIGIBLE',
      `Complete ${requiredTasks} eligible tasks before claiming (${eligibleCount}/${requiredTasks}).`,
      400
    );
  }

  const creditRes = await creditUserBalance(db, {
    telegramId: tgUser.telegramId,
    amountUnits: rewardUnits,
    source: 'task',
    description: 'Tasks Reward (5/5 Completed)',
    idempotencyKey: `task:${tgUser.telegramId}:${bonusKey}`,
    bypassDailyLimit: true,
    extraStatements: [
      db
        .prepare(
          `INSERT INTO task_completions (telegram_id, task_id, completion_key, reward_units, claim_date, created_at)
           VALUES (?, 'bonus', ?, ?, ?, ?)`
        )
        .bind(tgUser.telegramId, bonusKey, rewardUnits, today, now),
    ],
  });

  if (!creditRes.ok) {
    if (creditRes.error === 'DUPLICATE_CLAIM') {
      return errorJson('ALREADY_CLAIMED', 'Bonus already claimed today.', 409);
    }
    return errorJson('CLAIM_FAILED', 'Unable to credit bonus reward.', 400);
  }

  return json({
    ok: true,
    reward: rewardDiamonds,
    balance: creditRes.balance,
    balanceUnits: creditRes.balanceUnits,
  });
}
