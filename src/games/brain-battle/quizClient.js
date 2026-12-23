import { apiRequest } from '../../services/api.js';
import { isBrowserMode } from '../../services/environment.js';
import { browserCreditGameReward } from '../../services/browserService.js';
import {
  _loadDemoState,
  _saveDemoState,
  applyDemoMissionsAndProgress,
  makeSessionId,
} from '../../services/gamePlatformClient.js';
import { DEFAULT_PLATFORM_LIMITS, getMasterGameById } from '../../config/masterGames.js';

export const BRAIN_BATTLE_CATEGORIES = [
  'General Knowledge',
  'Science',
  'Geography',
  'History',
  'Sports',
  'Technology',
  'Animals',
  'Space',
  'Everyday Knowledge',
  'Entertainment',
  'Mixed',
];

const DEMO_QUIZ_SEQ_KEY = 'rp_demo_quiz_history_v1';
const demoSessionBanks = new Map();

async function getDemoQuizBank() {
  const [{ QUIZ_DATA_PART_1 }, { QUIZ_DATA_PART_2 }, { QUIZ_DATA_PART_3 }] = await Promise.all([
    import('../../../functions/_lib/quizData1.js'),
    import('../../../functions/_lib/quizData2.js'),
    import('../../../functions/_lib/quizData3.js'),
  ]);
  return [...QUIZ_DATA_PART_1, ...QUIZ_DATA_PART_2, ...QUIZ_DATA_PART_3].map((t) => ({
    id: t[0],
    category: t[1],
    difficulty: t[2],
    text: t[3],
    options: t[4],
    correctId: t[5],
    explanation: t[6],
  }));
}

function loadDemoSeenHistory() {
  try {
    const raw = localStorage.getItem(DEMO_QUIZ_SEQ_KEY);
    return raw ? JSON.parse(raw) : { seq: 0, byId: {}, reports: [] };
  } catch {
    return { seq: 0, byId: {}, reports: [] };
  }
}

function saveDemoSeenHistory(hist) {
  try {
    localStorage.setItem(DEMO_QUIZ_SEQ_KEY, JSON.stringify(hist));
  } catch {
    // ignore
  }
}

