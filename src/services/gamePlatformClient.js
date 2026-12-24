import { apiRequest } from './api.js';
import { isBrowserMode } from './environment.js';
import { browserCreditGameReward } from './browserService.js';
import {
  DAILY_MISSIONS_CATALOG,
  DEFAULT_PLATFORM_LIMITS,
  GAME_IDS,
  MASTER_GAMES_CATALOG,
  WEEKLY_CHALLENGES_CATALOG,
  getMasterGameById,
} from '../config/masterGames.js';

const DEMO_PLATFORM_KEY = 'rp_master_games_demo_v1';
const PENDING_QUEUE_KEY = 'rp_pending_game_results_v1';

function getTodayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function getWeekUtcKey() {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function defaultDemoPlatformState() {
  const dayUtc = getTodayUtc();
  const weekKey = getWeekUtcKey();
  return {
    dayUtc,
    weekKey,
    globalEarnedToday: 0,
    byGameToday: {},
    adCountsToday: {},
    progress: Object.fromEntries(
      Object.values(GAME_IDS).map((gid) => [
        gid,
        {
          gameId: gid,
          unlockedLevel: 1,
          starsByLevel: {},
          clearedLevels: [],
          bestScore: 0,
          gamesPlayed: 0,
          wins: 0,
          totalDiamonds: 0,
          cosmetics: {},
        },
      ])
    ),
    continuePlaying: null,
    sessions: {},
    missions: {
      daily: {},
      weekly: {},
    },
    achievements: {},
    leaderboard: [],
  };
}

export function loadDemoPlatformState() {
  const today = getTodayUtc();
  const weekKey = getWeekUtcKey();
  try {
    const raw = localStorage.getItem(DEMO_PLATFORM_KEY);
    if (!raw) {
      const fresh = defaultDemoPlatformState();
      localStorage.setItem(DEMO_PLATFORM_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw);
    const sameDay = parsed.dayUtc === today;
    const sameWeek = parsed.weekKey === weekKey;
    const merged = {
      ...defaultDemoPlatformState(),
      ...parsed,
      dayUtc: today,
      weekKey,
      globalEarnedToday: sameDay ? Number(parsed.globalEarnedToday || 0) : 0,
      byGameToday: sameDay ? parsed.byGameToday || {} : {},
      adCountsToday: sameDay ? parsed.adCountsToday || {} : {},
      missions: {
        daily: sameDay ? parsed.missions?.daily || {} : {},
        weekly: sameWeek ? parsed.missions?.weekly || {} : {},
      },
    };
    localStorage.setItem(DEMO_PLATFORM_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return defaultDemoPlatformState();
  }
}

function saveDemoPlatformState(st) {
  try {
    localStorage.setItem(DEMO_PLATFORM_KEY, JSON.stringify(st));
  } catch {
    // ignore storage errors
  }
  return st;
}

export function makeSessionId(gameId) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${gameId}_${crypto.randomUUID()}`;
  }
  return `${gameId}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function queuePendingResult(payload) {
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const filtered = Array.isArray(list) ? list.filter((i) => i.sessionId !== payload.sessionId) : [];
    filtered.push({ ...payload, queuedAt: Date.now() });
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(filtered.slice(-20)));
  } catch {
    // ignore storage errors
  }
}

export async function flushPendingResults() {
  if (isBrowserMode()) return 0;
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list) || list.length === 0) return 0;
    const remaining = [];
    let synced = 0;
    for (const item of list) {
      try {
        await apiRequest('/api/games/session/submit', { method: 'POST', body: item });
        synced += 1;
      } catch {
        remaining.push(item);
      }
    }
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(remaining));
    return synced;
  } catch {
    return 0;
  }
}

