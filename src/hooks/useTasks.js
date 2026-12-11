import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CHEST_CONFIG,
  TASKS_CONFIG,
  TASK_RESET,
  getSnakeDiamondReward,
} from '../config/tasks.js';
import { useRewards } from '../context/RewardContext.jsx';
import {
  browserClaimDailyChest,
  browserCompleteSnakeSession,
  browserCreditWatchedAd,
  browserGetTasksState,
  browserRecordSnakeDiamond,
  browserSaveTasksState,
  browserStartSnakeSession,
  browserVerifyLinkReward,
} from '../services/browserService.js';

function getUtcCalendarDay(date = new Date()) {
  const safe = date instanceof Date ? date : new Date(date);
  return safe.toISOString().slice(0, 10);
}
import { showRewardedAd } from '../ads/showRewardedAd.js';
import {
  apiAdReward,
  apiAdStart,
  apiSnakeCollect,
  apiSnakeStart,
  apiTasksBonusClaim,
  apiTasksLinkStart,
  apiTasksLinkVerify,
  apiTasksStatus,
} from '../services/api.js';
import {
  LINK_VERIFICATION_CHANNEL,
  LINK_VERIFICATION_STORAGE_KEY,
  createDefaultLinkVerificationEntry,
  evaluateLinkVerifications,
  markActiveVerificationsAway,
  normalizeLinkVerificationEntry,
  persistVerificationRecords,
  startLinkVerification,
} from '../utils/linkVerification.js';
import {
  applyDiamondEatenToSession,
  createFreshSnakeSession,
  endSnakeSession,
  normalizeSnakeSession,
  persistSnakeSession,
} from '../utils/snakeProgression.js';
import {
  CHEST_STORAGE_KEY,
  addChestEvent,
  createDefaultChestState,
  normalizeChestState,
  persistChestState,
  syncChestWithTasks,
} from '../utils/dailyChest.js';

export const TASKS_STORAGE_KEY = 'rp_tasks';
export const TASKS_SCHEMA_VERSION = 3;

function createDefaultTaskEntry(task) {
  switch (task.type) {
    case 'snake':
      return createFreshSnakeSession();
    case 'link':
      return createDefaultLinkVerificationEntry(task);
    case 'ad':
      return { watched: 0 };
    default:
      return {};
  }
}

export function createDefaultTasksState(
  dateStr = getUtcCalendarDay(),
  _prevTasks = null,
  _prevSchemaVersion = TASKS_SCHEMA_VERSION,
  prevChest = null
) {
  const tasks = {};
  for (const task of TASKS_CONFIG) {
    tasks[task.id] = createDefaultTaskEntry(task);
  }

  return {
    schemaVersion: TASKS_SCHEMA_VERSION,
    date: dateStr,
    tasks,
    chest: normalizeChestState(prevChest, dateStr),
  };
}

function normalizeTasksState(parsed, today = getUtcCalendarDay()) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, state: createDefaultTasksState(today), migrated: true };
  }

  const prevSchemaVersion =
    typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1;
  const schemaMigrated = prevSchemaVersion !== TASKS_SCHEMA_VERSION;

  const rawTasks =
    parsed.tasks && typeof parsed.tasks === 'object' && !Array.isArray(parsed.tasks)
      ? parsed.tasks
      : {};

  if (
    TASK_RESET === 'daily' &&
    (typeof parsed.date !== 'string' || parsed.date !== today)
  ) {
    return {
      ok: true,
      state: createDefaultTasksState(today, rawTasks, prevSchemaVersion, parsed.chest),
      resetOccurred: true,
      migrated: schemaMigrated,
    };
  }

  const normalizedTasks = {};
  for (const task of TASKS_CONFIG) {
    const raw = rawTasks[task.id];
    if (task.type === 'snake') {
      normalizedTasks[task.id] = schemaMigrated
        ? createFreshSnakeSession()
        : normalizeSnakeSession(raw);
    } else if (task.type === 'link') {
      normalizedTasks[task.id] = normalizeLinkVerificationEntry(task, raw);
    } else if (task.type === 'ad') {
      const watched =
        raw && Number.isInteger(raw.watched) && raw.watched >= 0
          ? Math.min(raw.watched, task.maxPerDay)
          : 0;
      normalizedTasks[task.id] = { watched };
    }
  }

  const baseState = {
    schemaVersion: TASKS_SCHEMA_VERSION,
    date: typeof parsed.date === 'string' ? parsed.date : today,
    tasks: normalizedTasks,
    chest: createDefaultChestState(today),
  };

  baseState.chest = syncChestWithTasks(
    normalizeChestState(parsed.chest, today),
    baseState,
    today
  );

  return {
    ok: true,
    migrated: schemaMigrated,
    state: baseState,
  };
}