export async function startQuizSession({ category = 'Mixed', mode = 'standard' }) {
  const sessionId = makeSessionId('brain_battle');
  if (isBrowserMode()) {
    const bank = await getDemoQuizBank();
    const hist = loadDemoSeenHistory();
    const dayUtc = new Date().toISOString().slice(0, 10);
    const recentMin = Math.max(1, hist.seq - 19);
    const excluded = new Set(
      Object.entries(hist.byId || {})
        .filter(([, seq]) => seq >= recentMin)
        .map(([id]) => id)
    );

    const pool =
      category === 'Mixed' ? bank : bank.filter((q) => q.category === category);

    const pickN = (diff, count, already, seedSalt = 0) => {
      const fresh = pool.filter((q) => q.difficulty === diff && !excluded.has(q.id) && !already.has(q.id));
      const usable = fresh.length >= count ? fresh : pool.filter((q) => q.difficulty === diff && !already.has(q.id));
      const sorted = [...usable];
      if (mode === 'daily') {
        sorted.sort((a, b) => a.id.localeCompare(b.id));
      } else {
        for (let i = sorted.length - 1; i > 0; i--) {
          const j = Math.floor(((i + 1) * (Math.random() + seedSalt * 0.0001)) % (i + 1));
          [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
        }
      }
      const chosen = sorted.slice(0, count);
      chosen.forEach((q) => already.add(q.id));
      return chosen;
    };

    const picked = new Set();
    const easy = pickN('easy', 7, picked, dayUtc.length);
    const med = pickN('medium', 2, picked, 3);
    const mod = pickN('moderate', 1, picked, 7);
    const selected = [...easy.slice(0, 3), ...easy.slice(3), ...med, ...mod].slice(0, 10);

    const st = _loadDemoState();
    const gt = st.byGameToday.brain_battle || { earned: 0, sessions: 0 };
    st.continuePlaying = { gameId: 'brain_battle', level: 1, mode };
    st.sessions[sessionId] = {
      sessionId,
      gameId: 'brain_battle',
      mode,
      category,
      startedAt: Date.now(),
      questionStartedAt: Date.now(),
      answers: [],
      score: 0,
      correctCount: 0,
      streak: 0,
      maxStreak: 0,
      lifelineUsed: false,
      status: 'active',
    };
    _saveDemoState(st);
    demoSessionBanks.set(sessionId, selected);

    return {
      ok: true,
      sessionId,
      category,
      mode,
      startedAt: st.sessions[sessionId].startedAt,
      rewardedQuizzesToday: gt.sessions || 0,
      dailyQuizLimit: 5,
      lifelinesUsedToday: Number(st.adCountsToday.brain_battle?.lifeline_5050 || 0),
      bestScore: st.progress.brain_battle?.bestScore || 0,
      questions: selected.map((q, index) => ({
        index,
        id: q.id,
        category: q.category,
        difficulty: q.difficulty,
        text: q.text,
        options: q.options,
      })),
    };
  }

  return apiRequest('/api/games/quiz/start', {
    method: 'POST',
    body: { sessionId, category, mode },
  });
}

export async function submitQuizAnswer({ sessionId, questionIndex, selectedOption }) {
  if (isBrowserMode()) {
    const st = _loadDemoState();
    const sess = st.sessions[sessionId];
    const bank = demoSessionBanks.get(sessionId);
    if (!sess || !bank) throw new Error('Quiz session expired.');

    const existing = sess.answers.find((a) => a.index === questionIndex);
    if (existing) {
      return { ok: true, alreadyRecorded: true, ...existing, scoreSoFar: sess.score, streak: sess.streak, maxStreak: sess.maxStreak };
    }

    const q = bank[questionIndex];
    const now = Date.now();
    const elapsedMs = Math.max(0, now - Number(sess.questionStartedAt || now));
    const timedOut = selectedOption === null || selectedOption === undefined || elapsedMs > 16_500;
    const correct = !timedOut && Number(selectedOption) === q.correctId;
    const speedBonus = correct ? Math.max(0, Math.min(25, Math.round(25 * (1 - Math.min(15_000, elapsedMs) / 15_000)))) : 0;
    const pointsEarned = correct ? 100 + speedBonus : 0;

    sess.streak = correct ? sess.streak + 1 : 0;
    sess.maxStreak = Math.max(sess.maxStreak, sess.streak);
    sess.score += pointsEarned;
    sess.correctCount += correct ? 1 : 0;
    sess.questionStartedAt = now + 1500;

    const record = {
      index: questionIndex,
      questionId: q.id,
      selectedOption: timedOut ? null : Number(selectedOption),
      correctId: q.correctId,
      explanation: q.explanation,
      timedOut,
      correct,
      speedBonus,
      pointsEarned,
      elapsedMs,
    };
    sess.answers.push(record);
    _saveDemoState(st);

    return {
      ok: true,
      ...record,
      scoreSoFar: sess.score,
      correctCount: sess.correctCount,
      streak: sess.streak,
      maxStreak: sess.maxStreak,
    };
  }

  return apiRequest('/api/games/quiz/answer', {
    method: 'POST',
    body: { sessionId, questionIndex, selectedOption },
  });
}

export async function requestQuizLifeline({ sessionId, questionIndex }) {
  if (isBrowserMode()) {
    const st = _loadDemoState();
    const sess = st.sessions[sessionId];
    const bank = demoSessionBanks.get(sessionId);
    if (!sess || !bank) return { ok: false, message: 'Session not found.' };
    if (sess.mode !== 'practice') return { ok: false, message: '50:50 lifeline is for practice quizzes only.' };
    if (sess.lifelineUsed) return { ok: false, message: 'Already used in this quiz.' };
    const q = bank[questionIndex];
    const wrong = [0, 1, 2, 3].filter((i) => i !== q.correctId).slice(0, 2);
    sess.lifelineUsed = true;
    const adCounts = st.adCountsToday.brain_battle || {};
    adCounts.lifeline_5050 = Number(adCounts.lifeline_5050 || 0) + 1;
    st.adCountsToday.brain_battle = adCounts;
    _saveDemoState(st);
    return { ok: true, questionIndex, eliminatedIndices: wrong };
  }

  return apiRequest('/api/games/quiz/lifeline', {
    method: 'POST',
    body: { sessionId, questionIndex },
  });
}

export async function finishQuizSession({ sessionId, usedLifeline = false }) {
  if (isBrowserMode()) {
    const st = _loadDemoState();
    const sess = st.sessions[sessionId];
    const bank = demoSessionBanks.get(sessionId) || [];
    if (!sess) throw new Error('Quiz session missing.');

    if (sess.status === 'completed') {
      return {
        ok: true,
        alreadySettled: true,
        sessionId,
        score: sess.score,
        stars: sess.stars,
        correctCount: sess.correctCount,
        maxStreak: sess.maxStreak,
        credited: sess.credited || 0,
        balance: sess.balanceAfter,
        review: sess.review || [],
        progress: st.progress.brain_battle,
      };
    }

    const correctCount = sess.correctCount;
    const totalScore = Math.min(1250, sess.score);
    const stars = totalScore >= 900 ? 3 : totalScore >= 600 ? 2 : correctCount >= 4 ? 1 : 0;
    const isPractice = sess.mode === 'practice' || usedLifeline;
    const baseDiamonds = isPractice
      ? 0
      : Number((correctCount * 0.02 + (correctCount === 10 ? 0.1 : 0)).toFixed(4));

    const gameCfg = getMasterGameById('brain_battle');
    const gt = st.byGameToday.brain_battle || { earned: 0, sessions: 0 };
    const globalRoom = Math.max(0, DEFAULT_PLATFORM_LIMITS.globalDailyGameplayCapDiamonds - st.globalEarnedToday);
    const gameRoom = Math.max(0, (gameCfg?.dailyCapDiamonds || 1.5) - gt.earned);

    let credited = 0;
    let capReason = '';
    if (!isPractice && gt.sessions >= 5 && baseDiamonds > 0) {
      capReason = 'Daily 5 rewarded quizzes reached. Game stays playable!';
    } else if (baseDiamonds > 0) {
      const room = Math.min(globalRoom, gameRoom);
      if (room <= 0) {
        capReason = "Today's Diamond limit reached. Game stays playable!";
      } else {
        credited = Number(Math.min(baseDiamonds, room).toFixed(4));
        if (credited < baseDiamonds) capReason = 'Capped by daily Diamond limit.';
      }
    }

    let balance = null;
    if (credited > 0) {
      const creditRes = browserCreditGameReward({
        amountDiamonds: credited,
        source: 'game_brain_battle',
        description: `Brain Battle (${correctCount}/10 correct)`,
        idempotencyKey: `game_session:${sessionId}`,
        sessionKey: sessionId,
      });
      balance = creditRes.balance;
      st.globalEarnedToday = Number((st.globalEarnedToday + credited).toFixed(4));
      gt.earned = Number((gt.earned + credited).toFixed(4));
      gt.sessions += 1;
      st.byGameToday.brain_battle = gt;
    }

    const review = bank.map((q, idx) => {
      const a = sess.answers.find((x) => x.index === idx);
      return {
        index: idx,
        id: q.id,
        text: q.text,
        options: q.options,
        selectedOption: a?.selectedOption ?? null,
        correctId: q.correctId,
        explanation: q.explanation,
        correct: Boolean(a?.correct),
        timedOut: Boolean(a?.timedOut),
      };
    });

    // Track last 20 quizzes anti-repeat
    if (sess.mode !== 'daily') {
      const hist = loadDemoSeenHistory();
      hist.seq += 1;
      bank.forEach((q) => {
        hist.byId[q.id] = hist.seq;
      });
      saveDemoSeenHistory(hist);
    }

    const { isNewRecord, progress } = applyDemoMissionsAndProgress(st, {
      gameId: 'brain_battle',
      evalRes: { won: correctCount >= 5, score: totalScore, stars, unlockedLevel: 1 },
      credited,
      boosted: Boolean(usedLifeline),
      correctCount,
      level: 1,
    });

    sess.status = 'completed';
    sess.stars = stars;
    sess.credited = credited;
    sess.balanceAfter = balance;
    sess.review = review;
    _saveDemoState(st);

    return {
      ok: true,
      sessionId,
      mode: sess.mode,
      score: totalScore,
      stars,
      correctCount,
      maxStreak: sess.maxStreak,
      baseReward: baseDiamonds,
      credited,
      balance,
      remainingGlobalDaily: Math.max(0, Number((DEFAULT_PLATFORM_LIMITS.globalDailyGameplayCapDiamonds - st.globalEarnedToday).toFixed(4))),
      isNewRecord,
      capReason,
      review,
      progress,
    };
  }

  return apiRequest('/api/games/quiz/finish', {
    method: 'POST',
    body: { sessionId, usedLifeline },
  });
}

export async function reportQuizQuestion({ questionId, reason }) {
  if (isBrowserMode()) {
    const hist = loadDemoSeenHistory();
    hist.reports = [{ questionId, reason, createdAt: Date.now() }, ...(hist.reports || [])].slice(0, 30);
    saveDemoSeenHistory(hist);
    return { ok: true, isDemo: true };
  }
  return apiRequest('/api/games/quiz/report', {
    method: 'POST',
    body: { questionId, reason },
  });
}
