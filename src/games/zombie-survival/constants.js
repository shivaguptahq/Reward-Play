// Core physics, camera, health, zombie, and level tuning for Zombie Survival.
// Logical vertical viewport height = 300px so a 54px hero is ~18% of screen height.

export const LOGICAL_HEIGHT = 300;
export const LOGICAL_VIEW_WIDTH_MIN = 534;

export const PHYSICS = {
  runSpeed: 170, // px/sec (keep unchanged)
  boostRunSpeed: 245, // px/sec during 4s Speed Boost power-up
  speedBoostDurationSec: 4.0,
  crouchSpeed: 92, // px/sec
  runAccel: 14,
  runDecel: 18,
  gravity: 1190, // reduced 15% from 1400 -> first jump peak ~113.6px
  jumpSpeed: 520, // px/sec
  doubleJumpSpeed: 450, // px/sec second jump in air
  doubleJumpFlipSec: 0.45, // 360-degree visual backflip duration
  jumpCutMultiplier: 0.52,
  maxFallSpeed: 760,
  coyoteTimeSec: 0.1,
  jumpBufferSec: 0.1,
  maxGapPx: 100,
  maxStepUpPx: 70,
  zombieWarningSec: 2.0,
  playerStandW: 24,
  playerStandH: 48,
  playerCrouchH: 28,
  playerRenderH: 54, // 54 / 300 = 18% of screen height
  // Health & damage tuning
  maxHp: 200,
  pitDamage: 50,
  medkitHeal: 60,
  invulnDurationSec: 1.2,
  hitFlashDurationSec: 0.3,
};

export const ZOMBIE_CONFIG = {
  walker: { w: 26, h: 48, renderH: 54, speed: 80, damage: 30 },
  crawler: { w: 30, h: 30, renderH: 38, speed: 70, damage: 25 },
  tall: { w: 24, h: 58, renderH: 66, speed: 95, damage: 40 },
};

// Starting difficulty table — kept in one central config file for tuning.
export const LEVEL_CONFIGS = [
  {
    level: 1,
    name: 'Graveyard Gate',
    subtitle: 'Cross moving planks, gather lanterns, and open the exit gate.',
    difficulty: 1.0,
    length: 3600,
    timeSec: 45,
    zombieSpeed: 80,
    hazards: 5,
  },
  {
    level: 2,
    name: 'Broken Fence',
    subtitle: 'Crouch under fences and push the crate.',
    difficulty: 1.1,
    length: 3900,
    timeSec: 48,
    zombieSpeed: 84,
    hazards: 6,
  },
  {
    level: 3,
    name: 'Silent Village',
    subtitle: 'Leave a crate on the pressure plate.',
    difficulty: 1.21,
    length: 4200,
    timeSec: 52,
    zombieSpeed: 88,
    hazards: 6,
  },
  {
    level: 4,
    name: 'Rotten Bridge',
    subtitle: 'Watch the cracks before planks fall.',
    difficulty: 1.33,
    length: 4500,
    timeSec: 55,
    zombieSpeed: 93,
    hazards: 7,
  },
  {
    level: 5,
    name: 'Moonlit Cemetery',
    subtitle: 'Pull the three levers matching the grave symbols.',
    difficulty: 1.46,
    length: 4800,
    timeSec: 58,
    zombieSpeed: 97,
    hazards: 7,
  },
  {
    level: 6,
    name: 'Foggy Swamp',
    subtitle: 'Use floating logs and crates across deep mud.',
    difficulty: 1.61,
    length: 5100,
    timeSec: 62,
    zombieSpeed: 102,
    hazards: 8,
  },
  {
    level: 7,
    name: 'Old Factory',
    subtitle: 'Flip the switch to move platforms past crushers.',
    difficulty: 1.77,
    length: 5400,
    timeSec: 65,
    zombieSpeed: 107,
    hazards: 9,
  },
  {
    level: 8,
    name: 'Blackout Tunnel',
    subtitle: 'Follow the painted wall colour symbols by torchlight.',
    difficulty: 1.95,
    length: 5700,
    timeSec: 68,
    zombieSpeed: 113,
    hazards: 10,
  },
  {
    level: 9,
    name: 'Clock Tower',
    subtitle: 'Drop the gate behind you and reach the lift lever.',
    difficulty: 2.14,
    length: 6000,
    timeSec: 72,
    zombieSpeed: 118,
    hazards: 11,
  },
  {
    level: 10,
    name: 'Last Escape',
    subtitle: 'Race across the collapsing bridge to the rescue gate.',
    difficulty: 2.36,
    length: 6400,
    timeSec: 80,
    zombieSpeed: 124,
    hazards: 12,
  },
];

export function computeStarsForRun(timeRemainingSec, totalTimeSec) {
  if (!totalTimeSec || totalTimeSec <= 0) return 1;
  const pct = timeRemainingSec / totalTimeSec;
  if (pct > 0.3) return 3;
  if (pct > 0.15) return 2;
  return 1;
}
