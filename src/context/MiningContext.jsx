import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useRewards } from './RewardContext.jsx';

export const MINING_STORAGE_KEY = 'rp_mining';
export const MINING_RATE = 0.5; // diamonds per 4 hours (base rate at level 1)
export const FOUR_HOURS = 4 * 60 * 60 * 1000;
export const UPGRADE_COST = 50;
export const MAX_MINING_LEVEL = 2;

const MiningContext = createContext(null);

function generateSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mine_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getLevelMultiplier(level) {
  // Existing formula from Home.jsx: level 1 => 0.5/4h (1x), level >= 2 => 1.0/4h (2x)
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

function getEffectiveEndTime(session) {
  const duration =
    Number.isFinite(session.duration) && session.duration > 0 ? session.duration : FOUR_HOURS;
  const computedEnd = session.startTime + duration;
  if (Number.isFinite(session.endTime) && session.endTime > session.startTime) {
    return Math.min(computedEnd, session.endTime);
  }
  return computedEnd;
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
  const effectiveEnd = getEffectiveEndTime(session);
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

function parseStoredSession(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const miningLevel =
    Number.isInteger(parsed.miningLevel) && parsed.miningLevel >= 1
      ? parsed.miningLevel
      : Number.isInteger(parsed.level) && parsed.level >= 1
      ? parsed.level
      : 1;
  const lastClaimTimestamp =
    Number.isFinite(parsed.lastClaimTimestamp) && parsed.lastClaimTimestamp > 0
      ? parsed.lastClaimTimestamp
      : null;

  // Support legacy shape { startedAt, active, level } if present
  const startTime =
    Number.isFinite(parsed.startTime) && parsed.startTime > 0
      ? parsed.startTime
      : Number.isFinite(parsed.startedAt) && parsed.startedAt > 0
      ? parsed.startedAt
      : null;

  const validStatuses = new Set(['idle', 'mining', 'completed', 'claimed']);
  let status = validStatuses.has(parsed.status)
    ? parsed.status
    : parsed.active === true && startTime
    ? 'mining'
    : 'idle';

  const claimed = Boolean(parsed.claimed) || status === 'claimed';
  if (claimed) {
    return createDefaultSessionWithClaimed(miningLevel, lastClaimTimestamp, parsed.sessionId);
  }

  if (status === 'idle' || !startTime) {
    return createDefaultSession(miningLevel, lastClaimTimestamp);
  }

  const duration =
    Number.isFinite(parsed.duration) && parsed.duration > 0 ? parsed.duration : FOUR_HOURS;
  const endTime =
    Number.isFinite(parsed.endTime) && parsed.endTime > startTime
      ? parsed.endTime
      : startTime + duration;
  const miningRate =
    Number.isFinite(parsed.miningRate) && parsed.miningRate > 0
      ? parsed.miningRate
      : MINING_RATE;
  const sessionId =
    typeof parsed.sessionId === 'string' && parsed.sessionId.length > 0
      ? parsed.sessionId
      : generateSessionId();

  return {
    sessionId,
    startTime,
    endTime,
    duration,
    miningRate,
    miningLevel,
    status,
    pendingReward:
      Number.isFinite(parsed.pendingReward) && parsed.pendingReward >= 0
        ? parsed.pendingReward
        : 0,
    claimed: false,
    lastClaimTimestamp,
  };
}

function createDefaultSessionWithClaimed(miningLevel, lastClaimTimestamp, sessionId = null) {
  return {
    sessionId,
    startTime: null,
    endTime: null,
    duration: FOUR_HOURS,
    miningRate: MINING_RATE,
    miningLevel,
    status: 'claimed',
    pendingReward: 0,
    claimed: true,
    lastClaimTimestamp,
  };
}

function toPersistedRecord(snapshot) {
  return {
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
  };
}

function readStoredSession() {
  try {
    const raw = localStorage.getItem(MINING_STORAGE_KEY);
    return parseStoredSession(raw);
  } catch {
    return null;
  }
}

function writeStoredSession(snapshot) {
  try {
    localStorage.setItem(MINING_STORAGE_KEY, JSON.stringify(toPersistedRecord(snapshot)));
  } catch {
    // Ignore storage quota or private-mode write failures without crashing
  }
}

export function MiningProvider({ children }) {
  const { balance, addReward, spendCoins, remainingDaily } = useRewards();
  const [snapshot, setSnapshot] = useState(() => {
    const stored = readStoredSession();
    const initial = stored || createDefaultSession(1, null);
    return computeSessionSnapshot(initial, Date.now());
  });

  const intervalRef = useRef(null);
  const claimingRef = useRef(false);

  const syncFromTimestamps = useCallback(() => {
    setSnapshot(prev => {
      const next = computeSessionSnapshot(prev, Date.now());
      if (prev.status === 'mining' && next.status === 'completed') {
        writeStoredSession(next);
      }
      return next;
    });
  }, []);

  // Single UI tick mechanism in the entire app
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

  // Persist completed status when restored as completed on initial load
  useEffect(() => {
    if (snapshot.status === 'completed' && !snapshot.claimed) {
      writeStoredSession(snapshot);
    }
  }, [snapshot]);

  // Recompute immediately on tab visibility, window focus, pageshow, and cross-tab storage changes
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncFromTimestamps();
      }
    };
    const handleFocus = () => syncFromTimestamps();
    const handlePageShow = () => syncFromTimestamps();
    const handleStorage = (event) => {
      if (event.key !== MINING_STORAGE_KEY) return;
      const parsed = parseStoredSession(event.newValue);
      const nextBase = parsed || createDefaultSession(1, null);
      const nextSnapshot = computeSessionSnapshot(nextBase, Date.now());
      setSnapshot(nextSnapshot);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('storage', handleStorage);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('storage', handleStorage);
    };
  }, [syncFromTimestamps]);

  const startMining = useCallback(() => {
    const now = Date.now();
    // Check latest persisted state first to avoid duplicate sessions across tabs or rapid clicks
    const stored = readStoredSession();
    if (stored) {
      const current = computeSessionSnapshot(stored, now);
      if (current.status === 'mining' || (current.status === 'completed' && !current.claimed)) {
        setSnapshot(current);
        return false;
      }
    }

    if (snapshot.status === 'mining' || (snapshot.status === 'completed' && !snapshot.claimed)) {
      return false;
    }

    const level = stored?.miningLevel ?? snapshot.miningLevel ?? 1;
    const lastClaim = stored?.lastClaimTimestamp ?? snapshot.lastClaimTimestamp ?? null;
    const newSession = {
      sessionId: generateSessionId(),
      startTime: now,
      endTime: now + FOUR_HOURS,
      duration: FOUR_HOURS,
      miningRate: MINING_RATE,
      miningLevel: level,
      status: 'mining',
      pendingReward: 0,
      claimed: false,
      lastClaimTimestamp: lastClaim,
    };
    const next = computeSessionSnapshot(newSession, now);
    writeStoredSession(next);
    setSnapshot(next);
    return true;
  }, [snapshot.status, snapshot.claimed, snapshot.miningLevel, snapshot.lastClaimTimestamp]);

  const claimReward = useCallback(() => {
    if (claimingRef.current) return { success: false, reason: 'busy' };
    claimingRef.current = true;

    try {
      const now = Date.now();
      const stored = readStoredSession();
      const source = stored || snapshot;
      const current = computeSessionSnapshot(source, now);

      if (current.claimed || current.status !== 'completed') {
        setSnapshot(current);
        return { success: false, reason: 'not_claimable' };
      }

      const amt = Math.floor(current.pendingReward * 1000000) / 1000000;
      if (amt <= 0) {
        return { success: false, reason: 'zero' };
      }

      if (remainingDaily <= 0) {
        return { success: false, reason: 'limit' };
      }

      // Mark claimed and persist synchronously BEFORE crediting wallet to guarantee idempotency
      const claimedSession = createDefaultSessionWithClaimed(
        current.miningLevel,
        now,
        current.sessionId
      );
      const next = computeSessionSnapshot(claimedSession, now);
      writeStoredSession(next);

      const res = addReward(amt, 'mining', 'Diamond mining reward');
      if (!res.success) {
        // Roll back only if wallet credit was rejected (e.g. daily limit)
        writeStoredSession(current);
        setSnapshot(current);
        return res;
      }

      setSnapshot(next);
      return res;
    } finally {
      claimingRef.current = false;
    }
  }, [snapshot, addReward, remainingDaily]);

  const upgradeMining = useCallback(() => {
    const level = snapshot.miningLevel || 1;
    if (level >= MAX_MINING_LEVEL) return { success: false, reason: 'max_level' };
    const nextCost = UPGRADE_COST;
    if (balance < nextCost) return { success: false, reason: 'insufficient' };

    const res = spendCoins(nextCost, 'Mining upgrade');
    if (!res.success) return res;

    setSnapshot(prev => {
      const updated = { ...prev, miningLevel: (prev.miningLevel || 1) + 1 };
      const recomputed = computeSessionSnapshot(updated, Date.now());
      writeStoredSession(recomputed);
      return recomputed;
    });
    return { success: true };
  }, [snapshot.miningLevel, balance, spendCoins]);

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
    startMining,
    claimReward,
    upgradeMining,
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
