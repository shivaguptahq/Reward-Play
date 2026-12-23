import { errorJson, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { fromUnits, toUnits } from '../../../_lib/units.js';
import {
  getGameProgressRow,
  loadGameConfigs,
  safeJsonParse,
  settleVerifiedGameReward,
} from '../../../_lib/gamePlatform.js';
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

  const { db, tgUser, userRow } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `quiz_finish:${tgUser.telegramId}`, 20, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many quiz submissions.');
  }

  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  if (!sessionId) {
    return errorJson('MISSING_SESSION', 'Session ID required.', 400);
  }

  const sessionRow = await db
    .prepare('SELECT * FROM game_sessions WHERE session_id = ? AND telegram_id = ? LIMIT 1')
    .bind(sessionId, tgUser.telegramId)
    .first();

  if (!sessionRow || sessionRow.game_id !== 'brain_battle') {
    return errorJson('SESSION_NOT_FOUND', 'Quiz session not found.', 404);
  }

  const metrics = safeJsonParse(sessionRow.metrics_json, {});
  const bankMap = await loadMergedQuizBank(db);

  // Idempotent return on repeated calls
  if (sessionRow.status === 'completed') {
    const progress = await getGameProgressRow(db, tgUser.telegramId, 'brain_battle');
    return json({
      ok: true,
      alreadySettled: true,
      sessionId,
      score: Number(sessionRow.score || 0),
      stars: Number(sessionRow.stars || 0),
      correctCount: Number(metrics.correctCount || 0),
      maxStreak: Number(metrics.maxStreak || 0),
      credited: fromUnits(sessionRow.reward_units || 0),
      balance: fromUnits(userRow.balance || 0),
      review: metrics.review || [],
      progress,
    });
  }

  const lockRes = await db
    .prepare(
      `UPDATE game_sessions SET status = 'settling'
       WHERE session_id = ? AND telegram_id = ? AND status = 'active'`
    )
    .bind(sessionId, tgUser.telegramId)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('CONCURRENT_FINISH', 'Quiz is already being finalized.', 409);
  }

  const configs = await loadGameConfigs(db);
  const cfg = configs.brain_battle?.rewardConfig || {};
  const progress = await getGameProgressRow(db, tgUser.telegramId, 'brain_battle');

  const answers = Array.isArray(metrics.answers) ? metrics.answers : [];
  const correctCount = answers.filter((a) => a.correct).length;
  const totalScore = Math.min(1250, answers.reduce((acc, a) => acc + Number(a.pointsEarned || 0), 0));
  const isPractice = sessionRow.mode === 'practice' || Boolean(body.usedLifeline);
  const isPerfect = correctCount === 10;
  const stars = totalScore >= 900 ? 3 : totalScore >= 600 ? 2 : correctCount >= 4 ? 1 : 0;

  let rewardDiamonds = 0;
  if (!isPractice) {
    rewardDiamonds =
      correctCount * Number(cfg.perCorrectDiamonds ?? 0.02) +
      (isPerfect ? Number(cfg.perfectBonusDiamonds ?? 0.1) : 0);
  }

  const review = (metrics.questionIds || []).map((qid, idx) => {
    const q = bankMap.get(qid);
    const ans = answers.find((a) => a.index === idx);
    return {
      index: idx,
      id: qid,
      text: q?.text || 'Question',
      options: q?.options || [],
      selectedOption: ans?.selectedOption ?? null,
      correctId: q?.correctId ?? 0,
      explanation: q?.explanation || '',
      correct: Boolean(ans?.correct),
      timedOut: Boolean(ans?.timedOut),
    };
  });

  const boosted = Boolean(sessionRow.boosted || body.usedLifeline);

  const settlement = await settleVerifiedGameReward({
    db,
    telegramId: tgUser.telegramId,
    gameId: 'brain_battle',
    sessionId,
    sessionRow,
    configs,
    progress,
    evalRes: {
      won: correctCount >= 5,
      score: totalScore,
      stars,
      baseRewardUnits: toUnits(rewardDiamonds),
      unlockedLevel: 1,
      replayableReward: true,
    },
    sourceType: 'game_session',
    sourceId: sessionId,
    description: `Brain Battle (${correctCount}/10 correct)`,
    boosted,
    correctCountDelta: correctCount,
    isPerfectQuiz: isPerfect,
    updateStats: true,
    now,
  });

  // Record seen questions in quiz_question_history (non-repeat for next 20 quizzes)
  const historyStmts = [];
  const quizSeq = Number(metrics.nextQuizSeq || 1);
  if (sessionRow.mode !== 'daily' && quizSeq > 0) {
    for (const qid of metrics.questionIds || []) {
      const ans = answers.find((a) => a.questionId === qid);
      historyStmts.push(
        db
          .prepare(
            `INSERT INTO quiz_question_history (telegram_id, question_id, quiz_seq, answered_correct, seen_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(telegram_id, question_id) DO UPDATE SET
               quiz_seq = excluded.quiz_seq,
               answered_correct = excluded.answered_correct,
               seen_at = excluded.seen_at`
          )
          .bind(tgUser.telegramId, qid, quizSeq, ans?.correct ? 1 : 0, now)
      );
    }
  }

  const rewardStatus =
    settlement.creditedUnits > 0
      ? 'credited'
      : toUnits(rewardDiamonds) > 0
      ? 'capped'
      : 'none';

  const finalMetrics = { ...metrics, correctCount, score: totalScore, review };

  await db.batch([
    db
      .prepare(
        `UPDATE game_sessions
         SET status = 'completed',
             ended_at = ?,
             duration_ms = ?,
             score = ?,
             stars = ?,
             result = ?,
             is_valid_game = 1,
             reward_units = ?,
             validation_status = 'verified',
             reward_status = ?,
             boosted = ?,
             metrics_json = ?
         WHERE session_id = ? AND telegram_id = ?`
      )
      .bind(
        now,
        Math.max(0, now - Number(sessionRow.started_at || now)),
        totalScore,
        stars,
        correctCount >= 5 ? 'win' : 'completed',
        settlement.creditedUnits,
        rewardStatus,
        boosted ? 1 : 0,
        JSON.stringify(finalMetrics),
        sessionId,
        tgUser.telegramId
      ),
    ...historyStmts,
  ]);

  const updatedProgress = await getGameProgressRow(db, tgUser.telegramId, 'brain_battle');

  return json({
    ok: true,
    sessionId,
    mode: sessionRow.mode,
    score: totalScore,
    stars,
    correctCount,
    maxStreak: Number(metrics.maxStreak || 0),
    baseReward: Number(rewardDiamonds.toFixed(4)),
    credited: settlement.credited,
    creditedUnits: settlement.creditedUnits,
    balance: settlement.balance,
    balanceUnits: settlement.balanceUnits,
    remainingGlobalDaily: settlement.remainingGlobalDaily,
    isNewRecord: settlement.isNewRecord,
    capReason: settlement.capReason,
    rewardStatus,
    review,
    progress: updatedProgress,
  });
}
