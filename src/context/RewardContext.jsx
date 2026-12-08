import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { MIN_WITHDRAW, MAX_WITHDRAW } from '../constants/withdraw.js';

const DAILY_LIMIT = 100;
const STORAGE_KEY = 'rp_state_v1';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed;
  } catch { return null; }
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function localTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeCheckIn(rawCheckIn) {
  if (!rawCheckIn || typeof rawCheckIn !== 'object' || Array.isArray(rawCheckIn)) {
    return { lastDate: null, streak: 0, claimedDays: [] };
  }
  const claimedDays = Array.isArray(rawCheckIn.claimedDays)
    ? Array.from(
        new Set(rawCheckIn.claimedDays.filter(d => Number.isInteger(d) && d >= 1 && d <= 7))
      ).sort((a, b) => a - b)
    : [];
  const lastDate = typeof rawCheckIn.lastDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawCheckIn.lastDate)
    ? rawCheckIn.lastDate
    : null;
  const streak = Number.isInteger(rawCheckIn.streak) && rawCheckIn.streak >= 0
    ? rawCheckIn.streak
    : claimedDays.length;
  return { lastDate, streak, claimedDays };
}

function normalizeState(loaded, base) {
  if (!loaded) return base;
  const hasValidCreatedAt =
    typeof loaded.accountCreatedAt === 'string' && !Number.isNaN(Date.parse(loaded.accountCreatedAt));
  return {
    ...base,
    ...loaded,
    accountCreatedAt: hasValidCreatedAt ? loaded.accountCreatedAt : base.accountCreatedAt,
    checkIn: normalizeCheckIn(loaded.checkIn),
    withdrawals: Array.isArray(loaded.withdrawals) ? loaded.withdrawals : [],
  };
}

const defaultState = () => ({
  balance: 0,
  dailyEarned: 0,
  dailyDate: todayKey(),
  accountCreatedAt: new Date().toISOString(),
  transactions: [],
  withdrawals: [],
  settings: { sound: true, animations: true, notifications: true, theme: 'light' },
  purchased: [],
  mining: { active: false, startedAt: null, level: 1, claimed: false },
  checkIn: { lastDate: null, streak: 0, claimedDays: [] },
  tasks: {},
  games: { rps: { played: 0, wins: 0 }, snake: { highScore: 0 }, action: { highScore: 0 } },
  notifications: [],
  xp: 0,
  level: 1,
});

const RewardContext = createContext(null);