function readTasksStorage() {
  const today = getUtcCalendarDay();
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (raw === null) {
      return { ok: true, missing: true, state: createDefaultTasksState(today) };
    }
    const parsed = JSON.parse(raw);
    const normalized = normalizeTasksState(parsed, today);
    return {
      ok: normalized.ok,
      missing: false,
      migrated: normalized.migrated || normalized.resetOccurred,
      state: normalized.state,
    };
  } catch {
    return {
      ok: false,
      missing: false,
      migrated: true,
      state: createDefaultTasksState(today),
    };
  }
}

function writeTasksStorage(tasksState) {
  try {
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasksState));
    persistVerificationRecords(tasksState.tasks);
    if (tasksState.tasks && tasksState.tasks.play_snake) {
      persistSnakeSession(tasksState.tasks.play_snake);
    }
    if (tasksState.chest) {
      persistChestState(tasksState.chest);
    }
  } catch {
    // Ignore storage write errors cleanly
  }
}

export function getTaskViewModel(task, entry, now) {
  const safeEntry = entry || createDefaultTaskEntry(task);

  if (task.type === 'snake') {
    return {
      group: 1,
      status: 'action',
      progress: 0,
      eaten: 0,
      nextReward: getSnakeDiamondReward(0),
      done: false,
    };
  }

  if (task.type === 'link') {
    const linkEntry = normalizeLinkVerificationEntry(task, safeEntry);
    if (linkEntry.completed || linkEntry.rewardClaimed) {
      return {
        group: 2,
        status: 'done',
        progress: 100,
        remainingSeconds: 0,
        done: true,
        interrupted: false,
        interruptionReason: null,
        readyToVerify: false,
      };
    }

    if (linkEntry.status === 'interrupted' || linkEntry.interrupted) {
      return {
        group: 1,
        status: 'interrupted',
        progress: 0,
        remainingSeconds: task.waitSeconds,
        done: false,
        interrupted: true,
        interruptionReason: linkEntry.interruptionReason || 'early_return',
        readyToVerify: false,
      };
    }

    if (linkEntry.status === 'verifying' && linkEntry.startedAt !== null) {
      const elapsedMs = Math.max(0, now - linkEntry.startedAt);
      const waitMs = linkEntry.requiredDuration;
      const progress = Math.min(100, Math.floor((elapsedMs / waitMs) * 100));
      const remainingSeconds = Math.max(0, Math.ceil((waitMs - elapsedMs) / 1000));
      const readyToVerify = elapsedMs >= waitMs && Boolean(linkEntry.awayObserved);

      return {
        group: readyToVerify ? 0 : 1,
        status: 'waiting',
        progress,
        remainingSeconds,
        done: false,
        interrupted: false,
        interruptionReason: null,
        readyToVerify,
        awayObserved: Boolean(linkEntry.awayObserved),
      };
    }

    return {
      group: 1,
      status: 'unstarted',
      progress: 0,
      remainingSeconds: task.waitSeconds,
      done: false,
      interrupted: false,
      interruptionReason: null,
      readyToVerify: false,
    };
  }

  if (task.type === 'ad') {
    const watched = Number.isInteger(safeEntry.watched) ? safeEntry.watched : 0;
    const progress = Math.min(100, Math.round((watched / task.maxPerDay) * 100));
    const done = watched >= task.maxPerDay;
    return {
      group: done ? 2 : 1,
      status: done ? 'done' : 'ad',
      progress,
      watched,
      done,
    };
  }

  return { group: 1, status: 'action', progress: 0, done: false };
}

