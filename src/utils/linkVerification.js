export const LINK_VERIFICATION_STORAGE_KEY = 'rp_link_verifications';
export const LINK_VERIFICATION_CHANNEL = 'rp_link_verification_signal';
export const LAUNCH_GRACE_MS = 1200;
export const NO_AWAY_TIMEOUT_MS = 2500;

export function createVerificationSessionId() {
  return `lv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultLinkVerificationEntry(task) {
  return {
    sessionId: null,
    taskId: task.id,
    url: task.url,
    startedAt: null,
    requiredDuration: (task.waitSeconds || 30) * 1000,
    status: 'idle', // 'idle' | 'verifying' | 'interrupted' | 'completed'
    interrupted: false,
    interruptionReason: null,
    completed: false,
    rewardClaimed: false,
    awayObserved: false,
    leftAppAt: null,
    verifiedAt: null,
    verifiedBySignal: false,
  };
}

export function normalizeLinkVerificationEntry(task, raw) {
  const base = createDefaultLinkVerificationEntry(task);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }

  const startedAt =
    Number.isFinite(raw.startedAt) && raw.startedAt > 0
      ? raw.startedAt
      : Number.isFinite(raw.openedAt) && raw.openedAt > 0
      ? raw.openedAt
      : null;

  const rewardClaimed =
    Boolean(raw.rewardClaimed ?? raw.claimed) && startedAt !== null;
  const completed =
    (Boolean(raw.completed) || rewardClaimed) && startedAt !== null;
  const interrupted =
    !completed && Boolean(raw.interrupted) && startedAt !== null;

  let status = 'idle';
  if (completed) {
    status = 'completed';
  } else if (interrupted) {
    status = 'interrupted';
  } else if (
    startedAt !== null &&
    (raw.status === 'verifying' || raw.status === 'idle' || raw.openedAt)
  ) {
    status = 'verifying';
  }

  const requiredDuration =
    Number.isFinite(raw.requiredDuration) && raw.requiredDuration >= 1000
      ? raw.requiredDuration
      : base.requiredDuration;

  return {
    sessionId: typeof raw.sessionId === 'string' && raw.sessionId ? raw.sessionId : null,
    taskId: task.id,
    url: typeof raw.url === 'string' && raw.url ? raw.url : task.url,
    startedAt,
    requiredDuration,
    status,
    interrupted,
    interruptionReason:
      typeof raw.interruptionReason === 'string' ? raw.interruptionReason : null,
    completed,
    rewardClaimed,
    awayObserved: Boolean(raw.awayObserved),
    leftAppAt:
      Number.isFinite(raw.leftAppAt) && raw.leftAppAt > 0 ? raw.leftAppAt : null,
    verifiedAt:
      Number.isFinite(raw.verifiedAt) && raw.verifiedAt > 0 ? raw.verifiedAt : null,
    verifiedBySignal: Boolean(raw.verifiedBySignal),
  };
}

export function persistVerificationRecords(tasksMap) {
  try {
    const verificationMap = {};
    for (const [taskId, entry] of Object.entries(tasksMap || {})) {
      if (entry && 'requiredDuration' in entry && 'sessionId' in entry) {
        verificationMap[taskId] = entry;
      }
    }
    localStorage.setItem(
      LINK_VERIFICATION_STORAGE_KEY,
      JSON.stringify(verificationMap)
    );
  } catch {
    // Ignore storage errors cleanly
  }
}

export function openDestinationUrl(url) {
  if (typeof window === 'undefined' || !url) return false;
  try {
    const tg = window.Telegram && window.Telegram.WebApp;
    if (tg && typeof tg.openLink === 'function') {
      tg.openLink(url, { try_instant_view: false });
      return true;
    }
  } catch {
    // Fall through to browser navigation
  }

  try {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  } catch {
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Reusable verification starter for all Open Link & Wait 30 Seconds tasks.
 * Creates a fresh timestamped session, saves it to localStorage, and opens the link.
 */
export function startLinkVerification(
  task,
  { readState, writeState, onStateChange, skipMirrorKeys = false, now = Date.now() }
) {
  if (!task || task.type !== 'link') {
    return { started: false, reason: 'invalid_task' };
  }

  const latest = readState();
  const prevEntry = normalizeLinkVerificationEntry(task, latest.tasks[task.id]);

  if (prevEntry.completed || prevEntry.rewardClaimed) {
    onStateChange?.(latest);
    return { started: false, reason: 'already_completed', session: prevEntry };
  }

  const sessionId = createVerificationSessionId();
  const nextSession = {
    sessionId,
    taskId: task.id,
    url: task.url,
    startedAt: now,
    requiredDuration: (task.waitSeconds || 30) * 1000,
    status: 'verifying',
    interrupted: false,
    interruptionReason: null,
    completed: false,
    rewardClaimed: false,
    awayObserved: false,
    leftAppAt: null,
    verifiedAt: null,
    verifiedBySignal: false,
  };

  const nextState = {
    ...latest,
    tasks: {
      ...latest.tasks,
      [task.id]: nextSession,
    },
  };

  writeState(nextState);
  if (!skipMirrorKeys) {
    persistVerificationRecords(nextState.tasks);
  }
  onStateChange?.(nextState);

  openDestinationUrl(task.url);

  return { started: true, session: nextSession };
}

export function markActiveVerificationsAway(tasksState, tasksConfig, now = Date.now()) {
  if (!tasksState || !tasksState.tasks) return null;
  let changed = false;
  const nextTasks = { ...tasksState.tasks };

  for (const task of tasksConfig) {
    if (task.type !== 'link') continue;
    const entry = nextTasks[task.id];
    if (!entry || entry.status !== 'verifying' || entry.completed || entry.rewardClaimed) {
      continue;
    }
    if (!entry.awayObserved || !entry.leftAppAt) {
      nextTasks[task.id] = {
        ...entry,
        awayObserved: true,
        leftAppAt: entry.leftAppAt ?? now,
      };
      changed = true;
    }
  }

  return changed ? { ...tasksState, tasks: nextTasks } : null;
}

/**
 * Evaluates all active verification sessions using timestamps (currentTimestamp - startedAt).
 * Never approves completion solely from a passive background interval; requires return lifecycle,
 * an explicit verification check after returning, or a destination verification signal.
 */
export function evaluateLinkVerifications(
  tasksState,
  tasksConfig,
  {
    now = Date.now(),
    isReturnEvent = false,
    isDocumentVisible = typeof document !== 'undefined'
      ? document.visibilityState === 'visible'
      : true,
    hasWindowFocus = typeof document !== 'undefined' &&
    typeof document.hasFocus === 'function'
      ? document.hasFocus()
      : true,
    trustedSignal = null,
  } = {}
) {
  if (!tasksState || !tasksState.tasks) {
    return { nextState: null, newlyVerified: [] };
  }

  let changed = false;
  const newlyVerified = [];
  const nextTasks = { ...tasksState.tasks };

  for (const task of tasksConfig) {
    if (task.type !== 'link') continue;
    const entry = normalizeLinkVerificationEntry(task, nextTasks[task.id]);
    if (entry.status !== 'verifying' || entry.completed || entry.rewardClaimed) {
      continue;
    }
    if (!entry.startedAt) continue;

    const elapsedTime = now - entry.startedAt;

    // 1. Optional destination-side verification signal (postMessage / BroadcastChannel)
    if (
      trustedSignal &&
      trustedSignal.taskId === task.id &&
      (!trustedSignal.sessionId || trustedSignal.sessionId === entry.sessionId)
    ) {
      if (elapsedTime >= entry.requiredDuration) {
        const verifiedEntry = {
          ...entry,
          status: 'completed',
          completed: true,
          interrupted: false,
          interruptionReason: null,
          verifiedAt: now,
          verifiedBySignal: true,
        };
        nextTasks[task.id] = verifiedEntry;
        newlyVerified.push({ task, entry: verifiedEntry });
        changed = true;
      }
      continue;
    }

    // 2. User stayed in the app and never switched away (popup blocked or stayed on Tasks page)
    if (
      !entry.awayObserved &&
      isDocumentVisible &&
      hasWindowFocus &&
      elapsedTime >= NO_AWAY_TIMEOUT_MS
    ) {
      nextTasks[task.id] = {
        ...entry,
        status: 'interrupted',
        interrupted: true,
        interruptionReason: 'left_not_detected',
      };
      changed = true;
      continue;
    }

    if (!isReturnEvent) {
      continue;
    }

    // 3. Return event occurred before leaving or immediately during external tab launch
    if (!entry.awayObserved) {
      if (elapsedTime >= LAUNCH_GRACE_MS && isDocumentVisible && hasWindowFocus) {
        nextTasks[task.id] = {
          ...entry,
          status: 'interrupted',
          interrupted: true,
          interruptionReason: 'left_not_detected',
        };
        changed = true;
      }
      continue;
    }

    // 4. User left the app and returned BEFORE the full 30-second requirement elapsed
    if (elapsedTime < entry.requiredDuration) {
      nextTasks[task.id] = {
        ...entry,
        status: 'interrupted',
        interrupted: true,
        interruptionReason: 'early_return',
      };
      changed = true;
      continue;
    }

    // 5. User left the app and returned AFTER the full 30-second period elapsed
    const verifiedEntry = {
      ...entry,
      status: 'completed',
      completed: true,
      interrupted: false,
      interruptionReason: null,
      verifiedAt: now,
    };
    nextTasks[task.id] = verifiedEntry;
    newlyVerified.push({ task, entry: verifiedEntry });
    changed = true;
  }

  return {
    nextState: changed ? { ...tasksState, tasks: nextTasks } : null,
    newlyVerified,
  };
}
