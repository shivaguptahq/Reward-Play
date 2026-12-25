// Phase 2+ configuration for the Zombie Survival Horror Upgrade (15-Level Campaign).
// All balance numbers, bomb rules, platform palettes, and level definitions live here.

export const PLAYER_MAX_HP = 100;
export const PLAYER_INVULN_SEC = 0.8;
export const PLAYER_ATTACK_DAMAGE = 25; // Base damage per player attack hit

// Player melee attack tuning
export const HERO_ATTACK_RANGE = 62;
export const HERO_ATTACK_HEIGHT = 56;
export const HERO_ATTACK_DURATION_SEC = 0.28;
export const HERO_ATTACK_STRIKE_AT_SEC = 0.09;
export const HERO_ATTACK_COOLDOWN_SEC = 0.34;
export const HERO_ATTACK_KNOCKBACK = 115;

// Hero movement tuning inside the horror arena
export const HORROR_PHYSICS = {
  gravity: 1180,
  runSpeed: 185,
  jumpSpeed: 500,
  doubleJumpSpeed: 465,
  maxFallSpeed: 760,
  coyoteTimeSec: 0.1,
  jumpBufferSec: 0.1,
  playerW: 26,
  playerH: 50,
  playerRenderH: 68,
};

// Editable bomb constants (Section 3)
export const BOMB_FUSE_SEC = 1.75;
export const BOMB_AIM_TIME_SCALE = 0.6;
export const BOMB_BLAST_RADIUS_SCREEN_PCT = 0.22; // 22% of screen width
export const BOMB_KILL_ALL_ON_SCREEN_IF_ANY_HIT = true;
export const BOMB_BOSS_DAMAGE_PCT = 0.2; // 20% of Level 15 boss HP per bomb
export const BOMB_START_COUNT = 2;
export const BOMB_LEVEL_REWARD = 2;
export const BOMB_GRAVITY = 760;
export const BOMB_MAX_SPEED = 540;
export const BOMB_MIN_SPEED = 180;

// Zombie attack state machine timing (damage lands on strike frame)
export const ZOMBIE_ATTACK_RANGE = 38;
export const ZOMBIE_ATTACK_WINDUP_SEC = 0.34;
export const ZOMBIE_ATTACK_LUNGE_SEC = 0.22;
export const ZOMBIE_ATTACK_STRIKE_AT_SEC = 0.42;
export const ZOMBIE_ATTACK_RECOVER_SEC = 0.36;
export const ZOMBIE_ATTACK_COOLDOWN_SEC = 0.9;

// Zombie HP is explicitly modeled as "number of player hits" (baseHpHits * PLAYER_ATTACK_DAMAGE)
export const BASE_ZOMBIE_SPEED = 74;

export const HORROR_ZOMBIE_TYPES = {
  lvl1: {
    id: 'lvl1',
    label: 'Level 1 Walker',
    baseHpHits: 2,
    damage: 8,
    speedMult: 1.0,
    speed: BASE_ZOMBIE_SPEED * 1.0,
    w: 28,
    h: 52,
    renderH: 66,
    facesLeftInSprite: false,
    knockbackResist: 0,
    eyeGlow: '#FDE68A',
  },
  lvl2: {
    id: 'lvl2',
    label: 'Level 2 Runner',
    baseHpHits: 4,
    damage: 12,
    speedMult: 1.5,
    speed: BASE_ZOMBIE_SPEED * 1.5,
    w: 28,
    h: 54,
    renderH: 70,
    facesLeftInSprite: true,
    knockbackResist: 0.2,
    eyeGlow: '#FCA5A5',
  },
  lvl3: {
    id: 'lvl3',
    label: 'Level 3 Brute',
    baseHpHits: 7,
    damage: 20,
    speedMult: 0.8,
    speed: BASE_ZOMBIE_SPEED * 0.8,
    w: 38,
    h: 66,
    renderH: 88,
    facesLeftInSprite: true,
    knockbackResist: 0.8,
    eyeGlow: '#FB923C',
  },
};

