import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Gift } from 'lucide-react';
import { ADSGRAM_TASK_BLOCK_ID } from '../ads/showRewardedAd.js';
import {
  apiAdsgramTaskReward,
  apiAdsgramTaskStart,
  apiAdsgramTaskStatus,
} from '../services/api.js';
import { useRewards } from '../context/RewardContext.jsx';
import { Card } from './ui/index.js';

const DEMO_COOLDOWN_KEY = 'rp_demo_adsgram_task_cd_v1';
const COOLDOWN_MS = 30 * 60 * 1000;
const TASK_REWARD = 1;

function formatCooldown(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export default function AdsgramTaskCard() {
  const { authStatus, isBrowserDemo, syncServerBalance } = useRewards();
  const [cooldownEndsAt, setCooldownEndsAt] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [taskKey, setTaskKey] = useState(1);

  const taskElRef = useRef(null);
  const nonceRef = useRef('');
  const rewardLockRef = useRef(false);

  const remainingMs = Math.max(0, cooldownEndsAt - nowMs);
  const onCooldown = remainingMs > 0;

  // Tick countdown cleanly while on cooldown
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
      // Leave current UI state unchanged if network temporarily fails
    }
  }, [authStatus, isBrowserDemo]);

  useEffect(() => {
    loadCooldown();
  }, [loadCooldown]);

  // Attach listeners directly to <adsgram-task data-block-id="task-67559">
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
      setBusy(true);
      setErrorMsg('');
      setStatusMsg('');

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
          setStatusMsg(`+${TASK_REWARD} Diamond earned! (Demo)`);
          setTaskKey((k) => k + 1);
          return;
        }

        if (authStatus !== 'authenticated') {
          setErrorMsg('Open inside Telegram to earn task rewards.');
          return;
        }

        // Ensure we have a server-issued nonce before claiming
        if (!nonceRef.current) {
          const startRes = await apiAdsgramTaskStart();
          if (!startRes?.ok || !startRes.nonce) {
            setErrorMsg('Unable to start task verification. Please try again.');
            return;
          }
          nonceRef.current = startRes.nonce;
        }

        // Wait for AdsGram's server-side GET /api/adsgram/reward callback to verify & credit
        let res = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          res = await apiAdsgramTaskReward(nonceRef.current, '');
          if (res?.ok && res.verified) break;
          if (!res?.pending) break;
          await new Promise((r) => setTimeout(r, 1200));
        }
        if (!res || !res.ok || !res.verified) {
          setErrorMsg(
            res?.pending
              ? 'Task completed — waiting for server verification. Your reward will appear shortly.'
              : res?.message || 'Unable to verify task reward.'
          );
          return;
        }

        nonceRef.current = '';
        const ends = Number(res.cooldownEndsAt || Date.now() + COOLDOWN_MS);
        setCooldownEndsAt(ends);
        setNowMs(Date.now());
        syncServerBalance(res.balance, {
          balanceUnits: res.balanceUnits,
          refreshHistory: true,
        });
        setStatusMsg(`+${Number(res.reward ?? TASK_REWARD)} Diamond earned!`);
        setTaskKey((k) => k + 1);
      } catch (err) {
        if (err?.code === 'TASK_COOLDOWN') {
          setCooldownEndsAt(Date.now() + COOLDOWN_MS);
          setNowMs(Date.now());
        }
        setErrorMsg(err?.message || 'Task could not be verified. Please try again.');
      } finally {
        rewardLockRef.current = false;
        setBusy(false);
      }
    };

    const onBannerNotFound = () => {
      setErrorMsg('No tasks available right now. Please try again later.');
    };
    const onTooLongSession = () => {
      nonceRef.current = '';
      setErrorMsg('Task session expired. Please try again.');
    };
    const onError = () => {
      setErrorMsg('Task could not be completed. No reward was credited.');
    };

    el.addEventListener('pointerdown', handleStartIfNeeded);
    el.addEventListener('reward', onReward);
    el.addEventListener('onBannerNotFound', onBannerNotFound);
    el.addEventListener('onTooLongSession', onTooLongSession);
    el.addEventListener('onError', onError);

    return () => {
      el.removeEventListener('pointerdown', handleStartIfNeeded);
      el.removeEventListener('reward', onReward);
      el.removeEventListener('onBannerNotFound', onBannerNotFound);
      el.removeEventListener('onTooLongSession', onTooLongSession);
      el.removeEventListener('onError', onError);
    };
  }, [authStatus, isBrowserDemo, onCooldown, syncServerBalance, taskKey]);

  return (
    <Card style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="row-between" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 10, alignItems: 'center' }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'rgba(15, 77, 46, 0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Gift size={20} color="var(--rp-green-deep)" />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 15, color: 'var(--rp-green-deep)' }}>
              Complete this task to earn
            </div>
            <div className="rp-caption">+{TASK_REWARD} Diamond • 30 min cooldown</div>
          </div>
        </div>
      </div>

      {onCooldown ? (
        <div
          className="row"
          style={{
            gap: 8,
            padding: '10px 12px',
            borderRadius: 12,
            background: 'rgba(15, 77, 46, 0.06)',
            fontSize: 13,
            fontWeight: 700,
            color: 'var(--rp-text-muted)',
          }}
          role="status"
        >
          <Clock size={16} />
          <span className="tabular">Next task available in {formatCooldown(remainingMs)}</span>
        </div>
      ) : (
        <div style={{ width: '100%', opacity: busy ? 0.65 : 1 }}>
          <adsgram-task
            key={taskKey}
            ref={taskElRef}
            data-block-id={ADSGRAM_TASK_BLOCK_ID}
          />
        </div>
      )}

      {statusMsg && (
        <div className="tasks-alert tasks-alert--success" role="status">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="tasks-alert tasks-alert--error" role="alert">
          {errorMsg}
        </div>
      )}
    </Card>
  );
}
