import {
  CHECKIN_REWARDS,
  getLocalCalendarDay,
} from '../constants/checkin.js';
import {
  CHEST_CONFIG,
  getSnakeDiamondRewardTenths,
} from '../config/tasks.js';
import {
  addChestEvent,
  normalizeChestState,
  syncChestWithTasks,
} from '../utils/dailyChest.js';
import {
  applyDiamondEatenToSession,
  createFreshSnakeSession,
  endSnakeSession,
} from '../utils/snakeProgression.js';
import {
  BROWSER_MICRO_SCALE,
  loadBrowserState,
  saveBrowserState,
} from './browserStorage.js';

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const BASE_MINING_RATE = 0.5;
const MINING_UPGRADE_COST = 50;
const MAX_MINING_LEVEL = 2;
const FREE_SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const PAID_SPIN_COST = 25;

// Exact weights matching SPIN_SEGMENTS in hooks/useSpinWheel.js
const DEMO_SPIN_SEGMENTS = [
  { amount: 5, weight: 17.5 },
  { amount: 50, weight: 5 },
  { amount: 10, weight: 15 },
  { amount: 15, weight: 20 },
  { amount: 100, weight: 1 },
  { amount: 10, weight: 15 },
  { amount: 25, weight: 9 },
  { amount: 5, weight: 17.5 },
];

export function toBrowserUnits(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * BROWSER_MICRO_SCALE);
}

export function fromBrowserUnits(units) {
  const num = Number(units);
  if (!Number.isFinite(num)) return 0;
  return Number((num / BROWSER_MICRO_SCALE).toFixed(6));
}

function getUtcDay(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

function createTxId(prefix = 'demo_tx') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildDemoUser(data) {
  return {
    id: data.demoUserId,
    telegramId: null,
    uniqueId: data.uniqueId,
    username: '',
    firstName: data.nickname || 'Demo Player',
    isAdmin: false, // Strictly non-admin in Browser Mode
    isDemo: true,
    balance: fromBrowserUnits(data.balanceUnits),
    balanceUnits: data.balanceUnits,
    coins: data.coins,
    adsWatched: data.adsWatched || 0,
    xp: data.xp || 0,
    level: data.level || 1,
    referralCode: data.referral?.referralCode || '',
    hasReferrer: Boolean(data.referral?.referredByCode),
    createdAt: data.createdAt,
  };
}

function appendTransaction(data, { type, source, amountUnits, desc, sessionKey = null, now = Date.now() }) {
  const tx = {
    id: createTxId(),
    type,
    source,
    amount: fromBrowserUnits(amountUnits),
    desc,
    sessionKey,
    date: new Date(now).toISOString(),
  };
  return [tx, ...(Array.isArray(data.transactions) ? data.transactions : [])].slice(0, 200);
}

function creditLocalUnits(data, { amountUnits, source, desc, sessionKey = null, now = Date.now() }) {
  const localToday = getLocalCalendarDay(new Date(now));
  const sameDay = data.dailyEarnedDate === localToday;
  const nextDailyEarnedUnits = (sameDay ? data.dailyEarnedUnits : 0) + amountUnits;

  return {
    ...data,
    balanceUnits: Math.max(0, data.balanceUnits + amountUnits),
    dailyEarnedDate: localToday,
    dailyEarnedUnits: nextDailyEarnedUnits,
    transactions: appendTransaction(data, {
      type: 'earn',
      source,
      amountUnits,
      desc,
      sessionKey,
      now,
    }),
  };
}

function debitLocalUnits(data, { amountUnits, source, desc, sessionKey = null, now = Date.now() }) {
  if (amountUnits <= 0 || data.balanceUnits < amountUnits) {
    return null;
  }
  return {
    ...data,
    balanceUnits: data.balanceUnits - amountUnits,
    transactions: appendTransaction(data, {
      type: 'spend',
      source,
      amountUnits,
      desc,
      sessionKey,
      now,
    }),
  };
}

function hasProcessedKey(data, key) {
  return Array.isArray(data.processedKeys) && data.processedKeys.includes(key);
}

function recordProcessedKey(data, key) {
  const current = Array.isArray(data.processedKeys) ? data.processedKeys : [];
  return [...current, key].slice(-150);
}

function pickWeightedDemoSpinIndex() {
  const scale = 10;
  const totalScaled = DEMO_SPIN_SEGMENTS.reduce(
    (sum, seg) => sum + Math.round(seg.weight * scale),
    0
  );
  const maxUnbiased = Math.floor(0x100000000 / totalScaled) * totalScaled;
  const buf = new Uint32Array(1);
  let rand;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    do {
      crypto.getRandomValues(buf);
      rand = buf[0];
    } while (rand >= maxUnbiased);
  } else {
    rand = Math.floor(Math.random() * maxUnbiased);
  }

  let roll = rand % totalScaled;
  for (let i = 0; i < DEMO_SPIN_SEGMENTS.length; i++) {
    roll -= Math.round(DEMO_SPIN_SEGMENTS[i].weight * scale);
    if (roll < 0) return i;
  }
  return 0;
}