function buildLobbyFromDemoState(st) {
  const globalCap = DEFAULT_PLATFORM_LIMITS.globalDailyGameplayCapDiamonds;
  const globalRemaining = Math.max(0, Number((globalCap - st.globalEarnedToday).toFixed(4)));

  const byGame = {};
  for (const game of MASTER_GAMES_CATALOG) {
    const gid = game.id;
    const gt = st.byGameToday[gid] || { earned: 0, sessions: 0 };
    const adCounts = st.adCountsToday[gid] || {};
    byGame[gid] = {
      diamondsEarned: Number(gt.earned || 0),
      diamondsRemaining: Math.max(
        0,
        Number(Math.min(globalRemaining, Math.max(0, game.dailyCapDiamonds - gt.earned)).toFixed(4))
      ),
      rewardedSessions: Number(gt.sessions || 0),
      sessionLimit: game.dailyLimitSessions,
      adCounts,
      adLimits: game.adLimits,
    };
  }

  const sessionCounts = {};
  for (const s of Object.values(st.sessions || {})) {
    const gid = s?.gameId;
    const gameMeta = MASTER_GAMES_CATALOG.find((g) => g.id === gid);
    if (!gameMeta || !gameMeta.visible) continue;
    const startedAt = Number(s?.startedAt || 0);
    if (!sessionCounts[gid]) {
      sessionCounts[gid] = { playCount: 0, lastPlayedAt: 0 };
    }
    sessionCounts[gid].playCount += 1;
    if (startedAt > sessionCounts[gid].lastPlayedAt) {
      sessionCounts[gid].lastPlayedAt = startedAt;
    }
  }

  let hotGame = null;
  for (const [gid, info] of Object.entries(sessionCounts)) {
    if (
      info.playCount > 0 &&
      (!hotGame ||
        info.playCount > hotGame.playCount ||
        (info.playCount === hotGame.playCount && info.lastPlayedAt > hotGame.lastPlayedAt))
    ) {
      hotGame = {
        gameId: gid,
        playCount: info.playCount,
        lastPlayedAt: info.lastPlayedAt,
        updatedAt: Date.now(),
      };
    }
  }

  return {
    ok: true,
    dayUtc: st.dayUtc,
    weekKey: st.weekKey,
    hotGame,
    dailyLimits: {
      globalCapDiamonds: globalCap,
      globalEarnedDiamonds: st.globalEarnedToday,
      globalRemainingDiamonds: globalRemaining,
      byGame,
    },
    configs: Object.fromEntries(MASTER_GAMES_CATALOG.map((g) => [g.id, g])),
    progress: st.progress,
    continuePlaying: st.continuePlaying,
    missions: {
      daily: DAILY_MISSIONS_CATALOG.map((m) => ({
        id: m.id,
        progress: Math.min(m.target, Number(st.missions.daily[m.id]?.progress || 0)),
        target: m.target,
        reward: m.rewardDiamonds,
        claimed: Boolean(st.missions.daily[m.id]?.claimed),
      })),
      weekly: WEEKLY_CHALLENGES_CATALOG.map((m) => ({
        id: m.id,
        progress: Math.min(m.target, Number(st.missions.weekly[m.id]?.progress || 0)),
        target: m.target,
        reward: m.rewardDiamonds,
        claimed: Boolean(st.missions.weekly[m.id]?.claimed),
      })),
    },
    achievements: Object.values(st.achievements || {}),
  };
}

export async function fetchLobbyState() {
  if (isBrowserMode()) {
    const st = loadDemoPlatformState();
    return buildLobbyFromDemoState(st);
  }
  await flushPendingResults().catch(() => {});
  return apiRequest('/api/games/lobby', { dedupe: true });
}

export async function startGameSession({ gameId, level = 1, mode = 'standard', adPreGameUsed = false, seed = '' }) {
  const sessionId = makeSessionId(gameId);
  if (isBrowserMode()) {
    const st = loadDemoPlatformState();
    const game = getMasterGameById(gameId);
    const gt = st.byGameToday[gameId] || { earned: 0, sessions: 0 };
    const globalRemaining = Math.max(
      0,
      DEFAULT_PLATFORM_LIMITS.globalDailyGameplayCapDiamonds - st.globalEarnedToday
    );
    const sessionSeed = seed || `${gameId}_${st.dayUtc}_${Math.floor(Math.random() * 999999)}`;
    st.sessions[sessionId] = {
      sessionId,
      gameId,
      level,
      mode,
      seed: sessionSeed,
      startedAt: Date.now(),
      status: 'active',
      boosted: Boolean(adPreGameUsed),
      rewardUnits: 0,
      score: 0,
    };
    st.continuePlaying = { gameId, level, mode };
    saveDemoPlatformState(st);
    return {
      ok: true,
      sessionId,
      seed: sessionSeed,
      startedAt: st.sessions[sessionId].startedAt,
      canEarnDiamonds:
        globalRemaining > 0 && (!game || gt.sessions < game.dailyLimitSessions),
      remainingGlobalDaily: globalRemaining,
      progress: st.progress[gameId],
      gameCounter: {
        diamondsEarnedUnits: Math.round((gt.earned || 0) * 1_000_000),
        rewardedSessions: gt.sessions || 0,
        adCounts: st.adCountsToday[gameId] || {},
      },
    };
  }

  return apiRequest('/api/games/session/start', {
    method: 'POST',
    body: { sessionId, gameId, level, mode, adPreGameUsed, seed },
  });
}

