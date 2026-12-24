import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, Flame, Gamepad2, Trophy, Users } from 'lucide-react';
import { videoIconImg } from '../config/assets.js';
import { useRewards } from '../context/RewardContext.jsx';
import { useTasks } from '../hooks/useTasks.js';
import { useTelegramBackButton } from '../hooks/useTelegramBackButton.js';
import { getCheckInSummary } from '../constants/checkin.js';
import { GiftBoxArt, TrophyArt } from '../components/art/GameArt.jsx';
import { Card, EmptyState, Tabs, TaskRow } from '../components/ui/index.js';
import AdsgramTaskCard from '../components/AdsgramTaskCard.jsx';
import SnakeGameModal from '../components/SnakeGameModal.jsx';
import './Tasks.css';

const TASK_TABS = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'special', label: 'Special' },
];

function getIstResetCountdown(mode) {
  const now = new Date();
  const istOffsetMs = 330 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffsetMs);

  const next = new Date(istNow);
  next.setUTCHours(24, 0, 0, 0);
  if (mode === 'weekly') {
    const day = istNow.getUTCDay();
    const daysUntilMon = day === 0 ? 1 : 8 - day;
    next.setUTCDate(istNow.getUTCDate() + (daysUntilMon === 0 ? 7 : daysUntilMon));
  }
  const diff = Math.max(0, next.getTime() - istNow.getTime());
  const days = Math.floor(diff / 86400000);
  const hrs = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  if (days > 0) return `${days}d ${hrs}h left`;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m left`;
}

export default function Tasks() {
  const nav = useNavigate();
  const location = useLocation();
  const { state, isBrowserDemo } = useRewards();
  const {
    sortedTasks,
    chest,
    isWatchingAd,
    adError,
    adSuccess,
    bonusBusy,
    bonusError,
    bonusSuccess,
    watchAdTask,
    startSnakeSession,
    recordSnakeDiamond,
    claimSnakeSession,
    completeSnakeSession,
    claimDailyChest,
  } = useTasks();

  const [tab, setTab] = useState('daily');
  const [snakeOpen, setSnakeOpen] = useState(false);
  const [demoWeeklyClaimed, setDemoWeeklyClaimed] = useState(false);
  const [countdown, setCountdown] = useState(() => getIstResetCountdown('daily'));
  const [highlightAd, setHighlightAd] = useState(() => Boolean(location.state?.highlightAd));
  const adRowRef = useRef(null);

  const goHome = useCallback(() => nav('/'), [nav]);
  useTelegramBackButton(true, goHome);

  useEffect(() => {
    if (!highlightAd) return undefined;
    adRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const t = setTimeout(() => setHighlightAd(false), 1800);
    return () => clearTimeout(t);
  }, [highlightAd]);

  useEffect(() => {
    const refresh = () => setCountdown(getIstResetCountdown(tab === 'weekly' ? 'weekly' : 'daily'));
    refresh();
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, [tab]);

  const checkInSummary = getCheckInSummary(state.checkIn);
  const snakeItem = sortedTasks.find((item) => item.task.type === 'snake');
  const adItem = sortedTasks.find((item) => item.task.type === 'ad');
  const totalDiamondsToday = snakeItem?.vm?.eaten || 0;

  return (
    <div className="tasks-page">
      {/* Header with Back Button returning to Home */}
      <header className="tasks-header">
        <div className="tasks-header-left">
          <button
            type="button"
            className="rp-btn rp-btn--icon"
            aria-label="Back to Home"
            onClick={goHome}
          >
            <ArrowLeft size={20} color="var(--rp-green-deep)" />
          </button>
          <div>
            <h1 className="rp-title">Tasks</h1>
            <p className="muted" style={{ marginTop: 2 }}>
              Complete tasks &amp; earn rewards
            </p>
          </div>
        </div>
        <GiftBoxArt size={52} />
      </header>

      {/* Segmented Tabs */}
      <Tabs
        items={TASK_TABS}
        value={tab}
        onChange={setTab}
        segmented
        ariaLabel="Task categories"
      />

      {/* Reset Countdown */}
      {tab !== 'special' && (
        <div className="tasks-reset-strip">
          <span className="row" style={{ gap: 6 }}>
            <Clock size={15} />
            <span>{tab === 'weekly' ? 'Weekly Reset (Mon IST)' : 'Daily Reset (IST)'}</span>
          </span>
          <span className="tabular">{countdown}</span>
        </div>
      )}

      {/* Feedback Alerts */}
      {adSuccess && <div className="tasks-alert tasks-alert--success" role="status">{adSuccess}</div>}
      {adError && <div className="tasks-alert tasks-alert--error" role="alert">{adError}</div>}
      {bonusSuccess && <div className="tasks-alert tasks-alert--success" role="status">{bonusSuccess}</div>}
      {bonusError && <div className="tasks-alert tasks-alert--error" role="alert">{bonusError}</div>}

      {/* DAILY TAB */}
      {tab === 'daily' && (
        <section className="tasks-list" aria-label="Daily tasks">
          {snakeItem && (
            <TaskRow
              icon={<Gamepad2 size={22} />}
              title="Play Snake Rush"
              rewardText={`+${snakeItem.vm.nextReward.toFixed(1)} Diamond`}
              status="go"
              actionLabel="Go"
              onAction={() => setSnakeOpen(true)}
            />
          )}

          {adItem && (() => {
            const watchedCount = adItem.vm.watched || 0;
            const maxAds = adItem.task.maxPerDay;
            const limitReached = watchedCount >= maxAds;
            return (
              <motion.div
                ref={adRowRef}
                className={highlightAd ? 'tasks-row-highlight' : ''}
                animate={highlightAd ? { scale: [1, 1.02, 1] } : { scale: 1 }}
                transition={{ duration: 0.45 }}
              >
                <TaskRow
                  icon={
                    <img
                      src={videoIconImg}
                      alt=""
                      aria-hidden="true"
                      style={{ width: 30, height: 30, objectFit: 'contain', display: 'block' }}
                    />
                  }
                  title={adItem.task.title}
                  subtitle={
                    limitReached
                      ? 'Daily limit reached. Come back tomorrow.'
                      : `${watchedCount} / ${maxAds} watched today`
                  }
                  rewardText={`+${adItem.task.rewardPerAd}`}
                  status={limitReached ? 'claimed' : 'go'}
                  actionLabel={
                    isWatchingAd
                      ? 'Loading...'
                      : limitReached
                      ? 'Limit'
                      : 'Go'
                  }
                  loading={isWatchingAd}
                  disabled={isWatchingAd || limitReached}
                  onAction={() => watchAdTask(adItem.task)}
                />
              </motion.div>
            );
          })()}

          <AdsgramTaskCard />

          <TaskRow
            icon={<Flame size={22} />}
            title="Daily Check-in Streak"
            rewardText={
              checkInSummary.allClaimed
                ? '7/7 Complete'
                : `+${checkInSummary.displayReward} Diamonds`
            }
            status={
              checkInSummary.alreadyClaimedToday || checkInSummary.allClaimed
                ? 'claimed'
                : 'go'
            }
            onAction={() => nav('/streak')}
          />

          {/* Gold Score / Daily Milestone Card */}
          <TaskRow
            gold
            icon={<TrophyArt size={28} />}
            title="Complete Daily Goals"
            rewardText={`+${chest.rewardAmount} Diamonds`}
            progressCurrent={chest.completedCount}
            progressTarget={chest.targetCount}
            status={
              chest.claimed
                ? 'claimed'
                : chest.unlocked
                ? 'claim'
                : 'locked'
            }
            disabled={bonusBusy}
            onAction={claimDailyChest}
          />

          {snakeItem && totalDiamondsToday > 0 && (
            <Card variant="soft" style={{ padding: 12 }}>
              <div className="rp-caption">
                Snake progress today: <strong className="tabular">{totalDiamondsToday}</strong> items eaten
              </div>
            </Card>
          )}
        </section>
      )}

      {/* WEEKLY TAB */}
      {tab === 'weekly' && (
        <section className="tasks-list" aria-label="Weekly tasks">
          {isBrowserDemo ? (
            <>
              <TaskRow
                gold
                icon={<Trophy size={22} color="#9E6200" />}
                title="Reach 500 Weekly Score"
                rewardText="+10 Diamonds"
                progressCurrent={500}
                progressTarget={500}
                status={demoWeeklyClaimed ? 'claimed' : 'claim'}
                onAction={() => setDemoWeeklyClaimed(true)}
              />
              <TaskRow
                icon={<Gamepad2 size={22} />}
                title="Complete 15 Valid Games"
                rewardText="+8 Diamonds"
                progressCurrent={6}
                progressTarget={15}
                status="locked"
                onAction={() => {}}
              />
            </>
          ) : (
            <EmptyState
              icon={<TrophyArt size={44} />}
              title="Weekly Tasks Coming in Phase 6"
              message="Your daily tasks are active above. Weekly score goals will track automatically once connected."
              actionLabel="Back to Daily"
              onAction={() => setTab('daily')}
            />
          )}
        </section>
      )}

      {/* SPECIAL TAB */}
      {tab === 'special' && (
        <section className="tasks-list" aria-label="Special tasks">
          <TaskRow
            icon={<Users size={22} />}
            title="Invite a Friend"
            rewardText="+10 Diamonds"
            status="go"
            actionLabel="Go"
            onAction={() => nav('/referral')}
          />

          {isBrowserDemo && (
            <TaskRow
              gold
              icon={<TrophyArt size={28} />}
              title="Win All 3 Game Modes"
              rewardText="+15 Diamonds"
              progressCurrent={1}
              progressTarget={3}
              status="locked"
              onAction={() => {}}
            />
          )}
        </section>
      )}

      <SnakeGameModal
        open={snakeOpen}
        onClose={() => setSnakeOpen(false)}
        snakeTask={snakeItem?.task}
        onStartSession={startSnakeSession}
        onEatDiamond={recordSnakeDiamond}
        onClaimSession={claimSnakeSession}
        onSessionComplete={completeSnakeSession}
      />
    </div>
  );
}