export function browserBootstrap(now = Date.now()) {
  const data = loadBrowserState(now);
  return {
    ok: true,
    isDemo: true,
    user: buildDemoUser(data),
    balance: fromBrowserUnits(data.balanceUnits),
    dailyEarned: fromBrowserUnits(data.dailyEarnedUnits),
    dailyDate: data.dailyEarnedDate,
    checkIn: data.checkIn,
    spin: {
      lastFreeSpinAt: data.spin?.lastFreeSpinAt ?? null,
      totalSpins: data.spin?.totalSpins ?? 0,
    },
    mining: data.mining,
    tasks: data.tasks,
    chest: data.chest,
    games: data.games,
    transactions: data.transactions,
    settings: data.settings,
    withdrawals: [],
  };
}

export function browserGetBalance(now = Date.now()) {
  const data = loadBrowserState(now);
  return {
    ok: true,
    balance: fromBrowserUnits(data.balanceUnits),
    balanceUnits: data.balanceUnits,
    coins: data.coins,
    adsWatched: data.adsWatched,
    dailyEarned: fromBrowserUnits(data.dailyEarnedUnits),
    dailyDate: data.dailyEarnedDate,
  };
}

export function browserGetTransactions(now = Date.now()) {
  const data = loadBrowserState(now);
  return {
    ok: true,
    transactions: data.transactions,
  };
}

export function browserSaveSettings(nextSettings, now = Date.now()) {
  const data = loadBrowserState(now);
  const updated = saveBrowserState({
    ...data,
    settings: {
      ...data.settings,
      ...nextSettings,
    },
  });
  return updated.settings;
}

// ==========================================
// MINING (BROWSER DEMO)
// ==========================================

export function browserGetMiningStatus(now = Date.now()) {
  const data = loadBrowserState(now);
  const m = { ...data.mining };
  if (m.status === 'mining' && Number.isFinite(m.endTime) && now >= m.endTime && !m.claimed) {
    m.status = 'completed';
    const next = saveBrowserState({
      ...data,
      mining: m,
      miningRewardUnits: toBrowserUnits(
        BASE_MINING_RATE * (m.miningLevel >= 2 ? 2 : 1)
      ),
    });
    return { ok: true, mining: next.mining };
  }
  return { ok: true, mining: m };
}

export function browserStartMining(now = Date.now()) {
  const data = loadBrowserState(now);
  const current = data.mining;
  if (
    current.status === 'mining' ||
    (current.status === 'completed' && !current.claimed) ||
    (current.startTime && current.endTime && now < current.endTime && !current.claimed)
  ) {
    return {
      ok: false,
      error: 'MINING_ALREADY_ACTIVE',
      message: 'A mining session is already active or ready to claim.',
    };
  }

  const level = data.upgradeLevel || current.miningLevel || 1;
  const sessionId = createTxId('demo_mine');
  const nextMining = {
    sessionId,
    startTime: now,
    endTime: now + FOUR_HOURS_MS,
    duration: FOUR_HOURS_MS,
    miningRate: BASE_MINING_RATE,
    miningLevel: level,
    status: 'mining',
    claimed: false,
    lastClaimTimestamp: current.lastClaimTimestamp || null,
  };

  const next = saveBrowserState({
    ...data,
    miningStartTimestamp: now,
    miningRewardUnits: 0,
    mining: nextMining,
  });

  return { ok: true, mining: next.mining };
}

export function browserClaimMining(now = Date.now()) {
  const data = loadBrowserState(now);
  const current = data.mining;

  if (!current || !current.sessionId || current.claimed || current.status === 'idle' || current.status === 'claimed') {
    return {
      ok: false,
      error: 'NO_ACTIVE_MINING',
      message: 'No completed mining session available to claim.',
    };
  }

  if (!Number.isFinite(current.endTime) || now < current.endTime) {
    return {
      ok: false,
      error: 'MINING_IN_PROGRESS',
      message: 'Mining session is still running.',
    };
  }

  const claimKey = `mine_claim:${current.sessionId}`;
  if (hasProcessedKey(data, claimKey)) {
    return {
      ok: false,
      error: 'ALREADY_CLAIMED',
      message: 'This mining session was already claimed.',
    };
  }

  const level = current.miningLevel >= 2 ? 2 : 1;
  const rewardDiamonds = BASE_MINING_RATE * (level >= 2 ? 2 : 1);
  const rewardUnits = toBrowserUnits(rewardDiamonds);

  const credited = creditLocalUnits(data, {
    amountUnits: rewardUnits,
    source: 'mining',
    desc: `Mining Reward (Level ${level}) [Demo]`,
    sessionKey: current.sessionId,
    now,
  });

  const nextMining = {
    ...current,
    status: 'claimed',
    claimed: true,
    pendingReward: 0,
    lastClaimTimestamp: now,
  };

  const next = saveBrowserState({
    ...credited,
    miningRewardUnits: 0,
    mining: nextMining,
    processedKeys: recordProcessedKey(credited, claimKey),
  });

  return {
    ok: true,
    credited: rewardDiamonds,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
    dailyEarned: fromBrowserUnits(next.dailyEarnedUnits),
    mining: next.mining,
  };
}

