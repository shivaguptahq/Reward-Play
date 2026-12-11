import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useRewards } from './RewardContext.jsx';
import {
  apiMiningClaim,
  apiMiningStart,
  apiMiningStatus,
  apiMiningUpgrade,
} from '../services/api.js';
import {
  browserClaimMining,
  browserGetMiningStatus,
  browserStartMining,
  browserUpgradeMining,
} from '../services/browserService.js';

export const MINING_STORAGE_KEY = 'rp_mining';
export const MINING_RATE = 0.5; // diamonds per 4 hours (base rate at level 1)
export const FOUR_HOURS = 4 * 60 * 60 * 1000;
export const UPGRADE_COST = 50;
export const MAX_MINING_LEVEL = 2;

const MiningContext = createContext(null);

export function getLevelMultiplier(level) {
  return level === 1 ? 1 : 2;
}

export function getEffectiveRatePer4Hours(miningRate, miningLevel) {
  return miningRate * getLevelMultiplier(miningLevel);
}

function createDefaultSession(miningLevel = 1, lastClaimTimestamp = null) {
  return {
    sessionId: null,
    startTime: null,
    endTime: null,
    duration: FOUR_HOURS,
    miningRate: MINING_RATE,
    miningLevel,
    status: 'idle',
    pendingReward: 0,
    claimed: false,
    lastClaimTimestamp,
  };
}

function computeSessionSnapshot(session, now = Date.now()) {
  const level =
    Number.isInteger(session.miningLevel) && session.miningLevel >= 1 ? session.miningLevel : 1;
  const rate =
    Number.isFinite(session.miningRate) && session.miningRate > 0
      ? session.miningRate
      : MINING_RATE;

  if (session.status === 'idle' || session.status === 'claimed' || session.claimed) {
    return {
      ...session,
      miningLevel: level,
      miningRate: rate,
      status: session.claimed ? 'claimed' : 'idle',
      pendingReward: 0,
      elapsed: 0,
      progress: 0,
    };
  }

  if (!Number.isFinite(session.startTime) || session.startTime <= 0) {
    return {
      ...createDefaultSession(level, session.lastClaimTimestamp ?? null),
      elapsed: 0,
      progress: 0,
    };
  }

  const duration =
    Number.isFinite(session.duration) && session.duration > 0 ? session.duration : FOUR_HOURS;
  const effectiveEnd =
    Number.isFinite(session.endTime) && session.endTime > session.startTime
      ? session.endTime
      : session.startTime + duration;
  const rawElapsed = Math.max(0, now - session.startTime);
  const elapsed = Math.min(rawElapsed, duration);
  const progress = Math.min(1, Math.max(0, elapsed / duration));
  const elapsedSeconds = elapsed / 1000;
  const perSecondRate = getEffectiveRatePer4Hours(rate, level) / (duration / 1000);
  const reward = elapsedSeconds * perSecondRate;
  const completed = now >= effectiveEnd;

  return {
    ...session,
    endTime: effectiveEnd,
    duration,
    miningLevel: level,
    miningRate: rate,
    status: completed ? 'completed' : 'mining',
    pendingReward: reward,
    claimed: false,
    elapsed,
    progress,
  };
}

