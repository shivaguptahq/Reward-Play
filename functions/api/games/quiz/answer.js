import { errorJson, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { BUILTIN_BY_ID, DIFFICULTY_TENTHS, loadMergedQuizBank } from '../../../_lib/quizBank.js';
import { safeJsonParse } from '../../../_lib/gamePlatform.js';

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
  const selectedOption =
    body.selectedOption === null || body.selectedOption === undefined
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
  const questionId = metrics.questionIds?.[questionIndex];

  const already = existingAnswers.find(
    (a) => a.index === questionIndex || (questionId && a.questionId === questionId)
  );
  if (already) {
    return errorJson(
      'QUESTION_ALREADY_ANSWERED',
      'Only one answer per question is allowed.',
      409
    );
  }

  if (sessionRow.status !== 'active') {
    return errorJson('SESSION_FINISHED', 'Quiz session already finished.', 409);
  }

  let q = BUILTIN_BY_ID.get(questionId);
  if (!q) {
    const bankMap = await loadMergedQuizBank(db);
    q = bankMap.get(questionId);
  }
  if (!q) {
    return errorJson('QUESTION_NOT_FOUND', 'Quiz question missing.', 404);
  }

  const sessionOptions = Array.isArray(metrics.questionOptionSets?.[questionIndex])
    ? metrics.questionOptionSets[questionIndex]
    : metrics.questionsPublic?.[questionIndex]?.options || q.options;
  const sessionOptionIds = Array.isArray(metrics.questionOptionIds?.[questionIndex])
    ? metrics.questionOptionIds[questionIndex]
    : sessionOptions.map((_, oi) => `${q.id}_opt_${oi}`);
  const sessionCorrectId = Array.isArray(metrics.questionCorrectIds)
    ? Number(metrics.questionCorrectIds[questionIndex])
    : Number(q.correctId);
  const sessionCorrectOptionId =
    (Array.isArray(metrics.questionCorrectOptionIds) &&
      metrics.questionCorrectOptionIds[questionIndex]) ||
    sessionOptionIds[sessionCorrectId] ||
    `${q.id}_opt_${sessionCorrectId}`;
  const sessionCorrectText =
    (Array.isArray(metrics.questionCorrectTexts) && metrics.questionCorrectTexts[questionIndex]) ||
    sessionOptions?.[sessionCorrectId] ||
    q.options?.[q.correctId];
  const difficulty =
    (Array.isArray(metrics.questionDifficulties) && metrics.questionDifficulties[questionIndex]) ||
    q.difficulty ||
    'easy';

  const selectedOptionId =
    typeof body.selectedOptionId === 'string' && body.selectedOptionId.trim().length > 0
      ? body.selectedOptionId.trim()
      : null;
  const selectedOptionText =
    typeof body.selectedOptionText === 'string' && body.selectedOptionText.trim().length > 0
      ? body.selectedOptionText
      : null;

  let timedOut = Boolean(body.timedOut);
  let resolvedOption = selectedOption;
  let isCorrect = false;

  if (!timedOut && selectedOptionId !== null) {
    const matchedIdx = sessionOptionIds.indexOf(selectedOptionId);
    if (matchedIdx < 0) {
      return errorJson('INVALID_OPTION', 'Selected option ID does not belong to this question.', 400);
    }
    resolvedOption = matchedIdx;
    isCorrect = selectedOptionId === sessionCorrectOptionId;
  } else if (!timedOut && selectedOptionText !== null) {
    if (!Array.isArray(sessionOptions) || !sessionOptions.includes(selectedOptionText)) {
      return errorJson('INVALID_OPTION', 'Selected option does not belong to this question.', 400);
    }
    resolvedOption = sessionOptions.indexOf(selectedOptionText);
    isCorrect = selectedOptionText === sessionCorrectText;
  } else {
    timedOut =
      timedOut ||
      selectedOption === null ||
      !Number.isInteger(selectedOption) ||
      selectedOption < 0 ||
      selectedOption > 3;
    isCorrect = !timedOut && selectedOption === sessionCorrectId;
  }

  const tenthsEarned = isCorrect ? DIFFICULTY_TENTHS[difficulty] || 2 : 0;
  const pointsEarned = isCorrect ? 100 : 0;

  const nextStreak = isCorrect ? Number(metrics.streak || 0) + 1 : 0;
  const nextMaxStreak = Math.max(Number(metrics.maxStreak || 0), nextStreak);
  const nextScore = Number(metrics.score || 0) + pointsEarned;
  const nextCorrectCount = Number(metrics.correctCount || 0) + (isCorrect ? 1 : 0);
  const nextBaseTenths = Number(metrics.baseTenths || 0) + tenthsEarned;

  const answerRecord = {
    index: questionIndex,
    questionId: q.id,
    difficulty,
    selectedOption: timedOut ? null : resolvedOption,
    selectedOptionId: timedOut ? null : selectedOptionId || sessionOptionIds[resolvedOption] || null,
    selectedOptionText: timedOut ? null : selectedOptionText || sessionOptions?.[resolvedOption] || null,
    correctId: sessionCorrectId,
    correctOptionId: sessionCorrectOptionId,
    correctOptionText: sessionCorrectText,
    explanation: q.explanation,
    timedOut,
    correct: isCorrect,
    tenthsEarned,
    pointsEarned,
  };

  const nextMetrics = {
    ...metrics,
    answers: [...existingAnswers, answerRecord],
    currentIndex: questionIndex + 1,
    questionStartedAt: now + 900,
    score: nextScore,
    correctCount: nextCorrectCount,
    baseTenths: nextBaseTenths,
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
    baseTenthsSoFar: nextBaseTenths,
    streak: nextStreak,
    maxStreak: nextMaxStreak,
  });
}
