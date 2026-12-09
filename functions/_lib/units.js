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

// Tasks rules (matched to config/tasks.js)
export const TASKS_META = {
  link_1: { url: 'https://example.com/1', waitSeconds: 30, reward: 5 },
  link_2: { url: 'https://example.com/2', waitSeconds: 30, reward: 5 },
  watch_ads: { maxPerDay: 5, rewardPerAd: 2, minDurationMs: 4000 },
  play_snake: { chestTargetEligible: true },
  bonus: { requiredTasks: 5, reward: 10 },
};

export function getSnakeDiamondRewardUnits(eatenInSession) {
  const safeCount =
    Number.isInteger(eatenInSession) && eatenInSession >= 0 ? eatenInSession : 0;
  const tenths = 1 + Math.floor(safeCount / 10);
  return tenths * 100_000; // 0.1 = 100,000 units
}
