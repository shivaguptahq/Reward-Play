export const TASK_RESET = 'daily';

export const CHEST_CONFIG = {
  targetTasks: 2,
  reward: 10,
};

export const TASKS_CONFIG = [
  {
    id: 'play_snake',
    title: 'Play Game',
    type: 'snake',
    baseReward: 0.1,
    stepDiamonds: 10,
    rewardStep: 0.1,
  },
  {
    id: 'link_1',
    title: 'Open Link & Wait 30 Seconds',
    type: 'link',
    url: 'https://example.com/1',
    waitSeconds: 30,
    reward: 5,
    temporarilyDisabled: true,
  },
  {
    id: 'link_2',
    title: 'Open Link & Wait 30 Seconds',
    type: 'link',
    url: 'https://example.com/2',
    waitSeconds: 30,
    reward: 5,
    temporarilyDisabled: true,
  },
  { id: 'watch_ads', title: 'Watch Ad & Earn', type: 'ad', maxPerDay: 1, rewardPerAd: 0.5 },
];

export function getVisibleTasksConfig() {
  return TASKS_CONFIG.filter((t) => !t.temporarilyDisabled);
}

export const SNAKE_CONFIG = {
  gridSize: 20,
  startSpeedCps: 8,
  speedStepDiamonds: 5,
  speedIncrementCps: 0.8,
  maxSpeedCps: 13,
};

/**
 * Returns the reward in integer tenths for cumulative eaten count:
 * 0-9 => 1 (0.1), 10-19 => 2 (0.2), 20-29 => 3 (0.3), ...
 */
export function getSnakeDiamondRewardTenths(totalDiamondsEaten) {
  const safeCount =
    Number.isInteger(totalDiamondsEaten) && totalDiamondsEaten >= 0
      ? totalDiamondsEaten
      : 0;
  return 1 + Math.floor(safeCount / 10);
}

export function getSnakeDiamondReward(totalDiamondsEaten) {
  return getSnakeDiamondRewardTenths(totalDiamondsEaten) / 10;
}