function demoEvaluateSubmission(gameId, session, progress, body) {
  const level = Math.max(1, Number(session.level || 1));
  const mode = session.mode || 'standard';
  if (gameId === 'territory_wars') {
    const pct = Math.min(100, Math.max(0, Number(body.finalTerritoryPct || 0)));
    const peak = Math.min(100, Math.max(pct, Number(body.peakTerritoryPct || pct)));
    const elim = Math.max(0, Number(body.eliminations || 0));
    const surv = Math.max(0, Number(body.survivalSec || 0));
    const rank = Math.max(1, Number(body.rank || 6));
    const won = rank === 1 || body.result === 'win';
    const score = Math.round(pct * 100 + elim * 500 + surv * 2 + (rank === 1 ? 2000 : 0));
    const stars = rank === 1 ? 3 : pct >= 30 ? 2 : pct >= 15 ? 1 : 0;
    const qualifies = mode !== 'practice' && (surv >= 45 || won) && peak >= 5;
    let baseDiamonds = 0;
    if (qualifies) {
      if (rank === 1 && pct >= 50) baseDiamonds = 0.4;
      else if (rank === 1) baseDiamonds = 0.3;
      else if (pct >= 25 || peak >= 25) baseDiamonds = 0.2;
      else if (pct >= 10 || peak >= 10) baseDiamonds = 0.1;
    }
    return { won, score, stars, baseDiamonds, unlockedLevel: level };
  }

  if (gameId === 'tiny_kingdom') {
    const won = body.result === 'win';
    const hp = Math.max(0, Math.min(100, Math.round(Number(body.townHealthPct || 0))));
    const score =
      Number(body.ordinaryKills || 0) * 10 +
      Number(body.specialKills || 0) * 30 +
      Number(body.bossKills || 0) * 500 +
      (won ? hp * 20 : 0) +
      Number(body.earlyWaveCalls || 0) * 75;
    const stars = !won ? 0 : hp >= 80 ? 3 : hp >= 50 ? 2 : 1;
    const cleared = (progress?.clearedLevels || []).includes(level);
    const isBoss = level % 5 === 0 || Boolean(body.isBoss);
    const baseDiamonds = !won ? 0 : cleared ? 0.05 : isBoss ? 1.0 : 0.3;
    return {
      won,
      score,
      stars,
      baseDiamonds,
      isFirstClear: won && !cleared,
      unlockedLevel: won ? Math.max(progress?.unlockedLevel || 1, level + 1) : progress?.unlockedLevel || 1,
    };
  }

  if (gameId === 'pizza_empire') {
    const won = Boolean(body.reachedTarget) && body.result === 'win';
    const score = Math.max(0, Math.round(Number(body.score || 0)));
    const stars = !won ? 0 : Math.min(3, Math.max(1, Number(body.stars || 1)));
    const baseDiamonds = won ? 0.15 : 0;
    return {
      won,
      score,
      stars,
      baseDiamonds,
      unlockedLevel: won ? Math.max(progress?.unlockedLevel || 1, level + 1) : progress?.unlockedLevel || 1,
    };
  }

  if (gameId === 'maze_escape') {
    const won = body.result === 'win';
    const endless = mode === 'endless';
    const files = Math.max(0, Number(body.hiddenFilesCollected || 0));
    const totalFiles = Math.max(files, Number(body.totalHiddenFiles || files));
    const under = Math.max(0, Number(body.secondsUnderTarget || 0));
    const neverSpotted = Boolean(body.neverSpotted);
    const revives = Math.max(0, Number(body.revivesUsed || 0));
    const score = won
      ? Math.max(0, 1000 + files * 200 + under * 10 + (neverSpotted ? 500 : 0) - revives * 100)
      : files * 150;
    let stars = 0;
    if (won) {
      stars = 1;
      if (totalFiles > 0 && files >= totalFiles) stars = Math.max(stars, 2);
      if (neverSpotted || under > 0) stars = Math.max(stars, 3);
    }
    const cleared = (progress?.clearedLevels || []).includes(level);
    const themeTiers = [0.2, 0.25, 0.35, 0.4, 0.5];
    const baseDiamonds = !won || endless ? 0 : cleared ? 0.05 : themeTiers[Math.min(4, Math.floor((level - 1) / 6))] ?? 0.2;
    return {
      won,
      score,
      stars,
      baseDiamonds,
      isFirstClear: won && !cleared && !endless,
      unlockedLevel: won && !endless ? Math.max(progress?.unlockedLevel || 1, level + 1) : progress?.unlockedLevel || 1,
    };
  }

  return { won: false, score: 0, stars: 0, baseDiamonds: 0, unlockedLevel: 1 };
}

