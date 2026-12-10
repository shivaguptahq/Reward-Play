import { useRewards } from '../context/RewardContext.jsx';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import diamondImg from '../images/diamond-logo-2-Photoroom.png';

export default function History() {
  const { state, balance } = useRewards();
  const nav = useNavigate();
  const earned = state.transactions.filter(t => t.type === 'earn').reduce((a, b) => a + b.amount, 0);
  const spent = state.transactions.filter(t => t.type === 'spend').reduce((a, b) => a + b.amount, 0);
  return (
    <div style={{ padding: 16 }}>
      <div className="row mb" style={{ justifyContent: 'space-between' }}>
        <button className="btn btn-ghost" onClick={() => nav(-1)}><ArrowLeft /></button>
        <div style={{ fontWeight: 800, fontSize: 18 }}>Transaction History</div>
        <div style={{ width: 40 }} />
      </div>
      <div className="card mb">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, textAlign: 'center' }}>
          <div><div className="muted">Earned</div><div style={{ fontWeight: 700 }}>{earned.toFixed(2)}</div></div>
          <div><div className="muted">Spent</div><div style={{ fontWeight: 700 }}>{spent.toFixed(2)}</div></div>
          <div><div className="muted">Balance</div><div style={{ fontWeight: 700 }}>{balance.toFixed(2)}</div></div>
        </div>
      </div>
      {state.transactions.length === 0 && <div className="card"><div className="muted">No transactions yet.</div></div>}
      {state.transactions.map((t) => {
        const isSent = t.source === 'transfer_out';
        const isReceived = t.source === 'transfer_in';
        const transferTypeLabel = isSent ? 'Sent' : isReceived ? 'Received' : null;
        return (
          <div key={t.id} className="card mb" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src={diamondImg} alt="diamond" style={{ width: 24, height: 24, objectFit: 'contain' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>
                {transferTypeLabel ? `${transferTypeLabel} · ` : ''}
                {t.desc}
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                {new Date(t.date).toLocaleString()}
                {(isSent || isReceived) && t.sessionKey ? ` · ID: ${t.sessionKey}` : ''}
              </div>
            </div>
            <div style={{ color: t.type === 'earn' ? '#0866E9' : '#ef4444', fontWeight: 700, flexShrink: 0 }}>
              {t.type === 'earn' ? '+' : '-'}
              {Number(t.amount).toFixed(Number.isInteger(Number(t.amount)) ? 0 : 4)} Diamonds
            </div>
          </div>
        );
      })}
    </div>
  );
}
