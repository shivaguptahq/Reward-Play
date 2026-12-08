import { useCallback, useEffect, useRef, useState } from 'react';
import { useRewards } from '../context/RewardContext.jsx';

export const SPIN_STORAGE_KEY = 'rp_spin';
export const FREE_SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const PAID_SPIN_COST = 25;

// 8 segments arranged so 50 and 100 are not adjacent; weights total exactly 100%
// 5 = 35% (17.5 + 17.5), 10 = 30% (15 + 15), 15 = 20%, 25 = 9%, 50 = 5%, 100 = 1%
export const SPIN_SEGMENTS = [
  { amount: 5, weight: 17.5 },
  { amount: 50, weight: 5 },
  { amount: 10, weight: 15 },
  { amount: 15, weight: 20 },
  { amount: 100, weight: 1 },
  { amount: 10, weight: 15 },
  { amount: 25, weight: 9 },
  { amount: 5, weight: 17.5 },
];

export function pickWeightedSegmentIndex(segments = SPIN_SEGMENTS) {
  const scale = 10;
  const totalScaledWeight = segments.reduce(
    (sum, seg) => sum + Math.round(seg.weight * scale),
    0
  );
  const maxUnbiased = Math.floor(0x100000000 / totalScaledWeight) * totalScaledWeight;
  const buf = new Uint32Array(1);
  let rand;
  do {
    crypto.getRandomValues(buf);
    rand = buf[0];
  } while (rand >= maxUnbiased);

  let roll = rand % totalScaledWeight;
  for (let i = 0; i < segments.length; i++) {
    roll -= Math.round(segments[i].weight * scale);
    if (roll < 0) return i;
  }
  return 0;
}

export function formatSpinCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function readSpinStorage() {
  try {
    const raw = localStorage.getItem(SPIN_STORAGE_KEY);
    if (raw === null) {
      return { ok: true, data: { lastFreeSpinAt: null, totalSpins: 0 } };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, data: { lastFreeSpinAt: null, totalSpins: 0 } };
    }
    const lastFreeSpinAt =
      Number.isFinite(parsed.lastFreeSpinAt) && parsed.lastFreeSpinAt > 0
        ? parsed.lastFreeSpinAt
        : null;
    const totalSpins =
      Number.isInteger(parsed.totalSpins) && parsed.totalSpins >= 0 ? parsed.totalSpins : 0;
    return { ok: true, data: { lastFreeSpinAt, totalSpins } };
  } catch {
    return { ok: false, data: { lastFreeSpinAt: null, totalSpins: 0 } };
  }
}

function writeSpinStorage(data) {
  try {
    localStorage.setItem(SPIN_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage write errors without crashing
  }
}

export function useSpinWheel(open) {
  const { balance, executeSpinReward } = useRewards();
  const [spinData, setSpinData] = useState(() => readSpinStorage().data);
  const [now, setNow] = useState(() => Date.now());
  const [isSpinning, setIsSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [spinResult, setSpinResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeSpinType, setActiveSpinType] = useState(null);

  const isSpinningRef = useRef(false);
  const pendingPrizeRef = useRef(null);
  const rotationRef = useRef(0);

  const syncFromStorage = useCallback(() => {
    setNow(Date.now());
    const stored = readSpinStorage();
    if (stored.ok) {
      setSpinData(stored.data);
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncFromStorage();
    };
    const onFocus = () => syncFromStorage();
    const onStorage = (e) => {
      if (e.key === SPIN_STORAGE_KEY) syncFromStorage();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onStorage);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onStorage);
    };
  }, [open, syncFromStorage]);

  const remainingMs = spinData.lastFreeSpinAt
    ? Math.max(0, spinData.lastFreeSpinAt + FREE_SPIN_COOLDOWN_MS - now)
    : 0;
  const isFreeAvailable = remainingMs <= 0;

  useEffect(() => {
    if (!open || isFreeAvailable) return undefined;
    const id = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [open, isFreeAvailable]);

  const finishSpinAnimation = useCallback(() => {
    if (!isSpinningRef.current) return;
    isSpinningRef.current = false;
    setIsSpinning(false);
    setActiveSpinType(null);
    if (pendingPrizeRef.current !== null) {
      setSpinResult(pendingPrizeRef.current);
      pendingPrizeRef.current = null;
    }
  }, []);

  const triggerSpin = useCallback(() => {
    if (isSpinningRef.current) return;
    setErrorMsg('');

    const stored = readSpinStorage();
    if (!stored.ok) {
      setErrorMsg('Unable to read spin data.');
      return;
    }

    const currentNow = Date.now();
    setNow(currentNow);

    const lastFree = stored.data.lastFreeSpinAt;
    const freeReady = !lastFree || currentNow - lastFree >= FREE_SPIN_COOLDOWN_MS;
    if (!freeReady && balance < PAID_SPIN_COST) {
      setErrorMsg('Not enough diamonds');
      return;
    }

    isSpinningRef.current = true;
    setIsSpinning(true);
    setActiveSpinType(freeReady ? 'free' : 'paid');
    setSpinResult(null);

    const winningIndex = pickWeightedSegmentIndex(SPIN_SEGMENTS);
    const winningPrize = SPIN_SEGMENTS[winningIndex].amount;

    const updatedSpinData = {
      lastFreeSpinAt: freeReady ? currentNow : lastFree,
      totalSpins: stored.data.totalSpins + 1,
    };

    // Persist spin timestamp first before crediting
    writeSpinStorage(updatedSpinData);

    const rewardRes = executeSpinReward({
      isPaid: !freeReady,
      cost: freeReady ? 0 : PAID_SPIN_COST,
      prize: winningPrize,
    });

    if (!rewardRes || !rewardRes.success) {
      // Roll back lastFreeSpinAt only if reward execution failed (e.g. insufficient balance across tabs)
      writeSpinStorage(stored.data);
      setSpinData(stored.data);
      isSpinningRef.current = false;
      setIsSpinning(false);
      if (rewardRes?.reason === 'insufficient') {
        setErrorMsg('Not enough diamonds');
      }
      return;
    }

    setSpinData(updatedSpinData);
    pendingPrizeRef.current = winningPrize;

    const sliceAngle = 360 / SPIN_SEGMENTS.length;
    const targetMod = (360 - winningIndex * sliceAngle) % 360;
    const currentMod = ((rotationRef.current % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    const nextRotation = rotationRef.current + 6 * 360 + delta;
    rotationRef.current = nextRotation;
    setRotation(nextRotation);

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      finishSpinAnimation();
    }
  }, [balance, executeSpinReward, finishSpinAnimation]);

  const resetResult = useCallback(() => {
    setSpinResult(null);
    setErrorMsg('');
  }, []);

  return {
    balance,
    isSpinning,
    activeSpinType,
    isFreeAvailable,
    remainingMs,
    countdownText: formatSpinCountdown(remainingMs),
    rotation,
    spinResult,
    errorMsg,
    triggerSpin,
    finishSpinAnimation,
    resetResult,
  };
}
