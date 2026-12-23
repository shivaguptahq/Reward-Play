import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck,
  ClipboardCheck,
  Gamepad2,
  History as HistoryIcon,
  Landmark,
  Play,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { RP_EASE, RP_SPRINGS, useShouldAnimate } from '../styles/motion.js';
import { DiamondArt } from '../components/art/GameArt.jsx';
import {
  Button,
  Card,
  EmptyState,
  Skeleton,
  Tabs,
} from '../components/ui/index.js';
import './Wallet.css';

const TX_FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'credit', label: 'Credits' },
  { id: 'debit', label: 'Debits' },
];

const EMPTY_STATE_BY_FILTER = {
  all: {
    title: 'No transactions yet',
    message: 'Play games or complete daily tasks to collect your first diamonds.',
  },
  credit: {
    title: 'No credits yet',
    message: 'Your game rewards, check-ins, spins, and received diamonds will appear here.',
  },
  debit: {
    title: 'No debits yet',
    message: 'Diamonds you send or withdraw will appear here.',
  },
};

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

function formatWalletBalance(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (Number.isInteger(num)) return num.toLocaleString('en-US');
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
}

function formatTxAmount(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '0';
  if (Number.isInteger(num)) return num.toLocaleString('en-US');
  return Number(num.toFixed(4)).toLocaleString('en-US', {
    maximumFractionDigits: 4,
  });
}

function formatCompactChartVal(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num >= 1000) {
    return `${Number((num / 1000).toFixed(1))}k`;
  }
  if (Number.isInteger(num)) return String(num);
  return Number(num.toFixed(1)).toString();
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
    case 'withdraw':
      return 'Withdrawal Request';
    case 'withdraw_refund':
      return 'Withdrawal Refunded';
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
    case 'withdraw':
    case 'withdraw_refund':
      return <Landmark size={19} />;
    default:
      return <DiamondArt size={20} />;
  }
}

