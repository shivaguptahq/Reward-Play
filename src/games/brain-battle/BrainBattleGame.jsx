import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Flame, Flag, Play, Sparkles, Video, XCircle } from 'lucide-react';
import { useRewards } from '../../context/RewardContext.jsx';
import { audioManager } from '../../services/audioManager.js';
import { adManager } from '../../services/adManager.js';
import { claimAdDoubleBonus, fetchLobbyState } from '../../services/gamePlatformClient.js';
import { MasterGameArtwork } from '../../components/art/MasterGameArt.jsx';
import { DiamondArt } from '../../components/art/GameArt.jsx';
import { GameLoadingScreen, GameResultModal, GameShell } from '../../components/games/index.js';
import { Button, Card, Modal, Tabs, Toast } from '../../components/ui/index.js';
import {
  BRAIN_BATTLE_CATEGORIES,
  finishQuizSession,
  reportQuizQuestion,
  requestQuizLifeline,
  startQuizSession,
  submitQuizAnswer,
} from './quizClient.js';
import './brainBattle.css';

const TUTORIAL_STEPS = [
  'Answer 10 questions (15 seconds per question): 7 easy, 2 medium, 1 moderate.',
  'Faster correct answers earn up to +25 speed bonus points! Streaks of 3, 5 & 10 ignite your Streak Flame.',
  'Earn 0.02 Diamonds per correct answer plus +0.10 bonus for 10/10 (up to 5 rewarded quizzes/day).',
];

const QUESTION_DURATION_MS = 15_000;

