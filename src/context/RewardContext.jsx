import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import {
  apiBootstrapUser,
  apiCheckInClaim,
  apiGetBalance,
  apiGetTransactions,
  apiHeartbeat,
  apiReferralApply,
  apiWalletTransfer,
  apiWithdrawalCreate,
} from '../services/api.js';
import {
  getTelegramInitData,
  getTelegramStartParam,
  initTelegramWebApp,
} from '../services/auth.js';

const DAILY_LIMIT = 100;
const SETTINGS_STORAGE_KEY = 'rp_settings_v1';
const HEARTBEAT_INTERVAL_MS = 60_000;

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function localTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { sound: true, animations: true, notifications: true, theme: 'dark' };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { sound: true, animations: true, notifications: true, theme: 'dark' };
    }
    return { sound: true, animations: true, notifications: true, theme: 'dark', ...parsed };
  } catch {
    return { sound: true, animations: true, notifications: true, theme: 'dark' };
  }
}

const defaultState = () => ({
  balance: 0,
  coins: 0,
  dailyEarned: 0,
  dailyDate: todayKey(),
  accountCreatedAt: new Date().toISOString(),
  transactions: [],
  withdrawals: [],
  settings: loadSettings(),
  purchased: [],
  mining: { active: false, startedAt: null, level: 1, claimed: false },
  checkIn: { lastDate: null, streak: 0, claimedDays: [] },
  spin: { lastFreeSpinAt: null, totalSpins: 0 },
  tasks: {},
  games: { rps: { played: 0, wins: 0 }, snake: { highScore: 0 }, action: { highScore: 0 } },
  notifications: [],
  xp: 0,
  level: 1,
});

const RewardContext = createContext(null);

