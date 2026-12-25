import { useCallback, useEffect, useRef, useState } from 'react';
import { ADSGRAM_TASK_BLOCK_ID } from '../ads/showRewardedAd.js';
import {
  apiAdsgramTaskReward,
  apiAdsgramTaskStart,
  apiAdsgramTaskStatus,
} from '../services/api.js';
import { useRewards } from '../context/RewardContext.jsx';

const DEMO_COOLDOWN_KEY = 'rp_demo_adsgram_task_cd_v1';
const COOLDOWN_MS = 30 * 60 * 1000;

export default function AdsgramTaskCard() {
  const { authStatus, isBrowserDemo, syncServerBalance } = useRewards();
  const [cooldownEndsAt, setCooldownEndsAt] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [taskKey, setTaskKey] = useState(1);

  const taskElRef = useRef(null);
  const nonceRef = useRef('');
  const rewardLockRef = useRef(false);

  const remainingMs = Math.max(0, cooldownEndsAt - nowMs);
  const onCooldown = remainingMs > 0;

  useEffect(() => {
    if (!onCooldown) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [onCooldown]);

  const loadCooldown = useCallback(async () => {
    if (isBrowserDemo) {
      try {
        const stored = Number(localStorage.getItem(DEMO_COOLDOWN_KEY) || 0);
        setCooldownEndsAt(stored > Date.now() ? stored : 0);
      } catch {
        setCooldownEndsAt(0);
      }
      return;
    }
    if (authStatus !== 'authenticated') return;
    try {
      const res = await apiAdsgramTaskStatus();
      if (res?.ok && res.onCooldown && res.cooldownEndsAt) {
        setCooldownEndsAt(Number(res.cooldownEndsAt));
        setNowMs(Date.now());
      } else {
        setCooldownEndsAt(0);
      }
    } catch {
      // Leave state unchanged on temporary network errors
    }
  }, [authStatus, isBrowserDemo]);

  useEffect(() => {
    loadCooldown();
  }, [loadCooldown]);

  useEffect(() => {
    const el = taskElRef.current;
    if (!el || onCooldown) return undefined;

    const handleStartIfNeeded = async () => {
      if (isBrowserDemo || authStatus !== 'authenticated') return;
      if (nonceRef.current) return;
      try {
        const startRes = await apiAdsgramTaskStart();
        if (startRes?.ok && startRes.nonce) {
          nonceRef.current = startRes.nonce;
        }
      } catch (err) {
        if (err?.code === 'TASK_COOLDOWN' && err?.cooldownEndsAt) {
          setCooldownEndsAt(Number(err.cooldownEndsAt));
          setNowMs(Date.now());
        }
      }
    };

    const onReward = async () => {
      if (rewardLockRef.current) return;
      rewardLockRef.current = true;
      try {
        if (isBrowserDemo) {
          const ends = Date.now() + COOLDOWN_MS;
          try {
            localStorage.setItem(DEMO_COOLDOWN_KEY, String(ends));
          } catch {
            // ignore
          }
          setCooldownEndsAt(ends);
          setNowMs(Date.now());
          setTaskKey((k) => k + 1);
          return;
        }

        if (authStatus !== 'authenticated') return;

        if (!nonceRef.current) {
          const startRes = await apiAdsgramTaskStart();
          if (!startRes?.ok || !startRes.nonce) return;
          nonceRef.current = startRes.nonce;
        }

        let res = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          res = await apiAdsgramTaskReward(nonceRef.current, '');
          if (res?.ok && res.verified) break;
          if (!res?.pending) break;
          await new Promise((r) => setTimeout(r, 1200));
        }
        if (!res || !res.ok || !res.verified) return;

        nonceRef.current = '';
        const ends = Number(res.cooldownEndsAt || Date.now() + COOLDOWN_MS);
        setCooldownEndsAt(ends);
        setNowMs(Date.now());
        syncServerBalance(res.balance, {
          balanceUnits: res.balanceUnits,
          refreshHistory: true,
        });
        setTaskKey((k) => k + 1);
      } catch (err) {
        if (err?.code === 'TASK_COOLDOWN') {
          setCooldownEndsAt(Date.now() + COOLDOWN_MS);
          setNowMs(Date.now());
        }
      } finally {
        rewardLockRef.current = false;
      }
    };

    const onTooLongSession = () => {
      nonceRef.current = '';
    };

    el.addEventListener('pointerdown', handleStartIfNeeded);
    el.addEventListener('reward', onReward);
    el.addEventListener('onTooLongSession', onTooLongSession);

    return () => {
      el.removeEventListener('pointerdown', handleStartIfNeeded);
      el.removeEventListener('reward', onReward);
      el.removeEventListener('onTooLongSession', onTooLongSession);
    };
  }, [authStatus, isBrowserDemo, onCooldown, syncServerBalance, taskKey]);

  if (onCooldown) {
    return <div style={{ width: '100%' }} aria-hidden="true" />;
  }

  return (
    <div style={{ width: '100%' }}>
      <adsgram-task
        key={taskKey}
        ref={taskElRef}
        data-block-id={ADSGRAM_TASK_BLOCK_ID}
      />
    </div>
  );
}
