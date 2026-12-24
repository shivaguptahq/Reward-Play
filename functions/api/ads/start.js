import { errorJson, getServerDayString, json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { TASKS_META } from '../../_lib/units.js';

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
      'Server-side ad verification is not configured yet.',
      503
    );
  }

  const now = Date.now();
  const today = getServerDayString();

  const rl = await checkRateLimit(db, `ad_start:${tgUser.telegramId}`, 15, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many ad requests. Please wait.');
  }

  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM ad_sessions
       WHERE telegram_id = ? AND task_id = 'watch_ads' AND claim_date = ? AND status = 'completed'`
    )
    .bind(tgUser.telegramId, today)
    .first();

  const watchedToday = Number(countRow?.cnt || 0);
  if (watchedToday >= TASKS_META.watch_ads.maxPerDay) {
    return errorJson('DAILY_AD_LIMIT', 'Daily ad limit reached.', 400);
  }

  const nonce = `ad_${now}_${crypto.randomUUID()}`;
  await db
    .prepare(
      `INSERT INTO ad_sessions (nonce, telegram_id, task_id, started_at, status, claim_date)
       VALUES (?, ?, 'watch_ads', ?, 'started', ?)`
    )
    .bind(nonce, tgUser.telegramId, now, today)
    .run();

  return json({
    ok: true,
    nonce,
    provider: 'adsgram_s2s',
    watchedToday,
    maxPerDay: TASKS_META.watch_ads.maxPerDay,
    rewardPerAd: TASKS_META.watch_ads.rewardPerAd,
    minDurationMs: TASKS_META.watch_ads.minDurationMs,
  });
}
