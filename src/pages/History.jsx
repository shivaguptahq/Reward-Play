import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useRewards } from '../context/RewardContext.jsx';
import { DiamondArt } from '../components/art/GameArt.jsx';
import { Card, EmptyState } from '../components/ui/index.js';

function formatIst(dateVal) {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  return `${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d)} IST`;
}

export default function History() {
  const { state, balance } = useRewards();
  const nav = useNavigate();
  const txs = Array.isArray(state.transactions) ? state.transactions : [];
  const earned = txs.filter((t) => t.type === 'earn').reduce((a, b) => a + Number(b.amount || 0), 0);
  const spent = txs.filter((t) => t.type === 'spend').reduce((a, b) => a + Number(b.amount || 0), 0);

  return (
    <div className="col page-enter" style={{ gap: 14 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Go back"
          onClick={() => nav(-1)}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="rp-heading" style={{ fontSize: 20 }}>Transaction History</h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      <Card>
        <div className="grid-3" style={{ textAlign: 'center' }}>
          <div>
            <div className="rp-caption">Earned</div>
            <div className="rp-heading tabular" style={{ color: 'var(--rp-green)' }}>
              +{earned.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="rp-caption">Spent</div>
            <div className="rp-heading tabular">{spent.toFixed(2)}</div>
          </div>
          <div>
            <div className="rp-caption">Balance</div>
            <div className="rp-heading tabular">{balance.toFixed(2)}</div>
          </div>
        </div>
      </Card>

      {txs.length === 0 ? (
        <EmptyState
          title="No transactions yet"
          message="Your game rewards, check-ins, and withdrawal activity will show up here."
        />
      ) : (
        txs.map((t, idx) => {
          const isSent = t.source === 'transfer_out';
          const isReceived = t.source === 'transfer_in';
          const transferTypeLabel = isSent ? 'Sent' : isReceived ? 'Received' : null;
          const isEarn = t.type === 'earn';
          return (
            <Card key={`${t.id}-${idx}`} className="row" style={{ gap: 12 }}>
              <DiamondArt size={24} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 14 }}>
                  {transferTypeLabel ? `${transferTypeLabel} · ` : ''}
                  {t.desc}
                </div>
                <div className="rp-caption">
                  {formatIst(t.date)}
                  {(isSent || isReceived) && t.sessionKey ? ` · ID: ${t.sessionKey}` : ''}
                </div>
              </div>
              <div
                className="tabular"
                style={{
                  color: isEarn ? 'var(--rp-green)' : 'var(--rp-text)',
                  fontWeight: 900,
                  flexShrink: 0,
                }}
              >
                {isEarn ? '+' : '-'}
                {Number(t.amount).toFixed(Number.isInteger(Number(t.amount)) ? 0 : 4)}
              </div>
            </Card>
          );
        })
      )}
    </div>
  );
}
