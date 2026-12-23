import { errorJson, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { safeJsonParse } from '../../../_lib/gamePlatform.js';
import { loadMergedQuizBank } from '../../../_lib/quizBank.js';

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
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  const questionIndex = Number(body.questionIndex);

  const sessionRow = await db
    .prepare('SELECT * FROM game_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  if (!sessionRow || sessionRow.game_id !== 'brain_battle' || sessionRow.status !== 'active') {
    return errorJson('SESSION_NOT_FOUND', 'Active quiz session not found.', 404);
  }

  if (sessionRow.mode !== 'practice') {
    return errorJson('PRACTICE_ONLY', '50:50 lifeline is available in practice quizzes only.', 400);
  }

  const metrics = safeJsonParse(sessionRow.metrics_json, {});
  if (metrics.lifelineUsed) {
    return errorJson('LIFELINE_USED', '50:50 lifeline can be used once per quiz.', 400);
  }

  const questionId = metrics.questionIds?.[questionIndex];
  const bankMap = await loadMergedQuizBank(db);
  const q = bankMap.get(questionId);
  if (!q) {
    return errorJson('QUESTION_NOT_FOUND', 'Question not found.', 404);
  }

  const wrongIndices = [0, 1, 2, 3].filter((i) => i !== q.correctId);
  // Deterministic 2 wrong options
  const eliminatedIndices = wrongIndices.slice(0, 2);

  await db
    .prepare('UPDATE game_sessions SET metrics_json = ?, boosted = 1 WHERE session_id = ? AND telegram_id = ?')
    .bind(JSON.stringify({ ...metrics, lifelineUsed: true }), sessionId, tgUser.telegramId)
    .run();

  return json({
    ok: true,
    questionIndex,
    eliminatedIndices,
  });
}
