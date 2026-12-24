// Read-only verification endpoint for Watch Ad & Earn.
// NEVER credits diamonds directly from client calls.
// Diamonds are credited strictly by GET /api/adsgram/reward after AdsGram confirms completion.

import { errorJson, getServerDayString, json, readJsonBody } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { TASKS_META, fromUnits } from '../../_lib/units.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const { db, env, tgUser, userRow } = auth;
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
  const rl = await checkRateLimit(db, `ad_reward_check:${tgUser.telegramId}`, 40, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many ad verification requests. Please wait.');
  }

  const nonce = typeof body.nonce === 'string' ? body.nonce.trim() : '';
  if (!nonce) {
    return errorJson('MISSING_NONCE', 'Ad session nonce is required.', 400);
  }

  const session = await db
    .prepare(
      `SELECT * FROM ad_sessions
       WHERE nonce = ? AND telegram_id = ? AND task_id = 'watch_ads'
       LIMIT 1`
    )
    .bind(nonce, tgUser.telegramId)
    .first();

  if (!session) {
    return errorJson('AD_SESSION_NOT_FOUND', 'Ad session not found.', 404);
  }

  if (session.status !== 'completed') {
    return json(
      {
        ok: false,
        pending: true,
        code: 'AWAITING_ADSGRAM_CALLBACK',
        message: 'Waiting for AdsGram server verification.',
      },
      202
    );
  }

  const claimDate = session.claim_date || getServerDayString();
  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM ad_sessions
       WHERE telegram_id = ? AND task_id = 'watch_ads' AND claim_date = ? AND status = 'completed'`
    )
    .bind(tgUser.telegramId, claimDate)
    .first();

  const watchedToday = Number(countRow?.cnt || 0);
  return json({
    ok: true,
    verified: true,
    watchedToday,
    maxPerDay: TASKS_META.watch_ads.maxPerDay,
    reward: TASKS_META.watch_ads.rewardPerAd,
    balance: fromUnits(userRow.balance || 0),
    balanceUnits: Number(userRow.balance || 0),
  });
}
