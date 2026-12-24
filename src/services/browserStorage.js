import { getLocalCalendarDay } from '../constants/checkin.js';
import { TASKS_CONFIG } from '../config/tasks.js';
import { createFreshSnakeSession, normalizeSnakeSession } from '../utils/snakeProgression.js';
import {
  createDefaultLinkVerificationEntry,
  normalizeLinkVerificationEntry,
} from '../utils/linkVerification.js';
import {
  createDefaultChestState,
  normalizeChestState,
  syncChestWithTasks,
} from '../utils/dailyChest.js';

export const BROWSER_STORAGE_KEY = 'reward_play_browser_v1';
export const BROWSER_STORAGE_VERSION = 1;
export const BROWSER_MICRO_SCALE = 1_000_000;

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const BASE_MINING_RATE = 0.5;
const REFERRAL_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

let memoryFallbackRaw = null;

function getUtcDay(date = new Date()) {
  const safe = date instanceof Date ? date : new Date(date);
  return safe.toISOString().slice(0, 10);
}

function getCryptoRandomBytes(len) {
  const bytes = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    return bytes;
  }
  for (let i = 0; i < len; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function createDemoUserId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `demo_${crypto.randomUUID()}`;
  }
  const bytes = getCryptoRandomBytes(16);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `demo_${hex}`;
}

function createDemoUniqueId() {
  const bytes = getCryptoRandomBytes(8);
  let digits = '90';
  for (let i = 0; i < 8; i++) {
    digits += String(bytes[i] % 10);
  }
  return digits;
}

function createDemoReferralCode() {
  const bytes = getCryptoRandomBytes(8);
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += REFERRAL_ALPHABET[bytes[i] % REFERRAL_ALPHABET.length];
  }
  return `RP${suffix}`;
}

function createDefaultTasksMap(todayUtc) {
  const map = { date: todayUtc };
  for (const task of TASKS_CONFIG) {
    if (task.type === 'snake') {
      map[task.id] = createFreshSnakeSession();
    } else if (task.type === 'link') {
      map[task.id] = createDefaultLinkVerificationEntry(task);
    } else if (task.type === 'ad') {
      map[task.id] = { watched: 0 };
    }
  }
  return map;
}

export function createDefaultBrowserState(now = Date.now()) {
  const todayUtc = getUtcDay(new Date(now));
  const createdAt = new Date(now).toISOString();
  const tasks = createDefaultTasksMap(todayUtc);

  return {
    version: BROWSER_STORAGE_VERSION,
    demoUserId: createDemoUserId(),
    nickname: 'Demo Player',
    uniqueId: createDemoUniqueId(),
    balanceUnits: 0,
    coins: 0,
    adsWatched: 0,
    xp: 0,
    level: 1,
    createdAt,
    dailyEarnedDate: getLocalCalendarDay(new Date(now)),
    dailyEarnedUnits: 0,
    upgradeLevel: 1,
    miningStartTimestamp: null,
    miningRewardUnits: 0,
    mining: {
      sessionId: null,
      startTime: null,
      endTime: null,
      duration: FOUR_HOURS_MS,
      miningRate: BASE_MINING_RATE,
      miningLevel: 1,
      status: 'idle',
      claimed: false,
      lastClaimTimestamp: null,
    },
    checkIn: {
      lastDate: null,
      streak: 0,
      claimedDays: [],
    },
    spin: {
      lastFreeSpinAt: null,
      totalSpins: 0,
      spinHistory: [],
    },
    tasks,
    chest: createDefaultChestState(todayUtc),
    games: {
      rps: { played: 0, wins: 0, draws: 0, losses: 0 },
      snake: { highScore: 0, totalEaten: 0 },
    },
    transactions: [],
    referral: {
      referralCode: createDemoReferralCode(),
      referredByCode: null,
      invitedDemos: [],
      totalEarnedUnits: 0,
    },
    settings: {
      sound: true,
      animations: true,
      notifications: true,
      theme: 'dark',
    },
    processedKeys: [],
    demoTransferReceipts: {},
  };
}

function sanitizeTasksMap(rawTasks, todayUtc) {
  if (!rawTasks || typeof rawTasks !== 'object' || Array.isArray(rawTasks) || rawTasks.date !== todayUtc) {
    return createDefaultTasksMap(todayUtc);
  }
  const next = { date: todayUtc };
  for (const task of TASKS_CONFIG) {
    const raw = rawTasks[task.id];
    if (task.type === 'snake') {
      next[task.id] = normalizeSnakeSession(raw);
    } else if (task.type === 'link') {
      next[task.id] = normalizeLinkVerificationEntry(task, raw);
    } else if (task.type === 'ad') {
      const watched =
        raw && Number.isInteger(raw.watched) && raw.watched >= 0
          ? Math.min(raw.watched, task.maxPerDay)
          : 0;
      next[task.id] = { watched };
    }
  }
  return next;
}

