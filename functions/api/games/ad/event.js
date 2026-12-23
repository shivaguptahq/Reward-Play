import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { getDailyCountersForUser, loadGameConfigs, safeJsonParse } from '../../../_lib/gamePlatform.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const { db, tgUser } = auth;
  const now = Date.now();
  const dayUtc = getServerDayString(new Date(now));

  const gameId = typeof body.gameId === 'string' ? body.gameId.trim() : 'platform';
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : null;
  const placement = typeof body.placement === 'string' ? body.placement.trim().slice(0, 40) : 'unknown';
  const format = typeof body.format === 'string' ? body.format.trim().slice(0, 32) : 'interstitial';
  const status = typeof body.status === 'string' ? body.status.trim().slice(0, 24) : 'offered';
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 120) : '';

  const eventId = crypto.randomUUID ? crypto.randomUUID() : `adev_${now}_${Math.floor(Math.random() * 1e6)}`;

  const stmts = [
    db
      .prepare(
        `INSERT INTO ad_events (id, telegram_id, session_id, game_id, placement, format, status, day_utc, reason, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(eventId, tgUser.telegramId, sessionId, gameId, placement, format, status, dayUtc, reason, now, now),
    db
      .prepare(
        `INSERT INTO analytics_events (telegram_id, event_name, game_id, session_id, meta_json, day_utc, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        tgUser.telegramId,
        `ad_${status}`,
        gameId,
        sessionId,
        JSON.stringify({ placement, format, reason }),
        dayUtc,
        now
      ),
  ];

  // If completed a non-double gameplay ad (pregame boost, revive, 50:50 lifeline), track daily placement count
  if (status === 'completed' && placement !== 'result_double' && placement !== 'day_double' && placement !== 'victory_double') {
    const configs = await loadGameConfigs(db);
    const { counters } = await getDailyCountersForUser(db, tgUser.telegramId, dayUtc);
    const gameCounter = counters[gameId] || { adCounts: {} };
    const nextAdCounts = { ...(gameCounter.adCounts || {}) };
    const limit = Number(configs[gameId]?.adLimits?.[placement] ?? 3);
    const current = Number(nextAdCounts[placement] || 0);
    if (current < limit) {
      nextAdCounts[placement] = current + 1;
      stmts.push(
        db
          .prepare(
            `INSERT INTO daily_counters (telegram_id, day_utc, scope, diamonds_earned_units, rewarded_sessions, ad_counts_json, updated_at)
             VALUES (?, ?, ?, 0, 0, ?, ?)
             ON CONFLICT(telegram_id, day_utc, scope) DO UPDATE SET
               ad_counts_json = excluded.ad_counts_json,
               updated_at = excluded.updated_at`
          )
          .bind(tgUser.telegramId, dayUtc, gameId, JSON.stringify(nextAdCounts), now)
      );
    }
    // If revive or pregame boost used on active session, mark session as boosted
    if (sessionId) {
      if (placement === 'defeat_revive' || placement === 'caught_revive') {
        stmts.push(
          db
            .prepare(
              `UPDATE game_sessions SET ad_revives_used = ad_revives_used + 1, boosted = 1 WHERE session_id = ? AND telegram_id = ?`
            )
            .bind(sessionId, tgUser.telegramId)
        );
      } else {
        stmts.push(
          db
            .prepare(`UPDATE game_sessions SET boosted = 1 WHERE session_id = ? AND telegram_id = ?`)
            .bind(sessionId, tgUser.telegramId)
        );
      }
    }
  }

  await db.batch(stmts);
  return json({ ok: true, eventId, status });
}