export function browserUpgradeMining(now = Date.now()) {
  const data = loadBrowserState(now);
  const currentLevel = data.upgradeLevel || data.mining?.miningLevel || 1;
  if (currentLevel >= MAX_MINING_LEVEL) {
    return {
      ok: false,
      error: 'MAX_LEVEL_REACHED',
      message: 'Maximum mining level reached.',
    };
  }

  const costUnits = toBrowserUnits(MINING_UPGRADE_COST);
  const debited = debitLocalUnits(data, {
    amountUnits: costUnits,
    source: 'mining_upgrade',
    desc: `Upgrade Mining to Level ${currentLevel + 1} [Demo]`,
    now,
  });
  if (!debited) {
    return {
      ok: false,
      error: 'INSUFFICIENT_BALANCE',
      message: 'Not enough demo diamonds to upgrade.',
    };
  }

  const nextLevel = currentLevel + 1;
  const next = saveBrowserState({
    ...debited,
    upgradeLevel: nextLevel,
    mining: {
      ...debited.mining,
      miningLevel: nextLevel,
    },
  });

  return {
    ok: true,
    miningLevel: nextLevel,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
  };
}

// ==========================================
// DAILY CHECK-IN (BROWSER DEMO)
// ==========================================

export function browserClaimCheckIn(now = Date.now()) {
  const data = loadBrowserState(now);
  const localToday = getLocalCalendarDay(new Date(now));
  const checkIn = data.checkIn || { lastDate: null, streak: 0, claimedDays: [] };

  if (checkIn.lastDate === localToday) {
    return {
      ok: false,
      error: 'ALREADY_CLAIMED_TODAY',
      message: 'Daily check-in already claimed today.',
    };
  }

  const claimedDays = Array.isArray(checkIn.claimedDays) ? [...checkIn.claimedDays] : [];
  let nextDay = null;
  for (let d = 1; d <= CHECKIN_REWARDS.length; d++) {
    if (!claimedDays.includes(d)) {
      nextDay = d;
      break;
    }
  }

  if (nextDay === null) {
    return {
      ok: false,
      error: 'ALL_DAYS_CLAIMED',
      message: 'All 7 check-in rewards already claimed.',
    };
  }

  const checkinKey = `checkin:${localToday}:${nextDay}`;
  if (hasProcessedKey(data, checkinKey)) {
    return {
      ok: false,
      error: 'ALREADY_CLAIMED_TODAY',
      message: 'Daily check-in already claimed today.',
    };
  }

  const reward = CHECKIN_REWARDS[nextDay - 1];
  const rewardUnits = toBrowserUnits(reward);
  const nextCheckIn = {
    lastDate: localToday,
    streak: claimedDays.length + 1,
    claimedDays: [...claimedDays, nextDay].sort((a, b) => a - b),
  };

  const credited = creditLocalUnits(data, {
    amountUnits: rewardUnits,
    source: 'checkin',
    desc: `Daily Check-in Day ${nextDay} [Demo]`,
    sessionKey: localToday,
    now,
  });

  const next = saveBrowserState({
    ...credited,
    checkIn: nextCheckIn,
    processedKeys: recordProcessedKey(credited, checkinKey),
  });

  return {
    ok: true,
    claimedDay: nextDay,
    reward,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
    dailyEarned: fromBrowserUnits(next.dailyEarnedUnits),
    checkIn: next.checkIn,
  };
}

// ==========================================
// SPIN WHEEL (BROWSER DEMO)
// ==========================================

export function browserClaimSpin(idempotencyKey, _expectedSpinType = null, now = Date.now()) {
  const data = loadBrowserState(now);
  const safeKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim()
      : createTxId('demo_spin');

  const spinLockKey = `spin:${safeKey}`;
  if (hasProcessedKey(data, spinLockKey)) {
    return {
      ok: false,
      error: 'DUPLICATE_SPIN',
      message: 'This spin request was already processed.',
    };
  }

  const spinState = data.spin || { lastFreeSpinAt: null, totalSpins: 0, spinHistory: [] };
  const isFree =
    !spinState.lastFreeSpinAt || now - spinState.lastFreeSpinAt >= FREE_SPIN_COOLDOWN_MS;

  let workingData = data;
  if (!isFree) {
    const costUnits = toBrowserUnits(PAID_SPIN_COST);
    const debited = debitLocalUnits(data, {
      amountUnits: costUnits,
      source: 'spin_cost',
      desc: 'Paid Spin Wheel Entry [Demo]',
      sessionKey: safeKey,
      now,
    });
    if (!debited) {
      return {
        ok: false,
        error: 'INSUFFICIENT_BALANCE',
        message: 'Not enough diamonds',
      };
    }
    workingData = debited;
  }

  const winningIndex = pickWeightedDemoSpinIndex();
  const prize = DEMO_SPIN_SEGMENTS[winningIndex].amount;
  const prizeUnits = toBrowserUnits(prize);

  workingData = creditLocalUnits(workingData, {
    amountUnits: prizeUnits,
    source: 'spin',
    desc: `${isFree ? 'Free' : 'Paid'} Spin Reward (+${prize}) [Demo]`,
    sessionKey: safeKey,
    now,
  });

  const nextSpinState = {
    lastFreeSpinAt: isFree ? now : spinState.lastFreeSpinAt,
    totalSpins: (spinState.totalSpins || 0) + 1,
    spinHistory: [
      {
        id: safeKey,
        prize,
        spinType: isFree ? 'free' : 'paid',
        createdAt: now,
      },
      ...(Array.isArray(spinState.spinHistory) ? spinState.spinHistory : []),
    ].slice(0, 50),
  };

  const next = saveBrowserState({
    ...workingData,
    spin: nextSpinState,
    processedKeys: recordProcessedKey(workingData, spinLockKey),
  });

  return {
    ok: true,
    spinType: isFree ? 'free' : 'paid',
    winningIndex,
    prize,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
    dailyEarned: fromBrowserUnits(next.dailyEarnedUnits),
    spin: {
      lastFreeSpinAt: next.spin.lastFreeSpinAt,
      totalSpins: next.spin.totalSpins,
    },
  };
}

