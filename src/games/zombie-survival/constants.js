// Core physics, timing, and difficulty tuning for Zombie Survival (2D side-scrolling platformer).
// Logical coordinate system uses fixed 360px vertical height.

export const LOGICAL_HEIGHT = 360;
export const LOGICAL_VIEW_WIDTH_MIN = 640;

export const PHYSICS = {
  runSpeed: 200, // px/sec
  crouchSpeed: 105, // px/sec
  gravity: 1400, // px/sec^2
  jumpSpeed: 520, // px/sec (peak ~96px, span ~145px)
  jumpCutMultiplier: 0.52, // applied when jump button released while rising
  maxFallSpeed: 760,
  coyoteTimeSec: 0.1,
  jumpBufferSec: 0.1,
  zombieWarningSec: 2.0,
  playerStandW: 26,
  playerStandH: 48,
  playerCrouchH: 28,
};

// Starting difficulty table (Section 10) — tune cleanly in one place.
export const LEVEL_CONFIGS = [
  {
    level: 1,
    name: 'Graveyard Gate',
    subtitle: 'Learn moving and jumping. Pull the gate lever.',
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
    timeSec: 46,
    zombieSpeed: 84,
    hazards: 6,
  },
  {
    level: 3,
    name: 'Silent Village',
    subtitle: 'Leave a crate on the pressure plate.',
    difficulty: 1.21,
    length: 4200,
    timeSec: 48,
    zombieSpeed: 88,
    hazards: 6,
  },
  {
    level: 4,
    name: 'Rotten Bridge',
    subtitle: 'Watch the cracks before planks fall.',
    difficulty: 1.33,
    length: 4500,
    timeSec: 49,
    zombieSpeed: 93,
    hazards: 7,
  },
  {
    level: 5,
    name: 'Moonlit Cemetery',
    subtitle: 'Pull the three levers matching the grave symbols.',
    difficulty: 1.46,
    length: 4800,
    timeSec: 51,
    zombieSpeed: 97,
    hazards: 7,
  },
  {
    level: 6,
    name: 'Foggy Swamp',
    subtitle: 'Use floating logs and crates across deep mud.',
    difficulty: 1.61,
    length: 5100,
    timeSec: 52,
    zombieSpeed: 102,
    hazards: 8,
  },
  {
    level: 7,
    name: 'Old Factory',
    subtitle: 'Flip the switch to move platforms past crushers.',
    difficulty: 1.77,
    length: 5400,
    timeSec: 54,
    zombieSpeed: 107,
    hazards: 9,
  },
  {
    level: 8,
    name: 'Blackout Tunnel',
    subtitle: 'Follow the painted wall colour symbols by torchlight.',
    difficulty: 1.95,
    length: 5700,
    timeSec: 55,
    zombieSpeed: 113,
    hazards: 10,
  },
  {
    level: 9,
    name: 'Clock Tower',
    subtitle: 'Drop the gate behind you and reach the lift lever.',
    difficulty: 2.14,
    length: 6000,
    timeSec: 57,
    zombieSpeed: 118,
    hazards: 11,
  },
  {
    level: 10,
    name: 'Last Escape',
    subtitle: 'Race across the collapsing bridge to the rescue gate.',
    difficulty: 2.36,
    length: 6400,
    timeSec: 60,
    zombieSpeed: 124,
    hazards: 12,
  },
];

export function computeStarsForRun(timeRemainingSec, totalTimeSec) {
  if (!Number.isFinite(timeRemainingSec) || !Number.isFinite(totalTimeSec) || totalTimeSec <= 0) {
    return 1;
  }
  const pct = timeRemainingSec / totalTimeSec;
  if (pct > 0.3) return 3;
  if (pct > 0.15) return 2;
  return 1;
}