export function migrateBrowserState(raw, now = Date.now()) {
  const defaults = createDefaultBrowserState(now);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }

  const todayUtc = getUtcDay(new Date(now));
  const localToday = getLocalCalendarDay(new Date(now));

  const upgradeLevel =
    Number.isInteger(raw.upgradeLevel) && raw.upgradeLevel >= 1 && raw.upgradeLevel <= 2
      ? raw.upgradeLevel
      : Number.isInteger(raw.mining?.miningLevel) && raw.mining.miningLevel >= 1 && raw.mining.miningLevel <= 2
      ? raw.mining.miningLevel
      : 1;

  const rawMining = raw.mining && typeof raw.mining === 'object' ? raw.mining : {};
  const mining = {
    sessionId: typeof rawMining.sessionId === 'string' ? rawMining.sessionId : null,
    startTime:
      Number.isFinite(rawMining.startTime) && rawMining.startTime > 0 ? rawMining.startTime : null,
    endTime: Number.isFinite(rawMining.endTime) && rawMining.endTime > 0 ? rawMining.endTime : null,
    duration:
      Number.isFinite(rawMining.duration) && rawMining.duration > 0
        ? rawMining.duration
        : FOUR_HOURS_MS,
    miningRate:
      Number.isFinite(rawMining.miningRate) && rawMining.miningRate > 0
        ? rawMining.miningRate
        : BASE_MINING_RATE,
    miningLevel: upgradeLevel,
    status:
      rawMining.status === 'mining' ||
      rawMining.status === 'completed' ||
      rawMining.status === 'claimed'
        ? rawMining.status
        : 'idle',
    claimed: Boolean(rawMining.claimed),
    lastClaimTimestamp:
      Number.isFinite(rawMining.lastClaimTimestamp) && rawMining.lastClaimTimestamp > 0
        ? rawMining.lastClaimTimestamp
        : null,
  };

  const rawCheckIn = raw.checkIn && typeof raw.checkIn === 'object' ? raw.checkIn : {};
  const claimedDays = Array.isArray(rawCheckIn.claimedDays)
    ? Array.from(
        new Set(
          rawCheckIn.claimedDays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
        )
      ).sort((a, b) => a - b)
    : [];

  const rawSpin = raw.spin && typeof raw.spin === 'object' ? raw.spin : {};
  const tasks = sanitizeTasksMap(raw.tasks, todayUtc);
  const chest = syncChestWithTasks(
    normalizeChestState(raw.chest, todayUtc),
    { tasks },
    todayUtc
  );

  const rawRef = raw.referral && typeof raw.referral === 'object' ? raw.referral : {};
  const referralCode =
    typeof rawRef.referralCode === 'string' && /^RP[A-Z0-9]{8}$/.test(rawRef.referralCode)
      ? rawRef.referralCode
      : defaults.referral.referralCode;

  const sameDailyDay = raw.dailyEarnedDate === localToday;

  return {
    version: BROWSER_STORAGE_VERSION,
    demoUserId:
      typeof raw.demoUserId === 'string' && raw.demoUserId.startsWith('demo_')
        ? raw.demoUserId
        : defaults.demoUserId,
    nickname:
      typeof raw.nickname === 'string' && raw.nickname.trim()
        ? raw.nickname.trim().slice(0, 40)
        : defaults.nickname,
    uniqueId:
      typeof raw.uniqueId === 'string' && /^\d{6,20}$/.test(raw.uniqueId)
        ? raw.uniqueId
        : defaults.uniqueId,
    balanceUnits:
      Number.isSafeInteger(raw.balanceUnits) && raw.balanceUnits >= 0 ? raw.balanceUnits : 0,
    coins: Number.isSafeInteger(raw.coins) && raw.coins >= 0 ? raw.coins : 0,
    adsWatched: Number.isInteger(raw.adsWatched) && raw.adsWatched >= 0 ? raw.adsWatched : 0,
    xp: Number.isInteger(raw.xp) && raw.xp >= 0 ? raw.xp : 0,
    level: Number.isInteger(raw.level) && raw.level >= 1 ? raw.level : 1,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : defaults.createdAt,
    dailyEarnedDate: localToday,
    dailyEarnedUnits:
      sameDailyDay && Number.isSafeInteger(raw.dailyEarnedUnits) && raw.dailyEarnedUnits >= 0
        ? raw.dailyEarnedUnits
        : 0,
    upgradeLevel,
    miningStartTimestamp: mining.startTime,
    miningRewardUnits:
      Number.isSafeInteger(raw.miningRewardUnits) && raw.miningRewardUnits >= 0
        ? raw.miningRewardUnits
        : 0,
    mining,
    checkIn: {
      lastDate: typeof rawCheckIn.lastDate === 'string' ? rawCheckIn.lastDate : null,
      streak:
        Number.isInteger(rawCheckIn.streak) && rawCheckIn.streak >= 0
          ? rawCheckIn.streak
          : claimedDays.length,
      claimedDays,
    },
    spin: {
      lastFreeSpinAt:
        Number.isFinite(rawSpin.lastFreeSpinAt) && rawSpin.lastFreeSpinAt > 0
          ? rawSpin.lastFreeSpinAt
          : null,
      totalSpins:
        Number.isInteger(rawSpin.totalSpins) && rawSpin.totalSpins >= 0
          ? rawSpin.totalSpins
          : 0,
      spinHistory: Array.isArray(rawSpin.spinHistory) ? rawSpin.spinHistory.slice(0, 50) : [],
    },
    tasks,
    chest,
    games: {
      rps: {
        played: Number(raw.games?.rps?.played || 0),
        wins: Number(raw.games?.rps?.wins || 0),
        draws: Number(raw.games?.rps?.draws || 0),
        losses: Number(raw.games?.rps?.losses || 0),
      },
      snake: {
        highScore: Number(raw.games?.snake?.highScore || 0),
        totalEaten: Number(raw.games?.snake?.totalEaten || 0),
      },
    },
    transactions: Array.isArray(raw.transactions) ? raw.transactions.slice(0, 200) : [],
    referral: {
      referralCode,
      referredByCode:
        typeof rawRef.referredByCode === 'string' && rawRef.referredByCode
          ? rawRef.referredByCode
          : null,
      invitedDemos: Array.isArray(rawRef.invitedDemos) ? rawRef.invitedDemos.slice(0, 50) : [],
      totalEarnedUnits:
        Number.isSafeInteger(rawRef.totalEarnedUnits) && rawRef.totalEarnedUnits >= 0
          ? rawRef.totalEarnedUnits
          : 0,
    },
    settings:
      raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings)
        ? { ...defaults.settings, ...raw.settings }
        : defaults.settings,
    processedKeys: Array.isArray(raw.processedKeys)
      ? raw.processedKeys.filter((k) => typeof k === 'string').slice(-150)
      : [],
    demoTransferReceipts:
      raw.demoTransferReceipts &&
      typeof raw.demoTransferReceipts === 'object' &&
      !Array.isArray(raw.demoTransferReceipts)
        ? raw.demoTransferReceipts
        : {},
  };
}