// ==========================================
// TASKS, SNAKE & ADSGRAM (BROWSER DEMO)
// ==========================================

export function browserGetTasksState(now = Date.now()) {
  const data = loadBrowserState(now);
  const todayUtc = getUtcDay(now);
  return {
    schemaVersion: 3,
    date: todayUtc,
    tasks: data.tasks,
    chest: normalizeChestState(data.chest, todayUtc),
  };
}

export function browserSaveTasksState(nextTasksState, now = Date.now()) {
  const data = loadBrowserState(now);
  const todayUtc = getUtcDay(now);
  const next = saveBrowserState({
    ...data,
    tasks: {
      date: todayUtc,
      ...nextTasksState.tasks,
    },
    chest: normalizeChestState(nextTasksState.chest, todayUtc),
  });
  return {
    schemaVersion: 3,
    date: todayUtc,
    tasks: next.tasks,
    chest: next.chest,
  };
}

export function browserVerifyLinkReward(task, entry, now = Date.now()) {
  const data = loadBrowserState(now);
  const todayUtc = getUtcDay(now);
  const sid = entry?.sessionId || createTxId('lv');
  const linkKey = `link:${task.id}:${todayUtc}`;

  if (hasProcessedKey(data, linkKey) || data.tasks?.[task.id]?.rewardClaimed) {
    return {
      ok: false,
      error: 'ALREADY_CLAIMED',
      message: 'Link task reward already claimed today.',
    };
  }

  const rewardUnits = toBrowserUnits(task.reward);
  const credited = creditLocalUnits(data, {
    amountUnits: rewardUnits,
    source: 'task',
    desc: `${task.title} [Demo]`,
    sessionKey: sid,
    now,
  });

  const nextTasks = {
    ...credited.tasks,
    date: todayUtc,
    [task.id]: {
      ...entry,
      status: 'completed',
      completed: true,
      rewardClaimed: true,
      interrupted: false,
      verifiedAt: now,
    },
  };
  const nextChest = syncChestWithTasks(credited.chest, { tasks: nextTasks }, todayUtc);

  const next = saveBrowserState({
    ...credited,
    tasks: nextTasks,
    chest: nextChest,
    processedKeys: recordProcessedKey(credited, linkKey),
  });

  return {
    ok: true,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
    dailyEarned: fromBrowserUnits(next.dailyEarnedUnits),
    taskState: {
      schemaVersion: 3,
      date: todayUtc,
      tasks: next.tasks,
      chest: next.chest,
    },
  };
}

export function browserCreditWatchedAd(task, nonce, now = Date.now()) {
  const data = loadBrowserState(now);
  const todayUtc = getUtcDay(now);
  const currentWatched = Number(data.tasks?.[task.id]?.watched || 0);
  if (currentWatched >= task.maxPerDay) {
    return {
      ok: false,
      error: 'DAILY_AD_LIMIT',
      message: 'Daily ad limit reached.',
    };
  }

  const adKey = `ad:${todayUtc}:${nonce || createTxId('ad')}`;
  if (hasProcessedKey(data, adKey)) {
    return {
      ok: false,
      error: 'DUPLICATE_AD_REWARD',
      message: 'Ad reward already credited.',
    };
  }

  const nextWatched = currentWatched + 1;
  const rewardUnits = toBrowserUnits(task.rewardPerAd);
  const credited = creditLocalUnits(data, {
    amountUnits: rewardUnits,
    source: 'task',
    desc: `Watched Rewarded Ad (${nextWatched}/${task.maxPerDay}) [Demo]`,
    sessionKey: adKey,
    now,
  });

  const nextTasks = {
    ...credited.tasks,
    date: todayUtc,
    [task.id]: { watched: nextWatched },
  };
  const nextChest = syncChestWithTasks(credited.chest, { tasks: nextTasks }, todayUtc);

  const next = saveBrowserState({
    ...credited,
    adsWatched: (credited.adsWatched || 0) + 1,
    tasks: nextTasks,
    chest: nextChest,
    processedKeys: recordProcessedKey(credited, adKey),
  });

  return {
    ok: true,
    watchedToday: nextWatched,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
    dailyEarned: fromBrowserUnits(next.dailyEarnedUnits),
    taskState: {
      schemaVersion: 3,
      date: todayUtc,
      tasks: next.tasks,
      chest: next.chest,
    },
  };
}

export function browserStartSnakeSession(snakeTask, sessionId, now = Date.now()) {
  const data = loadBrowserState(now);
  const todayUtc = getUtcDay(now);
  const fresh = createFreshSnakeSession(now, sessionId);

  const next = saveBrowserState({
    ...data,
    tasks: {
      ...data.tasks,
      date: todayUtc,
      [snakeTask.id]: fresh,
    },
  });

  return {
    fresh,
    taskState: {
      schemaVersion: 3,
      date: todayUtc,
      tasks: next.tasks,
      chest: normalizeChestState(next.chest, todayUtc),
    },
  };
}

