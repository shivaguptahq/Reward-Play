import { errorJson, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { loadMergedQuizBank } from '../../../_lib/quizBank.js';
import { safeJsonParse } from '../../../_lib/gamePlatform.js';

const QUESTION_WINDOW_MS = 16_500; // 15s question + 1.5s latency grace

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
  const rl = await checkRateLimit(db, `quiz_ans:${tgUser.telegramId}`, 80, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many quiz requests. Slow down slightly.');
  }

  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  const questionIndex = Number(body.questionIndex);
  const selectedOption = body.selectedOption === null || body.selectedOption === undefined
    ? null
    : Number(body.selectedOption);

  if (!sessionId || !Number.isInteger(questionIndex) || questionIndex < 0 || questionIndex >= 10) {
    return errorJson('INVALID_ANSWER_PAYLOAD', 'Valid sessionId and questionIndex (0-9) required.', 400);
  }

  const sessionRow = await db
    .prepare('SELECT * FROM game_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  if (!sessionRow || sessionRow.game_id !== 'brain_battle') {
    return errorJson('SESSION_NOT_FOUND', 'Quiz session not found.', 404);
  }

  const metrics = safeJsonParse(sessionRow.metrics_json, {});
  const existingAnswers = Array.isArray(metrics.answers) ? metrics.answers : [];

  // Idempotent return if this question was already submitted (network retry safe per Section 7.6)
  const already = existingAnswers.find((a) => a.index === questionIndex);
  if (already) {
    return json({
      ok: true,
      alreadyRecorded: true,
      ...already,
      scoreSoFar: metrics.score || 0,
      streak: metrics.streak || 0,
      maxStreak: metrics.maxStreak || 0,
    });
  }

  if (sessionRow.status !== 'active') {
    return errorJson('SESSION_FINISHED', 'Quiz session already finished.', 409);
  }

  const questionId = metrics.questionIds?.[questionIndex];
  const bankMap = await loadMergedQuizBank(db);
  const q = bankMap.get(questionId);
  if (!q) {
    return errorJson('QUESTION_NOT_FOUND', 'Quiz question missing.', 404);
  }

  const qStart = Number(metrics.questionStartedAt || sessionRow.started_at || now);
  const elapsedMs = Math.max(0, now - qStart);
  const timedOut =
    selectedOption === null ||
    selectedOption < 0 ||
    selectedOption > 3 ||
    elapsedMs > QUESTION_WINDOW_MS;

  const isCorrect = !timedOut && selectedOption === q.correctId;
  const speedBonus = isCorrect
    ? Math.max(0, Math.min(25, Math.round(25 * (1 - Math.min(15_000, elapsedMs) / 15_000))))
    : 0;
  const pointsEarned = isCorrect ? 100 + speedBonus : 0;

  const nextStreak = isCorrect ? Number(metrics.streak || 0) + 1 : 0;
  const nextMaxStreak = Math.max(Number(metrics.maxStreak || 0), nextStreak);
  const nextScore = Number(metrics.score || 0) + pointsEarned;
  const nextCorrectCount = Number(metrics.correctCount || 0) + (isCorrect ? 1 : 0);

  const answerRecord = {
    index: questionIndex,
    questionId: q.id,
    selectedOption: timedOut ? null : selectedOption,
    correctId: q.correctId,
    explanation: q.explanation,
    timedOut,
    correct: isCorrect,
    speedBonus,
    pointsEarned,
    elapsedMs,
  };

  // Next question starts after 1.5s reveal delay (unless final question)
  const nextMetrics = {
    ...metrics,
    answers: [...existingAnswers, answerRecord],
    currentIndex: questionIndex + 1,
    questionStartedAt: now + 1500,
    score: nextScore,
    correctCount: nextCorrectCount,
    streak: nextStreak,
    maxStreak: nextMaxStreak,
  };

  await db
    .prepare('UPDATE game_sessions SET metrics_json = ? WHERE session_id = ? AND telegram_id = ?')
    .bind(JSON.stringify(nextMetrics), sessionId, tgUser.telegramId)
    .run();

  return json({
    ok: true,
    ...answerRecord,
    scoreSoFar: nextScore,
    correctCount: nextCorrectCount,
    streak: nextStreak,
    maxStreak: nextMaxStreak,
  });
}
