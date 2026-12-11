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
  const hasPostbackSecret = Boolean(
    env?.AD_POSTBACK_SECRET && String(env.AD_POSTBACK_SECRET).trim()
  );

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

  // If AD_POSTBACK_SECRET is configured, require & verify HMAC signature strictly.
  // Note: Monetag client SDK (`show_12452964()`) does not emit client-side cryptographic postback tokens;
  // when used without AD_POSTBACK_SECRET, server-side nonces, dwell timing, rate limits, unique daily locks,
  // and atomic D1 transactions enforce daily limits & anti-abuse protection.
  if (hasPostbackSecret) {
    const postbackSig =
      typeof body.postbackSignature === 'string' ? body.postbackSignature.trim() : '';
    if (!postbackSig) {
      return errorJson(
        'MISSING_AD_SIGNATURE',
        'Server-signed ad verification signature is required.',
        403
      );
    }
    const sigValid = await verifyHmacSha256Hex(
      env.AD_POSTBACK_SECRET,
      `${tgUser.telegramId}:${nonce}`,
      postbackSig
    );
    if (!sigValid) {
      return errorJson('INVALID_AD_SIGNATURE', 'Invalid ad verification signature.', 403);
    }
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

  const claimDate = session.claim_date || today;
  if (now - Number(session.started_at) < TASKS_META.watch_ads.minDurationMs) {
    return errorJson('AD_TOO_SHORT', 'Ad view duration requirement not met.', 400);
  }

  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM ad_sessions
       WHERE telegram_id = ? AND claim_date = ? AND status = 'completed'`
    )
    .bind(tgUser.telegramId, claimDate)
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
  const completionKey = `ad:watch_ads:${claimDate}:${nextWatched}`;

  const revertSessionLock = async () => {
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
      source: 'ad',
      description: 'Watch Ad & Earn',
      idempotencyKey: `ad:${tgUser.telegramId}:${claimDate}:${nextWatched}`,
      bypassDailyLimit: true,
      extraStatements: [
        db
          .prepare(
            'UPDATE users SET ads_watched = ads_watched + 1, updated_at = CURRENT_TIMESTAMP WHERE telegram_id = ?'
          )
          .bind(tgUser.telegramId),
        db
          .prepare(
            `INSERT INTO task_completions (telegram_id, task_id, completion_key, reward_units, claim_date, created_at)
             VALUES (?, 'watch_ads', ?, ?, ?, ?)`
          )
          .bind(tgUser.telegramId, completionKey, rewardUnits, claimDate, now),
      ],
    });
  } catch (err) {
    await revertSessionLock();
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') || msg.includes('PRIMARY')) {
      return errorJson('DAILY_AD_LIMIT', 'Daily ad limit already reached today.', 409);
    }
    throw err;
  }

  if (!creditRes.ok) {
    await revertSessionLock();
    if (creditRes.error === 'DUPLICATE_CLAIM') {
      return errorJson('DAILY_AD_LIMIT', 'Daily ad limit already reached today.', 409);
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
