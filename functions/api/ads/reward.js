import { errorJson, getServerDayString, json, readJsonBody } from '../../_lib/response.js';
import { authenticateRequest, verifyHmacSha256Hex } from '../../_lib/telegramAuth.js';
import { creditUserBalance } from '../../_lib/ledger.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { TASKS_META, toUnits } from '../../_lib/units.js';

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
  if (!env.AD_POSTBACK_SECRET || !String(env.AD_POSTBACK_SECRET).trim()) {
    return errorJson(
      'AD_VERIFICATION_UNCONFIGURED',
      'Rewarded ad server-side postback verification is not configured.',
      503
    );
  }

  const now = Date.now();
  const rl = await checkRateLimit(db, `ad_reward:${tgUser.telegramId}`, 15, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many ad reward requests. Please wait.');
  }

  const nonce = typeof body.nonce === 'string' ? body.nonce.trim() : '';
  if (!nonce) {
    return errorJson('MISSING_NONCE', 'Ad session nonce is required.', 400);
  }

  // Always require and verify HMAC signature when AD_POSTBACK_SECRET is configured
  const postbackSig =
    typeof body.postbackSignature === 'string' ? body.postbackSignature.trim() : '';
  if (!postbackSig) {
    return errorJson('MISSING_AD_SIGNATURE', 'Server-signed ad verification signature is required.', 403);
  }
  const sigValid = await verifyHmacSha256Hex(
    env.AD_POSTBACK_SECRET,
    `${tgUser.telegramId}:${nonce}`,
    postbackSig
  );
  if (!sigValid) {
    return errorJson('INVALID_AD_SIGNATURE', 'Invalid ad verification signature.', 403);
  }

  const today = getServerDayString();

  const session = await db
    .prepare('SELECT * FROM ad_sessions WHERE nonce = ? AND telegram_id = ? LIMIT 1')
    .bind(nonce, tgUser.telegramId)
    .first();

  if (!session) {
    return errorJson('AD_SESSION_NOT_FOUND', 'Ad session not found.', 404);
  }
  if (session.status !== 'started') {
    return errorJson('DUPLICATE_AD_REWARD', 'Ad reward already credited.', 409);
  }

  if (now - Number(session.started_at) < TASKS_META.watch_ads.minDurationMs) {
    return errorJson('AD_TOO_SHORT', 'Ad view duration requirement not met.', 400);
  }

  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM ad_sessions
       WHERE telegram_id = ? AND claim_date = ? AND status = 'completed'`
    )
    .bind(tgUser.telegramId, session.claim_date || today)
    .first();

  const watchedSoFar = Number(countRow?.cnt || 0);
  if (watchedSoFar >= TASKS_META.watch_ads.maxPerDay) {
    return errorJson('DAILY_AD_LIMIT', 'Maximum daily ads already watched.', 400);
  }

  const rewardDiamonds = TASKS_META.watch_ads.rewardPerAd;
  const rewardUnits = toUnits(rewardDiamonds);

  const lockRes = await db
    .prepare(
      `UPDATE ad_sessions
       SET status = 'completed', completed_at = ?, reward_units = ?
       WHERE nonce = ? AND telegram_id = ? AND status = 'started'`
    )
    .bind(now, rewardUnits, nonce, tgUser.telegramId)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('DUPLICATE_AD_REWARD', 'Ad reward already claimed.', 409);
  }

  const nextWatched = watchedSoFar + 1;
  const completionKey = `ad:watch_ads:${session.claim_date || today}:${nextWatched}`;

  let creditRes;
  try {
    creditRes = await creditUserBalance(db, {
      telegramId: tgUser.telegramId,
      amountUnits: rewardUnits,
      source: 'ad',
      description: 'Watch Ad & Earn',
      idempotencyKey: `ad:${nonce}`,
      bypassDailyLimit: true,
      extraStatements: [
        db
          .prepare('UPDATE users SET ads_watched = ads_watched + 1, updated_at = CURRENT_TIMESTAMP WHERE telegram_id = ?')
          .bind(tgUser.telegramId),
        db
          .prepare(
            `INSERT OR IGNORE INTO task_completions (telegram_id, task_id, completion_key, reward_units, claim_date, created_at)
             VALUES (?, 'watch_ads', ?, ?, ?, ?)`
          )
          .bind(tgUser.telegramId, completionKey, rewardUnits, session.claim_date || today, now),
      ],
    });
  } catch (err) {
    // Roll back ad_sessions lock on transient DB error so valid completed ad view is not lost
    await db
      .prepare(
        `UPDATE ad_sessions SET status = 'started', completed_at = NULL, reward_units = 0
         WHERE nonce = ? AND telegram_id = ? AND status = 'completed'`
      )
      .bind(nonce, tgUser.telegramId)
      .run()
      .catch(() => {});
    throw err;
  }

  if (!creditRes.ok) {
    if (creditRes.error === 'DUPLICATE_CLAIM') {
      return errorJson('DUPLICATE_AD_REWARD', 'Ad reward already claimed.', 409);
    }
    return errorJson('AD_CREDIT_FAILED', 'Unable to credit ad reward.', 400);
  }

  return json({
    ok: true,
    watchedToday: nextWatched,
    maxPerDay: TASKS_META.watch_ads.maxPerDay,
    reward: rewardDiamonds,
    balance: creditRes.balance,
    balanceUnits: creditRes.balanceUnits,
  });
}
