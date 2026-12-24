// Core physics, camera, zombie, and level tuning for Zombie Survival.
// Logical vertical viewport height = 300px so a 54px hero is ~18% of screen height.

export const LOGICAL_HEIGHT = 300;
export const LOGICAL_VIEW_WIDTH_MIN = 534;

export const PHYSICS = {
  runSpeed: 170, // px/sec (requested responsive run feel)
  boostRunSpeed: 245, // px/sec during 4s Speed Boost power-up
  speedBoostDurationSec: 4.0,
  crouchSpeed: 92, // px/sec
  runAccel: 14, // snappy acceleration
  runDecel: 18, // crisp stopping without ice slide
  gravity: 1400, // px/sec^2
  jumpSpeed: 520, // px/sec (peak ~96.5px, clears 70px step-up & 100px gap easily)
  jumpCutMultiplier: 0.52, // variable jump height on early release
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
};

export const ZOMBIE_CONFIG = {
  walker: { w: 26, h: 48, renderH: 54, speedMult: 1.0 },
  crawler: { w: 30, h: 30, renderH: 38, speedMult: 1.05 },
  tall: { w: 24, h: 58, renderH: 66, speedMult: 0.96 },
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
    zombieSpeed: 76,
    hazards: 5,
  },
  {
    level: 2,
    name: 'Broken Fence',
    subtitle: 'Crouch under fences and push the crate.',
    difficulty: 1.1,
    length: 3900,
    timeSec: 46,
    zombieSpeed: 80,
    hazards: 6,
  },
  {
    level: 3,
    name: 'Silent Village',
    subtitle: 'Leave a crate on the pressure plate.',
    difficulty: 1.21,
    length: 4200,
    timeSec: 48,
    zombieSpeed: 84,
    hazards: 6,
  },
  {
    level: 4,
    name: 'Rotten Bridge',
    subtitle: 'Watch the cracks before planks fall.',
    difficulty: 1.33,
    length: 4500,
    timeSec: 49,
    zombieSpeed: 88,
    hazards: 7,
  },
  {
    level: 5,
    name: 'Moonlit Cemetery',
    subtitle: 'Pull the three levers matching the grave symbols.',
    difficulty: 1.46,
    length: 4800,
    timeSec: 51,
    zombieSpeed: 92,
    hazards: 7,
  },
  {
    level: 6,
    name: 'Foggy Swamp',
    subtitle: 'Use floating logs and crates across deep mud.',
    difficulty: 1.61,
    length: 5100,
    timeSec: 52,
    zombieSpeed: 96,
    hazards: 8,
  },
  {
    level: 7,
    name: 'Old Factory',
    subtitle: 'Flip the switch to move platforms past crushers.',
    difficulty: 1.77,
    length: 5400,
    timeSec: 54,
    zombieSpeed: 101,
    hazards: 9,
  },
  {
    level: 8,
    name: 'Blackout Tunnel',
    subtitle: 'Follow the painted wall colour symbols by torchlight.',
    difficulty: 1.95,
    length: 5700,
    timeSec: 55,
    zombieSpeed: 106,
    hazards: 10,
  },
  {
    level: 9,
    name: 'Clock Tower',
    subtitle: 'Drop the gate behind you and reach the lift lever.',
    difficulty: 2.14,
    length: 6000,
    timeSec: 57,
    zombieSpeed: 112,
    hazards: 11,
  },
  {
    level: 10,
    name: 'Last Escape',
    subtitle: 'Race across the collapsing bridge to the rescue gate.',
    difficulty: 2.36,
    length: 6400,
    timeSec: 60,
    zombieSpeed: 118,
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