export function RewardProvider({ children }) {
  const [state, setState] = useState(() => {
    const loaded = loadState();
    const base = defaultState();
    return normalizeState(loaded, base);
  });
  const isClaimingCheckInRef = useRef(false);
  const isSubmittingWithdrawRef = useRef(false);
  const isExecutingSpinRef = useRef(false);

  // daily reset
  useEffect(() => {
    const tk = todayKey();
    if (state.dailyDate !== tk) {
      setState(s => ({ ...s, dailyEarned: 0, dailyDate: tk }));
    }
  }, [state.dailyDate]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }, [state]);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STORAGE_KEY) return;
      const loaded = loadState();
      if (loaded) {
        setState(prev => normalizeState(loaded, { ...defaultState(), accountCreatedAt: prev.accountCreatedAt }));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const remainingDaily = useCallback(() => {
    const tk = todayKey();
    const earned = state.dailyDate === tk ? state.dailyEarned : 0;
    return Math.max(0, DAILY_LIMIT - earned);
  }, [state.dailyDate, state.dailyEarned]);

  const addReward = useCallback((amount, source, desc, sessionKey = null) => {
    if (amount <= 0) return { success: false, credited: 0, reason: 'invalid' };
    const bypassLimit =
      source === 'checkin' ||
      source === 'spin' ||
      source === 'snake' ||
      source === 'task' ||
      source === 'ad';
    const tk = todayKey();
    const earned = state.dailyDate === tk ? state.dailyEarned : 0;
    const remaining = Math.max(0, Math.round((DAILY_LIMIT - earned) * 1_000_000) / 1_000_000);
    if (!bypassLimit && remaining <= 0) return { success: false, credited: 0, reason: 'limit' };
    const credited = bypassLimit ? amount : Math.min(amount, remaining);
    setState(s => {
      const nowIso = new Date().toISOString();
      let nextTransactions;
      if (sessionKey) {
        const existingIdx = s.transactions.findIndex(
          (t) => t && t.type === 'earn' && t.sessionKey === sessionKey
        );
        if (existingIdx !== -1) {
          const existing = s.transactions[existingIdx];
          const nextAmount = Math.round((existing.amount + credited) * 1_000_000) / 1_000_000;
          const cleanLabel = Number(nextAmount.toFixed(6));
          const updatedRow = {
            ...existing,
            amount: nextAmount,
            desc: `Snake (${cleanLabel} ${cleanLabel === 1 ? 'diamond' : 'diamonds'})`,
            date: nowIso,
          };
          nextTransactions = [
            updatedRow,
            ...s.transactions.slice(0, existingIdx),
            ...s.transactions.slice(existingIdx + 1),
          ].slice(0, 100);
        } else {
          const cleanInit = Number((Math.round(credited * 1_000_000) / 1_000_000).toFixed(6));
          nextTransactions = [
            {
              id: Date.now(),
              sessionKey,
              type: 'earn',
              amount: cleanInit,
              source,
              desc: `Snake (${cleanInit} ${cleanInit === 1 ? 'diamond' : 'diamonds'})`,
              date: nowIso,
            },
            ...s.transactions,
          ].slice(0, 100);
        }
      } else {
        nextTransactions = [
          { id: Date.now(), type: 'earn', amount: credited, source, desc, date: nowIso },
          ...s.transactions,
        ].slice(0, 100);
      }

      const nextBalance = Math.round((s.balance + credited) * 1_000_000) / 1_000_000;
      const prevDaily = s.dailyDate === tk ? s.dailyEarned : 0;
      const nextDaily = Math.round((prevDaily + (bypassLimit ? 0 : credited)) * 1_000_000) / 1_000_000;

      return {
        ...s,
        balance: nextBalance,
        dailyEarned: nextDaily,
        dailyDate: tk,
        transactions: nextTransactions,
      };
    });
    return { success: true, credited, reason: 'ok' };
  }, [state.dailyDate, state.dailyEarned]);

  const claimCheckIn = useCallback((day, amount) => {
    if (isClaimingCheckInRef.current) return { success: false, reason: 'busy' };
    if (!Number.isInteger(day) || day < 1 || day > 7 || !Number.isFinite(amount) || amount <= 0) {
      return { success: false, reason: 'invalid' };
    }
    isClaimingCheckInRef.current = true;

    try {
      let latestState = state;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return { success: false, reason: 'corrupted' };
          }
          latestState = normalizeState(parsed, { ...defaultState(), accountCreatedAt: state.accountCreatedAt });
        }
      } catch {
        return { success: false, reason: 'corrupted' };
      }

      const today = localTodayKey();
      const currentCheckIn = normalizeCheckIn(latestState.checkIn);

      let nextUnclaimedDay = null;
      for (let d = 1; d <= 7; d++) {
        if (!currentCheckIn.claimedDays.includes(d)) {
          nextUnclaimedDay = d;
          break;
        }
      }

      if (
        currentCheckIn.lastDate === today ||
        currentCheckIn.claimedDays.includes(day) ||
        nextUnclaimedDay !== day
      ) {
        setState(latestState);
        return { success: false, reason: 'already_claimed' };
      }

      const updatedCheckIn = {
        lastDate: today,
        streak: currentCheckIn.streak + 1,
        claimedDays: [...currentCheckIn.claimedDays, day].sort((a, b) => a - b),
      };

      const persistedState = {
        ...latestState,
        checkIn: updatedCheckIn,
      };

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));
      } catch {
        // Continue state update even if storage write fails
      }

      setState(s => ({ ...s, checkIn: updatedCheckIn }));
      const res = addReward(amount, 'checkin', `Daily check-in Day ${day}`);
      return res;
    } finally {
      isClaimingCheckInRef.current = false;
    }
  }, [state, addReward]);

  const spendCoins = useCallback((amount, desc) => {
    if (amount > state.balance) return { success: false, reason: 'insufficient' };
    setState(s => ({
      ...s,
      balance: s.balance - amount,
      transactions: [{ id: Date.now(), type: 'spend', amount, source: 'shop', desc, date: new Date().toISOString() }, ...s.transactions].slice(0, 100),
    }));
    return { success: true };
  }, [state.balance]);

  const submitWithdrawal = useCallback(({ method, destination = '', diamonds, rupees }) => {
    if (isSubmittingWithdrawRef.current) return { success: false, reason: 'busy' };
    if (
      !['upi', 'paypal', 'playstore'].includes(method) ||
      !Number.isInteger(diamonds) ||
      diamonds < MIN_WITHDRAW ||
      diamonds > MAX_WITHDRAW
    ) {
      return { success: false, reason: 'invalid' };
    }

    isSubmittingWithdrawRef.current = true;
    try {
      let latestState = state;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return { success: false, reason: 'corrupted' };
          }
          latestState = normalizeState(parsed, { ...defaultState(), accountCreatedAt: state.accountCreatedAt });
        }
      } catch {
        return { success: false, reason: 'corrupted' };
      }

      const currentBalance = Number.isFinite(latestState.balance) ? latestState.balance : 0;
      if (diamonds > currentBalance) {
        setState(latestState);
        return { success: false, reason: 'insufficient' };
      }

      const now = new Date().toISOString();
      const methodLabel =
        method === 'upi' ? 'UPI' : method === 'paypal' ? 'PayPal' : 'Play Store';
      const record = {
        id: `wd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        method,
        destination: method === 'playstore' ? '' : String(destination).trim(),
        diamonds,
        rupees,
        status: 'pending',
        createdAt: now,
      };

      const persistedState = {
        ...latestState,
        balance: currentBalance - diamonds,
        withdrawals: [record, ...(Array.isArray(latestState.withdrawals) ? latestState.withdrawals : [])].slice(0, 100),
        transactions: [
          {
            id: Date.now(),
            type: 'spend',
            amount: diamonds,
            source: 'withdraw',
            desc: `${methodLabel} Withdrawal (Pending)`,
            date: now,
          },
          ...(Array.isArray(latestState.transactions) ? latestState.transactions : []),
        ].slice(0, 100),
      };

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));
      } catch {
        // Continue state update if storage write fails
      }

      setState(persistedState);
      return { success: true, record };
    } finally {
      isSubmittingWithdrawRef.current = false;
    }
  }, [state]);

  const executeSpinReward = useCallback(({ isPaid, cost = 0, prize }) => {
    if (isExecutingSpinRef.current) return { success: false, reason: 'busy' };
    if (!Number.isFinite(prize) || prize <= 0) return { success: false, reason: 'invalid' };
    if (isPaid && (!Number.isFinite(cost) || cost <= 0)) return { success: false, reason: 'invalid' };

    isExecutingSpinRef.current = true;
    try {
      let latestState = state;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return { success: false, reason: 'corrupted' };
          }
          latestState = normalizeState(parsed, { ...defaultState(), accountCreatedAt: state.accountCreatedAt });
        }
      } catch {
        return { success: false, reason: 'corrupted' };
      }

      const currentBalance = Number.isFinite(latestState.balance) ? latestState.balance : 0;
      if (isPaid && currentBalance < cost) {
        setState(latestState);
        return { success: false, reason: 'insufficient' };
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const newTx = [
        {
          id: nowMs + 1,
          type: 'earn',
          amount: prize,
          source: 'spin',
          desc: 'Spin the Wheel',
          date: nowIso,
        },
      ];
      if (isPaid) {
        newTx.push({
          id: nowMs,
          type: 'spend',
          amount: cost,
          source: 'spin',
          desc: 'Spin the Wheel (Paid Spin)',
          date: nowIso,
        });
      }

      const persistedState = {
        ...latestState,
        balance: currentBalance - (isPaid ? cost : 0) + prize,
        transactions: [...newTx, ...(Array.isArray(latestState.transactions) ? latestState.transactions : [])].slice(0, 100),
      };

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));
      } catch {
        // Continue state update if storage write fails
      }

      setState(persistedState);
      return { success: true, prize, balance: persistedState.balance };
    } finally {
      isExecutingSpinRef.current = false;
    }
  }, [state]);

  const addXp = useCallback((amount) => {
    setState(s => {
      let xp = s.xp + amount;
      let level = s.level;
      while (xp >= level * 100) { xp -= level * 100; level += 1; }
      return { ...s, xp, level };
    });
  }, []);

  const pushNotification = useCallback((title, body) => {
    setState(s => ({
      ...s,
      notifications: [{ id: Date.now(), title, body, read: false, date: new Date().toISOString() }, ...s.notifications].slice(0, 50),
    }));
  }, []);

  const value = {
    state, setState, DAILY_LIMIT,
    balance: state.balance,
    dailyEarned: state.dailyDate === todayKey() ? state.dailyEarned : 0,
    remainingDaily: remainingDaily(),
    addReward, claimCheckIn, spendCoins, submitWithdrawal, executeSpinReward, addXp, pushNotification,
    todayKey,
  };
  return <RewardContext.Provider value={value}>{children}</RewardContext.Provider>;
}

export function useRewards() { return useContext(RewardContext); }
export { DAILY_LIMIT };
