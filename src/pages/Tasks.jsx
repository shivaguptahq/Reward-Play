import { useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import diamondImg from '../images/diamond-logo-2-Photoroom.png';
import { useTasks } from '../hooks/useTasks.js';
import SnakeGameModal from '../components/SnakeGameModal.jsx';
import './Tasks.css';

export default function Tasks() {
  const nav = useNavigate();
  const {
    sortedTasks,
    chest,
    isWatchingAd,
    adError,
    adSuccess,
    bonusBusy,
    bonusError,
    bonusSuccess,
    startLinkTask,
    verifyLinkTask,
    watchAdTask,
    startSnakeSession,
    recordSnakeDiamond,
    claimSnakeSession,
    completeSnakeSession,
    claimDailyChest,
  } = useTasks();
  const [snakeOpen, setSnakeOpen] = useState(false);

  const rowRefs = useRef({});
  const prevTopsRef = useRef({});

  // FLIP animation when task order changes across status groups
  useLayoutEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const nextTops = {};
    for (const { task } of sortedTasks) {
      const el = rowRefs.current[task.id];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      nextTops[task.id] = rect.top;

      if (!reducedMotion && prevTopsRef.current[task.id] !== undefined) {
        const dy = prevTopsRef.current[task.id] - rect.top;
        if (Math.abs(dy) > 1) {
          el.style.transition = 'none';
          el.style.transform = `translateY(${dy}px)`;
          el.getBoundingClientRect();
          el.style.transition = 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)';
          el.style.transform = 'translateY(0)';
        }
      }
    }
    prevTopsRef.current = nextTops;
  }, [sortedTasks]);

  const snakeItem = sortedTasks.find((item) => item.task.type === 'snake');
  const progressPercent = Math.min(
    100,
    Math.round((chest.completedCount / chest.targetCount) * 100)
  );

  const handleBack = () => {
    if (window.history.length > 1) {
      nav(-1);
    } else {
      nav('/');
    }
  };

  return (
    <>
      <div className="tasks-page">
        <header className="tasks-header">
          <button
            type="button"
            className="tasks-back-btn"
            onClick={handleBack}
            aria-label="Go back"
          >
            <ArrowLeft size={22} color="#2785FF" strokeWidth={2.75} />
          </button>
          <h1 className="tasks-title">Tasks</h1>
          <div className="tasks-subtitle">COMPLETE TASKS AND EARN DIAMONDS</div>
        </header>

        <div className="tasks-progress-row" aria-label="Task Completion Progress">
          <div className="tasks-progress-left">
            <div className="tasks-progress-meta">
              <span className="tasks-progress-count">
                {chest.completedCount}/{chest.targetCount}
              </span>
              <span className="tasks-progress-reward">
                <img src={diamondImg} alt="" className="tasks-progress-diamond" />
                <span>+{chest.rewardAmount}</span>
              </span>
            </div>
            <div className="tasks-progress-track">
              <div
                className="tasks-progress-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            className={`tasks-claim-now-btn ${
              chest.claimed
                ? 'tasks-claim-now-btn--claimed'
                : chest.unlocked
                ? 'tasks-claim-now-btn--ready'
                : 'tasks-claim-now-btn--disabled'
            }`.trim()}
            disabled={!chest.unlocked || chest.claimed || bonusBusy}
            onClick={claimDailyChest}
          >
            {bonusBusy ? 'Loading...' : chest.claimed ? 'Claimed' : 'Claim Now'}
          </button>
        </div>

        {chest.unlocked && !chest.claimed && (
          <div className="tasks-bonus-hint">
            Watch a short ad to unlock your +{chest.rewardAmount} Diamonds reward.
          </div>
        )}
        {bonusSuccess && (
          <div className="tasks-link-success" role="status" aria-live="polite">
            {bonusSuccess}
          </div>
        )}
        {bonusError && (
          <div className="tasks-link-error" role="alert">
            <div className="tasks-link-error-title">Bonus Notice</div>
            <div className="tasks-link-error-text">{bonusError}</div>
          </div>
        )}

        <div className="tasks-list">
          {sortedTasks.map(({ task, vm }) => {
            const isMutedTitle = vm.group === 0 || vm.group === 2;
            const hasInlineError =
              task.type === 'link' && vm.status === 'interrupted';
            const hasWaitingStatus =
              task.type === 'link' && vm.status === 'waiting' && !vm.readyToVerify;

            return (
              <div
                key={task.id}
                ref={(el) => {
                  rowRefs.current[task.id] = el;
                }}
                className={`tasks-row ${hasInlineError ? 'tasks-row--has-error' : ''}`.trim()}
              >
                <div className="tasks-row-main">
                  <div
                    className={`tasks-row-title ${isMutedTitle ? 'tasks-row-title--muted' : ''}`.trim()}
                  >
                    {task.title}
                  </div>

                  <div className="tasks-right-col">
                    {task.type === 'snake' && (
                      <button
                        type="button"
                        className="tasks-btn"
                        onClick={() => setSnakeOpen(true)}
                      >
                        <span className="tasks-btn-primary">Play Game</span>
                        <span className="tasks-btn-sub">
                          <img src={diamondImg} alt="" className="tasks-btn-diamond" />
                          <span>+{vm.nextReward.toFixed(1)} Diamond</span>
                        </span>
                      </button>
                    )}

                    {task.type === 'link' && (
                      <>
                        {vm.status === 'unstarted' && (
                          <button
                            type="button"
                            className="tasks-btn"
                            onClick={() => startLinkTask(task)}
                          >
                            <span className="tasks-btn-primary">Open Link</span>
                            <span className="tasks-btn-sub">
                              <img src={diamondImg} alt="" className="tasks-btn-diamond" />
                              <span>Reward {task.reward} Diamonds</span>
                            </span>
                          </button>
                        )}

                        {vm.status === 'waiting' && !vm.readyToVerify && (
                          <button
                            type="button"
                            className="tasks-btn tasks-btn--waiting"
                            disabled
                          >
                            <div
                              className="tasks-btn-fill"
                              style={{ width: `${vm.progress}%` }}
                            />
                            <span className="tasks-btn-primary">Verifying</span>
                            <span className="tasks-btn-sub">
                              <img src={diamondImg} alt="" className="tasks-btn-diamond" />
                              <span>
                                Reward {task.reward} · {vm.progress}%
                              </span>
                            </span>
                          </button>
                        )}

                        {vm.status === 'waiting' && vm.readyToVerify && (
                          <button
                            type="button"
                            className="tasks-btn"
                            onClick={() => verifyLinkTask(task)}
                          >
                            <span className="tasks-btn-primary">Verify Visit</span>
                            <span className="tasks-btn-sub">
                              <img src={diamondImg} alt="" className="tasks-btn-diamond" />
                              <span>Reward {task.reward} Diamonds</span>
                            </span>
                          </button>
                        )}

                        {vm.status === 'interrupted' && (
                          <button
                            type="button"
                            className="tasks-btn"
                            onClick={() => startLinkTask(task)}
                          >
                            <span className="tasks-btn-primary">Reopen Link</span>
                            <span className="tasks-btn-sub">
                              <img src={diamondImg} alt="" className="tasks-btn-diamond" />
                              <span>Reward {task.reward} Diamonds</span>
                            </span>
                          </button>
                        )}

                        {vm.status === 'done' && (
                          <button
                            type="button"
                            className="tasks-btn tasks-btn--done"
                            disabled
                          >
                            <span className="tasks-btn-primary">Completed</span>
                            <span className="tasks-btn-sub">
                              <img src={diamondImg} alt="" className="tasks-btn-diamond" />
                              <span>+{task.reward} Claimed</span>
                            </span>
                          </button>
                        )}
                      </>
                    )}

                    {task.type === 'ad' && (
                      <>
                        {vm.done ? (
                          <button
                            type="button"
                            className="tasks-btn tasks-btn--done"
                            disabled
                          >
                            <span className="tasks-btn-primary">Completed</span>
                            <span className="tasks-btn-sub">
                              <img src={diamondImg} alt="" className="tasks-btn-diamond" />
                              <span>
                                {vm.watched}/{task.maxPerDay} today
                              </span>
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="tasks-btn tasks-btn--progress"
                            disabled={isWatchingAd}
                            onClick={() => watchAdTask(task)}
                          >
                            <div
                              className="tasks-btn-fill"
                              style={{ width: `${vm.progress}%` }}
                            />
                            <span className="tasks-btn-primary">
                              {isWatchingAd ? 'Loading Ad...' : 'Watch Ad'}
                            </span>
                            <span className="tasks-btn-sub">
                              <img src={diamondImg} alt="" className="tasks-btn-diamond" />
                              <span>
                                +{task.rewardPerAd} · {vm.watched}/{task.maxPerDay}
                              </span>
                            </span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {hasWaitingStatus && (
                  <div className="tasks-link-status" role="status" aria-live="polite">
                    Keep the opened destination link active for {task.waitSeconds} seconds (
                    {vm.remainingSeconds}s remaining).
                  </div>
                )}

                {task.type === 'ad' && adSuccess && (
                  <div className="tasks-link-success" role="status" aria-live="polite">
                    {adSuccess}
                  </div>
                )}

                {task.type === 'ad' && adError && (
                  <div className="tasks-link-error" role="status" aria-live="polite">
                    <div className="tasks-link-error-title">Rewarded Ads Notice</div>
                    <div className="tasks-link-error-text">{adError}</div>
                  </div>
                )}

                {hasInlineError && (
                  <div className="tasks-link-error" role="status" aria-live="polite">
                    <div className="tasks-link-error-title">Verification incomplete</div>
                    <div className="tasks-link-error-text">
                      {vm.interruptionReason === 'left_not_detected'
                        ? 'Please keep the opened destination link active for the full 30 seconds.'
                        : 'You returned before completing the required 30 seconds.'}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {snakeOpen && snakeItem && (
        <SnakeGameModal
          open={snakeOpen}
          onClose={() => setSnakeOpen(false)}
          snakeTask={snakeItem.task}
          onStartSession={startSnakeSession}
          onEatDiamond={recordSnakeDiamond}
          onClaimSession={claimSnakeSession}
          onSessionComplete={completeSnakeSession}
        />
      )}
    </>
  );
}
