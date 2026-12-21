import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, Flame, Gamepad2, Play, RotateCcw, Trophy, Users } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { useTasks } from '../hooks/useTasks.js';
import { getCheckInSummary } from '../constants/checkin.js';
import { GiftBoxArt, TrophyArt } from '../components/art/GameArt.jsx';
import { Card, EmptyState, Tabs, TaskRow } from '../components/ui/index.js';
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
    const day = istNow.getUTCDay(); // 0 Sun .. 6 Sat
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
  const { state, isBrowserDemo } = useRewards();
  const {
    sortedTasks,
    chest,
    adError,
    adSuccess,
    bonusBusy,
    bonusError,
    bonusSuccess,
    startSnakeSession,
    recordSnakeDiamond,
    claimSnakeSession,
    completeSnakeSession,
    claimDailyChest,
  } = useTasks();

  const [tab, setTab] = useState('daily');
  const [snakeOpen, setSnakeOpen] = useState(false);
  const [demoWeeklyClaimed, setDemoWeeklyClaimed] = useState(false);
  const [demoAdRetryDone, setDemoAdRetryDone] = useState(false);
  const [countdown, setCountdown] = useState(() => getIstResetCountdown('daily'));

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
    <div className="tasks-page page-enter">
      {/* Header */}
      <header className="tasks-header">
        <div>
          <h1 className="rp-title">Tasks</h1>
          <p className="muted" style={{ marginTop: 4 }}>
            Complete tasks &amp; earn diamonds
          </p>
        </div>
        <GiftBoxArt size={58} />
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

          {adItem && (
            <TaskRow
              icon={<Play size={22} />}
              title={
                isBrowserDemo
                  ? demoAdRetryDone
                    ? 'Watch 1 Ad (Retry Ready)'
                    : 'Watch 1 Ad for Game Retry'
                  : 'Watch 1 Ad for Game Retry'
              }
              rewardText="+1 Game Retry"
              rewardIcon={<RotateCcw size={14} color="var(--rp-green)" />}
              status={
                !isBrowserDemo
                  ? 'locked'
                  : demoAdRetryDone
                  ? 'claimed'
                  : 'go'
              }
              actionLabel={
                !isBrowserDemo
                  ? 'Unavailable'
                  : demoAdRetryDone
                  ? 'Claimed'
                  : 'Go'
              }
              disabled={!isBrowserDemo}
              onAction={() => {
                if (isBrowserDemo) setDemoAdRetryDone(true);
              }}
            />
          )}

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

          {/* Gold Score / Daily Bonus Milestone Card */}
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
        nextReward={snakeItem ? snakeItem.vm.nextReward : 0.1}
        eatenCount={snakeItem ? snakeItem.vm.eaten : 0}
        onStartSession={startSnakeSession}
        onEatDiamond={recordSnakeDiamond}
        onClaimSession={claimSnakeSession}
        onCompleteSession={completeSnakeSession}
      />
    </div>
  );
}