export function MiningProvider({ children }) {
  const { authStatus, isBrowserDemo, syncServerBalance } = useRewards();
  const [snapshot, setSnapshot] = useState(() =>
    computeSessionSnapshot(createDefaultSession(1, null), Date.now())
  );
  const [miningBusy, setMiningBusy] = useState(false);

  const intervalRef = useRef(null);
  const claimingRef = useRef(false);
  const startingRef = useRef(false);

  const syncFromTimestamps = useCallback(() => {
    setSnapshot((prev) => computeSessionSnapshot(prev, Date.now()));
  }, []);

  const refreshMiningStatus = useCallback(async () => {
    if (isBrowserDemo) {
      const res = browserGetMiningStatus(Date.now());
      if (res && res.ok && res.mining) {
        setSnapshot(computeSessionSnapshot(res.mining, Date.now()));
      }
      return;
    }
    if (authStatus !== 'authenticated') return;
    try {
      const res = await apiMiningStatus();
      if (res && res.ok && res.mining) {
        setSnapshot(computeSessionSnapshot(res.mining, Date.now()));
      }
    } catch {
      // Preserve current snapshot on transient error
    }
  }, [authStatus, isBrowserDemo]);

  useEffect(() => {
    if (!isBrowserDemo && authStatus !== 'authenticated') return undefined;
    queueMicrotask(() => {
      refreshMiningStatus();
    });
    return undefined;
  }, [authStatus, isBrowserDemo, refreshMiningStatus]);

  // Single 1-second UI tick only while active mining is in progress
  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (snapshot.status === 'mining') {
      intervalRef.current = setInterval(syncFromTimestamps, 1000);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [snapshot.status, syncFromTimestamps]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncFromTimestamps();
      }
    };
    const handleFocus = () => syncFromTimestamps();
    const handlePageShow = () => syncFromTimestamps();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [syncFromTimestamps]);

  const startMining = useCallback(async () => {
    if ((!isBrowserDemo && authStatus !== 'authenticated') || startingRef.current) return false;
    if (snapshot.status === 'mining' || (snapshot.status === 'completed' && !snapshot.claimed)) {
      return false;
    }

    startingRef.current = true;
    setMiningBusy(true);
    try {
      const res = isBrowserDemo ? browserStartMining(Date.now()) : await apiMiningStart();
      if (res && res.ok && res.mining) {
        setSnapshot(computeSessionSnapshot(res.mining, Date.now()));
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      startingRef.current = false;
      setMiningBusy(false);
    }
  }, [authStatus, isBrowserDemo, snapshot.status, snapshot.claimed]);

  const claimReward = useCallback(async () => {
    if (!isBrowserDemo && authStatus !== 'authenticated') {
      return { success: false, reason: 'unauthenticated' };
    }
    if (claimingRef.current) return { success: false, reason: 'busy' };
    claimingRef.current = true;
    setMiningBusy(true);

    try {
      if (isBrowserDemo) {
        const res = browserClaimMining(Date.now());
        if (res && res.ok) {
          if (res.mining) {
            setSnapshot(computeSessionSnapshot(res.mining, Date.now()));
          }
          await syncServerBalance(res.balance, {
            balanceUnits: res.balanceUnits,
            refreshHistory: true,
          });
          return { success: true, credited: res.credited };
        }
        await refreshMiningStatus();
        return { success: false, reason: res?.error || 'claim_failed', message: res?.message };
      }

      const res = await apiMiningClaim();
      if (res && res.ok) {
        if (res.mining) {
          setSnapshot(computeSessionSnapshot(res.mining, Date.now()));
        }
        syncServerBalance(res.balance, { refreshHistory: true });
        return { success: true, credited: res.credited };
      }
      return { success: false, reason: 'claim_failed' };
    } catch (err) {
      await refreshMiningStatus();
      return { success: false, reason: err?.code || 'claim_failed', message: err?.message };
    } finally {
      claimingRef.current = false;
      setMiningBusy(false);
    }
  }, [authStatus, isBrowserDemo, refreshMiningStatus, syncServerBalance]);

  const upgradeMining = useCallback(async () => {
    if (!isBrowserDemo && authStatus !== 'authenticated') {
      return { success: false, reason: 'unauthenticated' };
    }
    try {
      if (isBrowserDemo) {
        const res = browserUpgradeMining(Date.now());
        if (res && res.ok) {
          await syncServerBalance(res.balance, {
            balanceUnits: res.balanceUnits,
            refreshHistory: true,
          });
          setSnapshot((prev) =>
            computeSessionSnapshot({ ...prev, miningLevel: res.miningLevel }, Date.now())
          );
          return { success: true };
        }
        return {
          success: false,
          reason:
            res?.error === 'INSUFFICIENT_BALANCE' ? 'insufficient' : res?.error || 'upgrade_failed',
        };
      }

      const res = await apiMiningUpgrade();
      if (res && res.ok) {
        syncServerBalance(res.balance, { refreshHistory: true });
        setSnapshot((prev) =>
          computeSessionSnapshot({ ...prev, miningLevel: res.miningLevel }, Date.now())
        );
        return { success: true };
      }
      return { success: false, reason: 'upgrade_failed' };
    } catch (err) {
      return {
        success: false,
        reason: err?.code === 'INSUFFICIENT_BALANCE' ? 'insufficient' : err?.code || 'upgrade_failed',
      };
    }
  }, [authStatus, isBrowserDemo, syncServerBalance]);

  const effectiveRatePer4h = getEffectiveRatePer4Hours(
    snapshot.miningRate || MINING_RATE,
    snapshot.miningLevel || 1
  );

  const value = {
    sessionId: snapshot.sessionId,
    startTime: snapshot.startTime,
    endTime: snapshot.endTime,
    duration: snapshot.duration,
    miningRate: snapshot.miningRate,
    miningLevel: snapshot.miningLevel,
    status: snapshot.status,
    pendingReward: snapshot.pendingReward,
    claimed: snapshot.claimed,
    lastClaimTimestamp: snapshot.lastClaimTimestamp,
    elapsed: snapshot.elapsed,
    progress: snapshot.progress,
    effectiveRatePer4h,
    nextUpgradeCost: snapshot.miningLevel >= MAX_MINING_LEVEL ? 0 : UPGRADE_COST,
    isMining: snapshot.status === 'mining',
    isCompleted: snapshot.status === 'completed' && !snapshot.claimed,
    miningBusy,
    startMining,
    claimReward,
    upgradeMining,
    refreshMiningStatus,
  };

  return <MiningContext.Provider value={value}>{children}</MiningContext.Provider>;
}

export function useMining() {
  const ctx = useContext(MiningContext);
  if (!ctx) {
    throw new Error('useMining must be used within a MiningProvider');
  }
  return ctx;
}
