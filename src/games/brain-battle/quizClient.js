import { apiRequest } from '../../services/api.js';
import { isBrowserMode } from '../../services/environment.js';
import { browserCreditGameReward } from '../../services/browserService.js';
import {
  _loadDemoState,
  _saveDemoState,
  applyDemoMissionsAndProgress,
  makeSessionId,
} from '../../services/gamePlatformClient.js';
import {
  DIFFICULTY_TENTHS,
  QUIZ_CATEGORIES,
  pickByDifficulty343,
} from '../../../functions/_lib/quizBank.js';

export const QUIZ_WHEEL_CATEGORIES = QUIZ_CATEGORIES;

const DEMO_QUIZ_SEQ_KEY = 'rp_demo_quiz_history_v2';
const TENTHS_SCALE = 100_000;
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
    return raw ? JSON.parse(raw) : { seq: 0, byId: {} };
  } catch {
    return { seq: 0, byId: {} };
  }
}

function saveDemoSeenHistory(hist) {
  try {
    localStorage.setItem(DEMO_QUIZ_SEQ_KEY, JSON.stringify(hist));
  } catch {
    // ignore
  }
}

function pickDemoBonusPercent() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return 100 + (buf[0] % 51);
  }
  return 100 + Math.floor(Math.random() * 51);
}

export async function startQuizSession({ category = QUIZ_CATEGORIES[0], mode = 'standard' } = {}) {
  const normalizedCat = QUIZ_CATEGORIES.includes(category) ? category : QUIZ_CATEGORIES[0];
  const sessionId = makeSessionId('brain_battle');

  if (isBrowserMode()) {
    const bank = await getDemoQuizBank();
    const hist = loadDemoSeenHistory();
    const recentMin = Math.max(1, hist.seq - 1);
    const excludedIds = new Set(
      Object.entries(hist.byId || {})
        .filter(([, seq]) => seq >= recentMin)
        .map(([id]) => id)
    );

    const catPool = bank.filter((q) => q.category === normalizedCat);
    const selected = pickByDifficulty343({
      pool: catPool.length >= 10 ? catPool : bank,
      excludedIds,
      seed: `${sessionId}_${Date.now()}_${Math.random()}`,
    });

    const st = _loadDemoState();
    st.continuePlaying = { gameId: 'brain_battle', level: 1, mode };
    st.sessions[sessionId] = {
      sessionId,
      gameId: 'brain_battle',
      mode,
      category: normalizedCat,
      startedAt: Date.now(),
      answers: [],
      score: 0,
      correctCount: 0,
      baseTenths: 0,
      streak: 0,
      maxStreak: 0,
      pendingTenths: null,
      status: 'active',
    };
    _saveDemoState(st);
    demoSessionBanks.set(sessionId, selected);

    return {
      ok: true,
      sessionId,
      category: normalizedCat,
      mode,
      startedAt: st.sessions[sessionId].startedAt,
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
    body: { sessionId, category: normalizedCat, mode },
  });
}

export async function submitQuizAnswer({
  sessionId,
  questionIndex,
  selectedOption,
  timedOut = false,
}) {
  if (isBrowserMode()) {
    const st = _loadDemoState();
    const sess = st.sessions[sessionId];
    const bank = demoSessionBanks.get(sessionId);
    if (!sess || !bank) throw new Error('Quiz session expired.');

    const existing = sess.answers.find((a) => a.index === questionIndex);
    if (existing) {
      return {
        ok: true,
        alreadyRecorded: true,
        ...existing,
        scoreSoFar: sess.score,
        correctCount: sess.correctCount,
        baseTenthsSoFar: sess.baseTenths,
        streak: sess.streak,
        maxStreak: sess.maxStreak,
      };
    }

    const q = bank[questionIndex];
    const isTimedOut =
      Boolean(timedOut) ||
      selectedOption === null ||
      selectedOption === undefined ||
      Number(selectedOption) < 0 ||
      Number(selectedOption) > 3;

    const correct = !isTimedOut && Number(selectedOption) === q.correctId;
    const tenthsEarned = correct ? DIFFICULTY_TENTHS[q.difficulty] || 2 : 0;
    const pointsEarned = correct ? 100 : 0;

    sess.streak = correct ? sess.streak + 1 : 0;
    sess.maxStreak = Math.max(sess.maxStreak, sess.streak);
    sess.score += pointsEarned;
    sess.correctCount += correct ? 1 : 0;
    sess.baseTenths += tenthsEarned;

    const record = {
      index: questionIndex,
      questionId: q.id,
      difficulty: q.difficulty,
      selectedOption: isTimedOut ? null : Number(selectedOption),
      correctId: q.correctId,
      explanation: q.explanation,
      timedOut: isTimedOut,
      correct,
      tenthsEarned,
      pointsEarned,
    };
    sess.answers.push(record);
    _saveDemoState(st);

    return {
      ok: true,
      ...record,
      scoreSoFar: sess.score,
      correctCount: sess.correctCount,
      baseTenthsSoFar: sess.baseTenths,
      streak: sess.streak,
      maxStreak: sess.maxStreak,
    };
  }

  return apiRequest('/api/games/quiz/answer', {
    method: 'POST',
    body: { sessionId, questionIndex, selectedOption, timedOut },
  });
}

