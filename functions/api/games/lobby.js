import { errorJson, getServerDayString, json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { fromUnits, toUnits } from '../../_lib/units.js';
import { getVisibleGameIds } from '../../../src/config/featureFlags.js';
import {
  DAILY_MISSIONS_DEF,
  GAME_IDS,
  WEEKLY_CHALLENGES_DEF,
  getDailyCountersForUser,
  getGameProgressRow,
  getUtcWeekKey,
  loadGameConfigs,
} from '../../_lib/gamePlatform.js';

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser, userRow } = auth;
  const now = Date.now();
  const dayUtc = getServerDayString(new Date(now));
  const weekKey = getUtcWeekKey(new Date(now));

  try {
    const configs = await loadGameConfigs(db);
    const { counters } = await getDailyCountersForUser(db, tgUser.telegramId, dayUtc);

    const progressMap = {};
    for (const gid of GAME_IDS) {
      progressMap[gid] = await getGameProgressRow(db, tgUser.telegramId, gid);
    }

    const lastSessionRow = await db
      .prepare(
        `SELECT game_id, level, mode, started_at
         FROM game_sessions
         WHERE telegram_id = ? AND game_id IN ('brain_battle','territory_wars','pizza_empire','tiny_kingdom','maze_escape')
         ORDER BY started_at DESC
         LIMIT 1`
      )
      .bind(tgUser.telegramId)
      .first();

    const dailyMissionsRows = await db
      .prepare(
        `SELECT mission_id, progress, target, reward_units, claimed_at
         FROM user_missions
         WHERE telegram_id = ? AND period_type = 'daily' AND period_key = ?`
      )
      .bind(tgUser.telegramId, dayUtc)
      .all();

    const weeklyChallengesRows = await db
      .prepare(
        `SELECT mission_id, progress, target, reward_units, claimed_at
         FROM user_missions
         WHERE telegram_id = ? AND period_type = 'weekly' AND period_key = ?`
      )
      .bind(tgUser.telegramId, weekKey)
      .all();

    const achRows = await db
      .prepare(
        `SELECT achievement_id, tier, progress, target, unlocked_at, claimed_at
         FROM user_achievements
         WHERE telegram_id = ?`
      )
      .bind(tgUser.telegramId)
      .all();

    const dailyById = new Map((dailyMissionsRows?.results || []).map((r) => [r.mission_id, r]));
    const weeklyById = new Map((weeklyChallengesRows?.results || []).map((r) => [r.mission_id, r]));

    // Derive multi-game explorer weekly count dynamically from week's distinct games played
    const distinctGamesRow = await db
      .prepare(
        `SELECT COUNT(DISTINCT game_id) AS cnt
         FROM game_sessions
         WHERE telegram_id = ? AND week_key = ? AND validation_status = 'verified'`
      )
      .bind(tgUser.telegramId, weekKey)
      .first();
    const varietyCount = Number(distinctGamesRow?.cnt || 0);

    const dailyMissions = DAILY_MISSIONS_DEF.map((def) => {
      const row = dailyById.get(def.id);
      return {
        id: def.id,
        progress: Math.min(def.target, Number(row?.progress || 0)),
        target: def.target,
        reward: fromUnits(def.rewardUnits),
        claimed: Boolean(row?.claimed_at),
      };
    });

    const weeklyChallenges = WEEKLY_CHALLENGES_DEF.map((def) => {
      const row = weeklyById.get(def.id);
      const prog =
        def.id === 'wc_variety_3'
          ? Math.min(def.target, Math.max(varietyCount, Number(row?.progress || 0)))
          : Math.min(def.target, Number(row?.progress || 0));
      return {
        id: def.id,
        progress: prog,
        target: def.target,
        reward: fromUnits(def.rewardUnits),
        claimed: Boolean(row?.claimed_at),
      };
    });

    const globalCapUnits = Number(configs.global?.dailyDiamondCapUnits || toUnits(5));
    const globalEarnedUnits = Number(counters.global?.diamondsEarnedUnits || 0);
    const globalRemainingUnits = Math.max(0, globalCapUnits - globalEarnedUnits);

    let hotGame = null;
    try {
      const visibleIds = getVisibleGameIds().filter((id) => GAME_IDS.includes(id));
      if (visibleIds.length > 0) {
        const placeholders = visibleIds.map(() => '?').join(',');
        const hotRow = await db
          .prepare(
            `SELECT
               game_id,
               COUNT(*) AS play_count,
               MAX(started_at) AS last_played_at
             FROM game_sessions
             WHERE game_id IN (${placeholders})
             GROUP BY game_id
             ORDER BY play_count DESC, last_played_at DESC
             LIMIT 1`
          )
          .bind(...visibleIds)
          .first();
        if (hotRow?.game_id && Number(hotRow.play_count || 0) > 0) {
          hotGame = {
            gameId: hotRow.game_id,
            playCount: Number(hotRow.play_count),
            lastPlayedAt: Number(hotRow.last_played_at || 0),
            updatedAt: now,
          };
        }
      }
    } catch {
      hotGame = null;
    }

    return json({
      ok: true,
      dayUtc,
      weekKey,
      balance: fromUnits(userRow.balance),
      balanceUnits: Number(userRow.balance || 0),
      hotGame,
      dailyLimits: {
        globalCapDiamonds: fromUnits(globalCapUnits),
        globalEarnedDiamonds: fromUnits(globalEarnedUnits),
        globalRemainingDiamonds: fromUnits(globalRemainingUnits),
        byGame: Object.fromEntries(
          GAME_IDS.map((gid) => {
            const c = counters[gid] || { diamondsEarnedUnits: 0, rewardedSessions: 0, adCounts: {} };
            const cfg = configs[gid];
            return [
              gid,
              {
                diamondsEarned: fromUnits(c.diamondsEarnedUnits),
                diamondsRemaining: fromUnits(
                  Math.max(
                    0,
                    Math.min(
                      globalRemainingUnits,
                      Number(cfg.dailyDiamondCapUnits || globalCapUnits) - c.diamondsEarnedUnits
                    )
                  )
                ),
                rewardedSessions: c.rewardedSessions,
                sessionLimit: cfg.dailySessionLimit,
                adCounts: c.adCounts || {},
                adLimits: cfg.adLimits || {},
              },
            ];
          })
        ),
      },
      configs,
      progress: progressMap,
      continuePlaying: lastSessionRow
        ? {
            gameId: lastSessionRow.game_id,
            level: Number(lastSessionRow.level || 1),
            mode: lastSessionRow.mode || 'standard',
          }
        : null,
      missions: {
        daily: dailyMissions,
        weekly: weeklyChallenges,
      },
      achievements: (achRows?.results || []).map((a) => ({
        achievementId: a.achievement_id,
        tier: a.tier,
        progress: Number(a.progress || 0),
        target: Number(a.target || 1),
        unlockedAt: a.unlocked_at || null,
        claimedAt: a.claimed_at || null,
      })),
      preferences: {
        musicEnabled: userRow.music_enabled !== 0,
        effectsEnabled: userRow.effects_enabled !== 0,
        vibrationEnabled: userRow.vibration_enabled !== 0,
        soundEnabled: userRow.sound_enabled !== 0,
        notificationsEnabled: userRow.notifications_enabled !== 0,
        language: userRow.language || 'en',
      },
    });
  } catch (err) {
    return errorJson('LOBBY_LOAD_FAILED', err?.message || 'Unable to load games lobby.', 500);
  }
}
