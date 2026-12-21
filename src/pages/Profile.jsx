import { ArrowLeft, ChevronRight, Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useRewards } from '../context/RewardContext.jsx';
import { DIAMONDS_PER_UNIT, RUPEES_PER_UNIT } from '../constants/withdraw.js';
import { DiamondArt } from '../components/art/GameArt.jsx';
import { UserAvatar } from '../components/art/UserAvatar.jsx';
import { Button, Card } from '../components/ui/index.js';
import './Profile.css';

export default function Profile() {
  const nav = useNavigate();
  const { state, setState, user, balance, isBrowserDemo } = useRewards();
  const displayName = user?.firstName || 'Player';
  const displayId = user?.uniqueId || 'Not authenticated';
  const xpTarget = Math.max(100, state.level * 100);
  const xpPct = Math.min(100, Math.round((state.xp / xpTarget) * 100));
  const rupeeValue = ((balance / DIAMONDS_PER_UNIT) * RUPEES_PER_UNIT).toFixed(2);
  const settings = state.settings || { sound: true, animations: true, notifications: true };

  const toggleSetting = (key) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        [key]: !prev.settings?.[key],
      },
    }));
  };

  return (
    <div className="profile-page page-enter">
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

      {/* A) User details directly on page background (no card/border/shadow) */}
      <section className="profile-identity" aria-label="User Profile Details">
        <UserAvatar user={user} size={76} />
        <div className="profile-name">{displayName}</div>
        <div className="profile-meta tabular">
          ID: {displayId} • Level {state.level}
        </div>
        {user?.username && <div className="profile-meta">@{user.username}</div>}
        <div className="profile-xp-wrap">
          <div className="progress">
            <span style={{ width: `${xpPct}%` }} />
          </div>
          <div className="rp-caption tabular">
            {state.xp} / {xpTarget} XP
          </div>
        </div>
      </section>

      {/* B) Only ONE Balance: Withdrawable Balance */}
      <Card className="profile-balance-card" aria-label="Withdrawable Balance">
        <div>
          <div className="rp-caption">Withdrawable Balance</div>
          <div className="row" style={{ gap: 8, marginTop: 4 }}>
            <DiamondArt size={24} />
            <span className="profile-balance-amt tabular">{balance.toFixed(2)}</span>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="rp-caption">Rupee Value</div>
          <div style={{ fontWeight: 900, fontSize: 15, color: 'var(--rp-green)' }} className="tabular">
            ≈ ₹{rupeeValue}
          </div>
        </div>
      </Card>

      {/* C) Settings inside ONE single container with thin dividers */}
      <section aria-label="Settings">
        <h2 className="rp-heading" style={{ fontSize: 16, marginBottom: 10 }}>
          Settings
        </h2>
        <div className="profile-settings-card">
          {[
            { key: 'sound', label: 'Sound effects', desc: 'In-game audio and UI feedback' },
            { key: 'animations', label: 'Animations', desc: 'Smooth motion and transitions' },
            { key: 'notifications', label: 'Notifications', desc: 'Daily streak and reward alerts' },
          ].map((item) => (
            <div key={item.key} className="profile-setting-row">
              <div>
                <div className="profile-setting-title">{item.label}</div>
                <div className="profile-setting-desc">{item.desc}</div>
              </div>
              <Button
                size="sm"
                variant={settings[item.key] ? 'primary' : 'soft'}
                onClick={() => toggleSetting(item.key)}
                aria-pressed={Boolean(settings[item.key])}
              >
                {settings[item.key] ? 'On' : 'Off'}
              </Button>
            </div>
          ))}

          {!isBrowserDemo && user?.isAdmin && (
            <button
              type="button"
              className="profile-setting-row"
              style={{ width: '100%', textAlign: 'left' }}
              onClick={() => nav('/admin')}
            >
              <span className="row" style={{ gap: 10 }}>
                <Shield size={18} color="var(--rp-green)" />
                <span>
                  <span className="profile-setting-title" style={{ display: 'block' }}>
                    Admin Dashboard
                  </span>
                  <span className="profile-setting-desc">Manage users and withdrawal requests</span>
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