export function getZombieMaxHp(typeId, levelHpMult = 1.0) {
  const cfg = HORROR_ZOMBIE_TYPES[typeId] || HORROR_ZOMBIE_TYPES.lvl1;
  return Math.max(PLAYER_ATTACK_DAMAGE, Math.round(cfg.baseHpHits * PLAYER_ATTACK_DAMAGE * levelHpMult));
}

export function getZombieHitsToKill(typeId, levelHpMult = 1.0) {
  return Math.ceil(getZombieMaxHp(typeId, levelHpMult) / PLAYER_ATTACK_DAMAGE);
}

// Background file mapping in exact filename order (BG1 to BG5)
export const BG_FILE_MAP = {
  BG1: 'Bg 1.jpeg',
  BG2: 'Bg 2.jpeg',
  BG3: 'Bg 3.jpeg',
  BG4: 'Bg 4.jpeg',
  BG5: 'Bg 5.jpeg',
};

// Restyled rocky platform & ground palettes matched to each background's mood and lighting
export const PLATFORM_THEMES = {
  BG1: {
    tintOverlay: 'rgba(6, 12, 22, 0.34)',
    fogColor: 'rgba(130, 165, 190, 0.20)',
    rockTop: '#64748B',
    rockEdge: '#B6C9DC',
    rockBody: '#26303D',
    rockDeep: '#121821',
    rockAccent: '#3C4D5E',
    crack: '#0F151D',
    ashColor: 'rgba(203, 213, 225, 0.55)',
    lightningColor: 'rgba(205, 228, 255, 0.42)',
  },
  BG2: {
    tintOverlay: 'rgba(8, 18, 14, 0.36)',
    fogColor: 'rgba(104, 152, 130, 0.22)',
    rockTop: '#4A5D52',
    rockEdge: '#9DC4AE',
    rockBody: '#1F2C26',
    rockDeep: '#0E1713',
    rockAccent: '#355042',
    crack: '#0A100D',
    ashColor: 'rgba(167, 243, 208, 0.42)',
    lightningColor: 'rgba(187, 247, 208, 0.36)',
  },
  BG3: {
    tintOverlay: 'rgba(12, 10, 26, 0.36)',
    fogColor: 'rgba(135, 124, 178, 0.20)',
    rockTop: '#56516E',
    rockEdge: '#C2BBE0',
    rockBody: '#232033',
    rockDeep: '#110E1B',
    rockAccent: '#3B3654',
    crack: '#0B0912',
    ashColor: 'rgba(216, 180, 254, 0.42)',
    lightningColor: 'rgba(221, 214, 254, 0.42)',
  },
  BG4: {
    tintOverlay: 'rgba(26, 9, 6, 0.34)',
    fogColor: 'rgba(180, 88, 52, 0.18)',
    rockTop: '#6B483A',
    rockEdge: '#FDBA74',
    rockBody: '#2D1C17',
    rockDeep: '#160B08',
    rockAccent: '#4D2B1F',
    crack: '#0E0604',
    ashColor: 'rgba(251, 146, 60, 0.65)',
    lightningColor: 'rgba(254, 215, 170, 0.38)',
  },
  BG5: {
    tintOverlay: 'rgba(12, 6, 18, 0.40)',
    fogColor: 'rgba(132, 82, 120, 0.22)',
    rockTop: '#5B4657',
    rockEdge: '#E9B4D4',
    rockBody: '#241822',
    rockDeep: '#110A10',
    rockAccent: '#422B3E',
    crack: '#0A0509',
    ashColor: 'rgba(244, 114, 182, 0.48)',
    lightningColor: 'rgba(249, 168, 212, 0.36)',
  },
};

export const WAVE_START_TIMES = {
  4: [0, 45, 90, 135],
  5: [0, 40, 80, 125, 170],
  6: [0, 35, 70, 105, 145, 185],
};

