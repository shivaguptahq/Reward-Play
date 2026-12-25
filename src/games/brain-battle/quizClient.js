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
  QUIZ_CATEGORIES,
  ensureQuizDataInStorage,
  getCategoryQuestionsFromStorage,
  getQuizQuestionLookupMap,
} from './data.js';

export const QUIZ_WHEEL_CATEGORIES = QUIZ_CATEGORIES;

const DEMO_QUIZ_SEQ_KEY = 'rp_demo_quiz_history_v2';
const TENTHS_SCALE = 100_000;

function fisherYatesShuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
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

export async function startQuizSession({ category = QUIZ_CATEGORIES[0], mode = 'standard' } = {}) {
  const normalizedCat = QUIZ_CATEGORIES.includes(category) ? category : QUIZ_CATEGORIES[0];
  const sessionId = makeSessionId('brain_battle');
  ensureQuizDataInStorage();

  if (isBrowserMode()) {
    const catPool = getCategoryQuestionsFromStorage(normalizedCat);
    const hist = loadDemoSeenHistory();
    const recentMin = Math.max(1, hist.seq - 1);
    const excludedIds = new Set(
      Object.entries(hist.byId || {})
        .filter(([, seq]) => seq >= recentMin)
        .map(([id]) => id)
    );

    const unseen = fisherYatesShuffle(catPool.filter((q) => !excludedIds.has(q.id)));
    const seenFallback = fisherYatesShuffle(catPool.filter((q) => excludedIds.has(q.id)));
    const selected = [...unseen, ...seenFallback].slice(0, 10).map((q, index) => {
      const optionItems = fisherYatesShuffle(
        q.options.map((text, oi) => ({ id: `${q.id}_opt_${oi}`, text }))
      );
      return {
        index,
        id: q.id,
        category: normalizedCat,
        text: q.text,
        optionItems,
        options: optionItems.map((o) => o.text),
      };
    });

    const st = _loadDemoState();
    st.continuePlaying = { gameId: 'brain_battle', level: 1, mode };
    st.sessions[sessionId] = {
      sessionId,
      gameId: 'brain_battle',
      mode,
      category: normalizedCat,
      startedAt: Date.now(),
      questionIds: selected.map((q) => q.id),
      answers: [],
      score: 0,
      correctCount: 0,
      baseTenths: 0,
      streak: 0,
      maxStreak: 0,
      pendingTenths: 0,
      status: 'active',
    };
    _saveDemoState(st);

    return {
      ok: true,
      sessionId,
      category: normalizedCat,
      mode,
      startedAt: st.sessions[sessionId].startedAt,
      questionIds: selected.map((q) => q.id),
      questions: selected,
    };
  }

  const res = await apiRequest('/api/games/quiz/start', {
    method: 'POST',
    body: { sessionId, category: normalizedCat, mode },
  });

  const lookup = getQuizQuestionLookupMap();
  const customMap = new Map(
    Array.isArray(res?.customQuestions) ? res.customQuestions.map((q) => [q.id, q]) : []
  );
  const ids = Array.isArray(res?.questionIds)
    ? res.questionIds
    : Array.isArray(res?.questions)
    ? res.questions.map((q) => q.id)
    : [];

  const optionIdSets = Array.isArray(res?.questionOptionIds) ? res.questionOptionIds : [];

  const hydratedQuestions = ids.map((id, index) => {
    const custom = customMap.get(id);
    const localQ = lookup.get(id);
    const fallbackQ = Array.isArray(res?.questions)
      ? res.questions.find((q) => q.id === id)
      : null;
    const source = custom || localQ || fallbackQ;
    if (!source || !Array.isArray(source.options) || source.options.length !== 4) {
      throw new Error('Unable to load quiz questions from local storage.');
    }
    const serverOptIds = Array.isArray(optionIdSets[index]) ? optionIdSets[index] : [];
    const optionItems = fisherYatesShuffle(
      source.options.map((text, oi) => ({
        id: serverOptIds[oi] || `${source.id}_opt_${oi}`,
        text,
      }))
    );
    return {
      index,
      id: source.id,
      category: source.category || normalizedCat,
      text: source.text,
      optionItems,
      options: optionItems.map((o) => o.text),
    };
  });

  return {
    ...res,
    questionIds: ids,
    questions: hydratedQuestions,
  };
}

export async function submitQuizAnswer({
  sessionId,
  questionIndex,
  selectedOption,
  selectedOptionId = null,
  selectedOptionText = null,
  timedOut = false,
}) {
  if (isBrowserMode()) {
    const st = _loadDemoState();
    const sess = st.sessions[sessionId];
    if (!sess) throw new Error('Quiz session expired.');

    const existing = sess.answers.find((a) => a.index === questionIndex);
    if (existing) {
      throw new Error('Only one answer per question is allowed.');
    }

    const qId = sess.questionIds?.[questionIndex] || '';
    const isTimedOut =
      Boolean(timedOut) ||
      selectedOption === null ||
      selectedOption === undefined ||
      Number(selectedOption) < 0 ||
      Number(selectedOption) > 3;

    // Browser Demo Mode contains NO server answers and awards NO offline diamonds.
    const record = {
      index: questionIndex,
      questionId: qId,
      selectedOption: isTimedOut ? null : Number(selectedOption),
      selectedOptionText: isTimedOut ? null : selectedOptionText,
      correctId: null,
      explanation: 'Answers and rewards are verified on the server in Telegram Mini App mode.',
      timedOut: isTimedOut,
      correct: false,
      tenthsEarned: 0,
      pointsEarned: 0,
    };
    sess.streak = 0;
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
    body: {
      sessionId,
      questionIndex,
      selectedOption,
      selectedOptionId,
      selectedOptionText,
      timedOut,
    },
  });
}

export async function finishQuizSession({ sessionId, action = 'claim' }) {
  const safeAction = action === 'preview' || action === 'double' ? action : 'claim';

  if (isBrowserMode()) {
    const st = _loadDemoState();
    const sess = st.sessions[sessionId];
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
    const stars = 0;

    if (!sess.historyRecorded) {
      const hist = loadDemoSeenHistory();
      hist.seq += 1;
      for (const qId of sess.questionIds || []) {
        hist.byId[qId] = hist.seq;
      }
      saveDemoSeenHistory(hist);
      sess.historyRecorded = true;
    }

    sess.pendingTenths = 0;
    sess.stars = stars;
    const pendingTenths = 0;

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
