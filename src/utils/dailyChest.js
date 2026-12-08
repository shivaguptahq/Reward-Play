import { CHEST_CONFIG } from '../config/tasks.js';
import { getLocalCalendarDay } from '../constants/checkin.js';

export const CHEST_STORAGE_KEY = 'rp_daily_chest';

export function createDefaultChestState(today = getLocalCalendarDay()) {
  return {
    date: today,
    completedCount: 0,
    targetCount: CHEST_CONFIG.targetTasks,
    rewardAmount: CHEST_CONFIG.reward,
    unlocked: false,
    claimed: false,
    claimedAt: null,
    countedEventIds: [],
  };
}

export function normalizeChestState(raw, today = getLocalCalendarDay()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.date !== today) {
    return createDefaultChestState(today);
  }

  const countedEventIds = Array.isArray(raw.countedEventIds)
    ? Array.from(new Set(raw.countedEventIds.filter((id) => typeof id === 'string' && id.length > 0)))
    : [];

  const completedCount = Math.min(CHEST_CONFIG.targetTasks, countedEventIds.length);
  const claimed = Boolean(raw.claimed) && completedCount >= CHEST_CONFIG.targetTasks;
  const unlocked = completedCount >= CHEST_CONFIG.targetTasks && !claimed;

  return {
    date: today,
    completedCount,
    targetCount: CHEST_CONFIG.targetTasks,
    rewardAmount: CHEST_CONFIG.reward,
    unlocked,
    claimed,
    claimedAt: claimed && Number.isFinite(raw.claimedAt) ? raw.claimedAt : null,
    countedEventIds,
  };
}

/**
 * Reconciles unique eligible task completions for `today` into `chestState`.
 * Only counts genuinely verified links, genuinely completed ads, and at most one Snake session today.
 */
export function syncChestWithTasks(chestState, tasksState, today = getLocalCalendarDay()) {
  const base = normalizeChestState(chestState, today);
  const tasks = tasksState && tasksState.tasks ? tasksState.tasks : {};
  const nextIds = new Set(base.countedEventIds);
  let added = false;

  // 1. Completed verified Open Link tasks (deduplicated per task per day)
  for (const [taskId, entry] of Object.entries(tasks)) {
    if (
      entry &&
      typeof entry === 'object' &&
      'requiredDuration' in entry &&
      (entry.completed || entry.rewardClaimed) &&
      !entry.interrupted
    ) {
      const eventId = `link:${taskId}:${today}`;
      if (!nextIds.has(eventId) && nextIds.size < CHEST_CONFIG.targetTasks) {
        nextIds.add(eventId);
        added = true;
      }
    }
  }

  // 2. Genuinely completed ad watches today (each 1..maxPerDay counts once cleanly)
  const watchEntry = tasks.watch_ads;
  if (watchEntry && Number.isInteger(watchEntry.watched) && watchEntry.watched > 0) {
    for (let i = 1; i <= watchEntry.watched; i++) {
      const eventId = `ad:watch_ads:${today}:${i}`;
      if (!nextIds.has(eventId) && nextIds.size < CHEST_CONFIG.targetTasks) {
        nextIds.add(eventId);
        added = true;
      }
    }
  }

  // Note: Play Game completion event (`snake:play_snake:<today>`) is added explicitly on actual gameplay/session earn,
  // never retroactively across days from lifetime totalDiamondsEaten!
  if (!added) {
    return base;
  }

  return normalizeChestState(
    {
      ...base,
      countedEventIds: Array.from(nextIds),
    },
    today
  );
}

export function addChestEvent(chestState, eventId, today = getLocalCalendarDay()) {
  const base = normalizeChestState(chestState, today);
  if (!eventId || base.claimed || base.countedEventIds.includes(eventId)) {
    return base;
  }
  if (base.countedEventIds.length >= CHEST_CONFIG.targetTasks) {
    return base;
  }

  return normalizeChestState(
    {
      ...base,
      countedEventIds: [...base.countedEventIds, eventId],
    },
    today
  );
}

export function persistChestState(chestState) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CHEST_STORAGE_KEY, JSON.stringify(chestState));
    }
  } catch {
    // Ignore storage write errors cleanly
  }
}
