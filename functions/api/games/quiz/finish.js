import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';
import { fromUnits, toUnits } from '../../../_lib/units.js';
import {
  getDailyCountersForUser,
  getGameProgressRow,
  loadGameConfigs,
  safeJsonParse,
  settleVerifiedGameReward,
} from '../../../_lib/gamePlatform.js';
import { BUILTIN_BY_ID, DIFFICULTY_TENTHS, loadMergedQuizBank } from '../../../_lib/quizBank.js';

const TENTHS_SCALE = 100_000; // 0.1 Diamond = 100,000 micro-diamonds

async function getRemainingQuizCapInfo(db, telegramId, now) {
  const dayUtc = getServerDayString(new Date(now));
  const configs = await loadGameConfigs(db);
  const { counters } = await getDailyCountersForUser(db, telegramId, dayUtc);
  const globalCfg = configs.global || {};
  const gameCfg = configs.brain_battle || {};

  const globalCapUnits = Number(globalCfg.dailyDiamondCapUnits || toUnits(5));
  const gameCapUnits = Math.max(toUnits(5), Number(gameCfg.dailyDiamondCapUnits || toUnits(5)));
  const globalRoomUnits = Math.max(0, globalCapUnits - Number(counters.global?.diamondsEarnedUnits || 0));
  const gameCounter = counters.brain_battle || { diamondsEarnedUnits: 0, rewardedSessions: 0 };
  const gameRoomUnits = Math.max(0, gameCapUnits - Number(gameCounter.diamondsEarnedUnits || 0));
  const sessionLimit = Number(gameCfg.dailySessionLimit || 5);
  const sessionLimitReached =
    sessionLimit > 0 && Number(gameCounter.rewardedSessions || 0) >= sessionLimit;

  if (sessionLimitReached) {
    return {
      allowedRoomTenths: 0,
      capReason: "Today's session reward limit reached. Game remains playable!",
    };
  }
  const minRoomUnits = Math.min(globalRoomUnits, gameRoomUnits);
  if (minRoomUnits <= 0) {
    return {
      allowedRoomTenths: 0,
      capReason: "Today's Diamond limit reached. Game remains playable!",
    };
  }
  return {
    allowedRoomTenths: Math.floor(minRoomUnits / TENTHS_SCALE),
    capReason: '',
  };
}

function pickBonusPercent() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return 100 + (buf[0] % 51); // Integer 100..150 representing 1.00..1.50
}

function computePendingQuizOutcome(metrics, sessionMode, bankMap) {
  const answers = Array.isArray(metrics.answers) ? metrics.answers : [];
  const correctCount = answers.filter((a) => a.correct).length;
  const totalScore = answers.reduce((acc, a) => acc + Number(a.pointsEarned || 0), 0);
  const isPractice = sessionMode === 'practice';
  const isPerfect = correctCount === 10;
  const stars = correctCount >= 9 ? 3 : correctCount >= 6 ? 2 : correctCount >= 4 ? 1 : 0;

  let baseTenths = 0;
  for (const a of answers) {
    if (!a.correct) continue;
    const diff =
      a.difficulty ||
      (Array.isArray(metrics.questionDifficulties) && metrics.questionDifficulties[a.index]) ||
      'easy';
    baseTenths += DIFFICULTY_TENTHS[diff] || 2;
  }

  let pendingTenths = 0;
  let bonusMultiplier = 1;
  if (!isPractice && baseTenths > 0) {
    const bonusPct = pickBonusPercent();
    bonusMultiplier = bonusPct / 100;
    pendingTenths = Math.min(50, Math.round((baseTenths * bonusPct) / 100));
  }

  const review = (metrics.questionIds || []).map((qid, idx) => {
    const q = bankMap.get(qid);
    const ans = answers.find((a) => a.index === idx);
    const publicOpts = metrics.questionsPublic?.[idx]?.options || q?.options || [];
    const correctIdx = Array.isArray(metrics.questionCorrectIds)
      ? Number(metrics.questionCorrectIds[idx])
      : q?.correctId ?? 0;
    return {
      index: idx,
      id: qid,
      text: q?.text || 'Question',
      options: publicOpts,
      selectedOption: ans?.selectedOption ?? null,
      correctId: correctIdx,
      explanation: q?.explanation || '',
      correct: Boolean(ans?.correct),
      timedOut: Boolean(ans?.timedOut),
    };
  });

  return {
    answers,
    correctCount,
    totalScore,
    isPerfect,
    stars,
    baseTenths,
    bonusMultiplier,
    pendingTenths,
    review,
  };
}