export default function Wallet() {
  const nav = useNavigate();
  const {
    balance,
    user,
    state,
    authStatus,
    isBrowserDemo,
    refreshBalance,
    refreshTransactions,
  } = useRewards();
  const shouldAnimate = useShouldAnimate(state.settings?.animations !== false);
  const [txFilter, setTxFilter] = useState('all');
  const [selectedDayKey, setSelectedDayKey] = useState('');
  const [todayTs] = useState(() => Date.now());

  useEffect(() => {
    if (!isBrowserDemo && authStatus !== 'authenticated') return;
    refreshBalance();
    refreshTransactions();
  }, [authStatus, isBrowserDemo, refreshBalance, refreshTransactions]);

  const isBalanceLoading = authStatus === 'loading' && !isBrowserDemo && !user;
  const formattedBalance = formatWalletBalance(balance);
  const isLongBalance = formattedBalance.length >= 9;

  const allTransactions = useMemo(
    () => (Array.isArray(state.transactions) ? state.transactions : []),
    [state.transactions]
  );

  // Build real 7-day IST earnings series from actual earnings only (excludes debits/transfers/refunds)
  const weeklyBars = useMemo(() => {
    const dayTotals = new Map();
    for (const tx of allTransactions) {
      if (!tx || tx.type !== 'earn') continue;
      if (tx.source === 'withdraw_refund' || tx.source === 'transfer_in') continue;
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
    const maxVal = Math.max(0, ...days.map((d) => d.total));
    const weekTotal = days.reduce((sum, d) => sum + d.total, 0);
    return { days, maxVal, weekTotal };
  }, [allTransactions, todayTs]);

  const selectedDayInfo = useMemo(
    () => weeklyBars.days.find((d) => d.key === selectedDayKey) || null,
    [weeklyBars.days, selectedDayKey]
  );

  const filteredTx = useMemo(() => {
    return allTransactions
      .filter((tx) => {
        if (!tx) return false;
        const isDebit = tx.type === 'spend' || tx.source === 'transfer_out';
        if (txFilter === 'credit') return !isDebit && tx.type === 'earn';
        if (txFilter === 'debit') return isDebit;
        return true;
      })
      .slice(0, 25);
  }, [allTransactions, txFilter]);

  const emptyMeta = EMPTY_STATE_BY_FILTER[txFilter] || EMPTY_STATE_BY_FILTER.all;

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

      {/* Part 1: Top Unboxed Balance directly on screen background */}
      <section className="wallet-balance-plain" aria-label="Diamond Balance">
        <div className="wallet-balance-label">Diamonds</div>
        {isBalanceLoading ? (
          <div className="wallet-balance-skeleton" aria-label="Loading balance">
            <Skeleton width={160} height={40} />
          </div>
        ) : (
          <div className="wallet-balance-value-row">
            <DiamondArt size={34} className="wallet-balance-diamond" />
            <span
              className={`wallet-balance-num tabular ${
                isLongBalance ? 'wallet-balance-num--compact' : ''
              }`.trim()}
              title={formattedBalance}
            >
              {formattedBalance}
            </span>
          </div>
        )}
      </section>

      {/* Part 2: Send & Withdraw Buttons */}
      <section className="wallet-action-row" aria-label="Wallet Actions">
        <motion.button
          type="button"
          className="wallet-send-btn"
          whileTap={{ scale: 0.96 }}
          transition={RP_SPRINGS.press}
          onClick={() => nav('/wallet/send')}
        >
          <Send size={17} />
          <span>Send</span>
        </motion.button>

        <Button
          variant="lime"
          fullWidth
          className="wallet-withdraw-btn"
          onClick={() => nav('/withdraw')}
        >
          <span>Withdraw</span>
        </Button>
      </section>

      {/* Part 5: 7-Day Real Earnings Candle-Style Vertical Bars */}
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
          <span className="rp-caption">
            {selectedDayInfo
              ? `${selectedDayInfo.label}: +${formatTxAmount(selectedDayInfo.total)}`
              : 'IST Daily'}
          </span>
        </div>

        {weeklyBars.weekTotal <= 0 ? (
          <div className="wallet-chart-empty" role="status">
            No earnings yet
          </div>
        ) : (
          <div className="wallet-chart-bars" aria-label="Weekly earnings chart">
            {weeklyBars.days.map((d, idx) => {
              const hasValue = d.total > 0;
              const pct =
                hasValue && weeklyBars.maxVal > 0
                  ? Math.max(8, Math.round((d.total / weeklyBars.maxVal) * 100))
                  : 0;
              const topRadius = pct < 15 ? 4 : pct < 26 ? 8 : 12;
              const isSelected = selectedDayKey === d.key;
              return (
                <button
                  key={d.key}
                  type="button"
                  className={`wallet-bar-col ${isSelected ? 'wallet-bar-col--selected' : ''}`.trim()}
                  onClick={() => setSelectedDayKey((prev) => (prev === d.key ? '' : d.key))}
                  aria-label={`${d.label}: ${formatTxAmount(d.total)} diamonds earned`}
                >
                  <span className="wallet-bar-val tabular">
                    {hasValue ? formatCompactChartVal(d.total) : ''}
                  </span>
                  <div className="wallet-bar-slot">
                    {hasValue && (
                      <motion.div
                        className="wallet-bar-fill"
                        style={{
                          borderTopLeftRadius: `${topRadius}px`,
                          borderTopRightRadius: `${topRadius}px`,
                          borderBottomLeftRadius: 0,
                          borderBottomRightRadius: 0,
                        }}
                        initial={shouldAnimate ? { height: '0%' } : { height: `${pct}%` }}
                        animate={{ height: `${pct}%` }}
                        transition={
                          shouldAnimate
                            ? { duration: 0.45, delay: idx * 0.04, ease: RP_EASE }
                            : { duration: 0 }
                        }
                      />
                    )}
                  </div>
                  <span className="wallet-bar-day">{d.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Part 6: Flat Transaction List */}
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

        <div className="wallet-tx-tabs" style={{ marginBottom: 10 }}>
          <Tabs
            items={TX_FILTER_TABS}
            value={txFilter}
            onChange={setTxFilter}
            ariaLabel="Filter transactions"
          />
        </div>

        {filteredTx.length === 0 ? (
          <EmptyState
            title={emptyMeta.title}
            message={emptyMeta.message}
            actionLabel={txFilter === 'debit' ? undefined : 'Explore Games'}
            onAction={txFilter === 'debit' ? undefined : () => nav('/games')}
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
                    <span>
                      {isDebit ? '-' : '+'}
                      {formatTxAmount(tx.amount)}
                    </span>
                    <DiamondArt size={14} />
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