export function applyDemoMissionsAndProgress(st, { gameId, evalRes, credited, boosted = false, correctCount = 0, level = 1 }) {
  const p = st.progress[gameId] || {
    gameId,
    unlockedLevel: 1,
    starsByLevel: {},
    clearedLevels: [],
    bestScore: 0,
    gamesPlayed: 0,
    wins: 0,
    totalDiamonds: 0,
    cosmetics: {},
  };

  const prevStars = Number(p.starsByLevel?.[String(level)] || 0);
  const nextStars = Math.max(prevStars, Number(evalRes.stars || 0));
  const starDelta = Math.max(0, nextStars - prevStars);
  if (nextStars > prevStars) {
    p.starsByLevel = { ...(p.starsByLevel || {}), [String(level)]: nextStars };
  }
  const clearedSet = new Set(p.clearedLevels || []);
  if (evalRes.won) clearedSet.add(Number(level));
  p.clearedLevels = Array.from(clearedSet).sort((a, b) => a - b);
  p.unlockedLevel = Math.max(Number(p.unlockedLevel || 1), Number(evalRes.unlockedLevel || 1));
  const isNewRecord = Number(evalRes.score || 0) > Number(p.bestScore || 0);
  p.bestScore = Math.max(Number(p.bestScore || 0), Number(evalRes.score || 0));
  p.gamesPlayed = Number(p.gamesPlayed || 0) + 1;
  if (evalRes.won) p.wins = Number(p.wins || 0) + 1;
  p.totalDiamonds = Number(((p.totalDiamonds || 0) + credited).toFixed(4));
  st.progress[gameId] = p;

  // Daily/Weekly missions tracking
  const d = st.missions.daily;
  const w = st.missions.weekly;
  if (gameId === 'brain_battle' && correctCount > 0) {
    const cur = d.dm_brain_7?.progress || 0;
    d.dm_brain_7 = { ...(d.dm_brain_7 || {}), progress: Math.min(7, cur + correctCount) };
  }
  d.dm_play_2_games = { ...(d.dm_play_2_games || {}), progress: Math.min(2, (d.dm_play_2_games?.progress || 0) + 1) };
  if (evalRes.won) {
    d.dm_earn_win = { ...(d.dm_earn_win || {}), progress: 1 };
  }
  w.wc_rounds_10 = { ...(w.wc_rounds_10 || {}), progress: Math.min(10, (w.wc_rounds_10?.progress || 0) + 1) };
  if (starDelta > 0) {
    w.wc_stars_12 = { ...(w.wc_stars_12 || {}), progress: Math.min(12, (w.wc_stars_12?.progress || 0) + starDelta) };
  }
  const gamesPlayedDistinct = Object.values(st.progress).filter((x) => x.gamesPlayed > 0).length;
  w.wc_variety_3 = { ...(w.wc_variety_3 || {}), progress: Math.min(3, gamesPlayedDistinct) };

  // Leaderboard in demo mode reflects only the local Demo Player's own real verified non-boosted runs
  if (!boosted && evalRes.score > 0) {
    const existing = st.leaderboard.find((e) => e.gameId === gameId);
    if (existing) {
      existing.score += Number(evalRes.score || 0);
      existing.bestScore = Math.max(existing.bestScore, Number(evalRes.score || 0));
      existing.gamesPlayed += 1;
    } else {
      st.leaderboard.push({
        gameId,
        name: 'Demo Player',
        score: Number(evalRes.score || 0),
        bestScore: Number(evalRes.score || 0),
        gamesPlayed: 1,
        isSelf: true,
      });
    }
  }

  return { isNewRecord, starDelta, progress: p };
}

