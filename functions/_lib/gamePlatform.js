import { fromUnits, toUnits } from './units.js';
import { getServerDayString } from './response.js';
import { buildCreditStatements } from './ledger.js';

export const GAME_IDS = [
  'brain_battle',
  'territory_wars',
  'pizza_empire',
  'tiny_kingdom',
  'maze_escape',
  'car_clash',
];

export const DEFAULT_GAME_CONFIGS = {
  global: {
    gameId: 'global',
    enabled: true,
    rewardConfig: {
      globalDailyGameplayCapDiamonds: 5,
      dailyMissionDiamonds: 0.2,
      weeklyChallengeDiamonds: 0.5,
      missionsPerDay: 3,
      challengesPerWeek: 3,
    },
    dailyDiamondCapUnits: toUnits(5),
    dailySessionLimit: 0,
    adLimits: {},
    minAppVersion: '1.0.0',
  },
  brain_battle: {
    gameId: 'brain_battle',
    enabled: true,
    rewardConfig: {
      easyDiamonds: 0.2,
      mediumDiamonds: 0.3,
      hardDiamonds: 0.5,
      maxGameDiamonds: 5,
      questionsPerQuiz: 10,
      secondsPerQuestion: 5,
      minDurationMs: 5000,
    },
    dailyDiamondCapUnits: toUnits(5),
    dailySessionLimit: 5,
    adLimits: { result_double: 5, lifeline_5050: 3 },
    minAppVersion: '1.0.0',
  },
  territory_wars: {
    gameId: 'territory_wars',
    enabled: true,
    rewardConfig: {
      tier10Diamonds: 0.1,
      tier25Diamonds: 0.2,
      tierFirstDiamonds: 0.3,
      tierFirst50Diamonds: 0.4,
      minDurationSec: 45,
      minPeakPct: 5,
      maxMatchesPerDay: 8,
    },
    dailyDiamondCapUnits: toUnits(3.2),
    dailySessionLimit: 8,
    adLimits: { result_double: 5, start_shield: 3 },
    minAppVersion: '1.0.0',
  },
  tiny_kingdom: {
    gameId: 'tiny_kingdom',
    enabled: true,
    rewardConfig: {
      firstClearDiamonds: 0.3,
      replayDiamonds: 0.05,
      bossFirstClearDiamonds: 1.0,
      minDurationMs: 20000,
      maxReplaysPerDay: 6,
    },
    dailyDiamondCapUnits: toUnits(5),
    dailySessionLimit: 6,
    adLimits: { victory_double: 5, defeat_revive: 3, start_bp: 3 },
    minAppVersion: '1.0.0',
  },
  pizza_empire: {
    gameId: 'pizza_empire',
    enabled: true,
    rewardConfig: {
      dayClearDiamonds: 0.15,
      maxDaysPerDay: 8,
      minDurationMs: 20000,
    },
    dailyDiamondCapUnits: toUnits(2.4),
    dailySessionLimit: 8,
    adLimits: { day_double: 4, vip_rush: 3 },
    minAppVersion: '1.0.0',
  },
  maze_escape: {
    gameId: 'maze_escape',
    enabled: true,
    rewardConfig: {
      firstClearMinDiamonds: 0.2,
      firstClearMaxDiamonds: 0.5,
      replayDiamonds: 0.05,
      maxReplaysPerDay: 6,
      minDurationMs: 12000,
    },
    dailyDiamondCapUnits: toUnits(5),
    dailySessionLimit: 6,
    adLimits: { victory_double: 5, caught_revive: 3, pregame_item: 3 },
    minAppVersion: '1.0.0',
  },
  car_clash: {
    gameId: 'car_clash',
    enabled: true,
    rewardConfig: {
      pickupDiamonds: 0.1,
      minDurationMs: 3000,
    },
    dailyDiamondCapUnits: toUnits(2),
    dailySessionLimit: 0,
    adLimits: {},
    minAppVersion: '1.0.0',
  },
};

export const DAILY_MISSIONS_DEF = [
  { id: 'dm_brain_7', gameId: 'brain_battle', target: 7, rewardUnits: toUnits(0.2) },
  { id: 'dm_play_2_games', gameId: 'any', target: 2, rewardUnits: toUnits(0.2) },
  { id: 'dm_earn_win', gameId: 'any', target: 1, rewardUnits: toUnits(0.2) },
];

