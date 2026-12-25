export const UNIT_SCALE = 1_000_000;

export function toUnits(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * UNIT_SCALE);
}

export function fromUnits(units) {
  const num = Number(units);
  if (!Number.isFinite(num)) return 0;
  return Number((num / UNIT_SCALE).toFixed(6));
}

export const DAILY_LIMIT = 100;
export const DAILY_LIMIT_UNITS = toUnits(DAILY_LIMIT);

// Mining rules (matched to MiningContext.jsx)
export const MINING_RATE = 0.5;
export const MINING_RATE_UNITS = toUnits(MINING_RATE); // 500,000 per 4h
export const MINING_DURATION_MS = 4 * 60 * 60 * 1000;
export const MINING_UPGRADE_COST = 50;
export const MINING_UPGRADE_COST_UNITS = toUnits(MINING_UPGRADE_COST);
export const MAX_MINING_LEVEL = 2;

export function getMiningRewardUnitsForLevel(level) {
  const multiplier = level >= 2 ? 2 : 1;
  return MINING_RATE_UNITS * multiplier;
}

// Daily check-in rules (matched to constants/checkin.js)
export const CHECKIN_REWARDS = [10, 15, 20, 25, 30, 50, 100];

// Spin wheel rules (matched to hooks/useSpinWheel.js)
export const FREE_SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const PAID_SPIN_COST = 25;
export const PAID_SPIN_COST_UNITS = toUnits(PAID_SPIN_COST);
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

// Withdraw rules (matched to constants/withdraw.js)
export const DIAMONDS_PER_UNIT = 1000;
export const RUPEES_PER_UNIT = 100;
export const MIN_WITHDRAW = 1000;
export const MAX_WITHDRAW = 100000;

export function computeWithdrawalRupees(diamonds) {
  const safe = Number(diamonds);
  if (!Number.isFinite(safe) || safe <= 0) return 0;
  return Math.floor((safe * RUPEES_PER_UNIT * 100) / DIAMONDS_PER_UNIT) / 100;
}

// Wallet-to-wallet transfer rules
export const MIN_TRANSFER_DIAMONDS = 1;
export const MIN_TRANSFER_UNITS = toUnits(MIN_TRANSFER_DIAMONDS);
export const MAX_TRANSFER_DIAMONDS = 1_000_000;
export const MAX_TRANSFER_UNITS = toUnits(MAX_TRANSFER_DIAMONDS);

/**
 * Strictly parses a whole-number diamond amount into exact integer micro-diamonds.
 */
export function parseWholeDiamondUnits(rawValue) {
  if (typeof rawValue === 'number') {
    if (!Number.isSafeInteger(rawValue) || rawValue <= 0) return null;
    rawValue = String(rawValue);
  }
  if (typeof rawValue !== 'string') return null;

  const trimmed = rawValue.trim();
  if (!/^\d{1,10}$/.test(trimmed)) {
    return null;
  }

  const whole = Number(trimmed);
  if (!Number.isSafeInteger(whole) || whole <= 0) {
    return null;
  }

  const units = whole * UNIT_SCALE;
  if (!Number.isSafeInteger(units) || units <= 0) {
    return null;
  }
  return units;
}

// Referral reward rules
export const REFERRAL_REWARD_DIAMONDS = 10;
export const REFERRAL_REWARD_UNITS = toUnits(REFERRAL_REWARD_DIAMONDS);
export const REFERRAL_CODE_REGEX = /^RP[A-Z0-9]{8}$/;

/**
 * Strictly parses a decimal or integer diamond input into exact integer micro-diamonds
 * without floating-point arithmetic errors.
 */
export function parseExactDiamondUnits(rawValue) {
  if (typeof rawValue === 'number') {
    if (!Number.isFinite(rawValue) || rawValue <= 0) return null;
    rawValue = String(rawValue);
  }
  if (typeof rawValue !== 'string') return null;

  const trimmed = rawValue.trim();
  if (!/^\d+(?:\.\d{1,6})?$/.test(trimmed)) {
    return null;
  }

  const [wholeStr, fracStr = ''] = trimmed.split('.');
  if (wholeStr.length > 10) return null;

  const whole = Number(wholeStr);
  const frac = Number(fracStr.padEnd(6, '0'));
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) {
    return null;
  }

  const units = whole * UNIT_SCALE + frac;
  if (!Number.isSafeInteger(units) || units <= 0) {
    return null;
  }
  return units;
}

export function maskUniqueId(uniqueId) {
  const clean = typeof uniqueId === 'string' ? uniqueId.trim() : '';
  if (clean.length <= 4) return clean ? `${clean[0]}•••` : '••••';
  if (clean.length <= 7) return `${clean.slice(0, 2)}•••${clean.slice(-2)}`;
  return `${clean.slice(0, 3)}••••${clean.slice(-3)}`;
}

// Tasks rules (matched to config/tasks.js)
export const MAX_SNAKE_SESSION_EATEN = 500;

export const WATCH_ADS_DAILY_LIMIT = 20;

export const TASKS_META = {
  link_1: { url: 'https://example.com/1', waitSeconds: 30, reward: 5, enabled: false },
  link_2: { url: 'https://example.com/2', waitSeconds: 30, reward: 5, enabled: false },
  watch_ads: { maxPerDay: WATCH_ADS_DAILY_LIMIT, rewardPerAd: 1, minDurationMs: 1500 },
  adsgram_task: { rewardPerTask: 20, cooldownMs: 30 * 60 * 1000, minDurationMs: 1000 },
  play_snake: { chestTargetEligible: true },
  bonus: { requiredTasks: 2, reward: 10 },
};

export function getSnakeDiamondRewardUnits(eatenInSession) {
  const safeCount =
    Number.isInteger(eatenInSession) && eatenInSession >= 0 ? eatenInSession : 0;
  const tenths = 1 + Math.floor(safeCount / 10);
  return tenths * 100_000; // 0.1 = 100,000 units
}

export function computeSnakeSessionTotalUnits(eatenCount) {
  const clamped =
    Number.isInteger(eatenCount) && eatenCount > 0
      ? Math.min(eatenCount, MAX_SNAKE_SESSION_EATEN)
      : 0;
  let total = 0;
  for (let i = 0; i < clamped; i++) {
    total += getSnakeDiamondRewardUnits(i);
  }
  return total;
}

export const MAX_SNAKE_SESSION_BASE_REWARD_UNITS = computeSnakeSessionTotalUnits(
  MAX_SNAKE_SESSION_EATEN
);
