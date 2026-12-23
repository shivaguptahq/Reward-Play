import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { fromUnits, toUnits } from '../../../_lib/units.js';
import {
  GAME_IDS,
  getDailyCountersForUser,
  getGameProgressRow,
  getUtcWeekKey,
  loadGameConfigs,
} from '../../../_lib/gamePlatform.js';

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
  const rl = await checkRateLimit(db, `game_start:${tgUser.telegramId}`, 45, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many game starts. Please wait a moment.');
  }

  const gameId = typeof body.gameId === 'string' ? body.gameId.trim() : '';
  if (!GAME_IDS.includes(gameId)) {
    return errorJson('INVALID_GAME_ID', 'Unknown game identifier.', 400);
  }

  const configs = await loadGameConfigs(db);
  const gameCfg = configs[gameId];
  if (gameCfg && !gameCfg.enabled) {
    return errorJson('GAME_DISABLED', 'This game is temporarily unavailable.', 403);
  }

  const level = Math.min(200, Math.max(1, Math.floor(Number(body.level || 1))));
  const mode = typeof body.mode === 'string' ? body.mode.trim().slice(0, 32) : 'standard';
  const version = typeof body.version === 'string' ? body.version.trim().slice(0, 24) : '1.0.0';
  const sessionId =
    typeof body.sessionId === 'string' && body.sessionId.trim().length >= 8
      ? body.sessionId.trim().slice(0, 80)
      : crypto.randomUUID
      ? crypto.randomUUID()
      : `sess_${now}_${Math.floor(Math.random() * 1e6)}`;

  const existing = await db
    .prepare('SELECT * FROM game_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  const dayUtc = getServerDayString(new Date(now));
  const weekKey = getUtcWeekKey(new Date(now));
  const { counters } = await getDailyCountersForUser(db, tgUser.telegramId, dayUtc);
  const globalCapUnits = Number(configs.global?.dailyDiamondCapUnits || toUnits(5));
  const globalEarnedUnits = Number(counters.global?.diamondsEarnedUnits || 0);
  const globalRemainingUnits = Math.max(0, globalCapUnits - globalEarnedUnits);
  const gameCounter = counters[gameId] || { diamondsEarnedUnits: 0, rewardedSessions: 0, adCounts: {} };
  const progress = await getGameProgressRow(db, tgUser.telegramId, gameId);

  if (existing) {
    return json({
      ok: true,
      sessionId: existing.session_id,
      seed: existing.seed,
      startedAt: Number(existing.started_at),
      remainingGlobalDaily: fromUnits(globalRemainingUnits),
      gameCounter,
      progress,
    });
  }

  const seed =
    typeof body.seed === 'string' && body.seed.trim()
      ? body.seed.trim().slice(0, 48)
      : `${gameId}_${dayUtc}_${Math.floor(Math.random() * 999999)}`;
  const nonce = crypto.randomUUID ? crypto.randomUUID() : `nonce_${now}`;

  await db.batch([
    db
      .prepare(
        `INSERT INTO game_sessions (
          session_id, telegram_id, game_id, session_nonce, status, started_at,
          week_key, claim_date_ist, level, mode, seed, game_version, validation_status, reward_status, ad_pregame_used
        ) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, 'pending', 'none', ?)`
      )
      .bind(
        sessionId,
        tgUser.telegramId,
        gameId,
        nonce,
        now,
        weekKey,
        dayUtc,
        level,
        mode,
        seed,
        version,
        body.adPreGameUsed ? 1 : 0
      ),
    db
      .prepare(
        `INSERT INTO analytics_events (telegram_id, event_name, game_id, session_id, meta_json, day_utc, created_at)
         VALUES (?, 'session_start', ?, ?, ?, ?, ?)`
      )
      .bind(
        tgUser.telegramId,
        gameId,
        sessionId,
        JSON.stringify({ level, mode, pregameAd: Boolean(body.adPreGameUsed) }),
        dayUtc,
        now
      ),
  ]);

  return json({
    ok: true,
    sessionId,
    seed,
    startedAt: now,
    canEarnDiamonds:
      globalRemainingUnits > 0 &&
      (gameCfg.dailySessionLimit <= 0 || gameCounter.rewardedSessions < gameCfg.dailySessionLimit),
    remainingGlobalDaily: fromUnits(globalRemainingUnits),
    gameCounter,
    progress,
  });
}