export function browserRecordSnakeDiamond(snakeTask, sessionKey, now = Date.now()) {
  const data = loadBrowserState(now);
  const todayUtc = getUtcDay(now);
  const existing = data.tasks?.[snakeTask.id];
  const baseSession =
    existing && existing.currentGameSessionId === sessionKey
      ? existing
      : createFreshSnakeSession(now, sessionKey);

  if (existing && (existing.claimedMode || hasProcessedKey(data, `snake_claim:${sessionKey}`))) {
    return {
      credited: false,
      eaten: baseSession.currentGameDiamondsEaten,
      rewardTenths: 0,
      nextRewardTenths: getSnakeDiamondRewardTenths(baseSession.currentGameDiamondsEaten),
    };
  }

  const applied = applyDiamondEatenToSession(baseSession, now);
  const eventIndex = applied.session.currentGameDiamondsEaten;
  const snakeEventKey = `snake:${sessionKey}:${eventIndex}`;
  if (hasProcessedKey(data, snakeEventKey)) {
    return {
      credited: false,
      eaten: baseSession.currentGameDiamondsEaten,
      rewardTenths: getSnakeDiamondRewardTenths(baseSession.currentGameDiamondsEaten),
      nextRewardTenths: getSnakeDiamondRewardTenths(baseSession.currentGameDiamondsEaten),
    };
  }

  // Accumulate pending session units cleanly — paid out once at Game Over via browserClaimSnakeSession
  const rewardUnits = applied.earnedTenths * 100_000;
  const prevPendingUnits = Number(baseSession.pendingRewardUnits || 0);
  const nextPendingUnits = prevPendingUnits + rewardUnits;
  const nextSession = {
    ...applied.session,
    pendingRewardUnits: nextPendingUnits,
    claimedMode: null,
  };

  const nextTasks = {
    ...data.tasks,
    date: todayUtc,
    [snakeTask.id]: nextSession,
  };

  const prevHigh = Number(data.games?.snake?.highScore || 0);
  const next = saveBrowserState({
    ...data,
    tasks: nextTasks,
    games: {
      ...data.games,
      snake: {
        highScore: Math.max(prevHigh, eventIndex),
        totalEaten: Number(data.games?.snake?.totalEaten || 0) + 1,
      },
    },
    processedKeys: recordProcessedKey(data, snakeEventKey),
  });

  return {
    credited: true,
    eaten: nextSession.currentGameDiamondsEaten,
    rewardTenths: applied.earnedTenths,
    nextRewardTenths: applied.nextRewardTenths,
    pendingTotalUnits: nextPendingUnits,
    pendingTotal: fromBrowserUnits(nextPendingUnits),
    session: nextSession,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
    dailyEarned: fromBrowserUnits(next.dailyEarnedUnits),
    taskState: {
      schemaVersion: 3,
      date: todayUtc,
      tasks: next.tasks,
      chest: normalizeChestState(next.chest, todayUtc),
    },
  };
}

export function browserClaimSnakeSession(snakeTask, sessionKey, mode = 'normal', now = Date.now()) {
  if (mode !== 'normal' && mode !== 'x2') {
    return { ok: false, error: 'INVALID_CLAIM_MODE', message: 'Invalid claim mode.' };
  }

  const data = loadBrowserState(now);
  const todayUtc = getUtcDay(now);
  const claimKey = `snake_claim:${sessionKey}`;
  if (hasProcessedKey(data, claimKey)) {
    return { ok: false, error: 'ALREADY_CLAIMED', message: 'This Snake session was already claimed.' };
  }

  const existing = data.tasks?.[snakeTask.id];
  if (!existing || existing.currentGameSessionId !== sessionKey) {
    return { ok: false, error: 'SESSION_NOT_FOUND', message: 'Snake session not found.' };
  }
  if (existing.claimedMode) {
    return { ok: false, error: 'ALREADY_CLAIMED', message: 'This Snake session was already claimed.' };
  }

  const eatenCount = Number(existing.currentGameDiamondsEaten || 0);
  if (eatenCount <= 0) {
    return { ok: false, error: 'NO_REWARD', message: 'No collected diamonds in this Snake session.' };
  }

  let recomputedUnits = 0;
  const clamped = Math.min(eatenCount, 500);
  for (let i = 0; i < clamped; i++) {
    recomputedUnits += getSnakeDiamondRewardTenths(i) * 100_000;
  }
  const baseUnits = Math.min(
    recomputedUnits,
    Number(existing.pendingRewardUnits || 0) > 0 ? Number(existing.pendingRewardUnits) : recomputedUnits
  );
  const payoutUnits = mode === 'x2' ? baseUnits * 2 : baseUnits;
  const payoutDiamonds = fromBrowserUnits(payoutUnits);

  const credited = creditLocalUnits(data, {
    amountUnits: payoutUnits,
    source: 'game',
    desc:
      mode === 'x2'
        ? `Snake Game x2 Reward (${payoutDiamonds} diamonds) [Demo]`
        : `Snake Game Reward (${payoutDiamonds} diamonds) [Demo]`,
    sessionKey,
    now,
  });

  const nextTasks = {
    ...credited.tasks,
    date: todayUtc,
    [snakeTask.id]: {
      ...existing,
      currentGameStatus: 'claimed',
      claimedMode: mode,
      pendingRewardUnits: 0,
    },
  };
  const nextChest = addChestEvent(
    credited.chest,
    `snake:${snakeTask.id}:${todayUtc}`,
    todayUtc
  );

  const next = saveBrowserState({
    ...credited,
    tasks: nextTasks,
    chest: nextChest,
    processedKeys: recordProcessedKey(credited, claimKey),
  });

  return {
    ok: true,
    sessionId: sessionKey,
    mode,
    baseReward: fromBrowserUnits(baseUnits),
    payout: payoutDiamonds,
    payoutUnits,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
    dailyEarned: fromBrowserUnits(next.dailyEarnedUnits),
    taskState: {
      schemaVersion: 3,
      date: todayUtc,
      tasks: next.tasks,
      chest: next.chest,
    },
  };
}

