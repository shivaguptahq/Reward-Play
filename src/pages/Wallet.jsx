import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRewards } from '../context/RewardContext.jsx';
import diamondImg from '../images/diamond-logo-2-Photoroom.png';
import upiLogo from '../images/upi.jpg';
import playStoreLogo from '../images/playstore.jpg';
import paypalLogo from '../images/paypal.jpg';
import {
  ArrowUpRight,
  ArrowDown,
  TrendingUp,
  Pickaxe,
  CalendarCheck,
  ClipboardCheck,
  Gamepad2,
} from 'lucide-react';
import './Wallet.css';

function formatHistoryDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatEarnAmount(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '0';
  if (Number.isInteger(num)) return String(num);
  return Number(num.toFixed(6)).toString();
}

function getSourceTitle(source) {
  switch (source) {
    case 'mining':
      return 'Mining Reward';
    case 'checkin':
      return 'Daily Check-in';
    case 'task':
      return 'Task Completed';
    case 'game':
      return 'Game Reward';
    case 'spin':
      return 'Spin Reward';
    case 'transfer_in':
      return 'Received Diamonds';
    case 'transfer_out':
      return 'Sent Diamonds';
    case 'referral':
      return 'Referral Reward';
    default:
      return 'Diamond Reward';
  }
}

function renderSourceIcon(source) {
  switch (source) {
    case 'mining':
      return <Pickaxe size={19} strokeWidth={1.85} />;
    case 'checkin':
      return <CalendarCheck size={19} strokeWidth={1.85} />;
    case 'task':
      return <ClipboardCheck size={19} strokeWidth={1.85} />;
    case 'game':
      return <Gamepad2 size={19} strokeWidth={1.85} />;
    case 'transfer_in':
      return <ArrowDown size={19} strokeWidth={1.85} />;
    case 'transfer_out':
      return <ArrowUpRight size={19} strokeWidth={1.85} />;
    default:
      return <img src={diamondImg} alt="" className="wallet-history-icon-img" />;
  }
}

export default function Wallet() {
  const nav = useNavigate();
  const { balance, state, authStatus, isBrowserDemo, refreshBalance, refreshTransactions } = useRewards();

  useEffect(() => {
    if (!isBrowserDemo && authStatus !== 'authenticated') return;
    refreshBalance();
    refreshTransactions();
  }, [authStatus, isBrowserDemo, refreshBalance, refreshTransactions]);

  const earnings = (Array.isArray(state.transactions) ? state.transactions : [])
    .filter((t) => t && (t.type === 'earn' || t.source === 'transfer_out'))
    .slice(0, 20);

  return (
    <div className="wallet-page">
      <div className="wallet-top-fixed">
        {/* 1. Balance Section */}
        <section className="wallet-balance-section" aria-label="Wallet Balance">
          <div className="wallet-balance-label">Available Balance</div>
          <div className="wallet-balance-row">
            <img src={diamondImg} alt="diamond" className="wallet-balance-icon" />
            <span className="wallet-balance-value">{balance.toFixed(2)}</span>
          </div>
        </section>

        {/* 2. Action Buttons Row */}
        <section className="wallet-actions-row" aria-label="Wallet Actions">
          <div className="wallet-action-item">
            <button
              type="button"
              className="wallet-action-btn"
              onClick={() => nav('/wallet/send')}
              aria-label="Send"
            >
              <ArrowUpRight size={22} strokeWidth={1.85} />
            </button>
            <span className="wallet-action-label">Send</span>
          </div>
          <div className="wallet-action-item">
            <button
              type="button"
              className="wallet-action-btn"
              onClick={() => nav('/wallet/receive')}
              aria-label="Receive"
            >
              <ArrowDown size={22} strokeWidth={1.85} />
            </button>
            <span className="wallet-action-label">Receive</span>
          </div>
          <div className="wallet-action-item">
            <button type="button" className="wallet-action-btn" onClick={() => {}} aria-label="ARR">
              <TrendingUp size={22} strokeWidth={1.85} />
            </button>
            <span className="wallet-action-label">ARR</span>
          </div>
        </section>

        {/* 4. Payment Methods Strip */}
        <section className="wallet-payment-strip" aria-label="Supported Payment Methods">
          <button
            type="button"
            className="wallet-payment-slot"
            onClick={() => nav('/withdraw/upi')}
            aria-label="Withdraw via UPI"
          >
            <img src={upiLogo} alt="UPI" className="wallet-payment-logo" />
          </button>
          <button
            type="button"
            className="wallet-payment-slot"
            onClick={() => nav('/withdraw/playstore')}
            aria-label="Redeem Google Play Store"
          >
            <img src={playStoreLogo} alt="Google Play Store" className="wallet-payment-logo" />
          </button>
          <button
            type="button"
            className="wallet-payment-slot"
            onClick={() => nav('/withdraw/paypal')}
            aria-label="Withdraw via PayPal"
          >
            <img src={paypalLogo} alt="PayPal" className="wallet-payment-logo" />
          </button>
        </section>

        <div className="wallet-history-header">
          <h2 className="wallet-history-title">Earning History</h2>
          <button
            type="button"
            className="wallet-history-all-btn"
            onClick={() => nav('/history')}
          >
            View All
          </button>
        </div>
      </div>

      {/* 5. Scrollable Earning History */}
      <section className="wallet-history-scroll" aria-label="Earning History">
        {earnings.length === 0 ? (
          <div className="wallet-empty-state">
            <img src={diamondImg} alt="" className="wallet-empty-diamond" />
            <div className="muted">No earnings yet. Start mining to earn diamonds!</div>
          </div>
        ) : (
          <div className="wallet-history-list">
            {earnings.map((t, idx) => {
              const isSent = t.source === 'transfer_out' || t.type === 'spend';
              const isTransfer = t.source === 'transfer_in' || t.source === 'transfer_out';
              return (
                <div key={`${t.id}-${idx}`} className="wallet-history-row">
                  <div className="wallet-history-icon-wrap" aria-hidden="true">
                    {renderSourceIcon(t.source)}
                  </div>
                  <div className="wallet-history-middle">
                    <div className="wallet-history-desc">
                      {t.desc || getSourceTitle(t.source)}
                    </div>
                    <div className="wallet-history-date">
                      {t.source === 'transfer_in' && 'Received · '}
                      {t.source === 'transfer_out' && 'Sent · '}
                      {formatHistoryDate(t.date)}
                      {isTransfer && t.sessionKey ? ` · ${t.sessionKey}` : ''}
                    </div>
                  </div>
                  <div
                    className={`wallet-history-amount-wrap ${
                      isSent ? 'wallet-history-amount-wrap--sent' : ''
                    }`.trim()}
                  >
                    <span>
                      {isSent ? '-' : '+'}
                      {formatEarnAmount(t.amount)}
                    </span>
                    <img src={diamondImg} alt="" className="wallet-history-mini-diamond" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
