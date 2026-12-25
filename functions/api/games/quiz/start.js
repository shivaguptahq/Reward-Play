import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import {
  getDailyCountersForUser,
  getGameProgressRow,
  getUtcWeekKey,
  loadGameConfigs,
} from '../../../_lib/gamePlatform.js';
import {
  BUILTIN_BY_ID,
  QUIZ_CATEGORIES,
  selectQuizQuestions,
  stripQuestionAnswers,
} from '../../../_lib/quizBank.js';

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
  const rl = await checkRateLimit(db, `quiz_start:${tgUser.telegramId}`, 25, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many quiz starts. Please wait.');
  }

  const configs = await loadGameConfigs(db);
  if (!configs.brain_battle?.enabled) {
    return errorJson('GAME_DISABLED', 'Brain Battle is temporarily unavailable.', 403);
  }

  const category = QUIZ_CATEGORIES.includes(body.category) ? body.category : QUIZ_CATEGORIES[0];
  const mode =
    body.mode === 'daily' || body.mode === 'practice' ? body.mode : 'standard';
  const dayUtc = getServerDayString(new Date(now));
  const weekKey = getUtcWeekKey(new Date(now));

  const sessionId =
    typeof body.sessionId === 'string' && body.sessionId.trim().length >= 8
      ? body.sessionId.trim().slice(0, 80)
      : crypto.randomUUID
      ? crypto.randomUUID()
      : `bb_${now}_${Math.floor(Math.random() * 1e6)}`;

  const existing = await db
    .prepare('SELECT * FROM game_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  if (existing && existing.metrics_json) {
    const meta = JSON.parse(existing.metrics_json);
    const ids = Array.isArray(meta.questionIds)
      ? meta.questionIds
      : Array.isArray(meta.questionsPublic)
      ? meta.questionsPublic.map((q) => q.id)
      : [];
    const optionIds = Array.isArray(meta.questionOptionIds)
      ? meta.questionOptionIds
      : Array.isArray(meta.questionOptionSets)
      ? meta.questionOptionSets.map((opts, qi) =>
          (opts || []).map((_, oi) => `${ids[qi]}_opt_${oi}`)
        )
      : [];
    const customQuestions = Array.isArray(meta.questionsPublic)
      ? meta.questionsPublic.filter((q) => !BUILTIN_BY_ID.has(q.id))
      : [];
    if (ids.length > 0) {
      return json({
        ok: true,
        sessionId: existing.session_id,
        category: meta.category || category,
        mode: existing.mode,
        questionIds: ids,
        questionOptionIds: optionIds,
        ...(customQuestions.length > 0 ? { customQuestions } : {}),
        startedAt: Number(existing.started_at),
      });
    }
  }

  const { questions, nextQuizSeq } = await selectQuizQuestions({
    db,
    telegramId: tgUser.telegramId,
    category,
    mode,
    dayUtc,
    sessionSeed: sessionId,
  });

  const questionsPublic = stripQuestionAnswers(questions);
  const customQuestions = questionsPublic.filter((q) => !BUILTIN_BY_ID.has(q.id));
  const { counters } = await getDailyCountersForUser(db, tgUser.telegramId, dayUtc);
  const progress = await getGameProgressRow(db, tgUser.telegramId, 'brain_battle');
  const bbCounter = counters.brain_battle || { rewardedSessions: 0, diamondsEarnedUnits: 0, adCounts: {} };
  const dailyQuizLimit = Number(configs.brain_battle?.dailySessionLimit || 5);

  const questionOptionIds = questions.map((q) =>
    q.options.map((_, oi) => `${q.id}_opt_${oi}`)
  );

  const metrics = {
    category,
    mode,
    nextQuizSeq,
    questionIds: questions.map((q) => q.id),
    questionOptionIds,
    questionCorrectIds: questions.map((q) => q.correctId),
    questionCorrectOptionIds: questions.map((q, qi) => questionOptionIds[qi][q.correctId]),
    questionCorrectTexts: questions.map((q) => q.options[q.correctId]),
    questionOptionSets: questions.map((q) => q.options),
    questionDifficulties: questions.map((q) => q.difficulty),
    ...(customQuestions.length > 0 ? { questionsPublic: customQuestions } : {}),
    answers: [],
    currentIndex: 0,
    questionStartedAt: now,
    score: 0,
    correctCount: 0,
    baseTenths: 0,
    streak: 0,
    maxStreak: 0,
    lifelineUsed: false,
    boosted: false,
  };

  await db.batch([
    db
      .prepare(
        `INSERT INTO game_sessions (
          session_id, telegram_id, game_id, session_nonce, status, started_at,
          week_key, claim_date_ist, level, mode, seed, game_version, validation_status, reward_status, metrics_json
        ) VALUES (?, ?, 'brain_battle', ?, 'active', ?, ?, ?, 1, ?, ?, '1.0.0', 'pending', 'none', ?)`
      )
      .bind(sessionId, tgUser.telegramId, sessionId, now, weekKey, dayUtc, mode, sessionId, JSON.stringify(metrics)),
    db
      .prepare(
        `INSERT INTO analytics_events (telegram_id, event_name, game_id, session_id, meta_json, day_utc, created_at)
         VALUES (?, 'session_start', 'brain_battle', ?, ?, ?, ?)`
      )
      .bind(tgUser.telegramId, sessionId, JSON.stringify({ category, mode }), dayUtc, now),
  ]);

  return json({
    ok: true,
    sessionId,
    category,
    mode,
    questionIds: metrics.questionIds,
    questionOptionIds: metrics.questionOptionIds,
    ...(customQuestions.length > 0 ? { customQuestions } : {}),
    startedAt: now,
    rewardedQuizzesToday: bbCounter.rewardedSessions,
    dailyQuizLimit,
    lifelinesUsedToday: Number(bbCounter.adCounts?.lifeline_5050 || 0),
    bestScore: progress.bestScore,
  });
}
