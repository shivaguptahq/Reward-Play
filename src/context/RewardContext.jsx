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
import {
  APP_MODES,
  detectEnvironment,
  markTelegramAuthRejected,
} from '../services/environment.js';
import {
  browserApplyReferralCode,
  browserBootstrap,
  browserClaimCheckIn,
  browserGetBalance,
  browserGetTransactions,
  browserRecordGameReward,
  browserSaveSettings,
  browserTransferDiamonds,
} from '../services/browserService.js';
import { getCheckInSummary } from '../constants/checkin.js';
import { audioManager } from '../services/audioManager.js';
import { showRewardedAd as showMonetagRewardedAd } from '../services/monetag.js';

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
  const [appMode, setAppMode] = useState(() => detectEnvironment().mode);
  const [state, setState] = useState(() => defaultState());
  const [user, setUser] = useState(null);
  const [authStatus, setAuthStatus] = useState('loading'); // 'loading' | 'authenticated' | 'browser_demo' | 'unauthenticated' | 'expired' | 'error'
  const [authError, setAuthError] = useState('');

  const isBrowserDemo = appMode === APP_MODES.BROWSER;

  const isClaimingCheckInRef = useRef(false);
  const isSubmittingWithdrawRef = useRef(false);
  const isTransferringRef = useRef(false);
  const isApplyingReferralRef = useRef(false);
  const bootstrapInFlightRef = useRef(false);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.animations =
        state.settings?.animations === false ? 'off' : 'on';
    }
    if (isBrowserDemo) {
      browserSaveSettings(state.settings);
      return;
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(state.settings));
    } catch {
      // Handled synchronously in updateSetting
    }
  }, [isBrowserDemo, state.settings]);

  const updateSetting = useCallback(
    (key, nextValue) => {
      const nextSettings = {
        ...state.settings,
        [key]: Boolean(nextValue),
      };
      if (key === 'sound') {
        audioManager.setPrefs({ effects: Boolean(nextValue), music: Boolean(nextValue) });
      }
      try {
        if (isBrowserDemo) {
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
          browserSaveSettings(nextSettings);
        } else {
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
        }
        setState((prev) => ({
          ...prev,
          settings: nextSettings,
        }));
        return { ok: true, settings: nextSettings };
      } catch {
        return { ok: false, message: 'Unable to save setting. Please try again.' };
      }
    },
    [isBrowserDemo, state.settings]
  );

  const applyBootstrapPayload = useCallback((payload, demoMode = false) => {
    if (!payload || !payload.ok || !payload.user) return;
    setUser(payload.user);
    setAuthStatus(demoMode ? 'browser_demo' : 'authenticated');
    setAuthError('');
    setState((prev) => ({
      ...prev,
      balance: Number(payload.user.balance || 0),
      coins: Number(payload.user.coins || 0),
      dailyEarned:
        payload.dailyEarned !== undefined ? Number(payload.dailyEarned || 0) : prev.dailyEarned,
      dailyDate: payload.dailyDate || prev.dailyDate,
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
      games: payload.games || prev.games,
      settings: payload.settings || prev.settings,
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
    const envInfo = detectEnvironment();
    setAppMode(envInfo.mode);

    if (envInfo.mode === APP_MODES.BROWSER) {
      markTelegramAuthRejected(false);
      const demoPayload = browserBootstrap();
      applyBootstrapPayload(demoPayload, true);
      return demoPayload;
    }

    initTelegramWebApp();
    const initData = getTelegramInitData();

    if (!initData) {
      markTelegramAuthRejected(true);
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
      markTelegramAuthRejected(false);
      applyBootstrapPayload(payload, false);
      return payload;
    } catch (err) {
      markTelegramAuthRejected(true);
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
    if (isBrowserDemo) {
      const res = browserGetTransactions();
      if (res && Array.isArray(res.transactions)) {
        setState((s) => ({ ...s, transactions: res.transactions }));
      }
      return;
    }
    if (authStatus !== 'authenticated') return;
    try {
      const res = await apiGetTransactions(page, limit);
      if (res && Array.isArray(res.transactions)) {
        setState((s) => ({ ...s, transactions: res.transactions }));
      }
    } catch {
      // Preserve existing state on transient read failure
    }
  }, [authStatus, isBrowserDemo]);

  const refreshBalance = useCallback(async () => {
    if (isBrowserDemo) {
      const res = browserGetBalance();
      setState((s) => ({
        ...s,
        balance: Number(res.balance ?? 0),
        coins: Number(res.coins ?? s.coins),
        dailyEarned: Number(res.dailyEarned ?? s.dailyEarned),
        dailyDate: res.dailyDate || s.dailyDate,
      }));
      setUser((u) =>
        u
          ? {
              ...u,
              balance: Number(res.balance ?? 0),
              balanceUnits: res.balanceUnits,
              coins: Number(res.coins ?? u.coins),
              adsWatched: Number(res.adsWatched ?? u.adsWatched),
            }
          : u
      );
      return;
    }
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
  }, [authStatus, isBrowserDemo]);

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
      if (isBrowserDemo) {
        const balRes = browserGetBalance();
        const txRes = browserGetTransactions();
        setState((s) => ({
          ...s,
          dailyEarned: Number(balRes.dailyEarned ?? s.dailyEarned),
          dailyDate: balRes.dailyDate || s.dailyDate,
          ...(refreshHistory ? { transactions: txRes.transactions } : {}),
        }));
        setUser((u) =>
          u ? { ...u, adsWatched: Number(balRes.adsWatched ?? u.adsWatched) } : u
        );
        return Promise.resolve();
      }
      if (refreshHistory) {
        return refreshTransactions();
      }
      return Promise.resolve();
    },
    [isBrowserDemo, refreshTransactions]
  );

  const claimCheckIn = useCallback(async () => {
    if (isClaimingCheckInRef.current) return { success: false, reason: 'busy' };

    const checkInSummary = getCheckInSummary(state.checkIn);
    if (checkInSummary.alreadyClaimedToday) {
      return {
        success: false,
        reason: 'ALREADY_CLAIMED_TODAY',
        message: 'Daily reward already claimed today.',
      };
    }
    if (checkInSummary.allClaimed) {
      return {
        success: false,
        reason: 'ALL_DAYS_CLAIMED',
        message: 'All 7 daily check-in rewards already claimed.',
      };
    }
    if (!isBrowserDemo && authStatus !== 'authenticated') {
      return {
        success: false,
        reason: 'unauthenticated',
        message: 'Open inside Telegram to claim daily rewards.',
      };
    }

    isClaimingCheckInRef.current = true;
    try {
      // Gate Daily Check-in claim behind Monetag Rewarded Interstitial completion
      await showMonetagRewardedAd();

      if (isBrowserDemo) {
        const res = browserClaimCheckIn();
        if (!res.ok) {
          return { success: false, reason: res.error || 'claim_failed', message: res.message };
        }
        await syncServerBalance(res.balance, {
          balanceUnits: res.balanceUnits,
          checkInState: res.checkIn,
          refreshHistory: true,
        });
        return { success: true, day: res.claimedDay, reward: res.reward };
      }

      const res = await apiCheckInClaim(localTodayKey());
      syncServerBalance(res.balance, {
        checkInState: res.checkIn,
        refreshHistory: true,
      });
      return { success: true, day: res.claimedDay, reward: res.reward };
    } catch (err) {
      return {
        success: false,
        reason: err?.code || 'claim_failed',
        message: err?.message || 'Ad could not be completed. Please try again.',
      };
    } finally {
      isClaimingCheckInRef.current = false;
    }
  }, [authStatus, isBrowserDemo, state.checkIn, syncServerBalance]);

  const submitWithdrawal = useCallback(
    async ({ method, destination = '', bankDetails = null, diamonds, idempotencyKey = '' }) => {
      if (isBrowserDemo) {
        return {
          success: false,
          reason: 'browser_demo_blocked',
          message: 'Withdrawals are available only in Telegram Mode.',
        };
      }
      if (isSubmittingWithdrawRef.current) return { success: false, reason: 'busy' };
      if (authStatus !== 'authenticated') {
        return { success: false, reason: 'unauthenticated' };
      }

      isSubmittingWithdrawRef.current = true;
      try {
        const res = await apiWithdrawalCreate({
          method,
          destination,
          bankDetails,
          diamonds,
          idempotencyKey:
            idempotencyKey || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        });

        await syncServerBalance(res.balance, {
          balanceUnits: res.balanceUnits,
          refreshHistory: true,
        });
        setState((s) => ({
          ...s,
          withdrawals: [res.record, ...(Array.isArray(s.withdrawals) ? s.withdrawals : [])].slice(
            0,
            100
          ),
        }));
        return { success: true, record: res.record };
      } catch (err) {
        if (err?.code === 'INSUFFICIENT_BALANCE') {
          return {
            success: false,
            reason: 'insufficient',
            message: 'Not enough diamonds',
          };
        }
        return { success: false, reason: err?.code || 'withdraw_failed', message: err?.message };
      } finally {
        isSubmittingWithdrawRef.current = false;
      }
    },
    [authStatus, isBrowserDemo, syncServerBalance]
  );

  const transferDiamonds = useCallback(
    async ({ recipientUniqueId, amount, idempotencyKey }) => {
      if (isTransferringRef.current) return { success: false, reason: 'busy' };

      if (isBrowserDemo) {
        isTransferringRef.current = true;
        try {
          const res = browserTransferDiamonds({
            recipientUniqueId,
            amount,
            idempotencyKey,
          });
          if (!res.ok) {
            return {
              success: false,
              reason: res.error || 'transfer_failed',
              message: res.message,
            };
          }
          await syncServerBalance(res.balance, {
            balanceUnits: res.balanceUnits,
            refreshHistory: true,
          });
          return { success: true, transfer: res };
        } finally {
          isTransferringRef.current = false;
        }
      }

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
    [authStatus, isBrowserDemo, syncServerBalance]
  );

  const applyReferralCode = useCallback(
    async (referralCode) => {
      if (isApplyingReferralRef.current) return { success: false, reason: 'busy' };

      if (isBrowserDemo) {
        isApplyingReferralRef.current = true;
        try {
          const res = browserApplyReferralCode(referralCode);
          if (!res.ok) {
            return {
              success: false,
              reason: res.error || 'referral_apply_failed',
              message: res.message,
            };
          }
          setUser((u) => (u ? { ...u, hasReferrer: true } : u));
          return { success: true, referral: res };
        } finally {
          isApplyingReferralRef.current = false;
        }
      }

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
    [authStatus, isBrowserDemo, refreshBalance, refreshTransactions]
  );

  // Telegram Mode NEVER mutates balances client-side; Browser Mode credits isolated LocalStorage demo wallet
  const addReward = useCallback(
    (amount, source = 'game', desc = 'Game Reward') => {
      if (!isBrowserDemo) {
        return { success: false, reason: 'server_required' };
      }
      const res = browserRecordGameReward(amount, source, desc);
      if (res && res.success) {
        syncServerBalance(res.balance, {
          balanceUnits: res.balanceUnits,
          refreshHistory: true,
        });
      }
      return res;
    },
    [isBrowserDemo, syncServerBalance]
  );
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

  const markNotificationRead = useCallback((id) => {
    setState((s) => ({
      ...s,
      notifications: (s.notifications || []).map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((s) => ({
      ...s,
      notifications: (s.notifications || []).map((n) => (n.read ? n : { ...n, read: true })),
    }));
  }, []);

  const value = {
    appMode,
    isBrowserDemo,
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
    markNotificationRead,
    markAllNotificationsRead,
    updateSetting,
    todayKey,
  };

  return <RewardContext.Provider value={value}>{children}</RewardContext.Provider>;
}

export function useRewards() {
  return useContext(RewardContext);
}

export { DAILY_LIMIT };
