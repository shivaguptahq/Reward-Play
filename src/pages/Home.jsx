import { useState } from 'react';
import { useRewards } from '../context/RewardContext.jsx';
import { useMining } from '../context/MiningContext.jsx';
import diamondImg from '../images/diamond-logo-2-Photoroom.png';
import giftBoxImg from '../images/gift-box.png';
import referEarnImg from '../images/refer-earn.png';
import { Settings, Bell, Pickaxe, History, Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import RollingNumber from '../components/common/RollingNumber.jsx';
import DailyCheckInModal from '../components/DailyCheckInModal.jsx';
import SpinWheelModal from '../components/SpinWheelModal.jsx';
// To swap in your own logo file later, replace the next line with:
// import spinWheelLogo from '../images/spin-wheel-logo.png';
import SpinWheelLogo from '../components/SpinWheelLogo.jsx';
import { getCheckInSummary } from '../constants/checkin.js';

function formatMiningTime(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0s';
  const clamped = Math.floor(totalSeconds);
  if (clamped < 60) {
    return `${clamped}s`;
  }
  if (clamped < 3600) {
    const minutes = Math.floor(clamped / 60);
    const seconds = clamped % 60;
    return `${minutes}m ${seconds}s`;
  }
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

export default function Home() {
  const { balance, state, authStatus, authError, bootstrapAuth } = useRewards();
  const {
    sessionId,
    startTime,
    endTime,
    duration,
    miningRate,
    status,
    pendingReward,
    elapsed,
    progress,
    miningLevel,
    effectiveRatePer4h,
    nextUpgradeCost,
    isMining,
    isCompleted,
    startMining,
    claimReward,
    upgradeMining,
  } = useMining();
  const nav = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [spinOpen, setSpinOpen] = useState(false);

  const checkInSummary = getCheckInSummary(state.checkIn);
  const isCheckInClaimed = checkInSummary.allClaimed || checkInSummary.alreadyClaimedToday;

  const doUpgrade = async () => {
    const r = await upgradeMining();
    if (r && r.success) setUpgradeOpen(false);
  };

  const rate = effectiveRatePer4h.toFixed(2);

  return (
    <div>
      {/* Header */}
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 16, position: 'relative' }}>
        <button className="btn btn-ghost" onClick={() => nav('/settings')}><Settings /></button>
        <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', fontWeight: 800, fontSize: 20, color: '#fff' }}>Reward Play</div>
        <button className="btn btn-ghost" onClick={() => setNotifOpen(!notifOpen)}><Bell /></button>
        {menuOpen && (
          <div className="card" style={{ position: 'absolute', top: 48, left: 0, zIndex: 10, minWidth: 160 }}>
            <div style={{ padding: 8, cursor: 'pointer' }} onClick={() => setMenuOpen(false)}>Profile</div>
            <div style={{ padding: 8, cursor: 'pointer' }} onClick={() => setMenuOpen(false)}>Settings</div>
            <div style={{ padding: 8, cursor: 'pointer' }} onClick={() => setMenuOpen(false)}>About Reward Play</div>
          </div>
        )}
      </div>

      {(authStatus === 'expired' || authStatus === 'error') && authError && (
        <div
          className="card mb"
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 12px',
            borderColor: 'rgba(239, 68, 68, 0.45)',
            background: 'rgba(239, 68, 68, 0.1)',
          }}
        >
          <span style={{ fontSize: 12, color: '#fca5a5' }}>{authError}</span>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '6px 10px', fontSize: 12, color: '#fff' }}
            onClick={bootstrapAuth}
          >
            Retry
          </button>
        </div>
      )}

      {/* Diamond Balance Card */}
      <div className="card mb" style={{ background: 'linear-gradient(135deg,#0866E9,#2788FF)', color: '#fff', position: 'relative', overflow: 'hidden' }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>Your Diamond Balance</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <img src={diamondImg} alt="diamond" style={{ width: 40, height: 40, objectFit: 'contain' }} />
          <span style={{ fontSize: 32, fontWeight: 800 }}>{balance.toFixed(2)}</span>
        </div>
        <button className="btn" style={{ marginTop: 12, background: 'rgba(255,255,255,.2)', color: '#fff' }} onClick={() => nav('/history')}>
          <History size={16} /> View History
        </button>
      </div>

      {/* Feature Cards */}
      <style>{`@media (max-width: 359px) { .home-checkin-gift { height: 36px !important; } }`}</style>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 13, marginBottom: 21 }}>
        <div
          className="card"
          style={{
            textAlign: 'center',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            padding: '6px 2px',
          }}
          onClick={() => setCheckInOpen(true)}
        >
          <img
            src={giftBoxImg}
            alt="Daily Check-in Gift"
            className="home-checkin-gift"
            style={{
              height: 42,
              width: 'auto',
              maxWidth: '78%',
              objectFit: 'contain',
              flexShrink: 0,
              opacity: isCheckInClaimed ? 0.55 : 1,
              filter: isCheckInClaimed ? 'grayscale(0.3)' : 'none',
            }}
          />
          {isCheckInClaimed ? (
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>Claimed</span>
          ) : (
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--primary)' }}>Claim Now</span>
          )}
        </div>
        <div
          className="card"
          role="button"
          tabIndex={0}
          aria-label="Refer and Earn"
          style={{
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 6,
          }}
          onClick={() => nav('/referral')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              nav('/referral');
            }
          }}
        >
          <img
            src={referEarnImg}
            alt="Refer a friend"
            style={{
              maxWidth: '100%',
              maxHeight: 58,
              width: 'auto',
              height: 'auto',
              objectFit: 'contain',
              display: 'block',
            }}
          />
        </div>
        <div
          className="card"
          role="button"
          tabIndex={0}
          aria-label="Spin the Wheel"
          style={{
            textAlign: 'center',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 6,
          }}
          onClick={() => setSpinOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setSpinOpen(true);
            }
          }}
        >
          <SpinWheelLogo size={60} />
        </div>
      </div>

      {/* Mining Section (full-screen style) */}
      <div style={{ padding: 0, marginTop: 8 }}>
        <div className="row mb" style={{ justifyContent: 'space-between' }}>
          <div className="row"><Pickaxe size={20} color="#0866E9" /><div className="h2">Diamond Mining</div></div>
          <button className="btn btn-secondary" onClick={() => setUpgradeOpen(true)}>Upgrade</button>
        </div>
        <div className="muted mb">Earn diamonds automatically while your mining session is active.</div>
        <div style={{ display: 'flex', justifyContent: 'center', margin: '24px 0' }}>
          <div style={{ position: 'relative', width: 158, height: 158 }}>
            <svg width="158" height="158" viewBox="0 0 158 158" style={{ position: 'absolute', top: 0, left: 0 }}>
              <circle cx="79" cy="79" r="71" fill="none" stroke="#1f2a44" strokeWidth="6" />
              <circle cx="79" cy="79" r="71" fill="none" stroke="#22c55e" strokeWidth="6"
                strokeDasharray={`${progress * 446.11} 446.11`} strokeLinecap="round"
                transform="rotate(-90 79 79)" />
            </svg>
            <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: 119, height: 119, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
              <img src={diamondImg} alt="diamond" style={{ width: 102, height: 102, objectFit: 'contain' }} />
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'center', marginBottom: 12 }}>
          <div style={{ fontSize: 22, fontWeight: 800 }}>
            <RollingNumber
              value={pendingReward}
              decimals={6}
              sessionId={sessionId}
              startTime={startTime}
              endTime={endTime}
              duration={duration}
              miningRate={miningRate}
              miningLevel={miningLevel}
              status={status}
            />
          </div>
          <div className="muted">Accumulated</div>
        </div>
        {(isMining || isCompleted) && (
          <div className="row" style={{ justifyContent: 'space-around', marginBottom: 12 }}>
            <div style={{ textAlign: 'center' }}><div className="muted">Rate</div><div style={{ fontWeight: 700 }}>{rate}/4h</div></div>
            <div style={{ textAlign: 'center' }}><div className="muted">Time</div><div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{formatMiningTime(Math.min(14400, Math.floor(elapsed / 1000)))}</div></div>
          </div>
        )}
        <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
          {isMining
            ? <button className="btn btn-secondary" disabled>Mining</button>
            : isCompleted
            ? <button className="btn btn-primary" onClick={claimReward}>Claim Diamond</button>
            : <button className="btn btn-primary" onClick={startMining}><Play size={16} /> Start Mining</button>}
        </div>
      </div>

      {/* History Modal */}
      {historyOpen && (
        <div className="modal-backdrop" onClick={() => setHistoryOpen(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="h2 mb">Transaction History</div>
            {state.transactions.length === 0 && <div className="muted">No transactions yet.</div>}
            {state.transactions.slice(0, 20).map(t => (
              <div key={t.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <div><div style={{ fontWeight: 600 }}>{t.desc}</div><div className="muted" style={{ fontSize: 12 }}>{new Date(t.date).toLocaleString()}</div></div>
                <div style={{ color: t.type === 'earn' ? '#0866E9' : '#ef4444', fontWeight: 600 }}>{t.type === 'earn' ? '+' : '-'}{t.amount}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upgrade Modal */}
      {upgradeOpen && (
        <div className="modal-backdrop" onClick={() => setUpgradeOpen(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="h2 mb">Upgrade Mining</div>
            <div className="muted mb">Current Level {miningLevel}</div>
            <div className="muted mb">Cost: {nextUpgradeCost} diamonds</div>
            <div className="muted mb">Balance: {balance} diamonds</div>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn btn-ghost" onClick={() => setUpgradeOpen(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={doUpgrade} disabled={nextUpgradeCost === 0 || balance < nextUpgradeCost}>Confirm</button>
            </div>
          </div>
        </div>
      )}

      <DailyCheckInModal open={checkInOpen} onClose={() => setCheckInOpen(false)} />
      {spinOpen && <SpinWheelModal open={spinOpen} onClose={() => setSpinOpen(false)} />}
    </div>
  );
}
