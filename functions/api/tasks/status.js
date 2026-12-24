import { getServerDayString, json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { TASKS_META } from '../../_lib/units.js';

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, env, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `tasks_status:${tgUser.telegramId}`, 40, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl);
  }

  const today = getServerDayString();
  const postbackConfigured = Boolean(
    env?.AD_POSTBACK_SECRET && String(env.AD_POSTBACK_SECRET).trim()
  );

  const [completionsRes, linksRes, adsCountRow] = await Promise.all([
    db
      .prepare('SELECT task_id, completion_key FROM task_completions WHERE telegram_id = ? AND claim_date = ?')
      .bind(tgUser.telegramId, today)
      .all(),
    db
      .prepare('SELECT * FROM link_verifications WHERE telegram_id = ? AND claim_date = ? ORDER BY started_at DESC')
      .bind(tgUser.telegramId, today)
      .all(),
    db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM ad_sessions
         WHERE telegram_id = ? AND task_id = 'watch_ads' AND claim_date = ? AND status = 'completed'`
      )
      .bind(tgUser.telegramId, today)
      .first(),
  ]);

  const completions = Array.isArray(completionsRes?.results) ? completionsRes.results : [];
  const links = Array.isArray(linksRes?.results) ? linksRes.results : [];

  const bonusKey = `bonus:${today}`;
  const bonusClaimed = completions.some((c) => c.completion_key === bonusKey);

  // Required active daily tasks: Play Snake + Watch Ad (1/1)
  const requiredKeys = [`snake:play_snake:${today}`, `ad:watch_ads:${today}:1`];
  const completionKeySet = new Set(completions.map((c) => c.completion_key));
  const completedRequiredKeys = requiredKeys.filter((k) => completionKeySet.has(k));

  const linkMap = {};
  for (const row of links) {
    if (!linkMap[row.task_id]) {
      linkMap[row.task_id] = {
        sessionId: row.session_id,
        taskId: row.task_id,
        url: row.url,
        startedAt: Number(row.started_at),
        requiredDuration: Number(row.required_duration_ms),
        status: row.status,
        awayObserved: Boolean(row.away_observed),
        completed: Boolean(row.claimed),
        rewardClaimed: Boolean(row.claimed),
      };
    }
  }

  return json({
    ok: true,
    date: today,
    tasks: {
      link_1: linkMap.link_1 || null,
      link_2: linkMap.link_2 || null,
      watch_ads: {
        watched: Math.min(TASKS_META.watch_ads.maxPerDay, Number(adsCountRow?.cnt || 0)),
        maxPerDay: TASKS_META.watch_ads.maxPerDay,
        rewardPerAd: TASKS_META.watch_ads.rewardPerAd,
        verificationConfigured: true,
        postbackConfigured,
      },
    },
    chest: {
      date: today,
      completedCount: Math.min(TASKS_META.bonus.requiredTasks, completedRequiredKeys.length),
      targetCount: TASKS_META.bonus.requiredTasks,
      rewardAmount: TASKS_META.bonus.reward,
      unlocked: !bonusClaimed && completedRequiredKeys.length >= TASKS_META.bonus.requiredTasks,
      claimed: bonusClaimed,
      countedEventIds: completedRequiredKeys,
    },
  });
}
