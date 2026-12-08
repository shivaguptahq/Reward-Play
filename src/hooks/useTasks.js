import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CHEST_CONFIG,
  TASKS_CONFIG,
  TASK_RESET,
  getSnakeDiamondReward,
} from '../config/tasks.js';
import { getLocalCalendarDay } from '../constants/checkin.js';
import { useRewards } from '../context/RewardContext.jsx';
import { showRewardedAd } from '../ads/showRewardedAd.js';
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
  dateStr = getLocalCalendarDay(),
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

function normalizeTasksState(parsed, today = getLocalCalendarDay()) {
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
  const today = getLocalCalendarDay();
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
    // Every fresh Snake game begins at 0.1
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

export function useTasks() {
  const { addReward } = useRewards();

  const [taskState, setTaskState] = useState(() => {
    const initial = readTasksStorage();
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
      writeTasksStorage(startState);
    }
    return startState;
  });
  const [now, setNow] = useState(() => Date.now());
  const [isWatchingAd, setIsWatchingAd] = useState(false);

  const isClaimingRef = useRef(false);
  const isClaimingChestRef = useRef(false);
  const claimedSessionIdsRef = useRef(new Set());
  const isWatchingRef = useRef(false);
  const snakeLockRef = useRef(false);

  const creditVerifiedLinks = useCallback(
    (evaluatedState, newlyVerified) => {
      if (!newlyVerified || newlyVerified.length === 0 || isClaimingRef.current) {
        if (evaluatedState) {
          writeTasksStorage(evaluatedState);
          setTaskState(evaluatedState);
        }
        return false;
      }

      isClaimingRef.current = true;
      try {
        const persisted = readTasksStorage().state;
        const today = getLocalCalendarDay();
        const nextTasks = { ...persisted.tasks };
        const rewardsToCredit = [];

        for (const { task, entry } of newlyVerified) {
          const latestEntry = normalizeLinkVerificationEntry(task, nextTasks[task.id]);
          const sid = entry.sessionId || latestEntry.sessionId;
          if (
            latestEntry.rewardClaimed ||
            (sid && claimedSessionIdsRef.current.has(sid))
          ) {
            continue;
          }

          if (sid) {
            claimedSessionIdsRef.current.add(sid);
          }

          nextTasks[task.id] = {
            ...latestEntry,
            ...entry,
            status: 'completed',
            completed: true,
            rewardClaimed: true,
            interrupted: false,
          };
          rewardsToCredit.push(task);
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

        // Persist rewardClaimed & chest progress BEFORE crediting wallet balance
        writeTasksStorage(finalState);
        setTaskState(finalState);

        for (const task of rewardsToCredit) {
          addReward(task.reward, 'task', 'Task: Open Link');
        }

        return rewardsToCredit.length > 0;
      } finally {
        isClaimingRef.current = false;
      }
    },
    [addReward]
  );

  const runVerificationCheck = useCallback(
    ({ isReturnEvent = false, trustedSignal = null } = {}) => {
      const currentNow = Date.now();
      setNow(currentNow);
      const read = readTasksStorage();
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
        writeTasksStorage(nextState);
        setTaskState(nextState);
      } else {
        setTaskState(baseState);
      }
    },
    [creditVerifiedLinks]
  );

  const markAway = useCallback(() => {
    const currentNow = Date.now();
    const read = readTasksStorage();
    const updated = markActiveVerificationsAway(
      read.state,
      TASKS_CONFIG,
      currentNow
    );
    if (updated) {
      writeTasksStorage(updated);
      setTaskState(updated);
    }
  }, []);

  // Complete any recovered session on mount asynchronously via microtask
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

  // Browser lifecycle listeners: visibilitychange, focus, blur, pagehide, pageshow, storage, signal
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

  // Display tick only while at least one link session is verifying (NEVER auto-awards on tick)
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

      const read = readTasksStorage();
      const today = getLocalCalendarDay(new Date(currentNow));
      if (TASK_RESET === 'daily' && read.state.date !== today) {
        writeTasksStorage(read.state);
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
        writeTasksStorage(nextState);
        setTaskState(nextState);
      }
    }, 1000);

    return () => clearInterval(id);
  }, [hasVerifyingLink]);

  const startLinkTask = useCallback((task) => {
    const currentNow = Date.now();
    setNow(currentNow);
    return startLinkVerification(task, {
      now: currentNow,
      readState: () => readTasksStorage().state,
      writeState: writeTasksStorage,
      onStateChange: setTaskState,
    });
  }, []);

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

      const initialRead = readTasksStorage();
      const initialEntry = initialRead.state.tasks[task.id] || { watched: 0 };
      if (initialEntry.watched >= task.maxPerDay) {
        setTaskState(initialRead.state);
        return false;
      }

      isWatchingRef.current = true;
      setIsWatchingAd(true);
      try {
        const res = await showRewardedAd();
        if (!res || res.completed !== true) {
          return false;
        }

        const latestRead = readTasksStorage();
        const latestEntry = latestRead.state.tasks[task.id] || { watched: 0 };
        if (latestEntry.watched >= task.maxPerDay) {
          setTaskState(latestRead.state);
          return false;
        }

        const today = getLocalCalendarDay();
        const nextTasks = {
          ...latestRead.state.tasks,
          [task.id]: { watched: latestEntry.watched + 1 },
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
        addReward(task.rewardPerAd, 'ad', 'Watch Ad & Earn');
        return true;
      } finally {
        isWatchingRef.current = false;
        setIsWatchingAd(false);
      }
    },
    [addReward]
  );

  const startSnakeSession = useCallback((snakeTask, sessionId) => {
    if (!snakeTask) return null;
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
    return fresh;
  }, []);

  const recordSnakeDiamond = useCallback(
    (snakeTask, sessionKey) => {
      if (!snakeTask || snakeLockRef.current) {
        return { credited: false, eaten: 0, rewardTenths: 0, nextRewardTenths: 1 };
      }
      snakeLockRef.current = true;

      try {
        const read = readTasksStorage();
        const today = getLocalCalendarDay();
        const existing = read.state.tasks[snakeTask.id];
        const baseSession =
          existing && existing.currentGameSessionId === sessionKey
            ? existing
            : createFreshSnakeSession(Date.now(), sessionKey);

        const applied = applyDiamondEatenToSession(baseSession, Date.now());

        // Count Play Game toward today's task progress at most ONCE per day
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

        // Persist session data & task progress BEFORE crediting wallet balance
        writeTasksStorage(nextState);
        setTaskState(nextState);
        addReward(applied.earnedReward, 'snake', 'Snake: Diamond', sessionKey);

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
    [addReward]
  );

  const completeSnakeSession = useCallback((snakeTask, sessionKey, status = 'gameover') => {
    if (!snakeTask) return false;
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
  }, []);

  const claimDailyChest = useCallback(() => {
    if (isClaimingChestRef.current) return false;
    isClaimingChestRef.current = true;

    try {
      const read = readTasksStorage();
      const today = getLocalCalendarDay();
      const currentChest = normalizeChestState(read.state.chest, today);

      if (!currentChest.unlocked || currentChest.claimed) {
        setTaskState(read.state);
        return false;
      }

      const claimedChest = {
        ...currentChest,
        unlocked: false,
        claimed: true,
        claimedAt: Date.now(),
      };

      const nextState = {
        ...read.state,
        chest: claimedChest,
      };

      // Persist claimed state first before crediting reward
      writeTasksStorage(nextState);
      setTaskState(nextState);
      addReward(CHEST_CONFIG.reward, 'task', 'Tasks Reward (5/5 Completed)');
      return true;
    } finally {
      isClaimingChestRef.current = false;
    }
  }, [addReward]);

  const sortedTasks = [...TASKS_CONFIG]
    .map((task, idx) => {
      const entry = taskState.tasks[task.id] || createDefaultTaskEntry(task);
      const vm = getTaskViewModel(task, entry, now);
      return { task, entry, vm, idx };
    })
    .sort((a, b) => a.vm.group - b.vm.group || a.idx - b.idx);

  const chest = normalizeChestState(taskState.chest, getLocalCalendarDay());
  const snakeSession = normalizeSnakeSession(taskState.tasks.play_snake);

  return {
    taskState,
    sortedTasks,
    chest,
    snakeSession,
    isWatchingAd,
    startLinkTask,
    verifyLinkTask,
    watchAdTask,
    startSnakeSession,
    recordSnakeDiamond,
    completeSnakeSession,
    claimDailyChest,
  };
}