export function browserCompleteSnakeSession(snakeTask, sessionKey, status = 'gameover', now = Date.now()) {
  const data = loadBrowserState(now);
  const todayUtc = getUtcDay(now);
  const existing = data.tasks?.[snakeTask.id];
  const targetSession =
    existing && existing.currentGameSessionId === sessionKey
      ? existing
      : createFreshSnakeSession(now, sessionKey);
  const ended = endSnakeSession(targetSession, status, now);

  const next = saveBrowserState({
    ...data,
    tasks: {
      ...data.tasks,
      date: todayUtc,
      [snakeTask.id]: ended,
    },
  });

  return {
    schemaVersion: 3,
    date: todayUtc,
    tasks: next.tasks,
    chest: normalizeChestState(next.chest, todayUtc),
  };
}

export function browserClaimDailyChest(now = Date.now()) {
  const data = loadBrowserState(now);
  const todayUtc = getUtcDay(now);
  const currentChest = normalizeChestState(data.chest, todayUtc);
  const chestKey = `chest:${todayUtc}`;

  if (
    currentChest.claimed ||
    hasProcessedKey(data, chestKey) ||
    currentChest.completedCount < CHEST_CONFIG.targetTasks
  ) {
    return {
      ok: false,
      error: 'CHEST_UNAVAILABLE',
      message: `Complete all ${CHEST_CONFIG.targetTasks} required tasks to unlock today’s bonus.`,
    };
  }

  const rewardUnits = toBrowserUnits(CHEST_CONFIG.reward);
  const credited = creditLocalUnits(data, {
    amountUnits: rewardUnits,
    source: 'task',
    desc: 'Daily Task Completion Bonus (+10) [Demo]',
    sessionKey: chestKey,
    now,
  });

  const claimedChest = {
    ...currentChest,
    completedCount: CHEST_CONFIG.targetTasks,
    unlocked: false,
    claimed: true,
    claimedAt: now,
  };

  const next = saveBrowserState({
    ...credited,
    chest: claimedChest,
    processedKeys: recordProcessedKey(credited, chestKey),
  });

  return {
    ok: true,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
    dailyEarned: fromBrowserUnits(next.dailyEarnedUnits),
    taskState: {
      schemaVersion: 3,
      date: todayUtc,
      tasks: next.tasks,
      chest: next.chest,
    },
  };
}

// ==========================================
// GAMES PAGE RPS (BROWSER DEMO ONLY)
// ==========================================

export function browserRecordGameReward(amount, source = 'game', desc = 'Game Reward', now = Date.now()) {
  const safeAmount = Number(amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0 || safeAmount > 100) {
    return { success: false, reason: 'invalid_amount' };
  }
  const data = loadBrowserState(now);
  const rewardUnits = toBrowserUnits(safeAmount);
  const credited = creditLocalUnits(data, {
    amountUnits: rewardUnits,
    source,
    desc: `${desc} [Demo]`,
    now,
  });

  const isWin = /win/i.test(desc);
  const isDraw = /draw/i.test(desc);
  const prevRps = credited.games?.rps || { played: 0, wins: 0, draws: 0, losses: 0 };

  const next = saveBrowserState({
    ...credited,
    games: {
      ...credited.games,
      rps: {
        played: prevRps.played + 1,
        wins: prevRps.wins + (isWin ? 1 : 0),
        draws: prevRps.draws + (isDraw ? 1 : 0),
        losses: prevRps.losses + (!isWin && !isDraw ? 1 : 0),
      },
    },
  });

  return {
    success: true,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
    dailyEarned: fromBrowserUnits(next.dailyEarnedUnits),
    transactions: next.transactions,
  };
}

// ==========================================
// WALLET DEMO TRANSFER (NO REAL D1 WRITES)
// ==========================================

const DEMO_DIRECTORY_USERS = [
  { uniqueId: '1002003001', name: 'Aarav', avatarId: 'leaf_1' },
  { uniqueId: '1002003002', name: 'Priya', avatarId: 'leaf_2' },
  { uniqueId: '1002003099', name: 'Rohan', avatarId: 'crown_1' },
  { uniqueId: '9001001122', name: 'Meera', avatarId: 'gem_1' },
  { uniqueId: '9001002233', name: 'Kabir', avatarId: 'leaf_3' },
  { uniqueId: '5550001122', name: 'Ananya', avatarId: 'leaf_4' },
];

