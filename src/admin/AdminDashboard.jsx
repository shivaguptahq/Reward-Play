import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Check,
  CreditCard,
  HelpCircle,
  LayoutDashboard,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import AdminQuizPanel from './AdminQuizPanel.jsx';
import { useRewards } from '../context/RewardContext.jsx';
import {
  apiAdminAdjustBalance,
  apiAdminStats,
  apiAdminUserDetails,
  apiAdminUsers,
  apiAdminWithdrawalsList,
  apiAdminWithdrawalsUpdate,
} from '../services/api.js';
import './AdminDashboard.css';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'live', label: 'Live', icon: Activity },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'withdrawals', label: 'Withdrawals', icon: CreditCard },
  { id: 'quiz', label: 'Quiz Bank', icon: HelpCircle },
];

function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(typeof value === 'number' ? value : value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString();
}

export default function AdminDashboard() {
  const nav = useNavigate();
  const { authStatus, isBrowserDemo } = useRewards();

  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState('');
  const [stats, setStats] = useState(null);

  // Users tab state
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [usersData, setUsersData] = useState({ users: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [usersPage, setUsersPage] = useState(1);

  // Selected user details & adjustment form
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [userDetails, setUserDetails] = useState(null);
  const [adjustField, setAdjustField] = useState('balance');
  const [adjustDelta, setAdjustDelta] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustFeedback, setAdjustFeedback] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);

  // Withdrawals tab state
  const [wdFilter, setWdFilter] = useState('pending');
  const [wdPage, setWdPage] = useState(1);
  const [wdData, setWdData] = useState({ withdrawals: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [wdFeedback, setWdFeedback] = useState('');
  const [wdBusyId, setWdBusyId] = useState(null);
  const [rejectModalTarget, setRejectModalTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectModalError, setRejectModalError] = useState('');

  const loadStats = useCallback(async () => {
    if (isBrowserDemo) {
      setLoading(false);
      setAccessError('Admin Dashboard is only available in Telegram Mode.');
      return;
    }
    setLoading(true);
    setAccessError('');
    try {
      const res = await apiAdminStats();
      setStats(res);
    } catch (err) {
      setAccessError(
        err?.message || 'Administrator authentication required or access denied.'
      );
    } finally {
      setLoading(false);
    }
  }, [isBrowserDemo]);

  const loadUsers = useCallback(async (q = searchQuery, page = usersPage) => {
    try {
      const res = await apiAdminUsers(q, page, 20);
      setUsersData(res);
    } catch (err) {
      setAccessError(err?.message || 'Unable to load users.');
    }
  }, [searchQuery, usersPage]);

  const loadWithdrawals = useCallback(async (status = wdFilter, page = wdPage) => {
    try {
      const res = await apiAdminWithdrawalsList(status, page, 25);
      setWdData(res);
    } catch (err) {
      setAccessError(err?.message || 'Unable to load withdrawals.');
    }
  }, [wdFilter, wdPage]);

  const loadUserDetails = useCallback(async (telegramId) => {
    setSelectedUserId(telegramId);
    setUserDetails(null);
    setAdjustFeedback('');
    try {
      const res = await apiAdminUserDetails(telegramId);
      setUserDetails(res);
    } catch (err) {
      setAdjustFeedback(err?.message || 'Unable to load user details.');
    }
  }, []);

  useEffect(() => {
    if (authStatus === 'loading') return;
    loadStats();
  }, [authStatus, loadStats]);

  useEffect(() => {
    if (tab === 'users' && stats) {
      loadUsers(searchQuery, usersPage);
    }
  }, [tab, stats, searchQuery, usersPage, loadUsers]);

  useEffect(() => {
    if (tab === 'withdrawals' && stats) {
      loadWithdrawals(wdFilter, wdPage);
    }
  }, [tab, stats, wdFilter, wdPage, loadWithdrawals]);

  useEffect(() => {
    if (!rejectModalTarget) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !wdBusyId) {
        setRejectModalTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rejectModalTarget, wdBusyId]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setUsersPage(1);
    setSearchQuery(searchInput.trim());
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!selectedUserId || adjustBusy) return;
    setAdjustFeedback('');

    const delta = Number(adjustDelta);
    if (!Number.isFinite(delta) || delta === 0) {
      setAdjustFeedback('Enter a valid non-zero numeric adjustment.');
      return;
    }
    if (adjustReason.trim().length < 3) {
      setAdjustFeedback('Enter a written reason (min 3 characters).');
      return;
    }

    setAdjustBusy(true);
    try {
      await apiAdminAdjustBalance({
        telegramId: selectedUserId,
        field: adjustField,
        delta,
        reason: adjustReason.trim(),
      });
      setAdjustDelta('');
      setAdjustReason('');
      setAdjustFeedback('Balance adjustment recorded and audited.');
      await Promise.all([loadUserDetails(selectedUserId), loadUsers(), loadStats()]);
    } catch (err) {
      setAdjustFeedback(err?.message || 'Adjustment failed.');
    } finally {
      setAdjustBusy(false);
    }
  };

  const submitWithdrawalUpdate = async (withdrawalId, status, note = '') => {
    if (wdBusyId) return;
    setWdFeedback('');
    setWdBusyId(withdrawalId);
    try {
      await apiAdminWithdrawalsUpdate({ withdrawalId, status, note });
      setWdFeedback(
        status === 'rejected'
          ? 'Withdrawal rejected and user balance refunded.'
          : `Withdrawal marked ${status}.`
      );
      setRejectModalTarget(null);
      setRejectReason('');
      setRejectModalError('');
      await Promise.all([loadWithdrawals(), loadStats()]);
    } catch (err) {
      if (status === 'rejected') {
        setRejectModalError(err?.message || 'Unable to reject withdrawal.');
      } else {
        setWdFeedback(err?.message || 'Unable to update withdrawal.');
      }
    } finally {
      setWdBusyId(null);
    }
  };

  const handleWithdrawalAction = (withdrawal, status) => {
    if (wdBusyId) return;
    setWdFeedback('');

    if (status === 'rejected') {
      setRejectModalTarget(withdrawal);
      setRejectReason('');
      setRejectModalError('');
      return;
    }

    submitWithdrawalUpdate(withdrawal.id, status, '');
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectModalTarget || wdBusyId) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 3) {
      setRejectModalError('Please enter a rejection reason (minimum 3 characters).');
      return;
    }
    await submitWithdrawalUpdate(rejectModalTarget.id, 'rejected', trimmed);
  };

  if (loading && !stats && !accessError) {
    return (
      <div className="admin-page">
        <div className="admin-card admin-center">Verifying administrator access...</div>
      </div>
    );
  }

  if (accessError && !stats) {
    return (
      <div className="admin-page">
        <div className="admin-card admin-center">
          <ShieldAlert size={36} color="#ef4444" />
          <h2 className="admin-denied-title">Admin Access Denied</h2>
          <p className="admin-muted">{accessError}</p>
          <button type="button" className="btn btn-primary" onClick={() => nav('/')}>
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const ov = stats?.overview || {};
  const live = stats?.liveUsers || {};
  const analytics = stats?.analytics || {};

  return (
    <div className="admin-page">
      <header className="admin-header">
        <button
          type="button"
          className="admin-icon-btn"
          onClick={() => nav('/')}
          aria-label="Back to Home"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="admin-title">Admin Dashboard</h1>
        <button
          type="button"
          className="admin-icon-btn"
          onClick={loadStats}
          aria-label="Refresh Stats"
        >
          <RefreshCw size={18} />
        </button>
      </header>

      <nav className="admin-tabs" aria-label="Admin sections">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`admin-tab-btn ${active ? 'admin-tab-btn--active' : ''}`.trim()}
              onClick={() => setTab(t.id)}
            >
              <Icon size={15} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {tab === 'overview' && (
        <section className="admin-section">
          <div className="admin-kpi-grid">
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Registered Users</div>
              <div className="admin-kpi-val">{ov.totalUsers ?? 0}</div>
              <div className="admin-kpi-sub">
                +{ov.newUsersToday ?? 0} today · +{ov.newUsersWeek ?? 0} this week
              </div>
            </div>
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Pending Withdrawals</div>
              <div className="admin-kpi-val admin-accent">{ov.pendingWithdrawals ?? 0}</div>
              <div className="admin-kpi-sub">{ov.pendingWithdrawDiamonds ?? 0} Diamonds</div>
            </div>
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Total Wallet Balance</div>
              <div className="admin-kpi-val">{Number(ov.totalBalance || 0).toFixed(2)}</div>
              <div className="admin-kpi-sub">Coins pool: {Number(ov.totalCoins || 0).toFixed(2)}</div>
            </div>
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Total Ads Watched</div>
              <div className="admin-kpi-val">{ov.totalAdsWatched ?? 0}</div>
              <div className="admin-kpi-sub">
                {ov.totalMiningClaims ?? 0} mining claims · {ov.totalTransactions ?? 0} tx
              </div>
            </div>
          </div>
        </section>
      )}

      {tab === 'live' && (
        <section className="admin-section">
          <div className="admin-kpi-grid">
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Active Now (≤ 2m)</div>
              <div className="admin-kpi-val admin-accent">{live.activeNowCount ?? 0}</div>
            </div>
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Recently Active (≤ 15m)</div>
              <div className="admin-kpi-val">{live.recentlyActiveCount ?? 0}</div>
            </div>
          </div>

          <div className="admin-note-banner">{live.presenceMethod}</div>

          <div className="admin-list">
            {(live.recentUsers || []).map((u) => (
              <div key={u.telegramId} className="admin-list-row">
                <div>
                  <div className="admin-row-title">
                    {u.firstName} {u.username ? `(@${u.username})` : ''}
                  </div>
                  <div className="admin-row-sub">
                    TG: {u.telegramId} · ID: {u.uniqueId}
                  </div>
                </div>
                <div className="admin-row-right">
                  <div className="admin-row-val">{Number(u.balance || 0).toFixed(2)}</div>
                  <div className="admin-row-sub">{formatDateTime(u.lastActiveAt)}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'users' && (
        <section className="admin-section">
          <form className="admin-search-form" onSubmit={handleSearchSubmit}>
            <input
              type="text"
              className="admin-input"
              placeholder="Search Telegram ID, 10-digit ID, username, name..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary admin-search-btn">
              <Search size={16} />
            </button>
          </form>

          <div className="admin-muted" style={{ marginBottom: 8 }}>
            Showing {usersData.users.length} of {usersData.pagination?.total || 0} users
          </div>

          <div className="admin-list">
            {usersData.users.map((u) => (
              <button
                key={u.telegramId}
                type="button"
                className="admin-list-row admin-list-row--btn"
                onClick={() => loadUserDetails(u.telegramId)}
              >
                <div style={{ textAlign: 'left' }}>
                  <div className="admin-row-title">
                    {u.firstName} {u.username ? `(@${u.username})` : ''}
                  </div>
                  <div className="admin-row-sub">
                    TG: {u.telegramId} · UID: {u.uniqueId}
                  </div>
                  <div className="admin-row-sub">Joined {formatDateTime(u.createdAt)}</div>
                </div>
                <div className="admin-row-right">
                  <div className="admin-row-val admin-accent">
                    {Number(u.balance || 0).toFixed(2)}
                  </div>
                  <div className="admin-row-sub">Coins: {Number(u.coins || 0).toFixed(2)}</div>
                  <div className="admin-row-sub">Ads: {u.adsWatched}</div>
                </div>
              </button>
            ))}
          </div>

          {usersData.pagination?.totalPages > 1 && (
            <div className="admin-pagination">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={usersPage <= 1}
                onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </button>
              <span className="admin-muted">
                Page {usersPage} / {usersData.pagination.totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={usersPage >= usersData.pagination.totalPages}
                onClick={() => setUsersPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}

          {selectedUserId && (
            <div className="admin-drawer" role="dialog" aria-label="User Details">
              <div className="admin-drawer-header">
                <h3>User {selectedUserId}</h3>
                <button
                  type="button"
                  className="admin-icon-btn"
                  onClick={() => setSelectedUserId(null)}
                >
                  <X size={18} />
                </button>
              </div>

              {!userDetails ? (
                <div className="admin-muted">Loading details...</div>
              ) : (
                <>
                  <div className="admin-detail-grid">
                    <div>
                      <span className="admin-muted">Name:</span> {userDetails.user.firstName}
                    </div>
                    <div>
                      <span className="admin-muted">UID:</span> {userDetails.user.uniqueId}
                    </div>
                    <div>
                      <span className="admin-muted">Balance:</span>{' '}
                      {Number(userDetails.user.balance).toFixed(4)}
                    </div>
                    <div>
                      <span className="admin-muted">Coins:</span>{' '}
                      {Number(userDetails.user.coins).toFixed(4)}
                    </div>
                    <div>
                      <span className="admin-muted">Ads:</span> {userDetails.user.adsWatched}
                    </div>
                    <div>
                      <span className="admin-muted">Mining Claims:</span>{' '}
                      {userDetails.miningClaimsCount}
                    </div>
                  </div>

                  <form className="admin-adjust-form" onSubmit={handleAdjustSubmit}>
                    <div className="admin-row-title">Manual Adjustment (Audited)</div>
                    <div className="admin-adjust-row">
                      <select
                        className="admin-input"
                        value={adjustField}
                        onChange={(e) => setAdjustField(e.target.value)}
                      >
                        <option value="balance">Balance (Diamonds)</option>
                        <option value="coins">Coins</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        className="admin-input"
                        placeholder="Delta (+10 or -5)"
                        value={adjustDelta}
                        onChange={(e) => setAdjustDelta(e.target.value)}
                      />
                    </div>
                    <input
                      type="text"
                      className="admin-input"
                      placeholder="Mandatory reason (e.g. Support compensation)"
                      value={adjustReason}
                      onChange={(e) => setAdjustReason(e.target.value)}
                    />
                    {adjustFeedback && <div className="admin-feedback">{adjustFeedback}</div>}
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={adjustBusy}
                    >
                      {adjustBusy ? 'Applying...' : 'Apply Adjustment'}
                    </button>
                  </form>

                  <div className="admin-sub-heading">Recent Transactions</div>
                  <div className="admin-list">
                    {(userDetails.transactions || []).slice(0, 15).map((tx) => (
                      <div key={tx.id} className="admin-list-row">
                        <div>
                          <div className="admin-row-title">{tx.desc || tx.source}</div>
                          <div className="admin-row-sub">{formatDateTime(tx.date)}</div>
                        </div>
                        <div className={tx.type === 'earn' ? 'admin-accent' : 'admin-danger'}>
                          {tx.type === 'earn' ? '+' : '-'}
                          {Number(tx.amount).toFixed(4)}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'analytics' && (
        <section className="admin-section">
          <div className="admin-card">
            <div className="admin-row-title" style={{ marginBottom: 8 }}>
              Daily Registrations (Last 7 Days)
            </div>
            {(analytics.dailyRegistrations || []).length === 0 ? (
              <div className="admin-muted">No registration data yet.</div>
            ) : (
              analytics.dailyRegistrations.map((r) => (
                <div key={r.day} className="admin-stat-line">
                  <span>{r.day}</span>
                  <strong>{r.count} users</strong>
                </div>
              ))
            )}
          </div>

          <div className="admin-card">
            <div className="admin-row-title" style={{ marginBottom: 8 }}>
              Daily Transactions & Rewards (Last 7 Days)
            </div>
            {(analytics.dailyTransactions || []).length === 0 ? (
              <div className="admin-muted">No transaction data yet.</div>
            ) : (
              analytics.dailyTransactions.map((r) => (
                <div key={r.day} className="admin-stat-line">
                  <span>{r.day}</span>
                  <span>
                    {r.txCount} tx · <strong>+{Number(r.rewards).toFixed(2)}</strong>
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="admin-card">
            <div className="admin-row-title" style={{ marginBottom: 8 }}>
              Advertisement Statistics (Last 7 Days)
            </div>
            {(analytics.dailyAds || []).length === 0 ? (
              <div className="admin-muted">No ad completions yet.</div>
            ) : (
              analytics.dailyAds.map((r) => (
                <div key={r.day} className="admin-stat-line">
                  <span>{r.day}</span>
                  <strong>{r.ads_count} ads</strong>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {tab === 'withdrawals' && (
        <section className="admin-section">
          <div className="admin-filter-row">
            {['pending', 'approved', 'paid', 'rejected', ''].map((st) => (
              <button
                key={st || 'all'}
                type="button"
                className={`admin-filter-pill ${wdFilter === st ? 'admin-filter-pill--active' : ''}`.trim()}
                onClick={() => {
                  setWdPage(1);
                  setWdFilter(st);
                }}
              >
                {st || 'All'}
              </button>
            ))}
          </div>

          {wdFeedback && <div className="admin-note-banner">{wdFeedback}</div>}

          <div className="admin-list">
            {(wdData.withdrawals || []).length === 0 ? (
              <div className="admin-card admin-muted">No withdrawal requests match filter.</div>
            ) : (
              wdData.withdrawals.map((w) => (
                <div key={w.id} className="admin-card admin-wd-card">
                  <div className="admin-wd-top">
                    <div>
                      <div className="admin-row-title">
                        {w.firstName || w.telegramId} ({w.method.toUpperCase()})
                      </div>
                      {w.bankDetails ? (
                        <div className="admin-row-sub">
                          UID: {w.uniqueId} · Holder: {w.bankDetails.holderName} · A/C:{' '}
                          {w.bankDetails.accountNumber} · IFSC: {w.bankDetails.ifsc}
                        </div>
                      ) : (
                        <div className="admin-row-sub">
                          UID: {w.uniqueId} · Dest: {w.destination || 'Play Store Redeem'}
                        </div>
                      )}
                      <div className="admin-row-sub">{formatDateTime(w.createdAt)}</div>
                    </div>
                    <div className="admin-row-right">
                      <div className="admin-row-val admin-accent">{w.diamonds} </div>
                      <div className="admin-row-sub">≈ ₹{w.rupees}</div>
                      <span className={`admin-status admin-status--${w.status}`}>{w.status}</span>
                    </div>
                  </div>

                  {w.status === 'pending' || w.status === 'approved' ? (
                    <div className="admin-wd-actions">
                      {w.status === 'pending' && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ color: '#fff', padding: '7px 12px', fontSize: 12 }}
                          disabled={wdBusyId === w.id}
                          onClick={() => handleWithdrawalAction(w, 'approved')}
                        >
                          <Check size={14} /> Approve
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '7px 12px', fontSize: 12 }}
                        disabled={wdBusyId === w.id}
                        onClick={() => handleWithdrawalAction(w, 'paid')}
                      >
                        Mark Paid
                      </button>
                      <button
                        type="button"
                        className="btn admin-reject-btn"
                        disabled={wdBusyId === w.id}
                        onClick={() => handleWithdrawalAction(w, 'rejected')}
                      >
                        Reject & Refund
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {tab === 'quiz' && <AdminQuizPanel />}

      {rejectModalTarget && (
        <div
          className="admin-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-reject-title"
          onClick={() => {
            if (!wdBusyId) setRejectModalTarget(null);
          }}
        >
          <form
            className="admin-modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmReject}
          >
            <div className="admin-drawer-header">
              <h3 id="admin-reject-title">Reject & Refund Withdrawal</h3>
              <button
                type="button"
                className="admin-icon-btn"
                disabled={Boolean(wdBusyId)}
                onClick={() => setRejectModalTarget(null)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="admin-row-sub">
              {rejectModalTarget.firstName || rejectModalTarget.telegramId} ·{' '}
              {rejectModalTarget.method?.toUpperCase()} · {rejectModalTarget.diamonds} Diamonds
              {rejectModalTarget.destination ? ` (${rejectModalTarget.destination})` : ''}
            </div>

            <label htmlFor="admin-reject-reason" className="admin-sub-heading">
              Rejection reason (required, min 3 characters)
            </label>
            <textarea
              id="admin-reject-reason"
              className="admin-input admin-textarea"
              rows={3}
              maxLength={240}
              placeholder="Explain why this withdrawal was rejected..."
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value);
                if (rejectModalError) setRejectModalError('');
              }}
              disabled={Boolean(wdBusyId)}
              autoFocus
            />

            {rejectModalError && <div className="admin-danger">{rejectModalError}</div>}

            <div className="admin-modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={Boolean(wdBusyId)}
                onClick={() => setRejectModalTarget(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn admin-reject-btn"
                disabled={Boolean(wdBusyId) || rejectReason.trim().length < 3}
              >
                {wdBusyId ? 'Refunding...' : 'Confirm Reject & Refund'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
