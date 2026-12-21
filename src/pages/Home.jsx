import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, ChevronRight, Users } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { GAMES_CATALOG } from '../config/games.js';
import { getCheckInSummary } from '../constants/checkin.js';
import {
  ControllerArt,
  DiamondArt,
  FlameArt,
  SpinWheelArt,
} from '../components/art/GameArt.jsx';
import { UserAvatar } from '../components/art/UserAvatar.jsx';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  GameCard,
  Modal,
} from '../components/ui/index.js';
import SpinWheelModal from '../components/SpinWheelModal.jsx';
import './Home.css';

function formatCompactBalance(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num >= 10000) {
    return new Intl.NumberFormat('en', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(num);
  }
  return Number.isInteger(num)
    ? num.toLocaleString()
    : Number(num.toFixed(1)).toLocaleString();
}

export default function Home() {
  const nav = useNavigate();
  const { balance, user, state, authStatus, authError, isBrowserDemo, bootstrapAuth } = useRewards();
  const [spinOpen, setSpinOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mountNow] = useState(() => Date.now());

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

  return (
    <div className="home-page page-enter">
      {/* 1. Header: Logo + "Reward Play" + Profile Avatar (left) | Balance Pill + Bell (right) */}
      <header className="home-header">
        <div className="home-header-left">
          <div className="home-brand">
            <DiamondArt size={24} />
            <span className="home-brand-name">Reward Play</span>
          </div>

          <button
            type="button"
            className="home-avatar-tap"
            aria-label="Open Profile"
            onClick={() => nav('/profile')}
          >
            <UserAvatar user={user} size={36} />
          </button>
        </div>

        <div className="home-header-right">
          <button
            type="button"
            className="home-balance-pill"
            aria-label={`Withdrawable balance ${balance.toFixed(2)} diamonds. Open Wallet`}
            onClick={() => nav('/wallet')}
          >
            <DiamondArt size={18} />
            <span className="tabular">{formatCompactBalance(balance)}</span>
          </button>

          <button
            type="button"
            className="rp-btn rp-btn--icon home-bell-btn"
            aria-label="Notifications"
            onClick={() => setNotifOpen(true)}
          >
            <Bell size={20} strokeWidth={2.2} color="var(--rp-green-deep)" />
            {notifications.length > 0 && <span className="home-unread-dot" aria-hidden="true" />}
          </button>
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

      {/* 2. Deep Green Hero Banner */}
      <section className="home-hero" aria-label="Play Earn Withdraw">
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

        <div className="home-hero-visual" aria-hidden="true">
          <DiamondArt size={30} className="home-hero-diamond-top" />
          <ControllerArt size={86} />
          <DiamondArt size={22} className="home-hero-diamond-sm" />
        </div>
      </section>

      {/* 3. Daily Streak Strip (opens /streak full screen) */}
      <button
        type="button"
        className="home-streak-card"
        onClick={() => nav('/streak')}
      >
        <FlameArt size={40} />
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
      </button>

      {/* 4. Popular Games */}
      <section aria-label="Popular Games">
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
              compact
              playsLeftText={isBrowserDemo ? `${game.demoPlaysLeft}/${game.dailyLimit} left` : undefined}
              onPlay={(g) => nav(`/game/${g.id}`)}
            />
          ))}
        </div>
      </section>

      {/* 5. Refer & Earn + Free Spin */}
      <section className="home-duo-grid" aria-label="Extras">
        <button
          type="button"
          className="home-feature-tile"
          onClick={() => nav('/referral')}
        >
          <div className="home-feature-icon" aria-hidden="true">
            <Users size={22} strokeWidth={2.4} />
          </div>
          <div>
            <div className="home-feature-title">Refer &amp; Earn</div>
            <div className="home-feature-sub">Invite friends for +10 Diamonds</div>
          </div>
        </button>

        <button
          type="button"
          className="home-feature-tile home-feature-tile--gold"
          onClick={() => setSpinOpen(true)}
        >
          <SpinWheelArt size={44} />
          <div>
            <div className="home-feature-title">Free Spin</div>
            <div className="home-feature-sub">Try your daily spin wheel</div>
          </div>
        </button>
      </section>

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