function createDemoTransferId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = 'TR';
  for (let i = 0; i < 10; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function browserSearchDemoRecipients(query, now = Date.now()) {
  const data = loadBrowserState(now);
  const clean = typeof query === 'string' ? query.trim() : '';
  if (!/^\d{3,20}$/.test(clean)) {
    return {
      ok: false,
      status: 400,
      error: 'QUERY_TOO_SHORT',
      message: 'Enter at least 3 digits to search.',
    };
  }

  const matches = DEMO_DIRECTORY_USERS.filter(
    (u) => u.uniqueId !== data.uniqueId && u.uniqueId.startsWith(clean)
  );
  // Allow any 6-20 digit non-self ID typed in demo mode to appear cleanly if not already listed
  if (/^\d{6,20}$/.test(clean) && clean !== data.uniqueId && !matches.some((m) => m.uniqueId === clean)) {
    const masked = `${clean.slice(0, 2)}****${clean.slice(-2)}`;
    matches.unshift({
      uniqueId: clean,
      name: `Demo Player (${masked})`,
      avatarId: 'leaf_1',
    });
  }

  matches.sort((a, b) => {
    if (a.uniqueId === clean && b.uniqueId !== clean) return -1;
    if (b.uniqueId === clean && a.uniqueId !== clean) return 1;
    return a.uniqueId.localeCompare(b.uniqueId);
  });

  return {
    ok: true,
    results: matches.slice(0, 10),
  };
}

export function browserLookupDemoRecipient(uniqueId, now = Date.now()) {
  const data = loadBrowserState(now);
  const clean = typeof uniqueId === 'string' ? uniqueId.trim() : '';
  if (!/^\d{6,20}$/.test(clean)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_RECIPIENT_ID',
      message: 'Unique ID must be 6 to 20 digits.',
    };
  }
  if (clean === data.uniqueId) {
    return {
      ok: false,
      status: 400,
      error: 'SELF_TRANSFER_NOT_ALLOWED',
      message: 'You cannot send diamonds to your own wallet.',
    };
  }

  const found = DEMO_DIRECTORY_USERS.find((u) => u.uniqueId === clean);
  const maskedUniqueId = `${clean.slice(0, 2)}****${clean.slice(-2)}`;
  const name = found?.name || `Demo Wallet (${maskedUniqueId})`;
  return {
    ok: true,
    recipient: {
      uniqueId: clean,
      maskedUniqueId,
      name,
      nickname: name,
      avatarId: found?.avatarId || 'leaf_1',
      isDemo: true,
    },
  };
}

export function browserGetDemoTransferStatus(requestId, now = Date.now()) {
  const data = loadBrowserState(now);
  const cleanReq = typeof requestId === 'string' ? requestId.trim() : '';
  const stored = cleanReq ? data.demoTransferReceipts?.[cleanReq] : null;
  if (!stored) {
    return {
      ok: false,
      status: 404,
      error: 'TRANSFER_NOT_FOUND',
      message: 'Transfer not found for this request.',
    };
  }
  return {
    ...stored,
    status: 'completed',
    balance: fromBrowserUnits(data.balanceUnits),
    balanceUnits: data.balanceUnits,
  };
}

export function browserTransferDiamonds(
  { recipientUniqueId, amount, idempotencyKey, requestId },
  now = Date.now()
) {
  const data = loadBrowserState(now);
  const cleanRecipient = typeof recipientUniqueId === 'string' ? recipientUniqueId.trim() : '';
  if (!/^\d{6,20}$/.test(cleanRecipient)) {
    return {
      ok: false,
      error: 'INVALID_RECIPIENT',
      message: 'Enter a valid recipient Unique ID.',
    };
  }
  if (cleanRecipient === data.uniqueId) {
    return {
      ok: false,
      error: 'SELF_TRANSFER',
      message: 'You cannot send diamonds to your own wallet.',
    };
  }

  const rawReqId = String(requestId || idempotencyKey || createTxId('tr')).trim();
  const existingReceipt = data.demoTransferReceipts?.[rawReqId];
  if (existingReceipt) {
    return {
      ...existingReceipt,
      status: 'completed',
      idempotentReplay: true,
      balance: fromBrowserUnits(data.balanceUnits),
      balanceUnits: data.balanceUnits,
    };
  }

  const transferKey = `demo_transfer:${rawReqId}`;
  if (hasProcessedKey(data, transferKey)) {
    return {
      ok: false,
      error: 'DUPLICATE_TRANSFER',
      message: 'This demo transfer was already processed.',
    };
  }

  const rawAmt = typeof amount === 'number' ? String(amount) : String(amount || '').trim();
  if (!/^\d{1,10}$/.test(rawAmt)) {
    return {
      ok: false,
      error: 'INVALID_AMOUNT',
      message: 'Enter a valid whole number of diamonds.',
    };
  }
  const wholeAmt = Number(rawAmt);
  if (wholeAmt > 1_000_000) {
    return {
      ok: false,
      error: 'ABOVE_MAXIMUM',
      message: 'Maximum transfer is 1,000,000 diamonds.',
    };
  }
  const amountUnits = toBrowserUnits(wholeAmt);
  if (amountUnits < BROWSER_MICRO_SCALE) {
    return {
      ok: false,
      error: 'AMOUNT_TOO_LOW',
      message: 'Minimum transfer amount is 1 Diamond.',
    };
  }
  if (amountUnits > data.balanceUnits) {
    return {
      ok: false,
      error: 'INSUFFICIENT_BALANCE',
      message: 'Insufficient demo balance.',
    };
  }

  const directoryMatch = DEMO_DIRECTORY_USERS.find((u) => u.uniqueId === cleanRecipient);
  const maskedUniqueId = `${cleanRecipient.slice(0, 2)}****${cleanRecipient.slice(-2)}`;
  const recipientName = directoryMatch?.name || `Demo Wallet (${maskedUniqueId})`;
  const transactionId = createDemoTransferId();

  const debited = debitLocalUnits(data, {
    amountUnits,
    source: 'transfer_out',
    desc: `Sent to ${recipientName}`,
    sessionKey: transactionId,
    now,
  });

  const receiptPayload = {
    ok: true,
    isDemo: true,
    status: 'completed',
    transferId: transactionId,
    transactionId,
    requestId: rawReqId,
    amount: fromBrowserUnits(amountUnits),
    amountUnits,
    createdAt: now,
    recipient: {
      uniqueId: cleanRecipient,
      maskedUniqueId,
      name: recipientName,
      nickname: recipientName,
      avatarId: directoryMatch?.avatarId || 'leaf_1',
    },
  };

  const next = saveBrowserState({
    ...debited,
    processedKeys: recordProcessedKey(debited, transferKey),
    demoTransferReceipts: {
      ...(debited.demoTransferReceipts || {}),
      [rawReqId]: receiptPayload,
    },
  });

  return {
    ...receiptPayload,
    balance: fromBrowserUnits(next.balanceUnits),
    balanceUnits: next.balanceUnits,
    transactions: next.transactions,
  };
}

