import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Clock, Lock } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { CHECKIN_REWARDS, getCheckInSummary } from '../constants/checkin.js';
import { useTelegramBackButton } from '../hooks/useTelegramBackButton.js';
import { RP_SPRINGS, useShouldAnimate } from '../styles/motion.js';
import { DiamondArt, FlameArt } from '../components/art/GameArt.jsx';
import { Button } from '../components/ui/index.js';
import './Streak.css';

const BURST_OFFSETS = [
  { x: -46, y: -32 },
  { x: 46, y: -30 },
  { x: -54, y: 12 },
  { x: 54, y: 14 },
  { x: 0, y: -50 },
];

function getNextUtcResetCountdown(nowMs) {
  const d = new Date(nowMs);
  const nextUtcMidnight = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diff = Math.max(0, nextUtcMidnight - nowMs);
  const h = String(Math.floor(diff / 3600000)).padStart(2, '0');
  const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export default function Streak() {
  const nav = useNavigate();
  const { state, claimCheckIn } = useRewards();
  const shouldAnimate = useShouldAnimate(state.settings?.animations !== false);

  const [claiming, setClaiming] = useState(false);
  const [claimSuccess, setClaimSuccess] = useState('');
  const [claimError, setClaimError] = useState('');
  const [celebrateBurst, setCelebrateBurst] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const handleBack = useCallback(() => {
    if (window.history.length > 1) {
      nav(-1);
    } else {
      nav('/');
    }
  }, [nav]);

  useTelegramBackButton(true, handleBack);

  const {
    claimedDays,
    alreadyClaimedToday,
    nextUnclaimedDay,
    allClaimed,
    activeReward,
  } = getCheckInSummary(state.checkIn);

  useEffect(() => {
    if (!alreadyClaimedToday) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [alreadyClaimedToday]);

  const handleClaim = async () => {
    if (claiming || alreadyClaimedToday || allClaimed || nextUnclaimedDay === null) return;
    setClaimError('');
    setClaimSuccess('');
    setClaiming(true);
    try {
      const res = await claimCheckIn(nextUnclaimedDay, activeReward);
      if (res && res.success) {
        setClaimSuccess(`+${res.reward} Diamonds claimed and added to your balance!`);
        if (shouldAnimate) {
          setCelebrateBurst((n) => n + 1);
        }
      } else {
        setClaimError(res?.message || 'Unable to claim today’s reward. Please try again.');
      }
    } finally {
      setClaiming(false);
    }
  };

  const nextClaimTimer = getNextUtcResetCountdown(nowMs);
  const canClaimNow = !allClaimed && !alreadyClaimedToday && nextUnclaimedDay !== null;

  return (
    <div className="streak-page">
      <header className="streak-header">
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Go back"
          onClick={handleBack}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="rp-heading" style={{ fontSize: 20 }}>
          Daily Streak
        </h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      <section className="streak-hero" aria-label="Current streak">
        <div className="streak-burst-wrap">
          <FlameArt size={78} />
          {celebrateBurst > 0 &&
            BURST_OFFSETS.map((pos, idx) => (
              <motion.span
                key={`${celebrateBurst}-${idx}`}
                className="streak-burst-particle"
                initial={{ opacity: 1, scale: 0.4, x: 0, y: 0 }}
                animate={{ opacity: 0, scale: 1.15, x: pos.x, y: pos.y }}
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              >
                <DiamondArt size={18} />
              </motion.span>
            ))}
        </div>
        <div className="streak-count tabular">
          {claimedDays.length} {claimedDays.length === 1 ? 'Day' : 'Days'} Streak
        </div>
        <p className="streak-explain">
          Claim rewards in order from Day 1 to Day 7. One daily check-in reward can be
          claimed per UTC day (resets daily at 00:00 UTC / 05:30 AM IST).
        </p>
      </section>

      <section className="streak-days-grid" aria-label="7-Day streak rewards">
        {CHECKIN_REWARDS.map((reward, idx) => {
          const day = idx + 1;
          const wide = day === 7;
          const isClaimed = claimedDays.includes(day);
          const isToday = !alreadyClaimedToday && day === nextUnclaimedDay;
          const statusLabel = isClaimed ? 'Claimed' : isToday ? 'Today' : 'Locked';

          return (
            <motion.div
              key={day}
              animate={
                isToday && shouldAnimate
                  ? { scale: [1, 1.025, 1] }
                  : { scale: 1 }
              }
              transition={
                isToday && shouldAnimate
                  ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                  : undefined
              }
              className={`streak-day-tile ${wide ? 'streak-day-tile--wide' : ''} ${
                isClaimed
                  ? 'streak-day-tile--claimed'
                  : isToday
                  ? 'streak-day-tile--today'
                  : ''
              }`.trim()}
            >
              {wide ? (
                <>
                  <div className="col" style={{ gap: 2 }}>
                    <span className="streak-day-label">Day {day} Grand Reward</span>
                    <div className="streak-day-reward">
                      <DiamondArt size={22} />
                      <span>+{reward} Diamonds</span>
                    </div>
                  </div>
                  <span
                    className={`streak-day-badge ${
                      isClaimed
                        ? 'streak-badge--claimed'
                        : isToday
                        ? 'streak-badge--today'
                        : 'streak-badge--locked'
                    }`.trim()}
                  >
                    {isClaimed && <Check size={13} strokeWidth={3} />}
                    {!isClaimed && !isToday && <Lock size={12} />}
                    <span>{statusLabel}</span>
                  </span>
                </>
              ) : (
                <>
                  <span className="streak-day-label">Day {day}</span>
                  <DiamondArt size={30} />
                  <div className="streak-day-reward">+{reward}</div>
                  <span
                    className={`streak-day-badge ${
                      isClaimed
                        ? 'streak-badge--claimed'
                        : isToday
                        ? 'streak-badge--today'
                        : 'streak-badge--locked'
                    }`.trim()}
                  >
                    {isClaimed && (
                      <motion.span
                        initial={celebrateBurst > 0 ? { scale: 0 } : false}
                        animate={{ scale: 1 }}
                        transition={RP_SPRINGS.pop}
                        style={{ display: 'inline-flex' }}
                      >
                        <Check size={12} strokeWidth={3} />
                      </motion.span>
                    )}
                    {!isClaimed && !isToday && <Lock size={11} />}
                    <span>{statusLabel}</span>
                  </span>
                </>
              )}
            </motion.div>
          );
        })}
      </section>

      {claimSuccess && (
        <motion.div
          className="streak-feedback streak-feedback--success"
          role="status"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={RP_SPRINGS.pop}
        >
          {claimSuccess}
        </motion.div>
      )}
      {claimError && (
        <div className="streak-feedback streak-feedback--error" role="alert">
          {claimError}
        </div>
      )}

      <div className="streak-cta-wrap">
        {allClaimed ? (
          <Button fullWidth size="lg" variant="soft" disabled>
            <Check size={18} strokeWidth={2.8} />
            <span>All 7 Days Claimed</span>
          </Button>
        ) : alreadyClaimedToday ? (
          <Button fullWidth size="lg" variant="soft" disabled>
            <Clock size={18} />
            <span className="tabular">Claimed • Next claim in {nextClaimTimer}</span>
          </Button>
        ) : (
          <Button
            fullWidth
            size="lg"
            variant="primary"
            disabled={!canClaimNow || claiming}
            loading={claiming}
            onClick={handleClaim}
          >
            <span>Claim Today&apos;s Reward (+{activeReward} Diamonds)</span>
          </Button>
        )}
      </div>
    </div>
  );
}