export default function BrainBattleGame() {
  const { syncServerBalance } = useRewards();
  const [phase, setPhase] = useState('home'); // home | loading | countdown | playing | review
  const [lobbyInfo, setLobbyInfo] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('Mixed');
  const [mode, setMode] = useState('standard'); // standard | daily | practice
  const [countdownVal, setCountdownVal] = useState(3);
  const [paused, setPaused] = useState(false);

  const [sessionId, setSessionId] = useState('');
  const [questions, setQuestions] = useState([]);
  const [qIndex, setQIndex] = useState(0);
  const [timeLeftMs, setTimeLeftMs] = useState(QUESTION_DURATION_MS);
  const [lockedAnswer, setLockedAnswer] = useState(null);
  const [answerFeedback, setAnswerFeedback] = useState(null);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [eliminatedOpts, setEliminatedOpts] = useState([]);
  const [lifelineUsed, setLifelineUsed] = useState(false);
  const [networkRetryState, setNetworkRetryState] = useState(null);
  const [toast, setToast] = useState('');

  // Result modal state
  const [resultOpen, setResultOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [resultData, setResultData] = useState(null);
  const [adDoubling, setAdDoubling] = useState(false);
  const [alreadyDoubled, setAlreadyDoubled] = useState(false);
  const [reportedIds, setReportedIds] = useState({});
  const [reportModalQ, setReportModalQ] = useState(null);

  const questionStartRef = useRef(0);
  const advanceTimerRef = useRef(null);
  const lastTickSecRef = useRef(-1);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  }, []);

  const refreshLobby = useCallback(async () => {
    try {
      const data = await fetchLobbyState();
      setLobbyInfo(data);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    refreshLobby();
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      audioManager.stopMusic();
    };
  }, [refreshLobby]);

  const startCountdownAndQuiz = async (chosenMode = mode) => {
    audioManager.unlockFromGesture();
    audioManager.play('tap');
    setMode(chosenMode);
    setPhase('loading');
    setResultOpen(false);
    setResultData(null);
    setAlreadyDoubled(false);
    setVerifyError('');

    try {
      const res = await startQuizSession({ category: selectedCategory, mode: chosenMode });
      setSessionId(res.sessionId);
      setQuestions(res.questions || []);
      setQIndex(0);
      setScore(0);
      setCorrectCount(0);
      setStreak(0);
      setMaxStreak(0);
      setEliminatedOpts([]);
      setLifelineUsed(false);
      setLockedAnswer(null);
      setAnswerFeedback(null);
      setCountdownVal(3);
      setPhase('countdown');
    } catch (err) {
      audioManager.play('error');
      showToast(err?.message || 'Unable to start quiz.');
      setPhase('home');
    }
  };

  // 3-2-1 countdown effect
  useEffect(() => {
    if (phase !== 'countdown') return undefined;
    audioManager.play('countdownTick', { urgent: countdownVal === 1 });
    if (countdownVal <= 0) {
      audioManager.play('levelStart');
      audioManager.startMusic('brain_battle');
      questionStartRef.current = Date.now();
      lastTickSecRef.current = 15;
      setTimeLeftMs(QUESTION_DURATION_MS);
      setPhase('playing');
      return undefined;
    }
    const t = setTimeout(() => setCountdownVal((v) => v - 1), 720);
    return () => clearTimeout(t);
  }, [phase, countdownVal]);

  const finalizeQuiz = useCallback(async (sid, usedLifelineFlag) => {
    audioManager.stopMusic();
    audioManager.play('drumRoll');
    setVerifying(true);
    setVerifyError('');
    setResultOpen(true);

    try {
      const res = await finishQuizSession({ sessionId: sid, usedLifeline: usedLifelineFlag });
      setResultData(res);
      setVerifying(false);
      if (res.balance !== undefined && res.balance !== null) {
        await syncServerBalance(res.balance, {
          balanceUnits: res.balanceUnits,
          refreshHistory: true,
        });
      }
      if (res.correctCount === 10) {
        audioManager.play('applause');
      } else if (res.correctCount >= 5) {
        audioManager.play('victory');
      }
      if (res.isNewRecord) {
        setTimeout(() => audioManager.play('newRecord'), 450);
      }
      refreshLobby();
    } catch (err) {
      setVerifying(false);
      setVerifyError(err?.message || 'Network verification interrupted.');
    }
  }, [refreshLobby, syncServerBalance]);

  const handleAnswerSubmit = useCallback(
    async (optIdx, { isRetry = false } = {}) => {
      if (phase !== 'playing') return;
      if (!isRetry && lockedAnswer !== null) return;

      setLockedAnswer(optIdx === null ? -1 : optIdx);
      setNetworkRetryState(null);

      try {
        const res = await submitQuizAnswer({
          sessionId,
          questionIndex: qIndex,
          selectedOption: optIdx,
        });
        setAnswerFeedback(res);
        setScore(res.scoreSoFar);
        setCorrectCount(res.correctCount);
        setStreak(res.streak);
        setMaxStreak(res.maxStreak);

        if (res.correct) {
          audioManager.play('quizCorrect', { combo: res.streak });
        } else {
          audioManager.play('quizWrong');
        }

        if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = setTimeout(() => {
          const nextIdx = qIndex + 1;
          if (nextIdx >= questions.length) {
            finalizeQuiz(sessionId, lifelineUsed);
          } else {
            setQIndex(nextIdx);
            setLockedAnswer(null);
            setAnswerFeedback(null);
            setEliminatedOpts([]);
            questionStartRef.current = Date.now();
            lastTickSecRef.current = 15;
            setTimeLeftMs(QUESTION_DURATION_MS);
          }
        }, 1500);
      } catch {
        setNetworkRetryState({ optIdx });
        showToast('Network hiccup — tap Retry to save your answer.');
      }
    },
    [finalizeQuiz, lifelineUsed, lockedAnswer, phase, qIndex, questions.length, sessionId, showToast]
  );

  // 15s Timer loop (pauses UI render drift during Pause but respects wall-clock for active question)
  useEffect(() => {
    if (phase !== 'playing' || paused || lockedAnswer !== null) return undefined;
    const id = setInterval(() => {
      const elapsed = Date.now() - questionStartRef.current;
      const left = Math.max(0, QUESTION_DURATION_MS - elapsed);
      setTimeLeftMs(left);
      const sec = Math.ceil(left / 1000);
      if (sec <= 5 && sec > 0 && sec !== lastTickSecRef.current) {
        lastTickSecRef.current = sec;
        audioManager.play('countdownTick', { urgent: sec <= 2 });
      }
      if (left <= 0) {
        clearInterval(id);
        handleAnswerSubmit(null);
      }
    }, 100);
    return () => clearInterval(id);
  }, [handleAnswerSubmit, lockedAnswer, paused, phase]);

  const handleUse5050 = async () => {
    if (mode !== 'practice' || lifelineUsed || lockedAnswer !== null) return;
    audioManager.unlockFromGesture();
    // Synchronous popup ad call straight inside tap!
    const adRes = await adManager.watchRewardedAd({
      gameId: 'brain_battle',
      sessionId,
      placement: 'lifeline_5050',
      format: 'popup',
      onPause: () => setPaused(true),
      onResume: () => setPaused(false),
    });
    if (!adRes.ok) {
      showToast(adRes.message);
      return;
    }
    try {
      const res = await requestQuizLifeline({ sessionId, questionIndex: qIndex });
      if (res.ok) {
        setEliminatedOpts(res.eliminatedIndices || []);
        setLifelineUsed(true);
        audioManager.play('powerup');
      }
    } catch (err) {
      showToast(err?.message || 'Unable to activate 50:50 lifeline.');
    }
  };

  const handleDoubleReward = async () => {
    if (adDoubling || alreadyDoubled || !resultData?.credited) return;
    audioManager.unlockFromGesture();
    setAdDoubling(true);
    const adRes = await adManager.watchRewardedAd({
      gameId: 'brain_battle',
      sessionId,
      placement: 'result_double',
      format: 'interstitial',
    });
    if (!adRes.ok) {
      setAdDoubling(false);
      showToast(adRes.message);
      return;
    }
    try {
      const bonusRes = await claimAdDoubleBonus({
        sessionId,
        gameId: 'brain_battle',
        placement: 'result_double',
      });
      setAdDoubling(false);
      if (bonusRes.ok) {
        setAlreadyDoubled(true);
        audioManager.play('diamondFly');
        setResultData((prev) =>
          prev ? { ...prev, credited: bonusRes.totalSessionReward } : prev
        );
        if (bonusRes.balance !== undefined && bonusRes.balance !== null) {
          await syncServerBalance(bonusRes.balance, {
            balanceUnits: bonusRes.balanceUnits,
            refreshHistory: true,
          });
        }
        refreshLobby();
      } else {
        showToast(bonusRes.message || 'Daily ad bonus limit reached.');
      }
    } catch (err) {
      setAdDoubling(false);
      showToast(err?.message || 'Unable to apply x2 reward.');
    }
  };

  const prog = lobbyInfo?.progress?.brain_battle || { bestScore: 0, gamesPlayed: 0 };
  const dayStats = lobbyInfo?.dailyLimits?.byGame?.brain_battle || {
    diamondsRemaining: 1.5,
    rewardedSessions: 0,
    sessionLimit: 5,
    adCounts: {},
    adLimits: { result_double: 5, lifeline_5050: 3 },
  };
  const globalRemaining = lobbyInfo?.dailyLimits?.globalRemainingDiamonds ?? 5;
  const currentQ = questions[qIndex];

  const canDouble =
    Boolean(resultData?.credited > 0) &&
    !alreadyDoubled &&
    globalRemaining > 0 &&
    (dayStats.adCounts?.result_double || 0) < (dayStats.adLimits?.result_double || 5);

  return (
    <GameShell
      gameId="brain_battle"
      title="Brain Battle"
      subtitle={
        phase === 'playing'
          ? `Q${qIndex + 1}/10 • ${currentQ?.category || selectedCategory}`
          : 'Fast 10-Question Quiz'
      }
      inMatch={phase === 'playing' || phase === 'countdown'}
      isRewardedRound={mode !== 'practice'}
      paused={paused}
      onPauseChange={setPaused}
      onRestart={() => startCountdownAndQuiz(mode)}
      onExit={() => setPhase('home')}
      tutorialSteps={TUTORIAL_STEPS}
    >
      <Toast message={toast} tone="danger" />

      {phase === 'loading' && (
        <GameLoadingScreen
          gameId="brain_battle"
          title="Preparing Quiz"
          progress={75}
          tip="Speed bonus adds up to +25 points per question!"
        />
      )}

      {phase === 'home' && (
        <div className="bb-wrap">
          <div className="bb-hero">
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#FDE047' }}>
                VIOLET EDITION • 11 CATEGORIES
              </div>
              <h2 style={{ margin: '4px 0', fontSize: 22, fontWeight: 900 }}>
                Win up to 0.30 Diamonds
              </h2>
              <div style={{ fontSize: 13, opacity: 0.9 }}>
                0.02 per right answer + 0.10 for 10/10!
              </div>
            </div>
            <MasterGameArtwork gameId="brain_battle" size={68} />
          </div>

          <div className="bb-stats-row">
            <div className="bb-stat-box">
              <div className="rp-caption">Best Score</div>
              <div className="tabular" style={{ fontSize: 17, fontWeight: 900 }}>
                {(prog.bestScore || 0).toLocaleString()}
              </div>
            </div>
            <div className="bb-stat-box">
              <div className="rp-caption">Quizzes</div>
              <div className="tabular" style={{ fontSize: 17, fontWeight: 900 }}>
                {prog.gamesPlayed || 0}
              </div>
            </div>
            <div className="bb-stat-box">
              <div className="rp-caption">Today Left</div>
              <div className="tabular" style={{ fontSize: 17, fontWeight: 900, color: 'var(--rp-green-deep)' }}>
                {Math.max(0, (dayStats.sessionLimit || 5) - (dayStats.rewardedSessions || 0))}/{dayStats.sessionLimit || 5}
              </div>
            </div>
          </div>

          {globalRemaining <= 0 && (
            <Card style={{ background: '#FEF3C7', borderColor: '#F59E0B' }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#92400E' }}>
                Today&apos;s Diamond limit is reached. You can still play anytime for records, missions, and stars!
              </div>
            </Card>
          )}

          <div>
            <div className="rp-caption" style={{ fontWeight: 900, marginBottom: 6 }}>
              Choose Mode
            </div>
            <Tabs
              items={[
                { id: 'standard', label: 'Rewarded Quiz' },
                { id: 'daily', label: 'Daily Challenge' },
                { id: 'practice', label: 'Practice (0 Dia)' },
              ]}
              value={mode}
              onChange={setMode}
              ariaLabel="Brain Battle Mode"
            />
          </div>

          {mode !== 'daily' && (
            <div>
              <div className="rp-caption" style={{ fontWeight: 900, marginBottom: 6 }}>
                Category
              </div>
              <div className="bb-cat-grid">
                {BRAIN_BATTLE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`bb-cat-chip ${selectedCategory === cat ? 'bb-cat-chip--active' : ''}`}
                    onClick={() => {
                      audioManager.play('tap');
                      setSelectedCategory(cat);
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ marginTop: 'auto', paddingTop: 8 }}>
            <Button variant="primary" block size="lg" onClick={() => startCountdownAndQuiz(mode)}>
              <Play size={19} />
              <span>
                {mode === 'daily'
                  ? 'Start Daily Challenge'
                  : mode === 'practice'
                  ? 'Start Practice Quiz'
                  : 'Start Rewarded Quiz'}
              </span>
            </Button>
          </div>
        </div>
      )}

      {phase === 'countdown' && (
        <div className="bb-countdown">
          <div className="rp-heading">Get Ready!</div>
          <motion.div
            key={countdownVal}
            className="bb-countdown-num"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.25 }}
          >
            {countdownVal > 0 ? countdownVal : 'GO!'}
          </motion.div>
          <p className="muted" style={{ fontWeight: 700 }}>
            {mode === 'daily' ? 'Same 10 questions for everyone today' : selectedCategory}
          </p>
        </div>
      )}

      {phase === 'playing' && currentQ && (
        <div className="bb-wrap">
          <div className="bb-q-hud">
            <span className="tabular" style={{ fontWeight: 900, fontSize: 14 }}>
              Score: {score}
            </span>
            {streak >= 2 && (
              <span className="bb-streak-pill">
                <Flame size={15} fill="#F59E0B" color="#B45309" />
                <span>{streak} Streak!</span>
              </span>
            )}
            <span className="tabular" style={{ fontWeight: 900, fontSize: 14, color: timeLeftMs <= 5000 ? '#DC2626' : '#6D28D9' }}>
              {Math.ceil(timeLeftMs / 1000)}s
            </span>
          </div>

          <div className="bb-timer-bar" aria-label="Question timer">
            <div
              className={`bb-timer-fill ${timeLeftMs <= 5000 ? 'bb-timer-fill--urgent' : ''}`}
              style={{ width: `${(timeLeftMs / QUESTION_DURATION_MS) * 100}%` }}
            />
          </div>

          <div className="bb-q-card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="mg-game-cat">{currentQ.category}</span>
              <span className="rp-caption" style={{ textTransform: 'capitalize' }}>
                {currentQ.difficulty}
              </span>
            </div>

            <div className="bb-q-text">{currentQ.text}</div>

            <div className="bb-options">
              {currentQ.options.map((optText, idx) => {
                const isEliminated = eliminatedOpts.includes(idx);
                const answered = answerFeedback !== null;
                const isCorrectOpt = answered && answerFeedback.correctId === idx;
                const isWrongSelected =
                  answered && lockedAnswer === idx && !answerFeedback.correct;

                let cls = 'bb-opt-btn';
                if (isCorrectOpt) cls += ' bb-opt-btn--correct';
                else if (isWrongSelected) cls += ' bb-opt-btn--wrong';
                else if (isEliminated) cls += ' bb-opt-btn--eliminated';

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={lockedAnswer !== null || isEliminated}
                    className={cls}
                    onClick={() => handleAnswerSubmit(idx)}
                  >
                    <span>{optText}</span>
                    {isCorrectOpt && <CheckCircle2 size={20} color="#16A34A" />}
                    {isWrongSelected && <XCircle size={20} color="#DC2626" />}
                  </button>
                );
              })}
            </div>

            {networkRetryState && (
              <Button
                variant="gold"
                block
                onClick={() => handleAnswerSubmit(networkRetryState.optIdx, { isRetry: true })}
              >
                Retry Submitting Answer
              </Button>
            )}

            {answerFeedback && (
              <div className="bb-explanation">
                {answerFeedback.timedOut
                  ? 'Time expired! '
                  : answerFeedback.correct
                  ? `Correct (+${answerFeedback.pointsEarned} pts)! `
                  : 'Not quite. '}
                {answerFeedback.explanation}
              </div>
            )}

            {mode === 'practice' && !lifelineUsed && lockedAnswer === null && (
              <Button variant="gold" size="sm" onClick={handleUse5050}>
                <Video size={16} />
                <span>Watch Ad: 50:50 Lifeline</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {phase === 'review' && resultData?.review && (
        <div className="bb-wrap">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 className="rp-heading" style={{ fontSize: 18 }}>Answer Review</h2>
            <Button size="sm" variant="primary" onClick={() => setPhase('home')}>
              Done
            </Button>
          </div>
          <div className="col" style={{ gap: 10 }}>
            {resultData.review.map((r) => (
              <Card key={r.id}>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                  <span className="row" style={{ gap: 6, fontWeight: 900, fontSize: 13 }}>
                    {r.correct ? (
                      <CheckCircle2 size={16} color="#16A34A" />
                    ) : (
                      <XCircle size={16} color="#DC2626" />
                    )}
                    Q{r.index + 1}
                  </span>
                  <button
                    type="button"
                    className="home-see-all"
                    disabled={Boolean(reportedIds[r.id])}
                    onClick={() => setReportModalQ(r)}
                  >
                    <Flag size={13} />
                    <span>{reportedIds[r.id] ? 'Reported' : 'Report'}</span>
                  </button>
                </div>
                <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 4 }}>{r.text}</div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#15803D' }}>
                  Answer: {r.options?.[r.correctId]}
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  {r.explanation}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      <GameResultModal
        open={resultOpen}
        won={(resultData?.correctCount || 0) >= 5}
        title={resultData?.correctCount === 10 ? 'Perfect 10/10!' : 'Quiz Complete!'}
        stars={resultData?.stars || 0}
        score={resultData?.score ?? score}
        bestScore={prog.bestScore || 0}
        isNewRecord={Boolean(resultData?.isNewRecord)}
        breakdown={[
          { label: 'Correct Answers', value: `${resultData?.correctCount ?? correctCount} / 10` },
          { label: 'Best Streak', value: `${resultData?.maxStreak ?? maxStreak} in a row` },
          { label: 'Mode', value: mode.toUpperCase() },
        ]}
        nextGoalText={
          (resultData?.correctCount ?? correctCount) < 10
            ? 'Hit 10/10 correct for +0.10 bonus Diamonds!'
            : 'Perfect round! Try Daily Challenge or another category.'
        }
        verifying={verifying}
        verifyError={verifyError}
        onRetryVerify={() => finalizeQuiz(sessionId, lifelineUsed)}
        diamondsGranted={resultData?.credited ?? 0}
        canDoubleWithAd={canDouble}
        adDoubling={adDoubling}
        alreadyDoubled={alreadyDoubled}
        onDoubleWithAd={handleDoubleReward}
        primaryLabel="Review Answers"
        onPrimary={() => {
          setResultOpen(false);
          setPhase('review');
        }}
        secondaryLabel="Play Again"
        onSecondary={() => startCountdownAndQuiz(mode)}
      />

      <Modal
        open={Boolean(reportModalQ)}
        onClose={() => setReportModalQ(null)}
        title="Report Question Issue"
      >
        {reportModalQ && (
          <div className="col" style={{ gap: 10 }}>
            <p style={{ fontSize: 13, fontWeight: 700 }}>{reportModalQ.text}</p>
            {['Outdated or inaccurate answer', 'Unclear wording / typo', 'Wrong category'].map((reason) => (
              <Button
                key={reason}
                variant="soft"
                block
                onClick={async () => {
                  await reportQuizQuestion({ questionId: reportModalQ.id, reason }).catch(() => {});
                  setReportedIds((prev) => ({ ...prev, [reportModalQ.id]: true }));
                  setReportModalQ(null);
                  showToast('Thank you! Question flagged for review.');
                }}
              >
                {reason}
              </Button>
            ))}
          </div>
        )}
      </Modal>
    </GameShell>
  );
}