// ==========================================
// REFERRAL (BROWSER DEMO ONLY)
// ==========================================

export function browserGetReferralOverview(now = Date.now()) {
  const data = loadBrowserState(now);
  const code = data.referral?.referralCode || '';
  const origin =
    typeof window !== 'undefined' && window.location && window.location.origin
      ? window.location.origin
      : 'https://reward-play.pages.dev';
  const items = Array.isArray(data.referral?.invitedDemos) ? data.referral.invitedDemos : [];

  return {
    ok: true,
    isDemo: true,
    referralCode: code,
    botUsername: 'DemoBrowserMode',
    referralLink: `${origin}/?demoRef=ref_${code}`,
    rewardPerReferral: 10,
    hasReferrer: Boolean(data.referral?.referredByCode),
    stats: {
      totalReferrals: items.length,
      successfulReferrals: items.length,
      diamondsEarned: fromBrowserUnits(data.referral?.totalEarnedUnits || 0),
    },
    referrals: items,
  };
}

export function browserApplyReferralCode(rawCode, now = Date.now()) {
  const data = loadBrowserState(now);
  const cleaned =
    typeof rawCode === 'string'
      ? rawCode.trim().toUpperCase().replace(/^REF_/, '')
      : '';

  if (!/^RP[A-Z0-9]{8}$/.test(cleaned)) {
    return {
      ok: false,
      error: 'INVALID_REFERRAL_CODE',
      message: 'Enter a valid referral code (format: RPXXXXXXXX).',
    };
  }
  if (cleaned === data.referral?.referralCode) {
    return {
      ok: false,
      error: 'SELF_REFERRAL',
      message: 'You cannot apply your own demo referral code.',
    };
  }
  if (data.referral?.referredByCode) {
    return {
      ok: false,
      error: 'ALREADY_REFERRED',
      message: 'A demo referral code is already connected in Browser Demo Mode.',
    };
  }

  const next = saveBrowserState({
    ...data,
    referral: {
      ...data.referral,
      referredByCode: cleaned,
    },
  });

  return {
    ok: true,
    isDemo: true,
    referralCode: cleaned,
    inviterNickname: 'Demo Partner',
    rewardGrantedToInviter: 0, // Strictly local demo state — never awards real balances or DB rows
    hasReferrer: true,
    userReferralCode: next.referral.referralCode,
  };
}

export function browserCreditGameReward({
  amountDiamonds,
  source = 'game_reward',
  description = 'Game reward',
  idempotencyKey = '',
  sessionKey = null,
}) {
  const now = Date.now();
  const data = loadBrowserState(now);
  if (idempotencyKey && hasProcessedKey(data, idempotencyKey)) {
    return {
      ok: true,
      alreadyProcessed: true,
      balance: fromBrowserUnits(data.balanceUnits),
      balanceUnits: data.balanceUnits,
    };
  }
  const amountUnits = toBrowserUnits(amountDiamonds);
  if (amountUnits <= 0) {
    return {
      ok: true,
      credited: 0,
      balance: fromBrowserUnits(data.balanceUnits),
      balanceUnits: data.balanceUnits,
    };
  }
  let next = creditLocalUnits(data, {
    amountUnits,
    source,
    desc: description,
    sessionKey,
    now,
  });
  if (idempotencyKey) {
    next = {
      ...next,
      processedKeys: recordProcessedKey(next, idempotencyKey),
    };
  }
  const saved = saveBrowserState(next);
  return {
    ok: true,
    credited: fromBrowserUnits(amountUnits),
    creditedUnits: amountUnits,
    balance: fromBrowserUnits(saved.balanceUnits),
    balanceUnits: saved.balanceUnits,
  };
}
