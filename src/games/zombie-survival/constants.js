// Core physics, camera, health, all 11 zombie types, and 10-level tuning for Zombie Survival.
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
  zombieSpeedCap: 145, // hero (170) can always outrun any zombie
  graveAmbushWarnSec: 1.0, // 1s warning before grave zombies rise ahead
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

// All 11 distinct zombie types (Section 7 table)
export const ZOMBIE_CONFIG = {
  walker: { firstLevel: 1, speed: 80, damage: 30, w: 26, h: 48, renderH: 54, reach: 4 },
  crawler: { firstLevel: 1, speed: 70, damage: 25, w: 30, h: 28, renderH: 36, reach: 2 },
  runner: { firstLevel: 2, speed: 125, damage: 25, w: 26, h: 48, renderH: 54, reach: 4 },
  tall: { firstLevel: 3, speed: 95, damage: 40, w: 26, h: 58, renderH: 68, reach: 12 },
  brute: { firstLevel: 4, speed: 65, damage: 60, w: 34, h: 52, renderH: 60, reach: 8 },
  leaper: { firstLevel: 5, speed: 105, damage: 35, w: 28, h: 42, renderH: 50, reach: 4 },
  spitter: { firstLevel: 6, speed: 75, damage: 20, w: 28, h: 48, renderH: 54, reach: 4 },
  screamer: { firstLevel: 7, speed: 90, damage: 15, w: 26, h: 52, renderH: 60, reach: 4 },
  armoured: { firstLevel: 8, speed: 85, damage: 45, w: 34, h: 52, renderH: 60, reach: 6 },
  stalker: { firstLevel: 9, speed: 135, damage: 40, w: 26, h: 50, renderH: 58, reach: 6 },
  giant: { firstLevel: 10, speed: 100, damage: 70, w: 40, h: 68, renderH: 78, reach: 12 },
};

// Add 3% speed per level above base speed, strictly capped at 145
export function getZombieSpeedForLevel(kind, levelNumber = 1) {
  const cfg = ZOMBIE_CONFIG[kind] || ZOMBIE_CONFIG.walker;
  const lvl = Math.max(1, Number(levelNumber) || 1);
  const scaled = cfg.speed * Math.pow(1.03, Math.max(0, lvl - cfg.firstLevel));
  return Math.min(PHYSICS.zombieSpeedCap, Math.round(scaled * 10) / 10);
}

// 10-Level difficulty & challenge table (Section 9)
export const LEVEL_CONFIGS = [
  {
    level: 1,
    name: 'Graveyard Gate',
    subtitle: 'Graveyard basics, moving planks, lanterns, and gate lever.',
    difficulty: 1.0,
    length: 3600,
    timeSec: 45,
    medkits: 2,
    newZombie: 'walker',
    chaserTypes: ['walker', 'crawler'],
    zombieSpeed: 80,
    hazards: 5,
  },
  {
    level: 2,
    name: 'Broken Fence',
    subtitle: 'Crouch under fences and push the crate to climb.',
    difficulty: 1.1,
    length: 3900,
    timeSec: 48,
    medkits: 2,
    newZombie: 'runner',
    chaserTypes: ['walker', 'crawler', 'runner'],
    zombieSpeed: 84,
    hazards: 6,
  },
  {
    level: 3,
    name: 'Silent Village',
    subtitle: 'Leave a crate on the pressure plate to hold the gate open.',
    difficulty: 1.21,
    length: 4200,
    timeSec: 52,
    medkits: 2,
    newZombie: 'tall',
    chaserTypes: ['walker', 'runner', 'tall'],
    zombieSpeed: 88,
    hazards: 6,
  },
  {
    level: 4,
    name: 'Rotten Bridge',
    subtitle: 'Read the cracks across crumbling planks; beware Brute graves.',
    difficulty: 1.33,
    length: 4500,
    timeSec: 55,
    medkits: 3,
    newZombie: 'brute',
    chaserTypes: ['walker', 'runner', 'tall'],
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
    medkits: 3,
    newZombie: 'leaper',
    chaserTypes: ['walker', 'tall', 'leaper'],
    zombieSpeed: 97,
    hazards: 7,
  },
  {
    level: 6,
    name: 'Foggy Swamp',
    subtitle: 'Cross sinking logs and slowing mud; dodge Spitter acid.',
    difficulty: 1.61,
    length: 5100,
    timeSec: 62,
    medkits: 3,
    newZombie: 'spitter',
    chaserTypes: ['crawler', 'runner', 'leaper'],
    zombieSpeed: 102,
    hazards: 8,
  },
  {
    level: 7,
    name: 'Old Factory',
    subtitle: 'Flip the switch to move lifts past timed crushers.',
    difficulty: 1.77,
    length: 5400,
    timeSec: 65,
    medkits: 3,
    newZombie: 'screamer',
    chaserTypes: ['walker', 'runner', 'leaper'],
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
    medkits: 4,
    newZombie: 'armoured',
    chaserTypes: ['runner', 'tall', 'armoured'],
    zombieSpeed: 113,
    hazards: 10,
  },
  {
    level: 9,
    name: 'Clock Tower',
    subtitle: 'Climb lifts and drop gates; watch the Stalker eyes in fog.',
    difficulty: 2.14,
    length: 6000,
    timeSec: 72,
    medkits: 4,
    newZombie: 'stalker',
    chaserTypes: ['tall', 'leaper', 'stalker'],
    zombieSpeed: 118,
    hazards: 11,
  },
  {
    level: 10,
    name: 'Last Escape',
    subtitle: 'Survive all traps and outrun the Giant across the final bridge.',
    difficulty: 2.36,
    length: 6400,
    timeSec: 80,
    medkits: 4,
    newZombie: 'giant',
    chaserTypes: ['runner', 'armoured', 'giant'],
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