// All 15 campaign level specs from the Master Prompt PDF (Section 7 & 8)
export const HORROR_LEVELS = [
  {
    level: 1,
    name: 'The First Night',
    story: 'The power dies. Something scratches at the gate.',
    bgKey: 'BG1',
    objectiveType: 'survive',
    objectiveLabel: 'Survive',
    objectiveTarget: 0,
    waves: 4,
    zombies: [35, 0, 0],
    hazards: [],
    timeSec: 180,
    diamonds: 1,
    maxAlive: 8,
    hpMult: 1.0,
    speedMult: 1.0,
    medkitIntervalSec: 30,
    shieldIntervalSec: 0,
    built: true,
  },
  {
    level: 2,
    name: 'Empty Streets',
    story: 'A radio voice says: do not trust the silence.',
    bgKey: 'BG1',
    objectiveType: 'collect_radio',
    objectiveLabel: 'Radio Parts',
    objectiveTarget: 5,
    waves: 4,
    zombies: [45, 0, 0],
    hazards: ['debris'],
    timeSec: 190,
    diamonds: 2,
    maxAlive: 8,
    hpMult: 1.0,
    speedMult: 1.0,
    medkitIntervalSec: 30,
    shieldIntervalSec: 0,
    built: true,
  },
  {
    level: 3,
    name: 'They Run Now',
    story: 'Some of them have learned to run.',
    bgKey: 'BG2',
    objectiveType: 'survive',
    objectiveLabel: 'Survive',
    objectiveTarget: 0,
    waves: 4,
    zombies: [40, 10, 0],
    runnersFromWave: 3,
    hazards: ['debris'],
    timeSec: 190,
    diamonds: 1,
    maxAlive: 8,
    hpMult: 1.0,
    speedMult: 1.0,
    medkitIntervalSec: 30,
    shieldIntervalSec: 60,
    built: true,
  },
  { level: 4, name: 'The Generator', story: 'Light is the only thing keeping you alive.', bgKey: 'BG1', objectiveType: 'defend_gen', objectiveLabel: 'Generator', objectiveTarget: 300, waves: 4, zombies: [48, 14, 0], hazards: ['blackout'], timeSec: 200, diamonds: 3, maxAlive: 8, hpMult: 1.1, speedMult: 1.05, medkitIntervalSec: 35, shieldIntervalSec: 60, built: false },
  { level: 5, name: 'Poisoned Ground', story: 'The soil itself is turning.', bgKey: 'BG2', objectiveType: 'collect_vial', objectiveLabel: 'Antidotes', objectiveTarget: 6, waves: 4, zombies: [45, 20, 0], hazards: ['poison'], timeSec: 200, diamonds: 2, maxAlive: 8, hpMult: 1.1, speedMult: 1.05, medkitIntervalSec: 35, shieldIntervalSec: 60, built: false },
  { level: 6, name: 'The Big One', story: 'Footsteps heavy enough to shake the walls.', bgKey: 'BG3', objectiveType: 'kill_brutes', objectiveLabel: 'Brutes', objectiveTarget: 2, waves: 5, zombies: [45, 20, 2], hazards: ['debris'], timeSec: 210, diamonds: 2, maxAlive: 12, hpMult: 1.1, speedMult: 1.05, medkitIntervalSec: 35, shieldIntervalSec: 60, built: false },
  { level: 7, name: 'Lost Child', story: 'A small voice cries for help.', bgKey: 'BG2', objectiveType: 'protect', objectiveLabel: 'Protect', objectiveTarget: 60, waves: 5, zombies: [52, 22, 3], hazards: ['blackout'], timeSec: 210, diamonds: 3, maxAlive: 12, hpMult: 1.2, speedMult: 1.1, medkitIntervalSec: 40, shieldIntervalSec: 70, built: false },
  { level: 8, name: 'Burning Road', story: 'The city burns, and they walk through it.', bgKey: 'BG4', objectiveType: 'road', objectiveLabel: 'Road', objectiveTarget: 100, waves: 5, zombies: [55, 26, 3], hazards: ['fire'], timeSec: 210, diamonds: 1, maxAlive: 12, hpMult: 1.2, speedMult: 1.1, medkitIntervalSec: 40, shieldIntervalSec: 70, built: false },
  { level: 9, name: 'Cold Silence', story: 'Your breath freezes. Theirs does not.', bgKey: 'BG3', objectiveType: 'collect_keys', objectiveLabel: 'Keys', objectiveTarget: 3, waves: 5, zombies: [55, 30, 4], hazards: ['blackout', 'debris'], timeSec: 220, diamonds: 2, maxAlive: 12, hpMult: 1.2, speedMult: 1.1, medkitIntervalSec: 40, shieldIntervalSec: 70, built: false },
  { level: 10, name: 'Broken Bridge', story: 'One way across. No way back.', bgKey: 'BG4', objectiveType: 'cross_bridge', objectiveLabel: 'Bridge', objectiveTarget: 100, waves: 5, zombies: [55, 32, 5], hazards: ['gaps'], timeSec: 220, diamonds: 3, maxAlive: 12, hpMult: 1.35, speedMult: 1.15, medkitIntervalSec: 45, shieldIntervalSec: 75, built: false },
  { level: 11, name: 'The Laboratory', story: 'This is where it began.', bgKey: 'BG5', objectiveType: 'pods', objectiveLabel: 'Pods', objectiveTarget: 4, waves: 5, zombies: [60, 35, 6], hazards: ['poison'], timeSec: 220, diamonds: 2, maxAlive: 15, hpMult: 1.35, speedMult: 1.15, medkitIntervalSec: 45, shieldIntervalSec: 75, built: false },
  { level: 12, name: 'Blood Moon', story: 'The moon turns red and they grow bold.', bgKey: 'BG3', objectiveType: 'survive', objectiveLabel: 'Survive', objectiveTarget: 0, waves: 5, zombies: [65, 40, 8], hazards: ['debris', 'fire'], timeSec: 225, diamonds: 1, maxAlive: 15, hpMult: 1.35, speedMult: 1.3, medkitIntervalSec: 45, shieldIntervalSec: 75, built: false },
  { level: 13, name: 'The Last Signal', story: 'Rescue is listening. Keep transmitting.', bgKey: 'BG4', objectiveType: 'hold_zone', objectiveLabel: 'Signal', objectiveTarget: 100, waves: 6, zombies: [65, 42, 9], hazards: ['fire', 'blackout'], timeSec: 230, diamonds: 3, maxAlive: 15, hpMult: 1.5, speedMult: 1.2, medkitIntervalSec: 45, shieldIntervalSec: 80, built: false },
  { level: 14, name: 'Into the Nest', story: 'The walls are breathing.', bgKey: 'BG5', objectiveType: 'charges', objectiveLabel: 'Charges', objectiveTarget: 3, waves: 6, zombies: [70, 48, 11], hazards: ['poison', 'gaps'], timeSec: 230, diamonds: 2, maxAlive: 15, hpMult: 1.5, speedMult: 1.2, medkitIntervalSec: 45, shieldIntervalSec: 80, built: false },
  { level: 15, name: 'Patient Zero', story: 'The first one is waiting for you.', bgKey: 'BG5', objectiveType: 'boss', objectiveLabel: 'Patient Zero', objectiveTarget: 100, waves: 6, zombies: [60, 45, 12], hazards: ['debris', 'poison', 'fire'], timeSec: 240, diamonds: 3, maxAlive: 15, hpMult: 1.5, speedMult: 1.2, medkitIntervalSec: 45, shieldIntervalSec: 80, built: false },
];

export const BUILT_HORROR_LEVELS = new Set(
  HORROR_LEVELS.filter((l) => l.built).map((l) => l.level)
);

export function getHorrorLevelConfig(levelNum) {
  const n = Math.max(1, Math.min(HORROR_LEVELS.length, Number(levelNum) || 1));
  return HORROR_LEVELS[n - 1];
}
