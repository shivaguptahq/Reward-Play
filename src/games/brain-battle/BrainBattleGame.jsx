import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Settings } from 'lucide-react';
import { useRewards } from '../../context/RewardContext.jsx';
import { audioManager } from '../../services/audioManager.js';
import { adManager } from '../../services/adManager.js';
import { useTelegramBackButton } from '../../hooks/useTelegramBackButton.js';
import { videoIconImg } from '../../config/assets.js';
import { DiamondArt } from '../../components/art/GameArt.jsx';
import { GameSettingsSheet } from '../../components/games/GameSettingsSheet.jsx';
import { BalancePill, Button, Modal, Toast } from '../../components/ui/index.js';
import CategoryWheel3D from './CategoryWheel3D.jsx';
import { ensureQuizDataInStorage } from './data.js';
import {
  QUIZ_WHEEL_CATEGORIES,
  finishQuizSession,
  startQuizSession,
  submitQuizAnswer,
} from './quizClient.js';
import './brainBattle.css';

const QUESTION_DURATION_MS = 5_000;
const ADVANCE_DELAY_MS = 900;

function formatDiamondAmount(val) {
  const num = Number(val || 0);
  if (!Number.isFinite(num) || num <= 0) return '0';
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(1)));
}

export default function BrainBattleGame() {
  const nav = useNavigate();
  const { balance, syncServerBalance } = useRewards();

  const [phase, setPhase] = useState('home'); // home | loading | playing | result
  const [selectedCategory, setSelectedCategory] = useState(QUIZ_WHEEL_CATEGORIES[0]);
  const [wheelMoving, setWheelMoving] = useState(false);
  const [startingQuiz, setStartingQuiz] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quitConfirmOpen, setQuitConfirmOpen] = useState(false);
  const [bgPaused, setBgPaused] = useState(false);

  const [sessionId, setSessionId] = useState('');
  const [questions, setQuestions] = useState([]);
  const [qIndex, setQIndex] = useState(0);
  const [timeLeftMs, setTimeLeftMs] = useState(QUESTION_DURATION_MS);
  const [lockedAnswer, setLockedAnswer] = useState(null); // null | -1 (timeout) | 0..3
  const [lockedOptionId, setLockedOptionId] = useState(null);
  const [answerFeedback, setAnswerFeedback] = useState(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [toast, setToast] = useState('');

  // Result screen state
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [startError, setStartError] = useState('');
  const [resultData, setResultData] = useState(null);
  const [claimed, setClaimed] = useState(false);
  const [claimingAction, setClaimingAction] = useState(null); // null | 'claim' | 'double' | 'ad'
  const [claimMessage, setClaimMessage] = useState('');
  const [diamondPopKey, setDiamondPopKey] = useState(0);

  const elapsedActiveMsRef = useRef(0);
  const lastTickTsRef = useRef(0);
  const advanceTimerRef = useRef(null);
  const historyGuardPushedRef = useRef(false);
  const isSubmittingAnswerRef = useRef(false);
  const claimLockRef = useRef(false);
  const startLockRef = useRef(false);
  const questionSeqRef = useRef(0);
  const activeSessionRef = useRef('');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2400);
  }, []);

  useEffect(() => {
    ensureQuizDataInStorage();
    audioManager.registerGamePack('brain_battle');
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      audioManager.stopMusic();
      audioManager.releaseGamePack('brain_battle');
    };
  }, []);

  // Pause 5s timer when app moves to background or loses window focus
  useEffect(() => {
    const syncVisibility = () => {
      setBgPaused(document.visibilityState === 'hidden');
    };
    const onBlur = () => setBgPaused(true);
    const onFocus = () => setBgPaused(document.visibilityState === 'hidden');

    document.addEventListener('visibilitychange', syncVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const isTimerPaused = bgPaused || quitConfirmOpen || settingsOpen || phase !== 'playing';

  const resetFinishedQuizToHome = useCallback(() => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    questionSeqRef.current += 1;
    activeSessionRef.current = '';
    isSubmittingAnswerRef.current = false;
    claimLockRef.current = false;
    startLockRef.current = false;
    setStartingQuiz(false);
    setWheelMoving(false);
    setQuestions([]);
    setSessionId('');
    setLockedAnswer(null);
    setLockedOptionId(null);
    setAnswerFeedback(null);
    setResultData(null);
    setClaimed(false);
    setClaimingAction(null);
    setClaimMessage('');
    setVerifyError('');
    setStartError('');
    setQuitConfirmOpen(false);
    setPhase('home');
  }, []);

  const settleUnclaimedReward = useCallback(
    async (actionType = 'claim') => {
      if (!sessionId || claimed || claimLockRef.current) return null;
      const pendingTenths = Number(resultData?.earnedTenths || 0);
      if (pendingTenths <= 0) return null;

      claimLockRef.current = true;
      setClaimingAction(actionType);
      setClaimMessage('');
      try {
        const res = await finishQuizSession({ sessionId, action: actionType });
        setClaimed(true);
        setResultData((prev) => ({ ...(prev || {}), ...res }));
        setDiamondPopKey((k) => k + 1);
        audioManager.play('diamondCollect');
        audioManager.play('diamondFly');
        if (res.balance !== undefined && res.balance !== null) {
          await syncServerBalance(res.balance, {
            balanceUnits: res.balanceUnits,
            refreshHistory: true,
          });
        }
        return res;
      } catch (err) {
        setClaimMessage(err?.message || 'Unable to claim reward right now.');
        return null;
      } finally {
        claimLockRef.current = false;
        setClaimingAction(null);
      }
    },
    [claimed, resultData?.earnedTenths, sessionId, syncServerBalance]
  );

  const startNewQuiz = useCallback(
    async (categoryToPlay = selectedCategory) => {
      if (startLockRef.current || claimLockRef.current || wheelMoving) return;
      startLockRef.current = true;
      setStartingQuiz(true);
      audioManager.unlockFromGesture();
      audioManager.play('tap');
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);

      setPhase('loading');
      setResultData(null);
      setClaimed(false);
      setClaimingAction(null);
      setClaimMessage('');
      setVerifyError('');
      setStartError('');
      setQuitConfirmOpen(false);
      isSubmittingAnswerRef.current = false;

      try {
        const res = await startQuizSession({ category: categoryToPlay, mode: 'standard' });
        questionSeqRef.current += 1;
        activeSessionRef.current = res.sessionId;
        setSessionId(res.sessionId);
        setQuestions(res.questions || []);
        setQIndex(0);
        setCorrectCount(0);
        setLockedAnswer(null);
        setLockedOptionText(null);
        setAnswerFeedback(null);
        elapsedActiveMsRef.current = 0;
        lastTickTsRef.current = performance.now();
        setTimeLeftMs(QUESTION_DURATION_MS);
        setPhase('playing');
        startLockRef.current = false;
        setStartingQuiz(false);

        if (!historyGuardPushedRef.current && typeof window !== 'undefined') {
          window.history.pushState({ quizFlow: true }, '');
          historyGuardPushedRef.current = true;
        }
      } catch (err) {
        audioManager.play('error');
        startLockRef.current = false;
        setStartingQuiz(false);
        setStartError(err?.message || 'Unable to start quiz. Please try again.');
      }
    },
    [selectedCategory, wheelMoving]
  );

  const loadResultPreview = useCallback(async (sid) => {
    setVerifying(true);
    setVerifyError('');
    setClaimed(false);
    setClaimMessage('');
    setPhase('result');

    try {
      const res = await finishQuizSession({ sessionId: sid, action: 'preview' });
      setResultData(res);
      setClaimed(Boolean(res.claimed));
      setVerifying(false);
      audioManager.play('quizResult');
    } catch (err) {
      setVerifying(false);
      setVerifyError(err?.message || 'Unable to calculate quiz results.');
    }
  }, []);

  const handleAnswerSubmit = useCallback(
    async (optIdx, { timedOut = false, optionId = null, optionText = null } = {}) => {
      if (phase !== 'playing' || lockedAnswer !== null || isSubmittingAnswerRef.current) return;

      const currentQuestion = questions[qIndex];
      const fallbackItem = !timedOut && optIdx !== null ? currentQuestion?.optionItems?.[optIdx] : null;
      const chosenId = !timedOut ? optionId || fallbackItem?.id || null : null;
      const chosenText =
        !timedOut && optionText !== null
          ? optionText
          : fallbackItem?.text ?? currentQuestion?.options?.[optIdx] ?? null;

      // Capture token to ignore stale server responses after question changes or restarts
      const activeSeq = questionSeqRef.current;
      const activeSid = sessionId;

      // 1. INSTANT lock & visual highlight BEFORE any network call (0ms delay!)
      isSubmittingAnswerRef.current = true;
      setLockedAnswer(timedOut || optIdx === null ? -1 : optIdx);
      setLockedOptionId(timedOut ? null : chosenId);

      try {
        const res = await submitQuizAnswer({
          sessionId: activeSid,
          questionIndex: qIndex,
          selectedOption: timedOut ? null : optIdx,
          selectedOptionId: chosenId,
          selectedOptionText: chosenText,
          timedOut,
        });

        // Guard against stale response from a previous question or session
        if (questionSeqRef.current !== activeSeq || activeSessionRef.current !== activeSid) {
          return;
        }

        setCorrectCount(res.correctCount);
        setAnswerFeedback(res);

        if (timedOut) {
          audioManager.play('timeUp');
        } else if (res.correct) {
          audioManager.play('quizCorrect', { combo: res.streak });
        } else {
          audioManager.play('quizWrong');
        }

        if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = setTimeout(() => {
          if (questionSeqRef.current !== activeSeq || activeSessionRef.current !== activeSid) {
            return;
          }
          questionSeqRef.current += 1;
          isSubmittingAnswerRef.current = false;
          const nextIdx = qIndex + 1;
          if (nextIdx >= questions.length) {
            loadResultPreview(activeSid);
          } else {
            setQIndex(nextIdx);
            setLockedAnswer(null);
            setLockedOptionId(null);
            setAnswerFeedback(null);
            elapsedActiveMsRef.current = 0;
            lastTickTsRef.current = performance.now();
            setTimeLeftMs(QUESTION_DURATION_MS);
          }
        }, timedOut ? 350 : ADVANCE_DELAY_MS);
      } catch {
        if (questionSeqRef.current !== activeSeq || activeSessionRef.current !== activeSid) {
          return;
        }
        isSubmittingAnswerRef.current = false;
        setLockedAnswer(null);
        setLockedOptionId(null);
        showToast('Network issue — please tap again.');
      }
    },
    [loadResultPreview, lockedAnswer, phase, qIndex, questions, sessionId, showToast]
  );

  // 5-second neon lime timer using active frame deltas (pauses in background / dialog)
  useEffect(() => {
    if (phase !== 'playing' || lockedAnswer !== null || isTimerPaused) return undefined;

    lastTickTsRef.current = performance.now();
    let rafId = 0;

    const frame = (now) => {
      const delta = Math.max(0, Math.min(100, now - lastTickTsRef.current));
      lastTickTsRef.current = now;
      elapsedActiveMsRef.current += delta;

      const left = Math.max(0, QUESTION_DURATION_MS - elapsedActiveMsRef.current);
      setTimeLeftMs(left);

      if (left <= 0) {
        handleAnswerSubmit(null, { timedOut: true });
        return;
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [handleAnswerSubmit, isTimerPaused, lockedAnswer, phase]);

  const handleClaimTap = async () => {
    if (claimed || claimLockRef.current || Number(resultData?.earnedTenths || 0) <= 0) return;
    audioManager.unlockFromGesture();
    await settleUnclaimedReward('claim');
  };

  const handleDoubleTap = async () => {
    if (claimed || claimLockRef.current || Number(resultData?.earnedTenths || 0) <= 0) return;
    audioManager.unlockFromGesture();
    claimLockRef.current = true;
    setClaimingAction('ad');
    setClaimMessage('');

    const adRes = await adManager.watchRewardedAd({
      gameId: 'brain_battle',
      sessionId,
      placement: 'result_double',
      format: 'interstitial',
    });

    if (!adRes.ok) {
      claimLockRef.current = false;
      setClaimingAction(null);
      setClaimMessage(adRes.message || 'Ad not completed. Tap Claim to collect your reward.');
      return;
    }

    setClaimingAction('double');
    try {
      const res = await finishQuizSession({ sessionId, action: 'double' });
      setClaimed(true);
      setResultData((prev) => ({ ...(prev || {}), ...res }));
      setDiamondPopKey((k) => k + 1);
      audioManager.play('diamondCollect');
      audioManager.play('diamondFly');
      if (res.balance !== undefined && res.balance !== null) {
        await syncServerBalance(res.balance, {
          balanceUnits: res.balanceUnits,
          refreshHistory: true,
        });
      }
    } catch (err) {
      setClaimMessage(err?.message || 'Unable to apply doubled reward.');
    } finally {
      claimLockRef.current = false;
      setClaimingAction(null);
    }
  };

  const handlePlayAgainTap = async () => {
    if (claimLockRef.current) return;
    audioManager.unlockFromGesture();
    if (!claimed && Number(resultData?.earnedTenths || 0) > 0) {
      await settleUnclaimedReward('claim');
    }
    await startNewQuiz(selectedCategory);
  };

  const handleBackAction = useCallback(async () => {
    if (claimLockRef.current) return;
    audioManager.unlockFromGesture();
    if (phase === 'playing') {
      audioManager.play('popupOpen');
      setQuitConfirmOpen(true);
      return;
    }
    if (phase === 'result') {
      if (!claimed && Number(resultData?.earnedTenths || 0) > 0) {
        await settleUnclaimedReward('claim');
      }
      audioManager.play('back');
      resetFinishedQuizToHome();
      return;
    }
    audioManager.play('back');
    nav('/games');
  }, [claimed, nav, phase, resetFinishedQuizToHome, resultData?.earnedTenths, settleUnclaimedReward]);

  useTelegramBackButton(true, handleBackAction);

  useEffect(() => {
    if (phase !== 'playing' && phase !== 'result') return undefined;
    const onPopState = () => {
      if (phase === 'playing') {
        window.history.pushState({ quizFlow: true }, '');
        setQuitConfirmOpen(true);
      } else if (phase === 'result') {
        handleBackAction();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleBackAction, phase]);

  const handleConfirmQuit = () => {
    audioManager.play('back');
    resetFinishedQuizToHome();
  };

  const currentQ = questions[qIndex];
  const timerPct = Math.max(0, Math.min(100, (timeLeftMs / QUESTION_DURATION_MS) * 100));
  const finalScore = resultData?.correctCount ?? correctCount;
  const earnedTenths = Number(resultData?.earnedTenths || 0);
  const earnedDiamonds = Number(resultData?.earned ?? earnedTenths / 10);
  const doubledDiamonds = Number(resultData?.doubledAmount ?? 0);
  const canDoubleReward =
    earnedTenths > 0 &&
    (resultData?.canDouble !== undefined
      ? Boolean(resultData.canDouble)
      : doubledDiamonds > earnedDiamonds);
  const isActionBusy = claimingAction !== null;

  return (
    <div className="qz-root" onPointerDown={() => audioManager.unlockFromGesture()}>
      <Toast message={toast} tone="danger" />

      {/* Minimal Header: Back arrow | Diamond Balance (no +) & Settings */}
      <header className="qz-header">
        <button
          type="button"
          className="qz-icon-btn"
          aria-label="Back"
          disabled={isActionBusy}
          onClick={handleBackAction}
        >
          <ArrowLeft size={22} />
        </button>

        <div className="qz-header-right">
          <motion.div
            key={diamondPopKey}
            animate={diamondPopKey > 0 ? { scale: [1, 1.18, 1] } : { scale: 1 }}
            transition={{ duration: 0.35 }}
          >
            <BalancePill balance={balance} decimals={1} />
          </motion.div>
          <button
            type="button"
            className="qz-icon-btn"
            aria-label="Settings"
            disabled={isActionBusy}
            onClick={() => {
              audioManager.play('popupOpen');
              setSettingsOpen(true);
            }}
          >
            <Settings size={20} />
          </button>
        </div>
      </header>

      {/* Category Screen (Select Category Heading + 3D Wheel + Start Now) */}
      {phase === 'home' && (
        <main className="qz-category-screen">
          <h1 className="qz-select-heading">Select Category</h1>
          <div className="qz-wheel-area">
            <CategoryWheel3D
              categories={QUIZ_WHEEL_CATEGORIES}
              value={selectedCategory}
              onChange={setSelectedCategory}
              onMovingChange={setWheelMoving}
            />
          </div>

          <div className="qz-start-wrap">
            <motion.button
              type="button"
              className="qz-start-btn"
              disabled={wheelMoving || startingQuiz}
              whileTap={!wheelMoving && !startingQuiz ? { scale: 0.96 } : undefined}
              onClick={() => startNewQuiz(selectedCategory)}
            >
              {startingQuiz ? 'Starting...' : 'Start Now'}
            </motion.button>
          </div>
        </main>
      )}

      {/* Loading Screen (spinner only, or error + Retry on failure) */}
      {phase === 'loading' && (
        <main className="qz-loading-screen" aria-busy={!startError}>
          {startError ? (
            <div className="qz-result-err">
              <div>{startError}</div>
              <div className="row" style={{ gap: 10, justifyContent: 'center' }}>
                <button
                  type="button"
                  className="qz-retry-btn"
                  onClick={() => startNewQuiz(selectedCategory)}
                >
                  Retry
                </button>
                <button
                  type="button"
                  className="qz-retry-btn"
                  onClick={() => {
                    setStartError('');
                    setPhase('home');
                  }}
                >
                  Back
                </button>
              </div>
            </div>
          ) : (
            <div className="qz-spinner" role="status" aria-label="Loading" />
          )}
        </main>
      )}

      {/* Continuous Question Screen */}
      {phase === 'playing' && currentQ && (
        <main className="qz-question-screen">
          <div className="qz-progress-wrap">
            <div className="qz-progress-track" aria-label="Time remaining">
              <div className="qz-progress-fill" style={{ width: `${timerPct}%` }} />
            </div>

            <div className="qz-meta-row">
              <span>Question {qIndex + 1} of 10</span>
              <span className="tabular">Correct {correctCount}/10</span>
            </div>
          </div>

          <div className="qz-question-body">
            <h2 className="qz-question-text">{currentQ.text}</h2>

            <div className="qz-options">
              {(currentQ.optionItems || currentQ.options.map((t, oi) => ({ id: `${currentQ.id}_opt_${oi}`, text: t }))).map((opt, idx) => {
                const answered = answerFeedback !== null;
                const isSelected = lockedOptionId !== null && opt.id === lockedOptionId;
                const serverCorrectId = answerFeedback?.correctOptionId;
                const isRight =
                  answered &&
                  (serverCorrectId
                    ? opt.id === serverCorrectId
                    : answerFeedback.correct && isSelected);
                const isWrongSelected =
                  answered && isSelected && !answerFeedback.correct;

                let cls = 'qz-opt-btn';
                if (isRight) cls += ' qz-opt-btn--correct';
                else if (isWrongSelected) cls += ' qz-opt-btn--wrong';
                else if (!answered && isSelected) cls += ' qz-opt-btn--selected';

                return (
                  <motion.button
                    key={opt.id}
                    type="button"
                    className={cls}
                    disabled={lockedAnswer !== null}
                    whileTap={lockedAnswer === null ? { scale: 0.98 } : undefined}
                    onClick={() => handleAnswerSubmit(idx, { optionId: opt.id, optionText: opt.text })}
                  >
                    <span>{opt.text}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </main>
      )}

      {/* Full-Screen Unboxed Result View */}
      {phase === 'result' && (
        <motion.main
          className="qz-result-screen"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="qz-result-score-big tabular">{finalScore} out of 10</div>

          {verifying ? (
            <div className="qz-result-status">Calculating reward...</div>
          ) : verifyError ? (
            <div className="qz-result-err">
              <div>{verifyError}</div>
              <button
                type="button"
                className="qz-retry-btn"
                onClick={() => loadResultPreview(sessionId)}
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="qz-result-actions-stack">
              {earnedTenths > 0 && (
                <>
                  <motion.button
                    type="button"
                    className={`qz-claim-btn ${claimed ? 'qz-claim-btn--claimed' : ''}`.trim()}
                    disabled={claimed || isActionBusy}
                    whileTap={!claimed && !isActionBusy ? { scale: 0.97 } : undefined}
                    onClick={handleClaimTap}
                  >
                    {claimed ? (
                      <>
                        <Check size={20} strokeWidth={3} />
                        <span>Claimed</span>
                      </>
                    ) : (
                      <>
                        <span>
                          {claimingAction === 'claim'
                            ? 'Claiming...'
                            : `Claim ${formatDiamondAmount(earnedDiamonds)}`}
                        </span>
                        <DiamondArt size={22} />
                      </>
                    )}
                  </motion.button>

                  {canDoubleReward && (
                    <motion.button
                      type="button"
                      className="qz-double-btn"
                      disabled={claimed || isActionBusy}
                      whileTap={!claimed && !isActionBusy ? { scale: 0.97 } : undefined}
                      onClick={handleDoubleTap}
                    >
                      <span className="qz-double-icon-wrap">
                        <img src={videoIconImg} alt="" className="qz-double-video-icon" />
                        <span className="qz-double-x2-badge">x2</span>
                      </span>
                      <span className="tabular">
                        {claimingAction === 'ad'
                          ? 'Loading ad...'
                          : claimingAction === 'double'
                          ? 'Applying x2...'
                          : `Get ${formatDiamondAmount(doubledDiamonds)}`}
                      </span>
                      <DiamondArt size={20} />
                    </motion.button>
                  )}
                </>
              )}

              {earnedTenths <= 0 && resultData?.capReason && (
                <div className="qz-result-msg" role="status">
                  {resultData.capReason}
                </div>
              )}

              {claimMessage && (
                <div className="qz-result-msg" role="alert">
                  {claimMessage}
                </div>
              )}

              <motion.button
                type="button"
                className="qz-play-again-btn"
                disabled={isActionBusy}
                whileTap={!isActionBusy ? { scale: 0.97 } : undefined}
                onClick={handlePlayAgainTap}
              >
                Play Again
              </motion.button>
            </div>
          )}
        </motion.main>
      )}

      {/* Quit Confirmation Popup during active quiz */}
      <Modal
        open={quitConfirmOpen}
        onClose={() => setQuitConfirmOpen(false)}
        title="Quit Quiz?"
      >
        <div className="col" style={{ gap: 14 }}>
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.45, margin: 0 }}>
            Your current progress will be lost if you leave now.
          </p>
          <div className="grid-2">
            <Button variant="soft" onClick={() => setQuitConfirmOpen(false)}>
              Continue
            </Button>
            <Button variant="danger" onClick={handleConfirmQuit}>
              Quit
            </Button>
          </div>
        </div>
      </Modal>

      {/* Settings Sheet */}
      <GameSettingsSheet
        open={settingsOpen}
        onClose={() => {
          audioManager.play('popupClose');
          setSettingsOpen(false);
        }}
      />
    </div>
  );
}
