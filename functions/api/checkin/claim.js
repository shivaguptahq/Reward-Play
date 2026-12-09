import { errorJson, getServerDayString, json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { creditUserBalance } from '../../_lib/ledger.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { CHECKIN_REWARDS, toUnits } from '../../_lib/units.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `checkin:${tgUser.telegramId}`, 10, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many check-in attempts. Please wait.');
  }

  const today = getServerDayString();

  const existingRes = await db
    .prepare('SELECT day_number, claim_date FROM checkin_claims WHERE telegram_id = ? ORDER BY day_number ASC')
    .bind(tgUser.telegramId)
    .all();

  const existing = Array.isArray(existingRes?.results) ? existingRes.results : [];
  const claimedDays = existing.map((r) => Number(r.day_number));

  if (existing.some((r) => r.claim_date === today)) {
    return errorJson('ALREADY_CLAIMED_TODAY', 'Daily check-in already claimed today.', 409);
  }

  let nextDay = null;
  for (let d = 1; d <= CHECKIN_REWARDS.length; d++) {
    if (!claimedDays.includes(d)) {
      nextDay = d;
      break;
    }
  }

  if (nextDay === null) {
    return errorJson('ALL_DAYS_CLAIMED', 'All 7 check-in days are already claimed.', 400);
  }

  const rewardDiamonds = CHECKIN_REWARDS[nextDay - 1];
  const rewardUnits = toUnits(rewardDiamonds);

  // Single atomic D1 batch: checkin_claims insert + transactions insert + users balance increment
  const creditRes = await creditUserBalance(db, {
    telegramId: tgUser.telegramId,
    amountUnits: rewardUnits,
    source: 'checkin',
    description: `Daily check-in Day ${nextDay}`,
    idempotencyKey: `checkin:${tgUser.telegramId}:day_${nextDay}`,
    bypassDailyLimit: true,
    extraStatements: [
      db
        .prepare(
          `INSERT INTO checkin_claims (telegram_id, day_number, claim_date, reward_units, created_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .bind(tgUser.telegramId, nextDay, today, rewardUnits, now),
    ],
  });

  if (!creditRes.ok) {
    if (creditRes.error === 'DUPLICATE_CLAIM') {
      return errorJson('ALREADY_CLAIMED', 'Daily check-in already claimed.', 409);
    }
    return errorJson('CLAIM_FAILED', 'Unable to credit check-in reward.', 400);
  }

  const nextClaimedDays = [...claimedDays, nextDay].sort((a, b) => a - b);

  return json({
    ok: true,
    claimedDay: nextDay,
    reward: rewardDiamonds,
    balance: creditRes.balance,
    balanceUnits: creditRes.balanceUnits,
    checkIn: {
      claimedDays: nextClaimedDays,
      streak: nextClaimedDays.length,
      lastDate: today,
    },
  });
}