export const WEEKLY_CHALLENGES_DEF = [
  { id: 'wc_rounds_10', gameId: 'any', target: 10, rewardUnits: toUnits(0.5) },
  { id: 'wc_stars_12', gameId: 'any', target: 12, rewardUnits: toUnits(0.5) },
  { id: 'wc_variety_3', gameId: 'any', target: 3, rewardUnits: toUnits(0.5) },
];

export function safeJsonParse(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function getUtcWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export async function loadGameConfigs(db) {
  const result = {};
  for (const [k, def] of Object.entries(DEFAULT_GAME_CONFIGS)) {
    result[k] = {
      ...def,
      rewardConfig: { ...def.rewardConfig },
      adLimits: { ...def.adLimits },
    };
  }
  try {
    const rows = await db.prepare('SELECT * FROM game_config').all();
    for (const row of rows?.results || []) {
      const base = result[row.game_id] || {
        gameId: row.game_id,
        enabled: true,
        rewardConfig: {},
        dailyDiamondCapUnits: toUnits(5),
        dailySessionLimit: 0,
        adLimits: {},
        minAppVersion: '1.0.0',
      };
      result[row.game_id] = {
        ...base,
        enabled: Boolean(row.enabled),
        rewardConfig: {
          ...base.rewardConfig,
          ...safeJsonParse(row.reward_config_json, {}),
        },
        dailyDiamondCapUnits: Number(row.daily_diamond_cap_units ?? base.dailyDiamondCapUnits),
        dailySessionLimit: Number(row.daily_session_limit ?? base.dailySessionLimit),
        adLimits: {
          ...base.adLimits,
          ...safeJsonParse(row.ad_limits_json, {}),
        },
        minAppVersion: row.min_app_version || base.minAppVersion,
      };
    }
  } catch {
    // Fallback gracefully if migration 0005 isn't applied yet
  }
  return result;
}

export async function getDailyCountersForUser(db, telegramId, dayUtc = getServerDayString()) {
  const rows = await db
    .prepare('SELECT * FROM daily_counters WHERE telegram_id = ? AND day_utc = ?')
    .bind(telegramId, dayUtc)
    .all();

  const map = {};
  for (const row of rows?.results || []) {
    map[row.scope] = {
      diamondsEarnedUnits: Number(row.diamonds_earned_units || 0),
      rewardedSessions: Number(row.rewarded_sessions || 0),
      adCounts: safeJsonParse(row.ad_counts_json, {}),
    };
  }
  if (!map.global) {
    map.global = { diamondsEarnedUnits: 0, rewardedSessions: 0, adCounts: {} };
  }
  return { dayUtc, counters: map };
}

export async function getGameProgressRow(db, telegramId, gameId) {
  const row = await db
    .prepare('SELECT * FROM game_progress WHERE telegram_id = ? AND game_id = ? LIMIT 1')
    .bind(telegramId, gameId)
    .first();

  if (!row) {
    return {
      gameId,
      unlockedLevel: 1,
      starsByLevel: {},
      clearedLevels: [],
      bestScore: 0,
      gamesPlayed: 0,
      wins: 0,
      totalDiamondsUnits: 0,
      cosmetics: {},
      settings: {},
      extra: {},
      updatedAt: 0,
    };
  }

  return {
    gameId,
    unlockedLevel: Number(row.unlocked_level || 1),
    starsByLevel: safeJsonParse(row.stars_json, {}),
    clearedLevels: safeJsonParse(row.cleared_levels_json, []),
    bestScore: Number(row.best_score || 0),
    gamesPlayed: Number(row.games_played || 0),
    wins: Number(row.wins || 0),
    totalDiamondsUnits: Number(row.total_diamonds_units || 0),
    cosmetics: safeJsonParse(row.cosmetics_json, {}),
    settings: safeJsonParse(row.settings_json, {}),
    extra: safeJsonParse(row.extra_json, {}),
    updatedAt: Number(row.updated_at || 0),
  };
}

/**
 * Validates submitted match / level results and returns authoritative server score, stars, and reward.
 * Rejects impossible speeds, out-of-range scores, and invalid claims cleanly.
 */
export function evaluateGameSubmission({ gameId, config, sessionRow, progress, body, now }) {
  const cfg = config?.rewardConfig || {};
  const mode = String(sessionRow.mode || 'standard');
  const level = Math.max(1, Number(sessionRow.level || 1));
  const durationMs = Math.max(0, Number(now) - Number(sessionRow.started_at || now));
  const reportedDurationMs = Number(body.durationMs || durationMs);
  const effectiveDurationMs = Math.min(durationMs + 2500, Math.max(0, reportedDurationMs));

  const minDurationMs =
    mode === 'practice'
      ? 2000
      : Number(cfg.minDurationMs || (cfg.minDurationSec ? cfg.minDurationSec * 1000 : 8000));

  if (effectiveDurationMs < minDurationMs && body.result === 'win') {
    return {
      valid: false,
      suspicious: true,
      reason: 'Completion was impossibly fast.',
    };
  }

  if (gameId === 'territory_wars') {
    const finalPct = Math.min(100, Math.max(0, Number(body.finalTerritoryPct || 0)));
    const peakPct = Math.min(100, Math.max(finalPct, Number(body.peakTerritoryPct || finalPct)));
    const eliminations = Math.min(50, Math.max(0, Math.floor(Number(body.eliminations || 0))));
    const survivalSec = Math.min(300, Math.max(0, Math.floor(Number(body.survivalSec || effectiveDurationMs / 1000))));
    const rank = Math.min(10, Math.max(1, Math.floor(Number(body.rank || 6))));
    const won = rank === 1 || body.result === 'win';

    // Theoretical ceiling check
    const serverScore = Math.round(finalPct * 100 + eliminations * 500 + survivalSec * 2 + (rank === 1 ? 2000 : 0));
    if (Number(body.score || 0) > serverScore + 300) {
      return { valid: false, suspicious: true, reason: 'Territory score exceeded theoretical maximum.' };
    }

    const stars = rank === 1 ? 3 : finalPct >= 30 ? 2 : finalPct >= 15 ? 1 : 0;
    const isPractice = mode === 'practice';
    const qualifies =
      !isPractice &&
      (survivalSec >= Number(cfg.minDurationSec || 45) || won) &&
      peakPct >= Number(cfg.minPeakPct || 5);

    let rewardDiamonds = 0;
    if (qualifies) {
      if (rank === 1 && finalPct >= 50) rewardDiamonds = Number(cfg.tierFirst50Diamonds ?? 0.4);
      else if (rank === 1) rewardDiamonds = Number(cfg.tierFirstDiamonds ?? 0.3);
      else if (finalPct >= 25 || peakPct >= 25) rewardDiamonds = Number(cfg.tier25Diamonds ?? 0.2);
      else if (finalPct >= 10 || peakPct >= 10) rewardDiamonds = Number(cfg.tier10Diamonds ?? 0.1);
    }

    return {
      valid: true,
      won,
      score: serverScore,
      stars,
      baseRewardUnits: toUnits(rewardDiamonds),
      unlockedLevel: level,
      replayableReward: true,
    };
  }

  if (gameId === 'tiny_kingdom') {
    const won = body.result === 'win';
    const ordinaryKills = Math.min(500, Math.max(0, Math.floor(Number(body.ordinaryKills || 0))));
    const specialKills = Math.min(200, Math.max(0, Math.floor(Number(body.specialKills || 0))));
    const bossKills = Math.min(5, Math.max(0, Math.floor(Number(body.bossKills || 0))));
    const earlyWaveCalls = Math.min(30, Math.max(0, Math.floor(Number(body.earlyWaveCalls || 0))));
    const townHealthPct = Math.min(100, Math.max(0, Math.round(Number(body.townHealthPct || 0))));

    const serverScore =
      ordinaryKills * 10 +
      specialKills * 30 +
      bossKills * 500 +
      (won ? townHealthPct * 20 : 0) +
      earlyWaveCalls * 75;

    if (won && townHealthPct <= 0) {
      return { valid: false, suspicious: true, reason: 'Victory requires surviving town health.' };
    }

    const stars = !won ? 0 : townHealthPct >= 80 ? 3 : townHealthPct >= 50 ? 2 : 1;
    const isBoss = level % 5 === 0 || Boolean(body.isBoss);
    const alreadyCleared = (progress?.clearedLevels || []).includes(level);

    let rewardDiamonds = 0;
    if (won && mode !== 'horror_v2') {
      if (!alreadyCleared) {
        rewardDiamonds = isBoss
          ? Number(cfg.bossFirstClearDiamonds ?? 1.0)
          : Number(cfg.firstClearDiamonds ?? 0.3);
      } else {
        rewardDiamonds = Number(cfg.replayDiamonds ?? 0.05);
      }
    }

    return {
      valid: true,
      won,
      score: serverScore,
      stars,
      baseRewardUnits: toUnits(rewardDiamonds),
      isFirstClear: won && !alreadyCleared,
      unlockedLevel: won ? Math.max(progress?.unlockedLevel || 1, level + 1) : progress?.unlockedLevel || 1,
      replayableReward: won && alreadyCleared,
    };
  }

  if (gameId === 'pizza_empire') {
    const reachedTarget = Boolean(body.reachedTarget) && body.result === 'win';
    const perfectOrders = Math.min(80, Math.max(0, Math.floor(Number(body.perfectOrders || 0))));
    const regularOrders = Math.min(80, Math.max(0, Math.floor(Number(body.regularOrders || 0))));
    const maxTheoretical = (perfectOrders + regularOrders) * 200 * 3 + 500;
    const clientScore = Math.max(0, Math.floor(Number(body.score || 0)));

    if (clientScore > maxTheoretical) {
      return { valid: false, suspicious: true, reason: 'Pizza Empire score exceeded maximum order bound.' };
    }

    const stars = !reachedTarget ? 0 : Math.min(3, Math.max(1, Number(body.stars || 1)));
    const rewardDiamonds = reachedTarget ? Number(cfg.dayClearDiamonds ?? 0.15) : 0;

    return {
      valid: true,
      won: reachedTarget,
      score: clientScore,
      stars,
      baseRewardUnits: toUnits(rewardDiamonds),
      unlockedLevel: reachedTarget ? Math.max(progress?.unlockedLevel || 1, level + 1) : progress?.unlockedLevel || 1,
      replayableReward: reachedTarget,
    };
  }

  if (gameId === 'maze_escape') {
    const won = body.result === 'win';
    const modeEndless = mode === 'endless';
    const hiddenFiles = Math.min(10, Math.max(0, Math.floor(Number(body.hiddenFilesCollected || 0))));
    const totalFiles = Math.min(10, Math.max(hiddenFiles, Math.floor(Number(body.totalHiddenFiles || hiddenFiles))));
    const underTargetSec = Math.min(300, Math.max(0, Math.floor(Number(body.secondsUnderTarget || 0))));
    const neverSpotted = Boolean(body.neverSpotted);
    const revivesUsed = Math.min(3, Math.max(0, Math.floor(Number(body.revivesUsed || sessionRow.ad_revives_used || 0))));

    const serverScore = won
      ? Math.max(
          0,
          1000 + hiddenFiles * 200 + underTargetSec * 10 + (neverSpotted ? 500 : 0) - revivesUsed * 100
        )
      : Math.max(0, Math.floor(Number(body.score || hiddenFiles * 150)));

    let stars = 0;
    if (won) {
      stars = 1;
      if (totalFiles > 0 && hiddenFiles >= totalFiles) stars = Math.max(stars, 2);
      if (neverSpotted || underTargetSec > 0) stars = Math.max(stars, 3);
    }

    const alreadyCleared = (progress?.clearedLevels || []).includes(level);
    let rewardDiamonds = 0;
    if (won && !modeEndless) {
      if (!alreadyCleared) {
        const themeIdx = Math.min(4, Math.floor((level - 1) / 6));
        const themeTiers = [0.2, 0.25, 0.35, 0.4, 0.5];
        rewardDiamonds = themeTiers[themeIdx] ?? 0.2;
      } else {
        rewardDiamonds = Number(cfg.replayDiamonds ?? 0.05);
      }
    }

    return {
      valid: true,
      won,
      score: serverScore,
      stars,
      baseRewardUnits: toUnits(rewardDiamonds),
      isFirstClear: won && !alreadyCleared && !modeEndless,
      unlockedLevel: won && !modeEndless ? Math.max(progress?.unlockedLevel || 1, level + 1) : progress?.unlockedLevel || 1,
      replayableReward: won && alreadyCleared && !modeEndless,
    };
  }

  if (gameId === 'car_clash') {
    const survivedSec = Math.min(3600, Math.max(0, Math.floor(Number(body.survivedSec || effectiveDurationMs / 1000))));
    const pickupsTenths = Math.min(500, Math.max(0, Math.floor(Number(body.pickupsTenths || 0))));
    const eliminations = Math.min(200, Math.max(0, Math.floor(Number(body.eliminations || 0))));
    const serverScore = survivedSec * 10 + eliminations * 50 + pickupsTenths * 25;
    return {
      valid: true,
      won: false,
      score: serverScore,
      stars: pickupsTenths >= 10 ? 3 : pickupsTenths >= 5 ? 2 : pickupsTenths >= 1 ? 1 : 0,
      // Diamonds are credited strictly per validated pickup in /api/games/car-clash/pickup
      baseRewardUnits: 0,
      unlockedLevel: 1,
      replayableReward: false,
    };
  }

  return { valid: false, suspicious: true, reason: 'Unsupported game ID.' };
}

/**
 * Computes capped reward units & builds atomic D1 statements for:
 * - reward_ledger (unique source guard)
 * - transactions + users.balance
 * - daily_counters (both global 5-Diamond cap & per-game cap)
 * - game_progress, game_high_scores, weekly_leaderboard (if !boosted)
 * - user_missions, user_achievements, analytics_events
 */
export async function settleVerifiedGameReward({
  db,
  telegramId,
  gameId,
  sessionId,
  sessionRow,
  configs,
  progress,
  evalRes,
  sourceType = 'game_session',
  sourceId = sessionId,
  description = null,
  boosted = false,
  correctCountDelta = 0,
  isPerfectQuiz = false,
  updateStats = true,
  now = Date.now(),
}) {
  const dayUtc = getServerDayString(new Date(now));
  const weekKey = getUtcWeekKey(new Date(now));
  const globalCfg = configs.global || DEFAULT_GAME_CONFIGS.global;
  const gameCfg = configs[gameId] || DEFAULT_GAME_CONFIGS[gameId];

  const { counters } = await getDailyCountersForUser(db, telegramId, dayUtc);
  const globalEarnedUnits = counters.global?.diamondsEarnedUnits || 0;
  const gameCounter = counters[gameId] || { diamondsEarnedUnits: 0, rewardedSessions: 0, adCounts: {} };

  const globalCapUnits = Number(globalCfg.dailyDiamondCapUnits || toUnits(5));
  const rawGameCapUnits = Number(gameCfg?.dailyDiamondCapUnits || toUnits(5));
  const gameCapUnits =
    gameId === 'brain_battle' ? Math.max(toUnits(5), rawGameCapUnits) : rawGameCapUnits;
  const gameSessionLimit = Number(gameCfg?.dailySessionLimit || 0);

  const globalRoom = Math.max(0, globalCapUnits - globalEarnedUnits);
  const gameRoom = Math.max(0, gameCapUnits - gameCounter.diamondsEarnedUnits);
  const sessionLimitReached =
    sourceType === 'game_session' &&
    gameSessionLimit > 0 &&
    evalRes.baseRewardUnits > 0 &&
    gameCounter.rewardedSessions >= gameSessionLimit &&
    evalRes.replayableReward !== false;

  // Note: for Tiny Kingdom / Maze Escape first-clears, replay limit only restricts replay rewards or all?
  // Wait: if sessionLimit applies to daily rewarded sessions (e.g. 5 quizzes/day, 8 Territory matches/day, 8 Pizza days/day, 6 replay rewards/day)
  let eligibleUnits = Math.max(0, Number(evalRes.baseRewardUnits || 0));
  let capReason = '';

  if (sessionLimitReached && !evalRes.isFirstClear) {
    eligibleUnits = 0;
    capReason = 'Today’s session reward limit reached. Game remains playable!';
  } else if (eligibleUnits > 0 && Math.min(globalRoom, gameRoom) <= 0) {
    eligibleUnits = 0;
    capReason = "Today's Diamond limit reached. Game remains playable!";
  } else if (eligibleUnits > 0) {
    const allowedRoom = Math.min(globalRoom, gameRoom);
    if (eligibleUnits > allowedRoom) {
      eligibleUnits = allowedRoom;
      capReason = 'Capped by daily Diamond limit.';
    }
  }

  const extraStatements = [];
  const nextStarsByLevel = { ...(progress?.starsByLevel || {}) };
  const levelKey = String(sessionRow?.level || 1);
  const prevStarsForLevel = Number(nextStarsByLevel[levelKey] || 0);
  const nextStarsForLevel = Math.max(prevStarsForLevel, Number(evalRes.stars || 0));
  const starDelta = Math.max(0, nextStarsForLevel - prevStarsForLevel);
  if (updateStats && Number(evalRes.stars || 0) > prevStarsForLevel) {
    nextStarsByLevel[levelKey] = nextStarsForLevel;
  }

  const clearedSet = new Set(progress?.clearedLevels || []);
  if (updateStats && evalRes.won && sessionRow?.level) {
    clearedSet.add(Number(sessionRow.level));
  }

  const prevBest = Number(progress?.bestScore || 0);
  const nextBest = Math.max(prevBest, Number(evalRes.score || 0));
  const isNewRecord = updateStats && Number(evalRes.score || 0) > prevBest && Number(evalRes.score || 0) > 0;

  if (updateStats) {
    extraStatements.push(
      db
        .prepare(
          `INSERT INTO game_progress (
            telegram_id, game_id, unlocked_level, stars_json, cleared_levels_json,
            best_score, games_played, wins, total_diamonds_units, cosmetics_json, settings_json, extra_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(telegram_id, game_id) DO UPDATE SET
            unlocked_level = MAX(game_progress.unlocked_level, excluded.unlocked_level),
            stars_json = excluded.stars_json,
            cleared_levels_json = excluded.cleared_levels_json,
            best_score = MAX(game_progress.best_score, excluded.best_score),
            games_played = game_progress.games_played + 1,
            wins = game_progress.wins + excluded.wins,
            total_diamonds_units = game_progress.total_diamonds_units + excluded.total_diamonds_units,
            updated_at = excluded.updated_at`
        )
        .bind(
          telegramId,
          gameId,
          Number(evalRes.unlockedLevel || 1),
          JSON.stringify(nextStarsByLevel),
          JSON.stringify(Array.from(clearedSet).sort((a, b) => a - b)),
          nextBest,
          evalRes.won ? 1 : 0,
          eligibleUnits,
          JSON.stringify(progress?.cosmetics || {}),
          JSON.stringify(progress?.settings || {}),
          JSON.stringify(progress?.extra || {}),
          now
        ),
      db
        .prepare(
          `INSERT INTO game_high_scores (
            telegram_id, game_id, best_score, games_played, valid_games_played, updated_at
          ) VALUES (?, ?, ?, 1, 1, ?)
          ON CONFLICT(telegram_id, game_id) DO UPDATE SET
            best_score = MAX(game_high_scores.best_score, excluded.best_score),
            games_played = game_high_scores.games_played + 1,
            valid_games_played = game_high_scores.valid_games_played + 1,
            updated_at = excluded.updated_at`
        )
        .bind(telegramId, gameId, nextBest, now)
    );

    // Exclude boosted runs from weekly leaderboard per Section 5.4
    if (!boosted && Number(evalRes.score || 0) > 0) {
      extraStatements.push(
        db
          .prepare(
            `INSERT INTO weekly_leaderboard (
              week_key, telegram_id, total_score, best_single_score, games_played, diamonds_earned_units, updated_at
            ) VALUES (?, ?, ?, ?, 1, ?, ?)
            ON CONFLICT(week_key, telegram_id) DO UPDATE SET
              total_score = weekly_leaderboard.total_score + excluded.total_score,
              best_single_score = MAX(weekly_leaderboard.best_single_score, excluded.best_single_score),
              games_played = weekly_leaderboard.games_played + 1,
              diamonds_earned_units = weekly_leaderboard.diamonds_earned_units + excluded.diamonds_earned_units,
              updated_at = excluded.updated_at`
          )
          .bind(weekKey, telegramId, Number(evalRes.score || 0), Number(evalRes.score || 0), eligibleUnits, now)
      );
    }

    // Update daily missions & weekly challenges progress
    if (gameId === 'brain_battle' && correctCountDelta > 0) {
      extraStatements.push(
        db
          .prepare(
            `INSERT INTO user_missions (telegram_id, period_type, period_key, mission_id, progress, target, reward_units, updated_at)
             VALUES (?, 'daily', ?, 'dm_brain_7', ?, 7, 200000, ?)
             ON CONFLICT(telegram_id, period_type, period_key, mission_id) DO UPDATE SET
               progress = MIN(7, user_missions.progress + excluded.progress),
               updated_at = excluded.updated_at`
          )
          .bind(telegramId, dayUtc, correctCountDelta, now)
      );
    }

    extraStatements.push(
      db
        .prepare(
          `INSERT INTO user_missions (telegram_id, period_type, period_key, mission_id, progress, target, reward_units, updated_at)
           VALUES (?, 'daily', ?, 'dm_play_2_games', 1, 2, 200000, ?)
           ON CONFLICT(telegram_id, period_type, period_key, mission_id) DO UPDATE SET
             progress = MIN(2, user_missions.progress + 1),
             updated_at = excluded.updated_at`
        )
        .bind(telegramId, dayUtc, now),
      db
        .prepare(
          `INSERT INTO user_missions (telegram_id, period_type, period_key, mission_id, progress, target, reward_units, updated_at)
           VALUES (?, 'weekly', ?, 'wc_rounds_10', 1, 10, 500000, ?)
           ON CONFLICT(telegram_id, period_type, period_key, mission_id) DO UPDATE SET
             progress = MIN(10, user_missions.progress + 1),
             updated_at = excluded.updated_at`
        )
        .bind(telegramId, weekKey, now)
    );

    if (evalRes.won) {
      extraStatements.push(
        db
          .prepare(
            `INSERT INTO user_missions (telegram_id, period_type, period_key, mission_id, progress, target, reward_units, updated_at)
             VALUES (?, 'daily', ?, 'dm_earn_win', 1, 1, 200000, ?)
             ON CONFLICT(telegram_id, period_type, period_key, mission_id) DO UPDATE SET
               progress = 1,
               updated_at = excluded.updated_at`
          )
          .bind(telegramId, dayUtc, now)
      );
    }

    if (starDelta > 0) {
      extraStatements.push(
        db
          .prepare(
            `INSERT INTO user_missions (telegram_id, period_type, period_key, mission_id, progress, target, reward_units, updated_at)
             VALUES (?, 'weekly', ?, 'wc_stars_12', ?, 12, 500000, ?)
             ON CONFLICT(telegram_id, period_type, period_key, mission_id) DO UPDATE SET
               progress = MIN(12, user_missions.progress + excluded.progress),
               updated_at = excluded.updated_at`
          )
          .bind(telegramId, weekKey, starDelta, now)
      );
    }

    // Update Achievement counters
    if (gameId === 'brain_battle') {
      extraStatements.push(
        db
          .prepare(
            `INSERT INTO user_achievements (telegram_id, achievement_id, tier, progress, target, unlocked_at, updated_at)
             VALUES (?, 'ach_quiz_first', 'bronze', 1, 1, ?, ?)
             ON CONFLICT(telegram_id, achievement_id, tier) DO UPDATE SET
               progress = user_achievements.progress + 1,
               unlocked_at = COALESCE(user_achievements.unlocked_at, excluded.unlocked_at),
               updated_at = excluded.updated_at`
          )
          .bind(telegramId, now, now)
      );
      if (isPerfectQuiz) {
        extraStatements.push(
          db
            .prepare(
              `INSERT INTO user_achievements (telegram_id, achievement_id, tier, progress, target, unlocked_at, updated_at)
               VALUES (?, 'ach_quiz_perfect', 'bronze', 1, 1, ?, ?)
               ON CONFLICT(telegram_id, achievement_id, tier) DO UPDATE SET
                 progress = user_achievements.progress + 1,
                 unlocked_at = COALESCE(user_achievements.unlocked_at, excluded.unlocked_at),
                 updated_at = excluded.updated_at`
            )
            .bind(telegramId, now, now)
        );
      }
      if (correctCountDelta > 0) {
        extraStatements.push(
          db
            .prepare(
              `INSERT INTO user_achievements (telegram_id, achievement_id, tier, progress, target, unlocked_at, updated_at)
               VALUES (?, 'ach_quiz_correct_100', 'silver', ?, 100, CASE WHEN ? >= 100 THEN ? ELSE NULL END, ?)
               ON CONFLICT(telegram_id, achievement_id, tier) DO UPDATE SET
                 progress = user_achievements.progress + excluded.progress,
                 unlocked_at = CASE WHEN user_achievements.progress + excluded.progress >= 100 THEN COALESCE(user_achievements.unlocked_at, ?) ELSE user_achievements.unlocked_at END,
                 updated_at = excluded.updated_at`
            )
            .bind(telegramId, correctCountDelta, correctCountDelta, now, now, now)
        );
      }
    } else if (evalRes.won) {
      const achByGame = {
        territory_wars: 'ach_territory_king',
        pizza_empire: 'ach_pizza_chef',
        tiny_kingdom: 'ach_kingdom_defender',
        maze_escape: 'ach_maze_runner',
      };
      const achId = achByGame[gameId];
      if (achId) {
        extraStatements.push(
          db
            .prepare(
              `INSERT INTO user_achievements (telegram_id, achievement_id, tier, progress, target, unlocked_at, updated_at)
               VALUES (?, ?, 'bronze', 1, 1, ?, ?)
               ON CONFLICT(telegram_id, achievement_id, tier) DO UPDATE SET
                 progress = user_achievements.progress + 1,
                 unlocked_at = COALESCE(user_achievements.unlocked_at, excluded.unlocked_at),
                 updated_at = excluded.updated_at`
            )
            .bind(telegramId, achId, now, now)
        );
      }
    }
  }

  // Track daily counters + atomic credit if eligibleUnits > 0
  if (eligibleUnits > 0) {
    const ledgerId = crypto.randomUUID ? crypto.randomUUID() : `${telegramId}_${sourceType}_${sourceId}`;
    const desc =
      description ||
      `${gameId.replace('_', ' ')} reward (+${fromUnits(eligibleUnits)} Diamonds)`;
    const sessionIncrement = sourceType === 'game_session' ? 1 : 0;

    extraStatements.push(
      db
        .prepare(
          `INSERT INTO reward_ledger (
            ledger_id, telegram_id, source_type, source_id, amount_units, day_utc, description, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(ledgerId, telegramId, sourceType, sourceId, eligibleUnits, dayUtc, desc, now),
      db
        .prepare(
          `INSERT INTO daily_counters (
            telegram_id, day_utc, scope, diamonds_earned_units, rewarded_sessions, ad_counts_json, updated_at
          ) VALUES (?, ?, 'global', ?, 0, '{}', ?)
          ON CONFLICT(telegram_id, day_utc, scope) DO UPDATE SET
            diamonds_earned_units = daily_counters.diamonds_earned_units + excluded.diamonds_earned_units,
            updated_at = excluded.updated_at`
        )
        .bind(telegramId, dayUtc, eligibleUnits, now),
      db
        .prepare(
          `INSERT INTO daily_counters (
            telegram_id, day_utc, scope, diamonds_earned_units, rewarded_sessions, ad_counts_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, '{}', ?)
          ON CONFLICT(telegram_id, day_utc, scope) DO UPDATE SET
            diamonds_earned_units = daily_counters.diamonds_earned_units + excluded.diamonds_earned_units,
            rewarded_sessions = daily_counters.rewarded_sessions + excluded.rewarded_sessions,
            updated_at = excluded.updated_at`
        )
        .bind(telegramId, dayUtc, gameId, eligibleUnits, sessionIncrement, now),
      ...buildCreditStatements(db, {
        telegramId,
        amountUnits: eligibleUnits,
        source: `game_${gameId}`,
        description: desc,
        idempotencyKey: `${sourceType}:${sourceId}`,
        sessionKey: sessionId,
      })
    );
  }

  // Record analytics event
  extraStatements.push(
    db
      .prepare(
        `INSERT INTO analytics_events (telegram_id, event_name, game_id, session_id, meta_json, day_utc, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        telegramId,
        sourceType === 'game_ad_double' ? 'ad_double_reward' : evalRes.won ? 'session_win' : 'session_finish',
        gameId,
        sessionId,
        JSON.stringify({
          score: Number(evalRes.score || 0),
          stars: Number(evalRes.stars || 0),
          rewardUnits: eligibleUnits,
          boosted,
        }),
        dayUtc,
        now
      )
  );

  await db.batch(extraStatements);

  const updatedUser = await db
    .prepare('SELECT balance FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(telegramId)
    .first();

  const remainingGlobalUnits = Math.max(0, globalCapUnits - (globalEarnedUnits + eligibleUnits));

  return {
    creditedUnits: eligibleUnits,
    credited: fromUnits(eligibleUnits),
    balanceUnits: Number(updatedUser?.balance || 0),
    balance: fromUnits(updatedUser?.balance || 0),
    remainingGlobalDailyUnits: remainingGlobalUnits,
    remainingGlobalDaily: fromUnits(remainingGlobalUnits),
    isNewRecord,
    starDelta,
    capReason,
  };
}
