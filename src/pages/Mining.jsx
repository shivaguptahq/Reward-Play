import { useRewards } from '../context/RewardContext.jsx';
import { useMining } from '../context/MiningContext.jsx';
import { Play, Pickaxe, Zap } from 'lucide-react';

export default function Mining() {
  const { remainingDaily } = useRewards();
  const {
    pendingReward,
    elapsed,
    progress,
    effectiveRatePer4h,
    isMining,
    isCompleted,
    startMining,
    claimReward,
  } = useMining();

  const seconds = Math.floor(elapsed / 1000);
  const ringProgress = progress * 597;

  return (
    <div style={{ background: '#080B14', minHeight: '100vh', padding: 16, color: '#fff' }}>
      <div className="h1 mb" style={{ color: '#fff' }}>Mining</div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 20 }}>
        <div style={{ position: 'relative', width: 260, height: 260 }}>
          <svg width="260" height="260" viewBox="0 0 260 260">
            <circle cx="130" cy="130" r="120" fill="none" stroke="#172238" strokeWidth="2" />
            <circle cx="130" cy="130" r="100" fill="none" stroke="#1f2a44" strokeWidth="2" />
            <circle cx="130" cy="130" r="80" fill="#121A2B" />
            <circle cx="130" cy="130" r="95" fill="none" stroke="#2785FF" strokeWidth="4"
              strokeDasharray={`${ringProgress} 597`} strokeLinecap="round"
              transform="rotate(-90 130 130)" style={{ transition: 'stroke-dasharray .4s' }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
            <Pickaxe size={48} color="#35B6FF" />
            <div style={{ fontSize: 12, color: '#A3AEC2', marginTop: 6 }}>
              {isMining ? 'Mining...' : isCompleted ? 'Completed' : 'Idle'}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 24, textAlign: 'center' }}>
          <div style={{ fontSize: 24, fontWeight: 800 }}>{pendingReward.toFixed(6)}</div>
          <div className="muted">Accumulated</div>
        </div>

        <div style={{ display: 'flex', gap: 24, marginTop: 16 }}>
          <div style={{ textAlign: 'center' }}><div className="muted">Time</div><div style={{ fontWeight: 700 }}>{seconds}s</div></div>
          <div style={{ textAlign: 'center' }}><div className="muted">Speed</div><div style={{ fontWeight: 700 }}>{effectiveRatePer4h.toFixed(2)}/4h</div></div>
          <div style={{ textAlign: 'center' }}><div className="muted">Remaining</div><div style={{ fontWeight: 700 }}>{remainingDaily}</div></div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
          {isMining ? (
            <button className="btn btn-secondary" disabled>Mining</button>
          ) : isCompleted ? (
            <button className="btn btn-primary" onClick={claimReward} disabled={remainingDaily <= 0}>Claim</button>
          ) : (
            <button className="btn btn-primary" onClick={startMining}><Play size={16} /> Start Mining</button>
          )}
        </div>

        <div style={{ marginTop: 24, width: '100%', maxWidth: 320 }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ color: '#A3AEC2', fontSize: 13 }}><Zap size={14} /> Energy</span>
            <span style={{ fontSize: 13 }}>80 / 100</span>
          </div>
          <div className="progress"><span style={{ width: '80%' }} /></div>
        </div>
      </div>
    </div>
  );
}
