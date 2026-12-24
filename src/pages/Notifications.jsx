import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { getCheckInSummary } from '../constants/checkin.js';
import { useTelegramBackButton } from '../hooks/useTelegramBackButton.js';
import { EmptyState } from '../components/ui/index.js';
import './Notifications.css';

export default function Notifications() {
  const nav = useNavigate();
  const { state, markNotificationRead } = useRewards();
  const [mountNow] = useState(() => Date.now());

  const handleBack = useCallback(() => {
    if (
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof window.history.state.idx === 'number' &&
      window.history.state.idx > 0
    ) {
      nav(-1);
    } else {
      nav('/', { replace: true });
    }
  }, [nav]);

  useTelegramBackButton(true, handleBack);

  const checkInSummary = getCheckInSummary(state.checkIn);
  const lastFreeSpinAt = state.spin?.lastFreeSpinAt ?? null;

  const notifications = useMemo(() => {
    const items = [];
    if (!checkInSummary.alreadyClaimedToday && !checkInSummary.allClaimed) {
      items.push({
        id: 'checkin-ready',
        title: `Day ${checkInSummary.nextUnclaimedDay} Streak Ready`,
        desc: `Claim +${checkInSummary.activeReward} Diamonds in Daily Streak.`,
        read: false,
        system: true,
      });
    }
    if (!lastFreeSpinAt || mountNow - lastFreeSpinAt >= 24 * 60 * 60 * 1000) {
      items.push({
        id: 'spin-ready',
        title: 'Daily Free Spin Available',
        desc: 'Spin the wheel once today to test your luck.',
        read: false,
        system: true,
      });
    }
    const stored = Array.isArray(state.notifications) ? state.notifications : [];
    for (const n of stored) {
      items.push({
        id: n.id,
        title: n.title,
        desc: n.body || n.desc || '',
        read: Boolean(n.read),
        date: n.date || '',
        system: false,
      });
    }
    return items;
  }, [checkInSummary, lastFreeSpinAt, mountNow, state.notifications]);

  // Preserve unread state visibility while opening items marks stored notifications read if tapped
  useEffect(() => {
    const handlePop = () => {};
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  return (
    <div className="notif-page page-enter">
      <header className="notif-header">
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Back"
          onClick={handleBack}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="rp-heading" style={{ fontSize: 20 }}>
          Notifications
        </h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      {notifications.length === 0 ? (
        <div className="notif-empty-wrap">
          <EmptyState
            title="All caught up"
            message="No new alerts right now. Play games or check back tomorrow!"
          />
        </div>
      ) : (
        <ul className="notif-list" aria-label="Notifications list">
          {notifications.map((n) => (
            <li
              key={String(n.id)}
              className={`notif-row ${n.read ? 'notif-row--read' : 'notif-row--unread'}`.trim()}
              onClick={() => {
                if (!n.system && !n.read) {
                  markNotificationRead(n.id);
                }
              }}
            >
              <div className="notif-row-head">
                {!n.read && <span className="notif-dot" aria-label="Unread" />}
                <span className="notif-row-title">{n.title}</span>
              </div>
              {n.desc && <p className="notif-row-desc">{n.desc}</p>}
              {n.date && (
                <div className="notif-row-date tabular">
                  {new Date(n.date).toLocaleString()}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