export async function submitGameSession(payload) {
  const { sessionId, gameId, level = 1, mode = 'standard' } = payload;
  if (isBrowserMode()) {
    const st = loadDemoPlatformState();
    const session = st.sessions[sessionId];
    if (!session) {
      return { ok: false, message: 'Session not found.' };
    }
    if (session.status === 'completed') {
      return {
        ok: true,
        alreadySettled: true,
        sessionId,
        score: session.score,
        stars: session.stars,
        credited: session.credited || 0,
        balance: session.balanceAfter,
        progress: st.progress[gameId],
      };
    }

    const evalRes = demoEvaluateSubmission(gameId, session, st.progress[gameId], payload);
    const gameCfg = getMasterGameById(gameId);
    const gt = st.byGameToday[gameId] || { earned: 0, sessions: 0 };
    const globalRoom = Math.max(0, DEFAULT_PLATFORM_LIMITS.globalDailyGameplayCapDiamonds - st.globalEarnedToday);
    const gameRoom = Math.max(0, (gameCfg?.dailyCapDiamonds || 5) - gt.earned);
    const sessionBlocked =
      gameCfg && gameCfg.dailyLimitSessions > 0 && gt.sessions >= gameCfg.dailyLimitSessions && !evalRes.isFirstClear;

    let credited = 0;
    let capReason = '';
    if (sessionBlocked && evalRes.baseDiamonds > 0) {
      capReason = "Today's session reward limit reached. Game remains playable!";
    } else if (evalRes.baseDiamonds > 0) {
      const room = Math.min(globalRoom, gameRoom);
      if (room <= 0) {
        capReason = "Today's Diamond limit reached. Game remains playable!";
      } else {
        credited = Number(Math.min(evalRes.baseDiamonds, room).toFixed(4));
        if (credited < evalRes.baseDiamonds) capReason = 'Capped by daily Diamond limit.';
      }
    }

    let balance = null;
    if (credited > 0) {
      const res = browserCreditGameReward({
        amountDiamonds: credited,
        source: `game_${gameId}`,
        description: `${gameCfg?.title || gameId} reward (+${credited} Diamonds)`,
        idempotencyKey: `game_session:${sessionId}`,
        sessionKey: sessionId,
      });
      balance = res.balance;
      st.globalEarnedToday = Number((st.globalEarnedToday + credited).toFixed(4));
      gt.earned = Number((gt.earned + credited).toFixed(4));
      gt.sessions += 1;
      st.byGameToday[gameId] = gt;
    }

    const { isNewRecord, progress } = applyDemoMissionsAndProgress(st, {
      gameId,
      evalRes,
      credited,
      boosted: Boolean(session.boosted || payload.boosted),
      level,
    });

    session.status = 'completed';
    session.score = evalRes.score;
    session.stars = evalRes.stars;
    session.credited = credited;
    session.baseDiamonds = evalRes.baseDiamonds;
    session.result = evalRes.won ? 'win' : 'loss';
    session.balanceAfter = balance;
    saveDemoPlatformState(st);

    return {
      ok: true,
      sessionId,
      gameId,
      mode,
      result: session.result,
      score: evalRes.score,
      stars: evalRes.stars,
      credited,
      baseReward: evalRes.baseDiamonds,
      balance,
      remainingGlobalDaily: Math.max(
        0,
        Number((DEFAULT_PLATFORM_LIMITS.globalDailyGameplayCapDiamonds - st.globalEarnedToday).toFixed(4))
      ),
      isNewRecord,
      capReason,
      progress,
    };
  }

  try {
    return await apiRequest('/api/games/session/submit', { method: 'POST', body: payload });
  } catch (err) {
    if (err?.status === 0 || err?.code === 'NETWORK_ERROR') {
      queuePendingResult(payload);
    }
    throw err;
  }
}

