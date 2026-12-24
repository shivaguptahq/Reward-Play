// Server-to-server AdsGram Reward URL callback (HTTP GET, HTTPS only).
// AdsGram replaces [userId] with the user's Telegram numeric ID and does not send an HMAC signature.
// Protection: shared secret token in query string (`secret`) checked in constant time against env.ADSGRAM_REWARD_SECRET.
// Fails closed (503) if ADSGRAM_REWARD_SECRET is missing or blank.
//
// Configure in AdsGram Partner Dashboard:
// - Rewarded (67529): https://reward-play.pages.dev/api/adsgram/reward?userid=[userId]&type=watch_ads&secret=<YOUR_SECRET>
// - Task (task-67559): https://reward-play.pages.dev/api/adsgram/reward?userid=[userId]&type=adsgram_task&secret=<YOUR_SECRET>

import { errorJson, getServerDayString, json } from '../../_lib/response.js';
import { timingSafeEqualStrings } from '../../_lib/telegramAuth.js';
import { creditUserBalance } from '../../_lib/ledger.js';
import { TASKS_META, toUnits } from '../../_lib/units.js';

const TELEGRAM_ID_REGEX = /^\d{4,20}$/;
const PENDING_SESSION_TTL_MS = 10 * 60 * 1000;

export async function onRequestGet(context) {
  const { env, request } = context;
  const db = env?.DB;
  if (!db) {
    return errorJson('DB_UNAVAILABLE', 'Database binding is missing.', 500);
  }

  const configuredSecret =
    typeof env?.ADSGRAM_REWARD_SECRET === 'string' ? env.ADSGRAM_REWARD_SECRET.trim() : '';
  if (!configuredSecret) {
    return errorJson(
      'ADSGRAM_SECRET_MISSING',
      'AdsGram server verification secret is not configured.',
      503
    );
  }

  const url = new URL(request.url);
  const providedSecret = (url.searchParams.get('secret') || '').trim();
  if (!providedSecret || !timingSafeEqualStrings(providedSecret, configuredSecret)) {
    return errorJson('INVALID_CALLBACK_SECRET', 'Forbidden.', 403);
  }

  const telegramId = (url.searchParams.get('userid') || url.searchParams.get('userId') || '').trim();
  if (!TELEGRAM_ID_REGEX.test(telegramId)) {
    return errorJson('INVALID_USER_ID', 'Valid numeric userid is required.', 400);
  }

  const rawType = (url.searchParams.get('type') || 'watch_ads').trim();
  const taskType = rawType === 'adsgram_task' ? 'adsgram_task' : 'watch_ads';
  const now = Date.now();
  const minStartedAt = now - PENDING_SESSION_TTL_MS;

  // Must match an active server-issued session started by this user within the last 10 minutes
  const session = await db
    .prepare(
      `SELECT * FROM ad_sessions
       WHERE telegram_id = ? AND task_id = ? AND status = 'started' AND started_at >= ?
       ORDER BY started_at DESC
       LIMIT 1`
    )
    .bind(telegramId, taskType, minStartedAt)
    .first();

  if (!session) {
    return errorJson(
      'NO_PENDING_AD_SESSION',
      'No pending ad session found for this user.',
      404
    );
  }

  const claimDate = session.claim_date || getServerDayString(new Date(now));

  if (taskType === 'adsgram_task') {
    const cooldownMs = TASKS_META.adsgram_task.cooldownMs;
    const lastRow = await db
      .prepare(
        `SELECT completed_at FROM ad_sessions
         WHERE telegram_id = ? AND task_id = 'adsgram_task' AND status = 'completed'
         ORDER BY completed_at DESC
         LIMIT 1`
      )
      .bind(telegramId)
      .first();

    const lastCompletedAt = Number(lastRow?.completed_at || 0);
    if (lastCompletedAt > 0 && now - lastCompletedAt < cooldownMs) {
      return errorJson('TASK_COOLDOWN', 'Task is on cooldown.', 429);
    }

    const rewardDiamonds = TASKS_META.adsgram_task.rewardPerTask;
    const rewardUnits = toUnits(rewardDiamonds);

    const lockRes = await db
      .prepare(
        `UPDATE ad_sessions
         SET status = 'completed', completed_at = ?, reward_units = ?
         WHERE nonce = ? AND telegram_id = ? AND task_id = 'adsgram_task' AND status = 'started'`
      )
      .bind(now, rewardUnits, session.nonce, telegramId)
      .run();

    if (Number(lockRes?.meta?.changes || 0) !== 1) {
      return errorJson('DUPLICATE_TASK_REWARD', 'Task reward already credited.', 409);
    }

    const revertLock = async () => {
      await db
        .prepare(
          `UPDATE ad_sessions SET status = 'started', completed_at = NULL, reward_units = 0
           WHERE nonce = ? AND telegram_id = ? AND status = 'completed'`
        )
        .bind(session.nonce, telegramId)
        .run()
        .catch(() => {});
    };

    try {
      const creditRes = await creditUserBalance(db, {
        telegramId,
        amountUnits: rewardUnits,
        source: 'ad_task',
        description: 'Complete Task to Earn',
        idempotencyKey: `adsgram_task:${telegramId}:${session.nonce}`,
        bypassDailyLimit: true,
        extraStatements: [
          db
            .prepare(
              `INSERT INTO task_completions (telegram_id, task_id, completion_key, reward_units, claim_date, created_at)
               VALUES (?, 'adsgram_task', ?, ?, ?, ?)`
            )
            .bind(telegramId, `adsgram_task:${session.nonce}`, rewardUnits, claimDate, now),
        ],
      });
      if (!creditRes.ok) {
        await revertLock();
        return errorJson('TASK_CREDIT_FAILED', 'Unable to credit task reward.', 400);
      }
      return json({
        ok: true,
        credited: true,
        type: 'adsgram_task',
        nonce: session.nonce,
        reward: rewardDiamonds,
      });
    } catch (err) {
      await revertLock();
      const msg = String(err?.message || '');
      if (msg.includes('UNIQUE') || msg.includes('PRIMARY')) {
        return errorJson('DUPLICATE_TASK_REWARD', 'Task reward already credited.', 409);
      }
      throw err;
    }
  }

  // watch_ads (Rewarded block 67529)
  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM ad_sessions
       WHERE telegram_id = ? AND task_id = 'watch_ads' AND claim_date = ? AND status = 'completed'`
    )
    .bind(telegramId, claimDate)
    .first();

  const watchedSoFar = Number(countRow?.cnt || 0);
  if (watchedSoFar >= TASKS_META.watch_ads.maxPerDay) {
    return errorJson('DAILY_AD_LIMIT', 'Daily ad limit reached.', 400);
  }

  const rewardDiamonds = TASKS_META.watch_ads.rewardPerAd;
  const rewardUnits = toUnits(rewardDiamonds);

  const lockRes = await db
    .prepare(
      `UPDATE ad_sessions
       SET status = 'completed', completed_at = ?, reward_units = ?
       WHERE nonce = ? AND telegram_id = ? AND task_id = 'watch_ads' AND status = 'started'`
    )
    .bind(now, rewardUnits, session.nonce, telegramId)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('DUPLICATE_AD_REWARD', 'Ad reward already credited.', 409);
  }

  const nextWatched = watchedSoFar + 1;
  const completionKey = `ad:watch_ads:${claimDate}:${nextWatched}`;

  const revertLock = async () => {
    await db
      .prepare(
        `UPDATE ad_sessions SET status = 'started', completed_at = NULL, reward_units = 0
         WHERE nonce = ? AND telegram_id = ? AND status = 'completed'`
      )
      .bind(session.nonce, telegramId)
      .run()
      .catch(() => {});
  };

  try {
    const creditRes = await creditUserBalance(db, {
      telegramId,
      amountUnits: rewardUnits,
      source: 'ad',
      description: 'Watch Ad & Earn',
      idempotencyKey: `ad:${telegramId}:${claimDate}:${nextWatched}`,
      bypassDailyLimit: true,
      extraStatements: [
        db
          .prepare(
            'UPDATE users SET ads_watched = ads_watched + 1, updated_at = CURRENT_TIMESTAMP WHERE telegram_id = ?'
          )
          .bind(telegramId),
        db
          .prepare(
            `INSERT INTO task_completions (telegram_id, task_id, completion_key, reward_units, claim_date, created_at)
             VALUES (?, 'watch_ads', ?, ?, ?, ?)`
          )
          .bind(telegramId, completionKey, rewardUnits, claimDate, now),
      ],
    });
    if (!creditRes.ok) {
      await revertLock();
      return errorJson('AD_CREDIT_FAILED', 'Unable to credit ad reward.', 400);
    }
    return json({
      ok: true,
      credited: true,
      type: 'watch_ads',
      nonce: session.nonce,
      reward: rewardDiamonds,
      watchedToday: nextWatched,
    });
  } catch (err) {
    await revertLock();
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') || msg.includes('PRIMARY')) {
      return errorJson('DAILY_AD_LIMIT', 'Daily ad limit already reached.', 409);
    }
    throw err;
  }
}
