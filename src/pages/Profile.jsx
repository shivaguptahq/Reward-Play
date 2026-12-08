import { useRewards } from '../context/RewardContext.jsx';
import { User, Trophy, Star } from 'lucide-react';

export default function Profile() {
  const { state, balance } = useRewards();
  return (
    <div>
      <div className="h1 mb">Profile</div>
      <div className="card mb" style={{ textAlign: 'center' }}>
        <div style={{ width: 72, height: 72, borderRadius: '50%', background: '#dcfce7', margin: '0 auto 8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <User size={32} color="#15803d" />
        </div>
        <div style={{ fontWeight: 700, fontSize: 18 }}>Miner</div>
        <div className="muted">ID: 10001 • Level {state.level}</div>
        <div className="progress mt"><span style={{ width: (state.xp / (state.level * 100)) * 100 + '%' }} /></div>
        <div className="muted mt">{state.xp} / {state.level * 100} XP</div>
      </div>
      <div className="grid-2">
        <div className="card"><div className="muted">Balance</div><div style={{ fontWeight: 700 }}>{balance}</div></div>
        <div className="card"><div className="muted">Level</div><div style={{ fontWeight: 700 }}>{state.level}</div></div>
      </div>
    </div>
  );
}