export async function claimAdDoubleBonus({ sessionId, gameId, placement = 'result_double' }) {
  if (isBrowserMode()) {
    const st = loadDemoPlatformState();
    const session = st.sessions[sessionId];
    if (!session || session.status !== 'completed') {
      return { ok: false, message: 'Complete the round first.' };
    }
    if (session.doubled) {
      return {
        ok: true,
        alreadyDoubled: true,
        extraCredited: session.extraCredited || 0,
        totalSessionReward: (session.credited || 0) + (session.extraCredited || 0),
      };
    }
    const base = Number(session.credited || 0);
    if (base <= 0) {
      return { ok: false, message: 'No base reward available to double.' };
    }
    const gameCfg = getMasterGameById(gameId);
    const adCounts = st.adCountsToday[gameId] || {};
    const limit = Number(gameCfg?.adLimits?.[placement] ?? 5);
    const used = Number(adCounts[placement] || 0);
    if (used >= limit) {
      return { ok: false, message: 'Daily x2 ad limit reached for this game.' };
    }

    const globalRoom = Math.max(0, DEFAULT_PLATFORM_LIMITS.globalDailyGameplayCapDiamonds - st.globalEarnedToday);
    const extraCredited = Number(Math.min(base, globalRoom).toFixed(4));
    let balance = null;
    if (extraCredited > 0) {
      const res = browserCreditGameReward({
        amountDiamonds: extraCredited,
        source: `game_${gameId}`,
        description: `${gameCfg?.title || gameId} x2 Ad Bonus`,
        idempotencyKey: `game_ad_double:${sessionId}`,
        sessionKey: sessionId,
      });
      balance = res.balance;
      st.globalEarnedToday = Number((st.globalEarnedToday + extraCredited).toFixed(4));
      const gt = st.byGameToday[gameId] || { earned: 0, sessions: 0 };
      gt.earned = Number((gt.earned + extraCredited).toFixed(4));
      st.byGameToday[gameId] = gt;
    }

    adCounts[placement] = used + 1;
    st.adCountsToday[gameId] = adCounts;
    session.doubled = true;
    session.boosted = true;
    session.extraCredited = extraCredited;
    saveDemoPlatformState(st);

    return {
      ok: true,
      sessionId,
      extraCredited,
      totalSessionReward: Number((base + extraCredited).toFixed(4)),
      balance,
      remainingGlobalDaily: Math.max(
        0,
        Number((DEFAULT_PLATFORM_LIMITS.globalDailyGameplayCapDiamonds - st.globalEarnedToday).toFixed(4))
      ),
      adCounts,
    };
  }

  return apiRequest('/api/games/session/ad-bonus', {
    method: 'POST',
    body: { sessionId, placement },
  });
}

export async function claimMissionReward({ periodType, missionId }) {
  if (isBrowserMode()) {
    const st = loadDemoPlatformState();
    const bucket = periodType === 'weekly' ? st.missions.weekly : st.missions.daily;
    const def = (periodType === 'weekly' ? WEEKLY_CHALLENGES_CATALOG : DAILY_MISSIONS_CATALOG).find(
      (m) => m.id === missionId
    );
    if (!def) return { ok: false, message: 'Mission not found.' };
    const entry = bucket[missionId];
    if (!entry || entry.progress < def.target) {
      return { ok: false, message: 'Mission not completed yet.' };
    }
    if (entry.claimed) {
      return { ok: false, message: 'Already claimed.' };
    }
    const creditRes = browserCreditGameReward({
      amountDiamonds: def.rewardDiamonds,
      source: 'mission',
      description: `${def.title} (+${def.rewardDiamonds} Diamonds)`,
      idempotencyKey: `mission:${periodType}:${periodType === 'weekly' ? st.weekKey : st.dayUtc}:${missionId}`,
      sessionKey: missionId,
    });
    bucket[missionId] = { ...entry, claimed: true };
    saveDemoPlatformState(st);
    return {
      ok: true,
      missionId,
      periodType,
      credited: def.rewardDiamonds,
      balance: creditRes.balance,
    };
  }

  return apiRequest('/api/games/missions/claim', {
    method: 'POST',
    body: { periodType, missionId },
  });
}

export async function fetchGameLeaderboard(gameId = 'all') {
  if (isBrowserMode()) {
    const st = loadDemoPlatformState();
    const matching =
      gameId === 'all'
        ? st.leaderboard
        : st.leaderboard.filter((e) => e.gameId === gameId);
    const totalScore = matching.reduce((acc, r) => acc + r.score, 0);
    const bestScore = matching.reduce((acc, r) => Math.max(acc, r.bestScore), 0);
    const gamesPlayed = matching.reduce((acc, r) => acc + r.gamesPlayed, 0);
    return {
      ok: true,
      gameId,
      weekKey: st.weekKey,
      entries:
        totalScore > 0
          ? [
              {
                rank: 1,
                isSelf: true,
                name: 'Demo Player',
                score: totalScore,
                bestScore,
                gamesPlayed,
              },
            ]
          : [],
    };
  }
  return apiRequest(`/api/games/leaderboard?gameId=${encodeURIComponent(gameId)}`, { dedupe: true });
}

export async function saveUserPreferences(prefs) {
  if (isBrowserMode()) return { ok: true, preferences: prefs };
  return apiRequest('/api/user/preferences', { method: 'POST', body: prefs });
}

export { loadDemoPlatformState as _loadDemoState, saveDemoPlatformState as _saveDemoState };
