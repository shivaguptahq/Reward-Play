import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, ChevronRight } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { GAMES_CATALOG } from '../config/games.js';
import { referIconImg, spinWheelIconImg, taskIconImg, videoIconImg } from '../config/assets.js';
import { getCheckInSummary } from '../constants/checkin.js';
import { RP_EASE, RP_SPRINGS, useShouldAnimate } from '../styles/motion.js';
import {
  ControllerArt,
  DiamondArt,
  FlameArt,
} from '../components/art/GameArt.jsx';
import { DiamondIcon } from '../components/art/DiamondIcon.jsx';
import { UserAvatar } from '../components/art/UserAvatar.jsx';
import {
  AnimatedNumber,
  Button,
  Card,
  EmptyState,
  ErrorState,
  GameCard,
  Modal,
} from '../components/ui/index.js';
import SpinWheelModal from '../components/SpinWheelModal.jsx';
import './Home.css';

function formatCompactParts(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) {
    return { compactText: null, numeric: 0, decimals: 0 };
  }
  if (num >= 10000) {
    return {
      compactText: new Intl.NumberFormat('en', {
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(num),
      numeric: num,
      decimals: 0,
    };
  }
  return {
    compactText: null,
    numeric: num,
    decimals: Number.isInteger(num) ? 0 : 1,
  };
}

export default function Home() {
  const nav = useNavigate();
  const { balance, user, state, authStatus, authError, bootstrapAuth } = useRewards();
  const shouldAnimate = useShouldAnimate(state.settings?.animations !== false);

  const [spinOpen, setSpinOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mountNow] = useState(() => Date.now());
  const [diamondPopKey, setDiamondPopKey] = useState(0);
  const [spinPressed, setSpinPressed] = useState(false);
  const [adsArrowNudge, setAdsArrowNudge] = useState(false);
  const [tasksArrowNudge, setTasksArrowNudge] = useState(false);

  const [runStagger] = useState(() => {
    if (typeof sessionStorage === 'undefined') return true;
    const seen = sessionStorage.getItem('rp_home_stagger_seen');
    if (!seen) {
      sessionStorage.setItem('rp_home_stagger_seen', '1');
      return true;
    }
    return false;
  });

  const prevBalanceRef = useRef(balance);
  useEffect(() => {
    if (balance > prevBalanceRef.current) {
      const id = requestAnimationFrame(() => setDiamondPopKey((k) => k + 1));
      prevBalanceRef.current = balance;
      return () => cancelAnimationFrame(id);
    }
    prevBalanceRef.current = balance;
    return undefined;
  }, [balance]);

  const checkInSummary = getCheckInSummary(state.checkIn);
  const streakCount = checkInSummary.claimedDays.length;
  const popularGames = useMemo(() => GAMES_CATALOG.filter((g) => g.popular).slice(0, 2), []);
  const lastFreeSpinAt = state.spin?.lastFreeSpinAt ?? null;

  const notifications = useMemo(() => {
    const items = [];
    if (!checkInSummary.alreadyClaimedToday && !checkInSummary.allClaimed) {
      items.push({
        id: 'checkin-ready',
        title: `Day ${checkInSummary.nextUnclaimedDay} Streak Ready`,
        desc: `Claim +${checkInSummary.activeReward} Diamonds in Daily Streak.`,
      });
    }
    if (!lastFreeSpinAt || mountNow - lastFreeSpinAt >= 24 * 60 * 60 * 1000) {
      items.push({
        id: 'spin-ready',
        title: 'Daily Free Spin Available',
        desc: 'Spin the wheel once today to test your luck.',
      });
    }
    return items;
  }, [checkInSummary, lastFreeSpinAt, mountNow]);

  const prevNotifCountRef = useRef(notifications.length);
  const [bellSwingKey, setBellSwingKey] = useState(0);
  useEffect(() => {
    if (notifications.length > prevNotifCountRef.current) {
      const id = requestAnimationFrame(() => setBellSwingKey((k) => k + 1));
      prevNotifCountRef.current = notifications.length;
      return () => cancelAnimationFrame(id);
    }
    prevNotifCountRef.current = notifications.length;
    return undefined;
  }, [notifications.length]);

  const balParts = formatCompactParts(balance);
  const staggerProps = (idx) =>
    runStagger && shouldAnimate
      ? {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.22, delay: idx * 0.045, ease: RP_EASE },
        }
      : {};

  return (
    <div className="home-page">
      {/* 1. Header: Avatar + "Reward Play" | Balance Pill + Bell */}
      <header className="home-header">
        <div className="home-header-left">
          <motion.button
            type="button"
            className="home-avatar-tap"
            aria-label="Open Profile"
            whileTap={{ scale: 0.94 }}
            transition={RP_SPRINGS.press}
            onClick={() => nav('/profile')}
          >
            <UserAvatar user={user} size={38} />
          </motion.button>
          <span className="home-brand-name">Reward Play</span>
        </div>

        <div className="home-header-right">
          <motion.button
            type="button"
            className="home-balance-pill"
            aria-label={`Balance ${balance.toFixed(2)} diamonds. Open Wallet`}
            whileTap={{ scale: 0.96 }}
            transition={RP_SPRINGS.press}
            onClick={() => nav('/wallet')}
          >
            <motion.span
              key={diamondPopKey}
              initial={diamondPopKey > 0 ? { scale: 0.85 } : false}
              animate={diamondPopKey > 0 ? { scale: [1, 1.28, 1] } : { scale: 1 }}
              transition={RP_SPRINGS.pop}
              style={{ display: 'inline-flex' }}
            >
              <DiamondArt size={18} />
            </motion.span>
            {balParts.compactText ? (
              <span className="tabular">{balParts.compactText}</span>
            ) : (
              <AnimatedNumber value={balParts.numeric} decimals={balParts.decimals} />
            )}
          </motion.button>

          <motion.button
            type="button"
            className="rp-btn rp-btn--icon home-bell-btn"
            aria-label="Notifications"
            whileTap={{ scale: 0.94 }}
            transition={RP_SPRINGS.press}
            onClick={() => setNotifOpen(true)}
          >
            <motion.span
              key={bellSwingKey}
              animate={
                bellSwingKey > 0
                  ? { rotate: [0, -14, 12, -8, 4, 0] }
                  : { rotate: 0 }
              }
              transition={{ duration: 0.45 }}
              style={{ display: 'inline-flex', transformOrigin: 'top center' }}
            >
              <Bell size={20} strokeWidth={2.2} color="var(--rp-green-deep)" />
            </motion.span>
            {notifications.length > 0 && <span className="home-unread-dot" aria-hidden="true" />}
          </motion.button>
        </div>
      </header>

      {(authStatus === 'expired' || authStatus === 'error') && authError && (
        <ErrorState
          title="Session Notice"
          message={authError}
          onRetry={bootstrapAuth}
          retryLabel="Reconnect"
        />
      )}

      {/* 2. Hero Card (unchanged layout, gentle controller float) */}
      <motion.section
        className="home-hero"
        aria-label="Play Earn Withdraw"
        {...staggerProps(0)}
      >
        <svg className="home-hero-wave" viewBox="0 0 240 160" fill="none" aria-hidden="true">
          <path
            d="M40 160C45 96 108 62 156 26C188 2 222 0 240 8V160H40Z"
            fill="#B8E661"
          />
        </svg>

        <div className="home-hero-copy">
          <h1 className="home-hero-title">Play. Earn. Withdraw.</h1>
          <p className="home-hero-sub">
            Turn puzzle &amp; arcade skills into real diamonds.
          </p>
          <Button variant="lime" onClick={() => nav('/games')}>
            <span>Start Playing</span>
            <ArrowRight size={17} strokeWidth={2.8} />
          </Button>
        </div>

        <motion.div
          className="home-hero-visual"
          aria-hidden="true"
          animate={shouldAnimate ? { y: [0, -4, 0] } : { y: 0 }}
          transition={
            shouldAnimate
              ? { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
        >
          <DiamondArt size={30} className="home-hero-diamond-top" />
          <ControllerArt size={86} />
          <DiamondArt size={22} className="home-hero-diamond-sm" />
        </motion.div>
      </motion.section>

      {/* 3. Streak Card (subtle flame flicker) */}
      <motion.button
        type="button"
        className="home-streak-card"
        whileTap={{ scale: 0.98 }}
        transition={RP_SPRINGS.press}
        onClick={() => nav('/streak')}
        {...staggerProps(1)}
      >
        <motion.span
          animate={shouldAnimate ? { scale: [1, 1.06, 0.98, 1] } : { scale: 1 }}
          transition={
            shouldAnimate
              ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
          style={{ display: 'inline-flex', flexShrink: 0 }}
        >
          <FlameArt size={40} />
        </motion.span>
        <div className="home-streak-text">
          <div className="home-streak-title">
            {streakCount} Day Streak {streakCount > 0 ? `(${streakCount}/7)` : ''}
          </div>
          <div className="home-streak-sub">
            {checkInSummary.allClaimed
              ? 'All 7 days claimed! View rewards'
              : checkInSummary.alreadyClaimedToday
              ? 'Today claimed • Come back tomorrow'
              : `Tap to claim Day ${checkInSummary.nextUnclaimedDay} (+${checkInSummary.activeReward} Diamonds)`}
          </div>
        </div>
        <ChevronRight size={20} color="var(--rp-green-deep)" strokeWidth={2.6} />
      </motion.button>

      {/* 4. Popular Games */}
      <motion.section aria-label="Popular Games" {...staggerProps(2)}>
        <div className="home-section-head">
          <h2 className="rp-heading">Popular Games</h2>
          <button type="button" className="home-see-all" onClick={() => nav('/games')}>
            <span>See all</span>
            <ArrowRight size={15} strokeWidth={2.6} />
          </button>
        </div>

        <div className="home-popular-grid">
          {popularGames.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              onPlay={(g) => nav(`/game/${g.id}`)}
            />
          ))}
        </div>
      </motion.section>

      {/* 5 & 6. Refer & Earn + Free Spin */}
      <motion.section className="home-duo-grid" aria-label="Quick Actions" {...staggerProps(3)}>
        <motion.button
          type="button"
          className="home-feature-tile home-feature-tile--refer"
          whileTap={{ scale: 0.97 }}
          transition={RP_SPRINGS.press}
          onClick={() => nav('/referral')}
        >
          <img
            src={referIconImg}
            alt=""
            aria-hidden="true"
            className="home-refer-hero-img"
            decoding="async"
          />
          <div className="home-refer-caption">
            <span className="home-refer-label">Refer &amp; Earn</span>
            <span className="home-refer-bonus tabular">
              +10 <DiamondIcon size={14} />
            </span>
          </div>
        </motion.button>

        <motion.button
          type="button"
          className="home-feature-tile home-feature-tile--spin"
          whileTap={{ scale: 0.97 }}
          transition={RP_SPRINGS.press}
          onPointerDown={() => setSpinPressed(true)}
          onPointerUp={() => setSpinPressed(false)}
          onPointerLeave={() => setSpinPressed(false)}
          onPointerCancel={() => setSpinPressed(false)}
          onClick={() => setSpinOpen(true)}
        >
          <motion.img
            src={spinWheelIconImg}
            alt=""
            aria-hidden="true"
            className="home-refer-hero-img"
            decoding="async"
            animate={{ rotate: spinPressed ? -28 : 0 }}
            transition={RP_SPRINGS.press}
          />
          <div className="home-refer-caption">
            <span className="home-spin-sub tabular">
              Earn up to 100 <DiamondIcon size={14} />
            </span>
          </div>
        </motion.button>
      </motion.section>

      {/* 7. Watch Ads & Earn Card */}
      <motion.button
        type="button"
        className="home-action-card"
        whileTap={{ scale: 0.98 }}
        transition={RP_SPRINGS.press}
        onPointerDown={() => setAdsArrowNudge(true)}
        onPointerUp={() => setAdsArrowNudge(false)}
        onPointerLeave={() => setAdsArrowNudge(false)}
        onPointerCancel={() => setAdsArrowNudge(false)}
        onClick={() => nav('/tasks', { state: { highlightAd: true } })}
        {...staggerProps(4)}
      >
        <div className="home-feature-icon home-feature-icon--img" aria-hidden="true">
          <img src={videoIconImg} alt="" className="home-action-img" decoding="async" />
        </div>
        <div className="home-action-copy">
          <div className="home-feature-title">Watch Ads &amp; Earn</div>
          <div className="home-feature-sub">Open tasks to watch and unlock rewards</div>
        </div>
        <motion.span
          animate={{ x: adsArrowNudge ? 4 : 0 }}
          transition={RP_SPRINGS.press}
          style={{ display: 'inline-flex' }}
          aria-hidden="true"
        >
          <ChevronRight size={20} color="var(--rp-green-deep)" strokeWidth={2.6} />
        </motion.span>
      </motion.button>

      {/* 8. Complete Tasks & Earn Card */}
      <motion.button
        type="button"
        className="home-action-card"
        whileTap={{ scale: 0.98 }}
        transition={RP_SPRINGS.press}
        onPointerDown={() => setTasksArrowNudge(true)}
        onPointerUp={() => setTasksArrowNudge(false)}
        onPointerLeave={() => setTasksArrowNudge(false)}
        onPointerCancel={() => setTasksArrowNudge(false)}
        onClick={() => nav('/tasks')}
        {...staggerProps(5)}
      >
        <div className="home-feature-icon home-feature-icon--img" aria-hidden="true">
          <img src={taskIconImg} alt="" className="home-action-img home-action-img--cover" decoding="async" />
        </div>
        <div className="home-action-copy">
          <div className="home-feature-title">Complete Tasks &amp; Earn</div>
          <div className="home-feature-sub">Finish simple tasks and collect rewards</div>
        </div>
        <motion.span
          animate={{ x: tasksArrowNudge ? 4 : 0 }}
          transition={RP_SPRINGS.press}
          style={{ display: 'inline-flex' }}
          aria-hidden="true"
        >
          <ChevronRight size={20} color="var(--rp-green-deep)" strokeWidth={2.6} />
        </motion.span>
      </motion.button>

      <SpinWheelModal open={spinOpen} onClose={() => setSpinOpen(false)} />

      {/* Notifications Sheet */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifications"
        sheet
      >
        {notifications.length === 0 ? (
          <EmptyState
            title="All caught up"
            message="No new alerts right now. Play games or check back tomorrow!"
          />
        ) : (
          <div className="col" style={{ gap: 10 }}>
            {notifications.map((n) => (
              <Card key={n.id} variant="soft" style={{ padding: 12 }}>
                <div style={{ fontWeight: 800, color: 'var(--rp-green-deep)' }}>{n.title}</div>
                <div className="rp-caption" style={{ marginTop: 2 }}>{n.desc}</div>
              </Card>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
