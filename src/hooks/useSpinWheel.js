import { useCallback, useEffect, useRef, useState } from 'react';
import { useRewards } from '../context/RewardContext.jsx';
import { apiSpinClaim } from '../services/api.js';
import { browserClaimSpin } from '../services/browserService.js';
import { showRewardedPopup as showMonetagRewardedPopup } from '../services/monetag.js';

export const SPIN_STORAGE_KEY = 'rp_spin';
export const FREE_SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const PAID_SPIN_COST = 25;

// 8 segments arranged so 50 and 100 are not adjacent; weights total exactly 100%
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

export function formatSpinCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function useSpinWheel(open) {
  const { balance, state, authStatus, isBrowserDemo, syncServerBalance } = useRewards();
  const [spinData, setSpinData] = useState(() => ({
    lastFreeSpinAt: state.spin?.lastFreeSpinAt ?? null,
    totalSpins: state.spin?.totalSpins ?? 0,
  }));
  const [now, setNow] = useState(() => Date.now());
  const [isAdLoading, setIsAdLoading] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [spinResult, setSpinResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeSpinType, setActiveSpinType] = useState(null);

  const isSpinningRef = useRef(false);
  const pendingPrizeRef = useRef(null);
  const rotationRef = useRef(0);

  // Sync cooldown whenever backend user bootstrap/spin updates
  useEffect(() => {
    setSpinData({
      lastFreeSpinAt: state.spin?.lastFreeSpinAt ?? null,
      totalSpins: state.spin?.totalSpins ?? 0,
    });
  }, [state.spin?.lastFreeSpinAt, state.spin?.totalSpins]);

  useEffect(() => {
    if (!open) return undefined;

    const refreshClock = () => setNow(Date.now());
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshClock();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', refreshClock);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', refreshClock);
    };
  }, [open]);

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

  const triggerSpin = useCallback(async () => {
    if (isSpinningRef.current) return;
    setErrorMsg('');

    if (!isBrowserDemo && authStatus !== 'authenticated') {
      setErrorMsg('Open inside Telegram to spin and earn rewards.');
      return;
    }

    const currentNow = Date.now();
    const lastFree = spinData.lastFreeSpinAt;
    const freeReady = !lastFree || currentNow - lastFree >= FREE_SPIN_COOLDOWN_MS;
    if (!freeReady && balance < PAID_SPIN_COST) {
      setErrorMsg('Not enough diamonds');
      return;
    }

    // Call Rewarded Popup ('pop') directly in the synchronous user tap before any await
    let popupPromise = null;
    if (freeReady) {
      isSpinningRef.current = true;
      setSpinResult(null);
      setIsAdLoading(true);
      try {
        popupPromise = showMonetagRewardedPopup();
      } catch (err) {
        isSpinningRef.current = false;
        setIsAdLoading(false);
        setErrorMsg(err?.message || 'Ad is not available right now. Please try again.');
        return;
      }

      try {
        await popupPromise;
      } catch (err) {
        isSpinningRef.current = false;
        setErrorMsg(err?.message || 'Ad could not be completed. Tap Free Spin to retry.');
        return;
      } finally {
        setIsAdLoading(false);
      }
    } else {
      isSpinningRef.current = true;
      setSpinResult(null);
    }

    setNow(currentNow);
    setIsSpinning(true);
    setActiveSpinType(freeReady ? 'free' : 'paid');

    const idempotencyKey = `spin_${currentNow}_${Math.random().toString(36).slice(2, 10)}`;

    let res;
    try {
      if (isBrowserDemo) {
        res = browserClaimSpin(idempotencyKey, freeReady ? 'free' : 'paid', currentNow);
        if (!res || !res.ok) {
          throw new Error(res?.message || 'Spin failed. Please try again.');
        }
      } else {
        res = await apiSpinClaim(idempotencyKey, freeReady ? 'free' : 'paid');
      }
    } catch (err) {
      isSpinningRef.current = false;
      setIsSpinning(false);
      setActiveSpinType(null);
      setErrorMsg(err?.message || 'Spin failed. Please try again.');
      return;
    }

    const winningIndex = Number(res.winningIndex);
    const winningPrize = Number(res.prize);

    const updatedSpin = res.spin || {
      lastFreeSpinAt: freeReady ? currentNow : lastFree,
      totalSpins: spinData.totalSpins + 1,
    };
    setSpinData(updatedSpin);
    syncServerBalance(res.balance, {
      balanceUnits: res.balanceUnits ?? null,
      spinState: updatedSpin,
      refreshHistory: true,
    });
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
  }, [authStatus, balance, finishSpinAnimation, isBrowserDemo, spinData.lastFreeSpinAt, spinData.totalSpins, syncServerBalance]);

  const resetResult = useCallback(() => {
    setSpinResult(null);
    setErrorMsg('');
  }, []);

  return {
    balance,
    isAdLoading,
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