function readRawStorage() {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      return localStorage.getItem(BROWSER_STORAGE_KEY);
    }
  } catch {
    // Fall back to isolated in-memory copy when LocalStorage is restricted
  }
  return memoryFallbackRaw;
}

function writeRawStorage(serialized) {
  memoryFallbackRaw = serialized;
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      localStorage.setItem(BROWSER_STORAGE_KEY, serialized);
    }
  } catch {
    // Keep memoryFallbackRaw safely when LocalStorage quota or access fails
  }
}

export function loadBrowserState(now = Date.now()) {
  const rawStr = readRawStorage();
  if (!rawStr) {
    const fresh = createDefaultBrowserState(now);
    saveBrowserState(fresh);
    return fresh;
  }

  try {
    const parsed = JSON.parse(rawStr);
    const migrated = migrateBrowserState(parsed, now);
    saveBrowserState(migrated);
    return migrated;
  } catch {
    const fresh = createDefaultBrowserState(now);
    saveBrowserState(fresh);
    return fresh;
  }
}

export function saveBrowserState(state) {
  try {
    const normalized = {
      ...state,
      version: BROWSER_STORAGE_VERSION,
    };
    writeRawStorage(JSON.stringify(normalized));
    return normalized;
  } catch {
    return state;
  }
}

export function updateBrowserState(updater, now = Date.now()) {
  const current = loadBrowserState(now);
  const next = typeof updater === 'function' ? updater(current) : current;
  return saveBrowserState(next);
}

export function resetBrowserState(now = Date.now()) {
  const fresh = createDefaultBrowserState(now);
  return saveBrowserState(fresh);
}

export function clearMemoryFallbackForTests() {
  memoryFallbackRaw = null;
}