export async function finishQuizSession({ sessionId, action = 'claim' }) {
  const safeAction = action === 'preview' || action === 'double' ? action : 'claim';

  if (isBrowserMode()) {
    const st = _loadDemoState();
    const sess = st.sessions[sessionId];
    const bank = demoSessionBanks.get(sessionId) || [];
    if (!sess) throw new Error('Quiz session missing.');

    // Idempotent return if already settled
    if (sess.status === 'completed') {
      return {
        ok: true,
        alreadySettled: true,
        claimed: (sess.creditedTenths || 0) > 0,
        doubled: Boolean(sess.doubled),
        sessionId,
        score: sess.score,
        stars: sess.stars,
        correctCount: sess.correctCount,
        maxStreak: sess.maxStreak,
        earnedTenths: sess.pendingTenths || 0,
        earned: (sess.pendingTenths || 0) / 10,
        doubledAmount: ((sess.pendingTenths || 0) * 2) / 10,
        creditedTenths: sess.creditedTenths || 0,
        credited: (sess.creditedTenths || 0) / 10,
        balance: sess.balanceAfter,
        progress: st.progress.brain_battle,
      };
    }

    const correctCount = sess.correctCount;
    const totalScore = sess.score;
    const stars = correctCount >= 9 ? 3 : correctCount >= 6 ? 2 : correctCount >= 4 ? 1 : 0;

    // Calculate pendingTenths once per session
    if (sess.pendingTenths === null || sess.pendingTenths === undefined) {
      let baseTenths = 0;
      for (const a of sess.answers) {
        if (a.correct) baseTenths += DIFFICULTY_TENTHS[a.difficulty] || 2;
      }
      let pendingTenths = 0;
      if (baseTenths > 0) {
        const bonusPct = pickDemoBonusPercent();
        pendingTenths = Math.min(50, Math.round((baseTenths * bonusPct) / 100));
      }
      sess.pendingTenths = pendingTenths;
      sess.stars = stars;

      const hist = loadDemoSeenHistory();
      hist.seq += 1;
      bank.forEach((q) => {
        hist.byId[q.id] = hist.seq;
      });
      saveDemoSeenHistory(hist);
    }

    const pendingTenths = Number(sess.pendingTenths || 0);

    // Preview only: return earned amount without crediting balance
    if (safeAction === 'preview') {
      if (pendingTenths <= 0) {
        sess.status = 'completed';
        sess.creditedTenths = 0;
        sess.credited = 0;
        applyDemoMissionsAndProgress(st, {
          gameId: 'brain_battle',
          evalRes: { won: correctCount >= 5, score: totalScore, stars, unlockedLevel: 1 },
          credited: 0,
          boosted: false,
          correctCount,
          level: 1,
        });
      } else {
        sess.status = 'awaiting_claim';
      }
      _saveDemoState(st);
      return {
        ok: true,
        claimed: false,
        sessionId,
        score: totalScore,
        stars,
        correctCount,
        maxStreak: sess.maxStreak,
        earnedTenths: pendingTenths,
        earned: pendingTenths / 10,
        doubledAmount: (pendingTenths * 2) / 10,
        creditedTenths: 0,
        credited: 0,
      };
    }

    // Claim (1x) or Double (2x total) — atomically once per session
    const isDouble = safeAction === 'double';
    const finalTenths = isDouble ? pendingTenths * 2 : pendingTenths;
    const creditedDiamonds = finalTenths / 10;

    let balance = null;
    if (finalTenths > 0) {
      const creditRes = browserCreditGameReward({
        amountDiamonds: creditedDiamonds,
        source: 'game_brain_battle',
        description: isDouble
          ? `Quiz x2 (${correctCount}/10 correct)`
          : `Quiz (${correctCount}/10 correct)`,
        idempotencyKey: `game_session:${sessionId}`,
        sessionKey: sessionId,
      });
      balance = creditRes.balance;
      st.globalEarnedToday = Number((st.globalEarnedToday + creditedDiamonds).toFixed(4));
      const gt = st.byGameToday.brain_battle || { earned: 0, sessions: 0 };
      gt.earned = Number((gt.earned + creditedDiamonds).toFixed(4));
      gt.sessions += 1;
      st.byGameToday.brain_battle = gt;
    }

    const { isNewRecord, progress } = applyDemoMissionsAndProgress(st, {
      gameId: 'brain_battle',
      evalRes: { won: correctCount >= 5, score: totalScore, stars, unlockedLevel: 1 },
      credited: creditedDiamonds,
      boosted: isDouble,
      correctCount,
      level: 1,
    });

    sess.status = 'completed';
    sess.doubled = isDouble;
    sess.creditedTenths = finalTenths;
    sess.credited = creditedDiamonds;
    sess.balanceAfter = balance;
    _saveDemoState(st);

    return {
      ok: true,
      claimed: true,
      doubled: isDouble,
      sessionId,
      score: totalScore,
      stars,
      correctCount,
      maxStreak: sess.maxStreak,
      earnedTenths: pendingTenths,
      earned: pendingTenths / 10,
      doubledAmount: (pendingTenths * 2) / 10,
      creditedTenths: finalTenths,
      credited: creditedDiamonds,
      creditedUnits: finalTenths * TENTHS_SCALE,
      balance,
      isNewRecord,
      progress,
    };
  }

  return apiRequest('/api/games/quiz/finish', {
    method: 'POST',
    body: { sessionId, action: safeAction },
  });
}
