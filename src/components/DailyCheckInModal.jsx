import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRewards } from '../context/RewardContext.jsx';
import {
  CHECKIN_WINDOW_DAYS,
  CHECKIN_REWARDS,
  getCheckInSummary,
} from '../constants/checkin.js';
import { diamondIconImg as diamondImg } from '../config/assets.js';
import './DailyCheckInModal.css';

function formatLocalDateDots(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

function getDateRangeText(accountCreatedAt) {
  const parsed = accountCreatedAt ? new Date(accountCreatedAt) : new Date();
  const start = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate() + CHECKIN_WINDOW_DAYS
  );
  return `${formatLocalDateDots(start)} ~ ${formatLocalDateDots(end)}`;
}

export default function DailyCheckInModal({ open, onClose }) {
  const { state, claimCheckIn } = useRewards();
  const [justClaimed, setJustClaimed] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [claimSuccess, setClaimSuccess] = useState('');

  useEffect(() => {
    if (!open) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !claiming) {
        setJustClaimed(null);
        setClaimError('');
        setClaimSuccess('');
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, claiming, onClose]);

  if (!open) return null;

  const {
    claimedDays,
    alreadyClaimedToday,
    nextUnclaimedDay,
  } = getCheckInSummary(state.checkIn);

  const dateRangeText = getDateRangeText(state.accountCreatedAt);

  const handleCardClick = async (day, reward, cardState) => {
    if (cardState !== 'active' || alreadyClaimedToday || claiming) return;
    setClaimError('');
    setClaimSuccess('');
    setClaiming(true);
    try {
      const res = await claimCheckIn(day, reward);
      if (res && res.success) {
        setClaimSuccess(`+${res.reward} Diamonds claimed!`);
        const reducedMotion =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reducedMotion) {
          setJustClaimed({ day, amount: reward, key: Date.now() });
        }
      } else if (res?.message) {
        setClaimError(res.message);
      } else {
        setClaimError('Unable to complete ad verification. Please try again.');
      }
    } finally {
      setClaiming(false);
    }
  };

  return createPortal(
    <div
      className="dci-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Beginner Check-in"
      onClick={(e) => {
        if (e.target === e.currentTarget && !claiming) {
          setJustClaimed(null);
          setClaimError('');
          setClaimSuccess('');
          onClose();
        }
      }}
    >
      <div className="dci-card">
        <div className="dci-header">
          <h2 className="dci-title">Beginner Check-in</h2>
          <div className="dci-date-pill">{dateRangeText}</div>
        </div>

        <div className="dci-body">
          <div className="dci-grid">
            {CHECKIN_REWARDS.map((reward, index) => {
              const day = index + 1;
              const wide = day === 7;
              const isClaimed = claimedDays.includes(day);
              const cardState = isClaimed
                ? 'claimed'
                : !alreadyClaimedToday && day === nextUnclaimedDay
                ? 'active'
                : 'locked';

              const sizeClass = wide ? 'dci-day-wrapper--wide' : 'dci-day-wrapper--small';
              const stateClass = `dci-day-wrapper--${cardState}`;
              const popClass =
                justClaimed && justClaimed.day === day ? 'dci-day-wrapper--just-claimed' : '';
              const isInteractive = cardState === 'active' && !claiming;

              return (
                <button
                  key={day}
                  type="button"
                  className={`dci-day-wrapper ${sizeClass} ${stateClass} ${popClass}`.trim()}
                  disabled={!isInteractive}
                  onClick={() => handleCardClick(day, reward, cardState)}
                  aria-label={`Day ${day}, reward ${reward}, ${cardState}`}
                >
                  <div className="dci-day-inner">
                    <div className="dci-day-header">
                      {claiming && cardState === 'active' ? 'Loading...' : `Day ${day}`}
                    </div>
                    <div className="dci-day-content">
                      <img
                        src={diamondImg}
                        alt=""
                        className="dci-diamond-icon"
                      />
                      <span className="dci-reward-amount">{reward}</span>
                    </div>
                  </div>

                  {cardState === 'active' && <span className="dci-active-dot" aria-hidden="true" />}

                  {cardState === 'claimed' && (
                    <span className="dci-claimed-check" aria-hidden="true">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M4.5 12.5L9.5 17.5L19.5 6.5"
                          stroke="#3DBE29"
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                  )}

                  {justClaimed && justClaimed.day === day && (
                    <span
                      key={justClaimed.key}
                      className="dci-float-reward"
                      onAnimationEnd={() => setJustClaimed(null)}
                    >
                      +{justClaimed.amount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {!alreadyClaimedToday && nextUnclaimedDay !== null && (
            <div className="dci-ad-hint">
              {claiming ? 'Opening advertisement...' : 'Watch a short ad to unlock your reward.'}
            </div>
          )}
          {claimSuccess && (
            <div className="dci-feedback dci-feedback--success" role="status">
              {claimSuccess}
            </div>
          )}
          {claimError && (
            <div className="dci-feedback dci-feedback--error" role="alert">
              {claimError}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
