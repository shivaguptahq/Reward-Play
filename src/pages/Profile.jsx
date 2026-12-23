import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, ChevronRight, Copy, ArrowLeft, Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useRewards } from '../context/RewardContext.jsx';
import { RP_EASE } from '../styles/motion.js';
import { DiamondArt } from '../components/art/GameArt.jsx';
import { UserAvatar } from '../components/art/UserAvatar.jsx';
import { Button, Card, SpongySwitch, Toast } from '../components/ui/index.js';
import './Profile.css';

function formatFullBalance(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '0';
  return Number.isInteger(num)
    ? num.toLocaleString()
    : num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

async function copyIdWithFallback(text) {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export default function Profile() {
  const nav = useNavigate();
  const { state, user, balance, isBrowserDemo, updateSetting } = useRewards();
  const [toastMsg, setToastMsg] = useState('');
  const [idCopied, setIdCopied] = useState(false);
  const toastTimerRef = useRef(null);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 2500);
  }, []);

  const displayName = user?.firstName || 'Player';
  const uniqueIdValue = typeof user?.uniqueId === 'string' ? user.uniqueId.trim() : '';
  const displayId = uniqueIdValue || 'Not authenticated';

  const handleCopyId = async () => {
    if (!uniqueIdValue) return;
    const ok = await copyIdWithFallback(uniqueIdValue);
    if (ok) {
      setIdCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setIdCopied(false), 1500);
    } else {
      showToast('Unable to copy ID.');
    }
  };
  const xpTarget = Math.max(100, state.level * 100);
  const xpPct = Math.min(100, Math.round((state.xp / xpTarget) * 100));
  const settings = state.settings || { sound: true, animations: true, notifications: true };
  const formattedBalance = formatFullBalance(balance);
  const isVeryLargeBalance = formattedBalance.length >= 9;

  const handleToggleSetting = (key) => {
    const res = updateSetting(key, !settings[key]);
    if (res && !res.ok) {
      showToast(res.message || 'Unable to save setting.');
    }
  };

  return (
    <div className="profile-page">
      <Toast message={toastMsg} tone="danger" />

      <header className="profile-header">
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Go back"
          onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="rp-heading" style={{ fontSize: 20 }}>
          Profile
        </h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      {/* Top User Details directly on background */}
      <section className="profile-identity" aria-label="User Profile Details">
        <UserAvatar user={user} size={76} />
        <div className="profile-name">{displayName}</div>
        <div className="profile-id-row">
          <span className="profile-id-label">Your ID:</span>
          <span className="profile-id-value tabular">{displayId}</span>
          {uniqueIdValue && (
            <button
              type="button"
              className="profile-copy-btn"
              onClick={handleCopyId}
              aria-label="Copy ID"
            >
              {idCopied ? (
                <Check size={15} color="var(--rp-green)" strokeWidth={2.5} />
              ) : (
                <Copy size={15} />
              )}
            </button>
          )}
        </div>
        <div className="profile-meta tabular">Level {state.level}</div>
        {user?.username && <div className="profile-meta">@{user.username}</div>}
        <div className="profile-xp-wrap">
          <div className="progress">
            <motion.span
              initial={{ width: '0%' }}
              animate={{ width: `${xpPct}%` }}
              transition={{ duration: 0.45, ease: RP_EASE }}
            />
          </div>
          <div className="rp-caption tabular">
            {state.xp} / {xpTarget} XP
          </div>
        </div>
      </section>

      {/* Single Balance Card: Icon + Diamond Count | Withdraw Button */}
      <Card className="profile-balance-card" aria-label="Diamond Balance">
        <div className="profile-balance-left">
          <DiamondArt size={28} style={{ flexShrink: 0 }} />
          <span
            className={`profile-balance-amt tabular ${
              isVeryLargeBalance ? 'profile-balance-amt--compact' : ''
            }`.trim()}
            title={formattedBalance}
          >
            {formattedBalance}
          </span>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => nav('/wallet')}
          style={{ flexShrink: 0 }}
        >
          Withdraw
        </Button>
      </Card>

      {/* Settings inside ONE single container */}
      <section aria-label="Settings">
        <h2 className="rp-heading" style={{ fontSize: 16, marginBottom: 10 }}>
          Settings
        </h2>
        <div className="profile-settings-card">
          {[
            { key: 'sound', label: 'Sound effects', desc: 'In-game audio and UI feedback' },
            { key: 'animations', label: 'Animations', desc: 'Smooth motion and transitions' },
            { key: 'notifications', label: 'Notifications', desc: 'Daily streak and reward alerts' },
          ].map((item) => {
            const labelId = `setting-label-${item.key}`;
            return (
              <div
                key={item.key}
                className="profile-setting-row"
                onClick={() => handleToggleSetting(item.key)}
              >
                <div>
                  <div id={labelId} className="profile-setting-title">
                    {item.label}
                  </div>
                  <div className="profile-setting-desc">{item.desc}</div>
                </div>
                <SpongySwitch
                  checked={Boolean(settings[item.key])}
                  labelledBy={labelId}
                  onChange={() => handleToggleSetting(item.key)}
                />
              </div>
            );
          })}

          {!isBrowserDemo && user?.isAdmin && (
            <button
              type="button"
              className="profile-setting-row"
              onClick={() => nav('/admin')}
            >
              <span className="row" style={{ gap: 10 }}>
                <Shield size={18} color="var(--rp-green)" />
                <span>
                  <span className="profile-setting-title" style={{ display: 'block' }}>
                    Admin Dashboard
                  </span>
                  <span className="profile-setting-desc">
                    Manage users and withdrawal requests
                  </span>
                </span>
              </span>
              <ChevronRight size={18} color="var(--rp-text-muted)" />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