function buildHistoryStatements(db, telegramId, metrics, answers, sessionMode, now) {
  const stmts = [];
  const quizSeq = Number(metrics.nextQuizSeq || 1);
  if (sessionMode !== 'daily' && quizSeq > 0) {
    for (const qid of metrics.questionIds || []) {
      const ans = answers.find((a) => a.questionId === qid);
      stmts.push(
        db
          .prepare(
            `INSERT INTO quiz_question_history (telegram_id, question_id, quiz_seq, answered_correct, seen_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(telegram_id, question_id) DO UPDATE SET
               quiz_seq = excluded.quiz_seq,
               answered_correct = excluded.answered_correct,
               seen_at = excluded.seen_at`
          )
          .bind(telegramId, qid, quizSeq, ans?.correct ? 1 : 0, now)
      );
    }
  }
  return stmts;
}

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
  const rl = await checkRateLimit(db, `quiz_finish:${tgUser.telegramId}`, 30, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many quiz submissions.');
  }

  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
  const rawAction = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'claim';
  const action = rawAction === 'preview' || rawAction === 'double' ? rawAction : 'claim';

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
  const hasCustomQuestion = (metrics.questionIds || []).some((qid) => !BUILTIN_BY_ID.has(qid));
  const bankMap = hasCustomQuestion ? await loadMergedQuizBank(db) : BUILTIN_BY_ID;

  // Already settled — idempotent return, never credit twice
  if (sessionRow.status === 'completed') {
    const progress = await getGameProgressRow(db, tgUser.telegramId, 'brain_battle');
    const settledTenths = Math.round(Number(sessionRow.reward_units || 0) / TENTHS_SCALE);
    const earnedTenths =
      Number.isInteger(metrics.pendingTenths) ? metrics.pendingTenths : settledTenths;
    return json({
      ok: true,
      alreadySettled: true,
      claimed: settledTenths > 0,
      doubled: sessionRow.reward_status === 'doubled',
      sessionId,
      score: Number(sessionRow.score || 0),
      stars: Number(sessionRow.stars || 0),
      correctCount: Number(metrics.correctCount || 0),
      maxStreak: Number(metrics.maxStreak || 0),
      earnedTenths,
      earned: earnedTenths / 10,
      doubledAmount: (earnedTenths * 2) / 10,
      creditedTenths: settledTenths,
      credited: settledTenths / 10,
      balance: fromUnits(userRow.balance || 0),
      balanceUnits: Number(userRow.balance || 0),
      review: metrics.review || [],
      progress,
    });
  }

  // Preview mode already calculated and waiting for user tap
  if (action === 'preview' && sessionRow.status === 'awaiting_claim') {
    const capInfo = await getRemainingQuizCapInfo(db, tgUser.telegramId, now);
    const pendingTenths = Math.min(Number(metrics.pendingTenths || 0), capInfo.allowedRoomTenths);
    const doubledTenths = Math.min(pendingTenths * 2, capInfo.allowedRoomTenths);
    return json({
      ok: true,
      claimed: false,
      sessionId,
      score: Number(metrics.score || 0),
      stars: Number(metrics.stars || 0),
      correctCount: Number(metrics.correctCount || 0),
      maxStreak: Number(metrics.maxStreak || 0),
      earnedTenths: pendingTenths,
      earned: pendingTenths / 10,
      doubledAmount: doubledTenths / 10,
      canDouble: doubledTenths > pendingTenths,
      capReason: capInfo.capReason,
      creditedTenths: 0,
      credited: 0,
      balance: fromUnits(userRow.balance || 0),
      balanceUnits: Number(userRow.balance || 0),
    });
  }

  // Action = 'preview': compute & persist pendingTenths without crediting balance yet
  if (action === 'preview') {
    const lockPreview = await db
      .prepare(
        `UPDATE game_sessions SET status = 'previewing'
         WHERE session_id = ? AND telegram_id = ? AND status = 'active'`
      )
      .bind(sessionId, tgUser.telegramId)
      .run();

    if (Number(lockPreview?.meta?.changes || 0) !== 1) {
      return errorJson('CONCURRENT_PREVIEW', 'Quiz is being processed.', 409);
    }

    const calc = computePendingQuizOutcome(metrics, sessionRow.mode, bankMap);
    const capInfo = await getRemainingQuizCapInfo(db, tgUser.telegramId, now);
    const cappedPendingTenths = Math.min(calc.pendingTenths, capInfo.allowedRoomTenths);
    const doubledTenths = Math.min(cappedPendingTenths * 2, capInfo.allowedRoomTenths);
    const historyStmts = buildHistoryStatements(
      db,
      tgUser.telegramId,
      metrics,
      calc.answers,
      sessionRow.mode,
      now
    );

    const nextMetrics = {
      ...metrics,
      correctCount: calc.correctCount,
      score: calc.totalScore,
      stars: calc.stars,
      baseTenths: calc.baseTenths,
      bonusMultiplier: calc.bonusMultiplier,
      pendingTenths: cappedPendingTenths,
      doubledTenths,
      capReason: capInfo.capReason,
      historyRecorded: true,
      review: calc.review,
    };

    // If 0 earned, finalize immediately with 0 credit
    if (cappedPendingTenths <= 0) {
      const configs = await loadGameConfigs(db);
      const progress = await getGameProgressRow(db, tgUser.telegramId, 'brain_battle');
      await settleVerifiedGameReward({
        db,
        telegramId: tgUser.telegramId,
        gameId: 'brain_battle',
        sessionId,
        sessionRow,
        configs,
        progress,
        evalRes: {
          won: calc.correctCount >= 5,
          score: calc.totalScore,
          stars: calc.stars,
          baseRewardUnits: 0,
          unlockedLevel: 1,
          replayableReward: true,
        },
        sourceType: 'game_session',
        sourceId: sessionId,
        description: `Quiz (${calc.correctCount}/10 correct)`,
        boosted: false,
        correctCountDelta: calc.correctCount,
        isPerfectQuiz: calc.isPerfect,
        updateStats: true,
        now,
      });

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
                 reward_units = 0,
                 validation_status = 'verified',
                 reward_status = 'none',
                 metrics_json = ?
             WHERE session_id = ? AND telegram_id = ?`
          )
          .bind(
            now,
            Math.max(0, now - Number(sessionRow.started_at || now)),
            calc.totalScore,
            calc.stars,
            calc.correctCount >= 5 ? 'win' : 'completed',
            JSON.stringify(nextMetrics),
            sessionId,
            tgUser.telegramId
          ),
        ...historyStmts,
      ]);

      return json({
        ok: true,
        claimed: false,
        sessionId,
        score: calc.totalScore,
        stars: calc.stars,
        correctCount: calc.correctCount,
        maxStreak: Number(metrics.maxStreak || 0),
        earnedTenths: 0,
        earned: 0,
        doubledAmount: 0,
        canDouble: false,
        capReason: capInfo.capReason,
        creditedTenths: 0,
        credited: 0,
        balance: fromUnits(userRow.balance || 0),
        balanceUnits: Number(userRow.balance || 0),
      });
    }

    await db.batch([
      db
        .prepare(
          `UPDATE game_sessions
           SET status = 'awaiting_claim',
               ended_at = ?,
               duration_ms = ?,
               score = ?,
               stars = ?,
               result = ?,
               is_valid_game = 1,
               validation_status = 'verified',
               reward_status = 'pending_claim',
               metrics_json = ?
           WHERE session_id = ? AND telegram_id = ?`
        )
        .bind(
          now,
          Math.max(0, now - Number(sessionRow.started_at || now)),
          calc.totalScore,
          calc.stars,
          calc.correctCount >= 5 ? 'win' : 'completed',
          JSON.stringify(nextMetrics),
          sessionId,
          tgUser.telegramId
        ),
      ...historyStmts,
    ]);

    return json({
      ok: true,
      claimed: false,
      sessionId,
      score: calc.totalScore,
      stars: calc.stars,
      correctCount: calc.correctCount,
      maxStreak: Number(metrics.maxStreak || 0),
      earnedTenths: cappedPendingTenths,
      earned: cappedPendingTenths / 10,
      doubledAmount: doubledTenths / 10,
      canDouble: doubledTenths > cappedPendingTenths,
      capReason: capInfo.capReason,
      creditedTenths: 0,
      credited: 0,
      balance: fromUnits(userRow.balance || 0),
      balanceUnits: Number(userRow.balance || 0),
    });
  }

  // Action = 'claim' | 'double': atomically lock and credit once
  const lockRes = await db
    .prepare(
      `UPDATE game_sessions SET status = 'settling'
       WHERE session_id = ? AND telegram_id = ? AND status IN ('active', 'awaiting_claim')`
    )
    .bind(sessionId, tgUser.telegramId)
    .run();

  if (Number(lockRes?.meta?.changes || 0) !== 1) {
    return errorJson('CONCURRENT_FINISH', 'Quiz reward is already claimed or settling.', 409);
  }

  const calc =
    Number.isInteger(metrics.pendingTenths) && Array.isArray(metrics.review)
      ? {
          answers: Array.isArray(metrics.answers) ? metrics.answers : [],
          correctCount: Number(metrics.correctCount || 0),
          totalScore: Number(metrics.score || 0),
          isPerfect: Number(metrics.correctCount || 0) === 10,
          stars: Number(metrics.stars || 0),
          baseTenths: Number(metrics.baseTenths || 0),
          bonusMultiplier: Number(metrics.bonusMultiplier || 1),
          pendingTenths: Number(metrics.pendingTenths || 0),
          review: metrics.review,
        }
      : computePendingQuizOutcome(metrics, sessionRow.mode, bankMap);

  const isDouble = action === 'double';
  const targetTenths = isDouble ? calc.pendingTenths * 2 : calc.pendingTenths;
  const rewardUnits = targetTenths * TENTHS_SCALE;

  const configs = await loadGameConfigs(db);
  const progress = await getGameProgressRow(db, tgUser.telegramId, 'brain_battle');

  const settlement = await settleVerifiedGameReward({
    db,
    telegramId: tgUser.telegramId,
    gameId: 'brain_battle',
    sessionId,
    sessionRow,
    configs,
    progress,
    evalRes: {
      won: calc.correctCount >= 5,
      score: calc.totalScore,
      stars: calc.stars,
      baseRewardUnits: rewardUnits,
      unlockedLevel: 1,
      replayableReward: true,
      exactDoublePayout: isDouble,
    },
    sourceType: 'game_session',
    sourceId: sessionId,
    description: isDouble
      ? `Quiz x2 (${calc.correctCount}/10 correct)`
      : `Quiz (${calc.correctCount}/10 correct)`,
    boosted: isDouble,
    correctCountDelta: calc.correctCount,
    isPerfectQuiz: calc.isPerfect,
    updateStats: true,
    now,
  });

  const historyStmts = metrics.historyRecorded
    ? []
    : buildHistoryStatements(db, tgUser.telegramId, metrics, calc.answers, sessionRow.mode, now);

  const creditedTenths = Math.round(Number(settlement.creditedUnits || 0) / TENTHS_SCALE);
  const rewardStatus =
    creditedTenths > 0 ? (isDouble ? 'doubled' : 'credited') : targetTenths > 0 ? 'capped' : 'none';

  const finalMetrics = {
    ...metrics,
    correctCount: calc.correctCount,
    score: calc.totalScore,
    stars: calc.stars,
    baseTenths: calc.baseTenths,
    bonusMultiplier: calc.bonusMultiplier,
    pendingTenths: calc.pendingTenths,
    totalTenths: creditedTenths,
    historyRecorded: true,
    review: calc.review,
  };

  await db.batch([
    db
      .prepare(
        `UPDATE game_sessions
         SET status = 'completed',
             ended_at = COALESCE(ended_at, ?),
             duration_ms = CASE WHEN duration_ms > 0 THEN duration_ms ELSE ? END,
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
        calc.totalScore,
        calc.stars,
        calc.correctCount >= 5 ? 'win' : 'completed',
        settlement.creditedUnits,
        rewardStatus,
        isDouble ? 1 : 0,
        JSON.stringify(finalMetrics),
        sessionId,
        tgUser.telegramId
      ),
    ...historyStmts,
  ]);

  const updatedProgress = await getGameProgressRow(db, tgUser.telegramId, 'brain_battle');

  return json({
    ok: true,
    claimed: true,
    doubled: isDouble,
    sessionId,
    mode: sessionRow.mode,
    score: calc.totalScore,
    stars: calc.stars,
    correctCount: calc.correctCount,
    maxStreak: Number(metrics.maxStreak || 0),
    earnedTenths: calc.pendingTenths,
    earned: calc.pendingTenths / 10,
    doubledAmount: (calc.pendingTenths * 2) / 10,
    creditedTenths,
    credited: creditedTenths / 10,
    creditedUnits: settlement.creditedUnits,
    balance: settlement.balance,
    balanceUnits: settlement.balanceUnits,
    remainingGlobalDaily: settlement.remainingGlobalDaily,
    isNewRecord: settlement.isNewRecord,
    capReason: settlement.capReason,
    rewardStatus,
    review: calc.review,
    progress: updatedProgress,
  });
}
