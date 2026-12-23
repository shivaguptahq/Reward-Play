import { getSnakeDiamondRewardTenths } from '../config/tasks.js';

export const SNAKE_PROGRESSION_STORAGE_KEY = 'rp_snake_progression';

export function createSessionId() {
  return `snake_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Every new Snake game session strictly initializes at 0 eaten and 0.1 reward.
 */
export function createFreshSnakeSession(now = Date.now(), sessionId = createSessionId()) {
  const initialTier = getSnakeDiamondRewardTenths(0); // 1 => 0.1
  return {
    currentGameSessionId: sessionId,
    currentGameDiamondsEaten: 0,
    currentGameRewardTenths: initialTier,
    currentGameReward: initialTier / 10,
    currentGameStatus: 'ready',
    pendingRewardUnits: 0,
    claimedMode: null,
    startedAt: now,
    lastUpdatedAt: now,
  };
}

export function normalizeSnakeSession(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createFreshSnakeSession(now);
  }

  const eaten =
    Number.isInteger(raw.currentGameDiamondsEaten) && raw.currentGameDiamondsEaten >= 0
      ? raw.currentGameDiamondsEaten
      : 0;
  const rewardTenths = getSnakeDiamondRewardTenths(eaten);
  const status =
    raw.currentGameStatus === 'ready' ||
    raw.currentGameStatus === 'playing' ||
    raw.currentGameStatus === 'paused' ||
    raw.currentGameStatus === 'gameover' ||
    raw.currentGameStatus === 'claimed'
      ? raw.currentGameStatus
      : 'ready';

  return {
    currentGameSessionId:
      typeof raw.currentGameSessionId === 'string' && raw.currentGameSessionId
        ? raw.currentGameSessionId
        : createSessionId(),
    currentGameDiamondsEaten: eaten,
    currentGameRewardTenths: rewardTenths,
    currentGameReward: rewardTenths / 10,
    currentGameStatus: status,
    pendingRewardUnits:
      Number.isSafeInteger(raw.pendingRewardUnits) && raw.pendingRewardUnits >= 0
        ? raw.pendingRewardUnits
        : 0,
    claimedMode: raw.claimedMode === 'normal' || raw.claimedMode === 'x2' ? raw.claimedMode : null,
    startedAt: Number.isFinite(raw.startedAt) && raw.startedAt > 0 ? raw.startedAt : now,
    lastUpdatedAt:
      Number.isFinite(raw.lastUpdatedAt) && raw.lastUpdatedAt > 0
        ? raw.lastUpdatedAt
        : now,
  };
}

/**
 * Computes reward for the NEXT diamond inside an active session and advances
 * session count:
 *   0-9 => 0.1, 10-19 => 0.2, 20-29 => 0.3, 30-39 => 0.4, ...
 */
export function applyDiamondEatenToSession(session, now = Date.now()) {
  const current = normalizeSnakeSession(session, now);
  const earnedTenths = getSnakeDiamondRewardTenths(current.currentGameDiamondsEaten);
  const nextEaten = current.currentGameDiamondsEaten + 1;
  const nextRewardTenths = getSnakeDiamondRewardTenths(nextEaten);

  const nextSession = {
    ...current,
    currentGameDiamondsEaten: nextEaten,
    currentGameRewardTenths: nextRewardTenths,
    currentGameReward: nextRewardTenths / 10,
    currentGameStatus: 'playing',
    lastUpdatedAt: now,
  };

  return {
    session: nextSession,
    earnedTenths,
    earnedReward: earnedTenths / 10,
    nextRewardTenths,
    nextReward: nextRewardTenths / 10,
  };
}

export function endSnakeSession(session, status = 'gameover', now = Date.now()) {
  const current = normalizeSnakeSession(session, now);
  return {
    ...current,
    currentGameStatus: status,
    lastUpdatedAt: now,
  };
}

export function persistSnakeSession(session) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SNAKE_PROGRESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage write errors cleanly
  }
}