export function RewardProvider({ children }) {
  const [state, setState] = useState(() => defaultState());
  const [user, setUser] = useState(null);
  const [authStatus, setAuthStatus] = useState('loading'); // 'loading' | 'authenticated' | 'unauthenticated' | 'expired' | 'error'
  const [authError, setAuthError] = useState('');

  const isClaimingCheckInRef = useRef(false);
  const isSubmittingWithdrawRef = useRef(false);
  const isTransferringRef = useRef(false);
  const isApplyingReferralRef = useRef(false);
  const bootstrapInFlightRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(state.settings));
    } catch {
      // Ignore settings persistence error
    }
  }, [state.settings]);

  const applyBootstrapPayload = useCallback((payload) => {
    if (!payload || !payload.ok || !payload.user) return;
    setUser(payload.user);
    setAuthStatus('authenticated');
    setAuthError('');
    setState((prev) => ({
      ...prev,
      balance: Number(payload.user.balance || 0),
      coins: Number(payload.user.coins || 0),
      xp: Number(payload.user.xp || 0),
      level: Number(payload.user.level || 1),
      accountCreatedAt: payload.user.createdAt || prev.accountCreatedAt,
      checkIn: payload.checkIn
        ? {
            lastDate: payload.checkIn.lastDate || null,
            streak: Number(payload.checkIn.streak || 0),
            claimedDays: Array.isArray(payload.checkIn.claimedDays)
              ? payload.checkIn.claimedDays
              : [],
          }
        : prev.checkIn,
      spin: payload.spin || prev.spin,
      transactions: Array.isArray(payload.transactions)
        ? payload.transactions
        : prev.transactions,
      withdrawals: Array.isArray(payload.withdrawals)
        ? payload.withdrawals
        : prev.withdrawals,
    }));
  }, []);

  const bootstrapAuth = useCallback(async () => {
    if (bootstrapInFlightRef.current) return null;
    initTelegramWebApp();
    const initData = getTelegramInitData();

    if (!initData) {
      setUser(null);
      setAuthStatus('unauthenticated');
      setAuthError('Open this app inside Telegram to authenticate your account.');
      return null;
    }

    bootstrapInFlightRef.current = true;
    setAuthStatus((prev) => (prev === 'authenticated' ? prev : 'loading'));
    try {
      const startParam = getTelegramStartParam();
      const payload = await apiBootstrapUser(initData, startParam);
      applyBootstrapPayload(payload);
      return payload;
    } catch (err) {
      if (err?.code === 'AUTH_EXPIRED') {
        setAuthStatus('expired');
        setAuthError('Telegram session expired. Please reopen the Mini App.');
      } else if (err?.code === 'AUTH_MISSING' || err?.code === 'AUTH_INVALID') {
        setAuthStatus('unauthenticated');
        setAuthError(err.message || 'Telegram verification failed.');
      } else {
        setAuthStatus('error');
        setAuthError(err?.message || 'Unable to connect to backend server.');
      }
      return null;
    } finally {
      bootstrapInFlightRef.current = false;
    }
  }, [applyBootstrapPayload]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    queueMicrotask(() => {
      bootstrapAuth();
    });
    return undefined;
  }, [bootstrapAuth]);

  // Rate-limited user activity heartbeat while Mini App is visible
  useEffect(() => {
    if (authStatus !== 'authenticated') return undefined;

    const sendHeartbeat = () => {
      if (document.visibilityState === 'visible') {
        apiHeartbeat().catch(() => {});
      }
    };

    const id = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(id);
  }, [authStatus]);

  const refreshTransactions = useCallback(async (page = 1, limit = 50) => {
    if (authStatus !== 'authenticated') return;
    try {
      const res = await apiGetTransactions(page, limit);
      if (res && Array.isArray(res.transactions)) {
        setState((s) => ({ ...s, transactions: res.transactions }));
      }
    } catch {
      // Preserve existing state on transient read failure
    }
  }, [authStatus]);

  const refreshBalance = useCallback(async () => {
    if (authStatus !== 'authenticated') return;
    try {
      const res = await apiGetBalance();
      if (res && res.ok) {
        const nextBal = Number(res.balance ?? 0);
        const nextUnits = Number.isInteger(res.balanceUnits)
          ? res.balanceUnits
          : Math.max(0, Math.round(nextBal * 1_000_000));
        setState((s) => ({
          ...s,
          balance: Number.isFinite(nextBal) ? nextBal : s.balance,
          coins: Number(res.coins ?? s.coins),
        }));
        setUser((u) =>
          u
            ? {
                ...u,
                balance: Number.isFinite(nextBal) ? nextBal : u.balance,
                balanceUnits: nextUnits,
                coins: Number(res.coins ?? u.coins),
                adsWatched: Number(res.adsWatched ?? u.adsWatched),
              }
            : u
        );
      }
    } catch {
      // Ignore transient refresh failure
    }
  }, [authStatus]);

  const syncServerBalance = useCallback(
    (
      nextBalance,
      { balanceUnits = null, spinState = null, checkInState = null, refreshHistory = true } = {}
    ) => {
      if (Number.isFinite(nextBalance)) {
        const computedUnits = Number.isInteger(balanceUnits)
          ? balanceUnits
          : Math.max(0, Math.round(Number(nextBalance) * 1_000_000));
        setState((s) => ({
          ...s,
          balance: Number(nextBalance),
          ...(spinState ? { spin: spinState } : {}),
          ...(checkInState ? { checkIn: checkInState } : {}),
        }));
        setUser((u) =>
          u ? { ...u, balance: Number(nextBalance), balanceUnits: computedUnits } : u
        );
      }
      if (refreshHistory) {
        return refreshTransactions();
      }
      return Promise.resolve();
    },
    [refreshTransactions]
  );

  const claimCheckIn = useCallback(async () => {
    if (isClaimingCheckInRef.current) return { success: false, reason: 'busy' };
    if (authStatus !== 'authenticated') {
      return { success: false, reason: 'unauthenticated' };
    }

    isClaimingCheckInRef.current = true;
    try {
      const res = await apiCheckInClaim(localTodayKey());
      syncServerBalance(res.balance, {
        checkInState: res.checkIn,
        refreshHistory: true,
      });
      return { success: true, day: res.claimedDay, reward: res.reward };
    } catch (err) {
      return { success: false, reason: err?.code || 'claim_failed', message: err?.message };
    } finally {
      isClaimingCheckInRef.current = false;
    }
  }, [authStatus, syncServerBalance]);

  const submitWithdrawal = useCallback(
    async ({ method, destination = '', diamonds }) => {
      if (isSubmittingWithdrawRef.current) return { success: false, reason: 'busy' };
      if (authStatus !== 'authenticated') {
        return { success: false, reason: 'unauthenticated' };
      }

      isSubmittingWithdrawRef.current = true;
      try {
        const res = await apiWithdrawalCreate({
          method,
          destination,
          diamonds,
          idempotencyKey: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        });

        setState((s) => ({
          ...s,
          balance: Number(res.balance ?? s.balance),
          withdrawals: [res.record, ...(Array.isArray(s.withdrawals) ? s.withdrawals : [])].slice(
            0,
            100
          ),
        }));
        setUser((u) => (u ? { ...u, balance: Number(res.balance ?? u.balance) } : u));
        refreshTransactions();
        return { success: true, record: res.record };
      } catch (err) {
        if (err?.code === 'INSUFFICIENT_BALANCE') {
          return { success: false, reason: 'insufficient' };
        }
        return { success: false, reason: err?.code || 'withdraw_failed', message: err?.message };
      } finally {
        isSubmittingWithdrawRef.current = false;
      }
    },
    [authStatus, refreshTransactions]
  );

  const transferDiamonds = useCallback(
    async ({ recipientUniqueId, amount, idempotencyKey }) => {
      if (isTransferringRef.current) return { success: false, reason: 'busy' };
      if (authStatus !== 'authenticated') {
        return {
          success: false,
          reason: 'unauthenticated',
          message: 'Open this app inside Telegram to transfer diamonds.',
        };
      }

      isTransferringRef.current = true;
      try {
        const res = await apiWalletTransfer({
          recipientUniqueId,
          amount,
          idempotencyKey,
        });
        await syncServerBalance(res.balance, {
          balanceUnits: res.balanceUnits,
          refreshHistory: true,
        });
        return { success: true, transfer: res };
      } catch (err) {
        return {
          success: false,
          reason: err?.code || 'transfer_failed',
          message: err?.message || 'Unable to complete diamond transfer.',
        };
      } finally {
        isTransferringRef.current = false;
      }
    },
    [authStatus, syncServerBalance]
  );

  const applyReferralCode = useCallback(
    async (referralCode) => {
      if (isApplyingReferralRef.current) return { success: false, reason: 'busy' };
      if (authStatus !== 'authenticated') {
        return {
          success: false,
          reason: 'unauthenticated',
          message: 'Open this app inside Telegram to apply a referral code.',
        };
      }

      isApplyingReferralRef.current = true;
      try {
        const res = await apiReferralApply(referralCode);
        setUser((u) => (u ? { ...u, hasReferrer: true } : u));
        await Promise.all([refreshBalance(), refreshTransactions()]);
        return { success: true, referral: res };
      } catch (err) {
        return {
          success: false,
          reason: err?.code || 'referral_apply_failed',
          message: err?.message || 'Unable to apply referral code.',
        };
      } finally {
        isApplyingReferralRef.current = false;
      }
    },
    [authStatus, refreshBalance, refreshTransactions]
  );

  // Kept for component API safety: frontend never mutates balances without backend approval
  const addReward = useCallback(() => ({ success: false, reason: 'server_required' }), []);
  const spendCoins = useCallback(() => ({ success: false, reason: 'server_required' }), []);

  const pushNotification = useCallback((title, body) => {
    setState((s) => ({
      ...s,
      notifications: [
        { id: Date.now(), title, body, read: false, date: new Date().toISOString() },
        ...s.notifications,
      ].slice(0, 50),
    }));
  }, []);

  const value = {
    state,
    setState,
    user,
    authStatus,
    authError,
    DAILY_LIMIT,
    balance: state.balance,
    coins: state.coins,
    dailyEarned: state.dailyDate === todayKey() ? state.dailyEarned : 0,
    remainingDaily: Math.max(0, DAILY_LIMIT - state.dailyEarned),
    bootstrapAuth,
    refreshBalance,
    refreshTransactions,
    syncServerBalance,
    claimCheckIn,
    submitWithdrawal,
    transferDiamonds,
    applyReferralCode,
    addReward,
    spendCoins,
    pushNotification,
    todayKey,
  };

  return <RewardContext.Provider value={value}>{children}</RewardContext.Provider>;
}

export function useRewards() {
  return useContext(RewardContext);
}

export { DAILY_LIMIT };
