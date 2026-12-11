import { useRewards } from '../context/RewardContext.jsx';
import { Shield, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Profile() {
  const nav = useNavigate();
  const { state, user, balance, isBrowserDemo } = useRewards();
  const displayName = user?.firstName || 'Miner';
  const displayId = user?.uniqueId || 'Not authenticated';

  return (
    <div>
      <div className="h1 mb">Profile</div>
      <div className="card mb" style={{ textAlign: 'center' }}>
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: '50%',
            background: '#172238',
            border: '1px solid #1f2a44',
            margin: '0 auto 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <User size={32} color="#2785FF" />
        </div>
        <div style={{ fontWeight: 700, fontSize: 18 }}>{displayName}</div>
        <div className="muted">
          ID: {displayId} • Level {state.level}
        </div>
        {user?.username && <div className="muted">@{user.username}</div>}
        <div className="progress mt">
          <span style={{ width: (state.xp / (state.level * 100)) * 100 + '%' }} />
        </div>
        <div className="muted mt">
          {state.xp} / {state.level * 100} XP
        </div>
      </div>

      <div className="grid-2 mb">
        <div className="card">
          <div className="muted">Balance</div>
          <div style={{ fontWeight: 700 }}>{balance.toFixed(2)}</div>
        </div>
        <div className="card">
          <div className="muted">Ads Watched</div>
          <div style={{ fontWeight: 700 }}>{user?.adsWatched ?? 0}</div>
        </div>
      </div>

      {!isBrowserDemo && user?.isAdmin && (
        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%' }}
          onClick={() => nav('/admin')}
        >
          <Shield size={16} />
          <span>Open Admin Dashboard</span>
        </button>
      )}
    </div>
  );
}