function readModeTasksStorage(isBrowserDemo) {
  if (isBrowserDemo) {
    return {
      ok: true,
      missing: false,
      migrated: false,
      state: browserGetTasksState(),
    };
  }
  return readTasksStorage();
}

function writeModeTasksStorage(tasksState, isBrowserDemo) {
  if (isBrowserDemo) {
    browserSaveTasksState(tasksState);
    return;
  }
  writeTasksStorage(tasksState);
}

export function useTasks() {
  const { authStatus, isBrowserDemo, syncServerBalance } = useRewards();

  const [taskState, setTaskState] = useState(() => {
    const initial = readModeTasksStorage(isBrowserDemo);
    const evaluated = evaluateLinkVerifications(initial.state, TASKS_CONFIG, {
      now: Date.now(),
      isReturnEvent: true,
      isDocumentVisible:
        typeof document !== 'undefined'
          ? document.visibilityState === 'visible'
          : true,
      hasWindowFocus:
        typeof document !== 'undefined' && typeof document.hasFocus === 'function'
          ? document.hasFocus()
          : true,
    });

    const startState =
      evaluated.newlyVerified.length === 0 && evaluated.nextState
        ? evaluated.nextState
        : initial.state;

    if (
      initial.migrated ||
      initial.missing ||
      (evaluated.newlyVerified.length === 0 && evaluated.nextState)
    ) {
      writeModeTasksStorage(startState, isBrowserDemo);
    }
    return startState;
  });
  const [now, setNow] = useState(() => Date.now());
  const [isWatchingAd, setIsWatchingAd] = useState(false);
  const [adError, setAdError] = useState('');
  const [adVerificationConfigured, setAdVerificationConfigured] = useState(true);

  const isClaimingRef = useRef(false);
  const isClaimingChestRef = useRef(false);
  const claimedSessionIdsRef = useRef(new Set());
  const isWatchingRef = useRef(false);
  const snakeLockRef = useRef(false);
  const snakeQueueRef = useRef(Promise.resolve());

  const syncTasksFromServer = useCallback(async () => {
    if (isBrowserDemo) {
      const localBrowser = browserGetTasksState();
      setAdVerificationConfigured(true);
      setTaskState(localBrowser);
      return;
    }
    if (authStatus !== 'authenticated') return;
    const today = getUtcCalendarDay();
    try {
      const remote = await apiTasksStatus(today);
      if (!remote || !remote.ok) return;
      const serverToday = remote.date || today;

      const local = readTasksStorage().state;
      const mergedTasks = { ...local.tasks };

      for (const linkId of ['link_1', 'link_2']) {
        const remoteLink = remote.tasks?.[linkId];
        if (remoteLink && (remoteLink.completed || remoteLink.rewardClaimed)) {
          mergedTasks[linkId] = {
            ...createDefaultLinkVerificationEntry(
              TASKS_CONFIG.find((t) => t.id === linkId)
            ),
            ...remoteLink,
            status: 'completed',
            completed: true,
            rewardClaimed: true,
          };
        }
      }

      if (remote.tasks?.watch_ads) {
        mergedTasks.watch_ads = {
          watched: Number(remote.tasks.watch_ads.watched || 0),
        };
        if (typeof remote.tasks.watch_ads.verificationConfigured === 'boolean') {
          setAdVerificationConfigured(remote.tasks.watch_ads.verificationConfigured);
        }
      }

      const nextState = {
        ...local,
        date: serverToday,
        tasks: mergedTasks,
        chest: remote.chest ? normalizeChestState(remote.chest, serverToday) : local.chest,
      };
      writeTasksStorage(nextState);
      setTaskState(nextState);
    } catch {
      // Keep local view gracefully on transient failure
    }
  }, [authStatus, isBrowserDemo]);

  useEffect(() => {
    if (!isBrowserDemo && authStatus !== 'authenticated') return undefined;
    queueMicrotask(() => {
      syncTasksFromServer();
    });
    return undefined;
  }, [authStatus, isBrowserDemo, syncTasksFromServer]);

  const creditVerifiedLinks = useCallback(
    async (evaluatedState, newlyVerified) => {
      if (!newlyVerified || newlyVerified.length === 0 || isClaimingRef.current) {
        if (evaluatedState) {
          writeModeTasksStorage(evaluatedState, isBrowserDemo);
          setTaskState(evaluatedState);
        }
        return false;
      }

      isClaimingRef.current = true;
      try {
        const today = getUtcCalendarDay();
        const persisted = readModeTasksStorage(isBrowserDemo).state;
        const nextTasks = { ...persisted.tasks };
        let anyVerified = false;

        for (const { task, entry } of newlyVerified) {
          const latestEntry = normalizeLinkVerificationEntry(task, nextTasks[task.id]);
          const sid = entry.sessionId || latestEntry.sessionId;
          if (
            latestEntry.rewardClaimed ||
            (sid && claimedSessionIdsRef.current.has(sid))
          ) {
            continue;
          }

          if (isBrowserDemo) {
            if (sid) claimedSessionIdsRef.current.add(sid);
            const demoRes = browserVerifyLinkReward(task, {
              ...latestEntry,
              ...entry,
            });
            if (demoRes && demoRes.ok) {
              nextTasks[task.id] = demoRes.taskState.tasks[task.id];
              anyVerified = true;
              syncServerBalance(demoRes.balance, {
                balanceUnits: demoRes.balanceUnits,
                refreshHistory: true,
              });
            }
            continue;
          }

          if (authStatus !== 'authenticated') {
            nextTasks[task.id] = {
              ...latestEntry,
              status: 'interrupted',
              interrupted: true,
              interruptionReason: 'left_not_detected',
            };
            continue;
          }

          if (sid) claimedSessionIdsRef.current.add(sid);

          try {
            const res = await apiTasksLinkVerify(
              task.id,
              sid,
              Boolean(entry.awayObserved ?? latestEntry.awayObserved),
              today
            );
            nextTasks[task.id] = {
              ...latestEntry,
              ...entry,
              status: 'completed',
              completed: true,
              rewardClaimed: true,
              interrupted: false,
            };
            anyVerified = true;
            syncServerBalance(res.balance, { refreshHistory: true });
          } catch {
            nextTasks[task.id] = {
              ...latestEntry,
              status: 'interrupted',
              interrupted: true,
              completed: false,
              rewardClaimed: false,
              interruptionReason: 'early_return',
            };
          }
        }

        const mergedBase = evaluatedState ? evaluatedState.tasks : persisted.tasks;
        const finalTasks = { ...mergedBase, ...nextTasks };
        let finalState = {
          ...persisted,
          tasks: finalTasks,
        };
        finalState = {
          ...finalState,
          chest: syncChestWithTasks(persisted.chest, finalState, today),
        };

        writeModeTasksStorage(finalState, isBrowserDemo);
        setTaskState(finalState);
        if (anyVerified && !isBrowserDemo) {
          syncTasksFromServer();
        }
        return anyVerified;
      } finally {
        isClaimingRef.current = false;
      }
    },
    [authStatus, isBrowserDemo, syncServerBalance, syncTasksFromServer]
  );

  const runVerificationCheck = useCallback(
    ({ isReturnEvent = false, trustedSignal = null } = {}) => {
      const currentNow = Date.now();
      setNow(currentNow);
      const read = readModeTasksStorage(isBrowserDemo);
      const baseState = read.state;

      const { nextState, newlyVerified } = evaluateLinkVerifications(
        baseState,
        TASKS_CONFIG,
        {
          now: currentNow,
          isReturnEvent,
          isDocumentVisible:
            typeof document !== 'undefined'
              ? document.visibilityState === 'visible'
              : true,
          hasWindowFocus:
            typeof document !== 'undefined' && typeof document.hasFocus === 'function'
              ? document.hasFocus()
              : true,
          trustedSignal,
        }
      );

      if (newlyVerified.length > 0 && nextState) {
        creditVerifiedLinks(nextState, newlyVerified);
      } else if (nextState) {
        writeModeTasksStorage(nextState, isBrowserDemo);
        setTaskState(nextState);
      } else {
        setTaskState(baseState);
      }
    },
    [creditVerifiedLinks, isBrowserDemo]
  );

  const markAway = useCallback(() => {
    const currentNow = Date.now();
    const read = readModeTasksStorage(isBrowserDemo);
    const updated = markActiveVerificationsAway(
      read.state,
      TASKS_CONFIG,
      currentNow
    );
    if (updated) {
      writeModeTasksStorage(updated, isBrowserDemo);
      setTaskState(updated);
    }
  }, [isBrowserDemo]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        runVerificationCheck({ isReturnEvent: true });
      }
    });
    return () => {
      active = false;
    };
  }, [runVerificationCheck]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        markAway();
      } else if (document.visibilityState === 'visible') {
        runVerificationCheck({ isReturnEvent: true });
      }
    };
    const handleBlur = () => markAway();
    const handlePageHide = () => markAway();
    const handleFocus = () => runVerificationCheck({ isReturnEvent: true });
    const handlePageShow = () => runVerificationCheck({ isReturnEvent: true });
    const handleStorage = (e) => {
      if (
        e.key === TASKS_STORAGE_KEY ||
        e.key === LINK_VERIFICATION_STORAGE_KEY ||
        e.key === CHEST_STORAGE_KEY
      ) {
        runVerificationCheck({ isReturnEvent: false });
      }
    };
    const handleMessage = (e) => {
      if (
        e.origin === window.location.origin &&
        e.data &&
        e.data.type === 'rp_link_verified'
      ) {
        runVerificationCheck({ isReturnEvent: false, trustedSignal: e.data });
      }
    };

    let bc = null;
    if (typeof BroadcastChannel === 'function') {
      try {
        bc = new BroadcastChannel(LINK_VERIFICATION_CHANNEL);
        bc.onmessage = (e) => {
          if (e.data && e.data.type === 'rp_link_verified') {
            runVerificationCheck({ isReturnEvent: false, trustedSignal: e.data });
          }
        };
      } catch {
        bc = null;
      }
    }

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('message', handleMessage);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('message', handleMessage);
      if (bc) bc.close();
    };
  }, [markAway, runVerificationCheck]);

  const hasVerifyingLink = TASKS_CONFIG.some((task) => {
    if (task.type !== 'link') return false;
    const entry = taskState.tasks[task.id];
    return Boolean(
      entry &&
        entry.status === 'verifying' &&
        !entry.completed &&
        !entry.rewardClaimed &&
        !entry.interrupted &&
        entry.startedAt !== null
    );
  });

  useEffect(() => {
    if (!hasVerifyingLink) return undefined;
    const id = setInterval(() => {
      const currentNow = Date.now();
      setNow(currentNow);

      const read = readModeTasksStorage(isBrowserDemo);
      const today = getUtcCalendarDay(new Date(currentNow));
      if (TASK_RESET === 'daily' && read.state.date !== today) {
        writeModeTasksStorage(read.state, isBrowserDemo);
        setTaskState(read.state);
        return;
      }

      const { nextState } = evaluateLinkVerifications(read.state, TASKS_CONFIG, {
        now: currentNow,
        isReturnEvent: false,
        isDocumentVisible:
          typeof document !== 'undefined'
            ? document.visibilityState === 'visible'
            : true,
        hasWindowFocus:
          typeof document !== 'undefined' && typeof document.hasFocus === 'function'
            ? document.hasFocus()
            : true,
      });

      if (nextState) {
        writeModeTasksStorage(nextState, isBrowserDemo);
        setTaskState(nextState);
      }
    }, 1000);

    return () => clearInterval(id);
  }, [hasVerifyingLink, isBrowserDemo]);

  const startLinkTask = useCallback(
    (task) => {
      const currentNow = Date.now();
      setNow(currentNow);
      const started = startLinkVerification(task, {
        now: currentNow,
        readState: () => readModeTasksStorage(isBrowserDemo).state,
        writeState: (next) => writeModeTasksStorage(next, isBrowserDemo),
        skipMirrorKeys: isBrowserDemo,
        onStateChange: setTaskState,
      });
      if (
        !isBrowserDemo &&
        started?.started &&
        started.session &&
        authStatus === 'authenticated'
      ) {
        apiTasksLinkStart(
          task.id,
          started.session.sessionId,
          getUtcCalendarDay()
        ).catch(() => {});
      }
      return started;
    },
    [authStatus, isBrowserDemo]
  );

  const verifyLinkTask = useCallback(
    (task) => {
      if (!task || task.type !== 'link') return false;
      runVerificationCheck({ isReturnEvent: true });
      return true;
    },
    [runVerificationCheck]
  );

  const watchAdTask = useCallback(
    async (task) => {
      if (!task || task.type !== 'ad' || isWatchingRef.current) return false;
      setAdError('');

      if (isBrowserDemo) {
        const initialRead = readModeTasksStorage(true);
        const initialEntry = initialRead.state.tasks[task.id] || { watched: 0 };
        if (initialEntry.watched >= task.maxPerDay) {
          setTaskState(initialRead.state);
          return false;
        }

        isWatchingRef.current = true;
        setIsWatchingAd(true);
        try {
          // Real Adsgram SDK execution — NEVER uses fake timers or bypassed ad completion
          const res = await showRewardedAd();
          if (!res || res.completed !== true) {
            if (res?.unavailable) {
              setAdError('Rewarded ad provider SDK is not configured.');
            }
            return false;
          }

          const demoRes = browserCreditWatchedAd(
            task,
            `demo_ad_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
          );
          if (!demoRes || !demoRes.ok) {
            setAdError(demoRes?.message || 'Unable to credit local demo ad reward.');
            return false;
          }
          setTaskState(demoRes.taskState);
          syncServerBalance(demoRes.balance, {
            balanceUnits: demoRes.balanceUnits,
            refreshHistory: true,
          });
          return true;
        } catch (err) {
          setAdError(err?.message || 'Unable to complete rewarded ad view.');
          return false;
        } finally {
          isWatchingRef.current = false;
          setIsWatchingAd(false);
        }
      }

      if (authStatus !== 'authenticated') {
        setAdError('Open inside Telegram to watch rewarded ads.');
        return false;
      }

      if (!adVerificationConfigured) {
        setAdError('Rewarded ads are currently unavailable until ad provider verification is configured.');
        return false;
      }

      const today = getUtcCalendarDay();
      const initialRead = readTasksStorage();
      const initialEntry = initialRead.state.tasks[task.id] || { watched: 0 };
      if (initialEntry.watched >= task.maxPerDay) {
        setTaskState(initialRead.state);
        return false;
      }

      isWatchingRef.current = true;
      setIsWatchingAd(true);
      try {
        const startRes = await apiAdStart(today);
        if (!startRes || !startRes.nonce) {
          return false;
        }

        const res = await showRewardedAd();
        if (!res || res.completed !== true) {
          if (res?.unavailable) {
            setAdError('Rewarded ad provider SDK is not configured.');
          }
          return false;
        }

        const rewardRes = await apiAdReward(
          startRes.nonce,
          res.postbackSignature || '',
          today
        );
        if (!rewardRes || !rewardRes.ok) {
          return false;
        }

        const latestRead = readTasksStorage();
        const nextTasks = {
          ...latestRead.state.tasks,
          [task.id]: { watched: Number(rewardRes.watchedToday) },
        };
        const intermediateState = {
          ...latestRead.state,
          tasks: nextTasks,
        };
        const nextState = {
          ...intermediateState,
          chest: syncChestWithTasks(latestRead.state.chest, intermediateState, today),
        };

        writeTasksStorage(nextState);
        setTaskState(nextState);
        syncServerBalance(rewardRes.balance, { refreshHistory: true });
        syncTasksFromServer();
        return true;
      } catch (err) {
        setAdError(err?.message || 'Unable to verify rewarded ad view.');
        return false;
      } finally {
        isWatchingRef.current = false;
        setIsWatchingAd(false);
      }
    },
    [adVerificationConfigured, authStatus, isBrowserDemo, syncServerBalance, syncTasksFromServer]
  );

  const startSnakeSession = useCallback(
    (snakeTask, sessionId) => {
      if (!snakeTask) return null;

      if (isBrowserDemo) {
        const demoStarted = browserStartSnakeSession(snakeTask, sessionId);
        setTaskState(demoStarted.taskState);
        return demoStarted.fresh;
      }

      const read = readTasksStorage();
      const fresh = createFreshSnakeSession(Date.now(), sessionId);

      const nextState = {
        ...read.state,
        tasks: {
          ...read.state.tasks,
          [snakeTask.id]: fresh,
        },
      };
      writeTasksStorage(nextState);
      setTaskState(nextState);

      if (authStatus === 'authenticated') {
        snakeQueueRef.current = snakeQueueRef.current
          .then(() => apiSnakeStart(sessionId))
          .catch(() => {});
      }
      return fresh;
    },
    [authStatus, isBrowserDemo]
  );

  const recordSnakeDiamond = useCallback(
    (snakeTask, sessionKey) => {
      if (!snakeTask || snakeLockRef.current) {
        return { credited: false, eaten: 0, rewardTenths: 0, nextRewardTenths: 1 };
      }

      if (isBrowserDemo) {
        snakeLockRef.current = true;
        try {
          const demoRes = browserRecordSnakeDiamond(snakeTask, sessionKey);
          if (demoRes.credited && demoRes.taskState) {
            setTaskState(demoRes.taskState);
            syncServerBalance(demoRes.balance, {
              balanceUnits: demoRes.balanceUnits,
              refreshHistory: true,
            });
          }
          return demoRes;
        } finally {
          snakeLockRef.current = false;
        }
      }

      if (authStatus !== 'authenticated') {
        return { credited: false, eaten: 0, rewardTenths: 0, nextRewardTenths: 1 };
      }
      snakeLockRef.current = true;

      try {
        const read = readTasksStorage();
        const today = getUtcCalendarDay();
        const existing = read.state.tasks[snakeTask.id];
        const baseSession =
          existing && existing.currentGameSessionId === sessionKey
            ? existing
            : createFreshSnakeSession(Date.now(), sessionKey);

        const applied = applyDiamondEatenToSession(baseSession, Date.now());
        const nextChest = addChestEvent(
          read.state.chest,
          `snake:${snakeTask.id}:${today}`,
          today
        );

        const nextState = {
          ...read.state,
          tasks: {
            ...read.state.tasks,
            [snakeTask.id]: applied.session,
          },
          chest: nextChest,
        };

        writeTasksStorage(nextState);
        setTaskState(nextState);

        const eventIndex = applied.session.currentGameDiamondsEaten;
        snakeQueueRef.current = snakeQueueRef.current
          .then(async () => {
            const res = await apiSnakeCollect(sessionKey, eventIndex, today);
            if (res && res.ok) {
              syncServerBalance(res.balance, { refreshHistory: true });
            }
          })
          .catch(() => {});

        return {
          credited: true,
          eaten: applied.session.currentGameDiamondsEaten,
          rewardTenths: applied.earnedTenths,
          nextRewardTenths: applied.nextRewardTenths,
          session: applied.session,
        };
      } finally {
        snakeLockRef.current = false;
      }
    },
    [authStatus, isBrowserDemo, syncServerBalance]
  );

  const completeSnakeSession = useCallback((snakeTask, sessionKey, status = 'gameover') => {
    if (!snakeTask) return false;

    if (isBrowserDemo) {
      const nextState = browserCompleteSnakeSession(snakeTask, sessionKey, status);
      setTaskState(nextState);
      return true;
    }

    const read = readTasksStorage();
    const existing = read.state.tasks[snakeTask.id];
    const targetSession =
      existing && existing.currentGameSessionId === sessionKey
        ? existing
        : createFreshSnakeSession(Date.now(), sessionKey);

    const ended = endSnakeSession(targetSession, status, Date.now());
    const nextState = {
      ...read.state,
      tasks: {
        ...read.state.tasks,
        [snakeTask.id]: ended,
      },
    };
    writeTasksStorage(nextState);
    setTaskState(nextState);
    return true;
  }, [isBrowserDemo]);

  const claimDailyChest = useCallback(async () => {
    if (isClaimingChestRef.current) return false;

    if (isBrowserDemo) {
      isClaimingChestRef.current = true;
      try {
        const demoRes = browserClaimDailyChest();
        if (!demoRes || !demoRes.ok) return false;
        setTaskState(demoRes.taskState);
        syncServerBalance(demoRes.balance, {
          balanceUnits: demoRes.balanceUnits,
          refreshHistory: true,
        });
        return true;
      } finally {
        isClaimingChestRef.current = false;
      }
    }

    if (authStatus !== 'authenticated') return false;
    isClaimingChestRef.current = true;

    try {
      const today = getUtcCalendarDay();
      const res = await apiTasksBonusClaim(today);
      if (!res || !res.ok) return false;

      const read = readTasksStorage();
      const currentChest = normalizeChestState(read.state.chest, today);
      const claimedChest = {
        ...currentChest,
        completedCount: CHEST_CONFIG.targetTasks,
        unlocked: false,
        claimed: true,
        claimedAt: Date.now(),
      };

      const nextState = {
        ...read.state,
        chest: claimedChest,
      };
      writeTasksStorage(nextState);
      setTaskState(nextState);
      syncServerBalance(res.balance, { refreshHistory: true });
      return true;
    } catch {
      return false;
    } finally {
      isClaimingChestRef.current = false;
    }
  }, [authStatus, isBrowserDemo, syncServerBalance]);

  const sortedTasks = [...TASKS_CONFIG]
    .map((task, idx) => {
      const entry = taskState.tasks[task.id] || createDefaultTaskEntry(task);
      const vm = getTaskViewModel(task, entry, now);
      return { task, entry, vm, idx };
    })
    .sort((a, b) => a.vm.group - b.vm.group || a.idx - b.idx);

  const chest = normalizeChestState(taskState.chest, getUtcCalendarDay());
  const snakeSession = normalizeSnakeSession(taskState.tasks.play_snake);

  return {
    taskState,
    sortedTasks,
    chest,
    snakeSession,
    isWatchingAd,
    adError,
    adVerificationConfigured,
    startLinkTask,
    verifyLinkTask,
    watchAdTask,
    startSnakeSession,
    recordSnakeDiamond,
    completeSnakeSession,
    claimDailyChest,
  };
}
