import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck,
  ClipboardCheck,
  Gamepad2,
  History as HistoryIcon,
  Play,
  Sparkles,
  Users,
} from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { DIAMONDS_PER_UNIT, RUPEES_PER_UNIT } from '../constants/withdraw.js';
import { DiamondArt } from '../components/art/GameArt.jsx';
import {
  AnimatedNumber,
  Button,
  Card,
  EmptyState,
  Tabs,
} from '../components/ui/index.js';
import './Wallet.css';

const TX_FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'credit', label: 'Credits' },
  { id: 'debit', label: 'Debits' },
];

function toIstDayKey(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function formatIstDateTime(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return `${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d)} IST`;
}

function formatTxAmount(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : Number(num.toFixed(4)).toString();
}

function getSourceTitle(source) {
  switch (source) {
    case 'mining':
      return 'Mining Reward (Legacy)';
    case 'checkin':
      return 'Daily Check-in';
    case 'task':
      return 'Task Completed';
    case 'game':
    case 'snake':
      return 'Game Reward';
    case 'ad':
      return 'Ad Bonus Reward';
    case 'spin':
      return 'Spin Reward';
    case 'transfer_in':
      return 'Received Diamonds';
    case 'transfer_out':
      return 'Sent Diamonds';
    case 'referral':
      return 'Referral Reward';
    default:
      return 'Diamond Activity';
  }
}

function renderSourceIcon(source) {
  switch (source) {
    case 'checkin':
      return <CalendarCheck size={19} />;
    case 'task':
      return <ClipboardCheck size={19} />;
    case 'game':
    case 'snake':
      return <Gamepad2 size={19} />;
    case 'ad':
      return <Play size={19} />;
    case 'spin':
      return <Sparkles size={19} />;
    case 'referral':
      return <Users size={19} />;
    case 'transfer_in':
      return <ArrowDownLeft size={19} />;
    case 'transfer_out':
      return <ArrowUpRight size={19} />;
    default:
      return <DiamondArt size={20} />;
  }
}

export default function Wallet() {
  const nav = useNavigate();
  const {
    balance,
    state,
    authStatus,
    isBrowserDemo,
    refreshBalance,
    refreshTransactions,
  } = useRewards();
  const [txFilter, setTxFilter] = useState('all');
  const [todayTs] = useState(() => Date.now());

  useEffect(() => {
    if (!isBrowserDemo && authStatus !== 'authenticated') return;
    refreshBalance();
    refreshTransactions();
  }, [authStatus, isBrowserDemo, refreshBalance, refreshTransactions]);

  const rupeeValue = ((balance / DIAMONDS_PER_UNIT) * RUPEES_PER_UNIT).toFixed(2);
  const allTransactions = useMemo(
    () => (Array.isArray(state.transactions) ? state.transactions : []),
    [state.transactions]
  );

  // Build real 7-day IST earnings series from actual transaction history
  const weeklyBars = useMemo(() => {
    const dayTotals = new Map();
    for (const tx of allTransactions) {
      if (!tx || tx.type !== 'earn') continue;
      const key = toIstDayKey(tx.date);
      if (!key) continue;
      dayTotals.set(key, (dayTotals.get(key) || 0) + Number(tx.amount || 0));
    }

    const days = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(todayTs - i * 86400000);
      const key = toIstDayKey(dt);
      const label = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
      })
        .format(dt)
        .slice(0, 3);
      days.push({
        key,
        label,
        total: dayTotals.get(key) || 0,
      });
    }
    const maxVal = Math.max(1, ...days.map((d) => d.total));
    const weekTotal = days.reduce((sum, d) => sum + d.total, 0);
    return { days, maxVal, weekTotal };
  }, [allTransactions, todayTs]);

  const filteredTx = useMemo(() => {
    return allTransactions
      .filter((tx) => {
        if (!tx) return false;
        if (txFilter === 'credit') return tx.type === 'earn';
        if (txFilter === 'debit') return tx.type === 'spend';
        return true;
      })
      .slice(0, 25);
  }, [allTransactions, txFilter]);

  return (
    <div className="wallet-page page-enter">
      {/* Header */}
      <header className="wallet-header">
        <h1 className="rp-title">Wallet</h1>
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Full transaction history"
          onClick={() => nav('/history')}
        >
          <HistoryIcon size={20} color="var(--rp-green-deep)" />
        </button>
      </header>

      {/* Main Balance Card */}
      <section className="wallet-hero-card" aria-label="Withdrawable Balance">
        <svg className="wallet-hero-wave" viewBox="0 0 240 120" fill="none" aria-hidden="true">
          <path d="M20 120C60 64 130 34 240 10V120H20Z" fill="#B8E661" />
        </svg>

        <div className="wallet-hero-top">
          <DiamondArt size={44} />
          <div>
            <div className="rp-caption" style={{ color: 'rgba(255,253,245,0.78)' }}>
              Withdrawable Balance
            </div>
            <div className="wallet-hero-amount">
              <AnimatedNumber value={balance} decimals={2} />
            </div>
            <div className="wallet-hero-inr">≈ ₹{rupeeValue} INR</div>
          </div>
        </div>

        <Button
          variant="lime"
          fullWidth
          onClick={() => nav('/withdraw')}
          style={{ position: 'relative', zIndex: 1 }}
        >
          <span>Withdraw Diamonds</span>
        </Button>
      </section>

      {/* 7-Day Real Earnings Chart */}
      <Card className="wallet-chart-card">
        <div className="wallet-chart-head">
          <div>
            <div className="rp-caption">Your Earnings (Last 7 Days)</div>
            <div className="row" style={{ gap: 6, marginTop: 2 }}>
              <span className="rp-title tabular" style={{ fontSize: 22 }}>
                +{formatTxAmount(weeklyBars.weekTotal)}
              </span>
              <DiamondArt size={18} />
            </div>
          </div>
          <span className="rp-caption">IST Daily</span>
        </div>

        <div className="wallet-chart-bars" aria-label="Weekly earnings chart">
          {weeklyBars.days.map((d) => {
            const pct = d.total > 0 ? Math.max(14, Math.round((d.total / weeklyBars.maxVal) * 100)) : 8;
            return (
              <div key={d.key} className="wallet-bar-col">
                <div className="wallet-bar-track" title={`${d.label}: +${formatTxAmount(d.total)}`}>
                  <div className="wallet-bar-fill" style={{ height: `${pct}%` }} />
                </div>
                <span className="wallet-bar-day">{d.label}</span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Transaction History */}
      <section aria-label="Transaction History">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <h2 className="rp-heading">Transactions</h2>
          <button
            type="button"
            className="rp-caption"
            style={{ color: 'var(--rp-green)', minHeight: 44, padding: '0 6px' }}
            onClick={() => nav('/history')}
          >
            See all
          </button>
        </div>

        <div style={{ marginBottom: 12 }}>
          <Tabs
            items={TX_FILTER_TABS}
            value={txFilter}
            onChange={setTxFilter}
            ariaLabel="Filter transactions"
          />
        </div>

        {filteredTx.length === 0 ? (
          <EmptyState
            title="No transactions yet"
            message="Play games or complete daily tasks to collect your first diamonds."
            actionLabel="Explore Games"
            onAction={() => nav('/games')}
          />
        ) : (
          <div className="wallet-tx-list">
            {filteredTx.map((tx, idx) => {
              const isDebit = tx.type === 'spend' || tx.source === 'transfer_out';
              return (
                <div key={`${tx.id}-${idx}`} className="wallet-tx-row">
                  <div className="wallet-tx-icon" aria-hidden="true">
                    {renderSourceIcon(tx.source)}
                  </div>
                  <div className="wallet-tx-main">
                    <div className="wallet-tx-title">
                      {tx.desc || getSourceTitle(tx.source)}
                    </div>
                    <div className="wallet-tx-date">{formatIstDateTime(tx.date)}</div>
                  </div>
                  <div
                    className={`wallet-tx-amount ${
                      isDebit ? 'wallet-tx-amount--debit' : 'wallet-tx-amount--credit'
                    }`.trim()}
                  >
                    {isDebit ? '-' : '+'}
                    {formatTxAmount(tx.amount)}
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
