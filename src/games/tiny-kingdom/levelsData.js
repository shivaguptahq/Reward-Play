export const TOWER_DEFS = {
  archer: {
    id: 'archer',
    name: 'Archer',
    role: 'Fast single target',
    color: '#22C55E',
    unlockLevel: 1,
    levels: [
      { cost: 50, range: 5.2, damage: 18, fireRate: 1.5, special: 'Single arrow' },
      { cost: 65, range: 5.8, damage: 28, fireRate: 1.8, special: 'Sharper arrows' },
      { cost: 95, range: 6.4, damage: 34, fireRate: 2.0, special: 'Fires two arrows!' },
    ],
  },
  cannon: {
    id: 'cannon',
    name: 'Cannon',
    role: 'Slow area splash',
    color: '#78716C',
    unlockLevel: 4,
    levels: [
      { cost: 85, range: 4.5, damage: 42, fireRate: 0.6, splash: 2.0, special: 'Area blast' },
      { cost: 95, range: 5.0, damage: 64, fireRate: 0.7, splash: 2.4, special: 'Heavy shell' },
      { cost: 135, range: 5.5, damage: 95, fireRate: 0.8, splash: 2.9, special: 'Leaves shockwave!' },
    ],
  },
  ice: {
    id: 'ice',
    name: 'Ice Spire',
    role: 'Slows & reveals',
    color: '#38BDF8',
    unlockLevel: 6,
    levels: [
      { cost: 70, range: 4.6, damage: 12, fireRate: 1.0, slow: 0.6, special: 'Chills enemies' },
      { cost: 80, range: 5.2, damage: 18, fireRate: 1.15, slow: 0.5, special: 'Deep chill + reveals' },
      { cost: 115, range: 5.8, damage: 26, fireRate: 1.3, slow: 0.45, freezeSec: 0.9, special: 'Brief freeze pulse!' },
    ],
  },
  flame: {
    id: 'flame',
    name: 'Flame Brazier',
    role: 'Short-range burn',
    color: '#F97316',
    unlockLevel: 9,
    levels: [
      { cost: 80, range: 3.4, damage: 20, fireRate: 2.0, burnDps: 14, special: 'Ignites armor' },
      { cost: 95, range: 3.8, damage: 30, fireRate: 2.2, burnDps: 22, special: 'Hot coals' },
      { cost: 130, range: 4.2, damage: 42, fireRate: 2.4, burnDps: 32, spreadBurn: true, special: 'Burning spreads!' },
    ],
  },
  electric: {
    id: 'electric',
    name: 'Tesla Arc',
    role: 'Chain lightning',
    color: '#A855F7',
    unlockLevel: 10,
    levels: [
      { cost: 105, range: 4.9, damage: 32, fireRate: 1.1, chains: 2, special: 'Chains 2 foes' },
      { cost: 115, range: 5.4, damage: 48, fireRate: 1.25, chains: 3, special: 'Bonus vs Armored' },
      { cost: 155, range: 6.0, damage: 70, fireRate: 1.4, chains: 5, special: 'Chains to five!' },
    ],
  },
};

export const ZOMBIE_DEFS = {
  walker: { id: 'walker', name: 'Walker', hp: 55, speed: 1.75, armor: 0, rewardBp: 14, townDmg: 10, color: '#84CC16', scale: 0.9, special: false },
  runner: { id: 'runner', name: 'Runner', hp: 40, speed: 3.25, armor: 0, rewardBp: 16, townDmg: 8, color: '#FACC15', scale: 0.78, special: false },
  tank: { id: 'tank', name: 'Tank', hp: 230, speed: 1.05, armor: 0.15, rewardBp: 30, townDmg: 22, color: '#6366F1', scale: 1.35, special: true },
  armored: { id: 'armored', name: 'Armored', hp: 160, speed: 1.45, armor: 0.55, rewardBp: 28, townDmg: 16, color: '#94A3B8', scale: 1.1, special: true },
  exploder: { id: 'exploder', name: 'Exploder', hp: 90, speed: 2.1, armor: 0, rewardBp: 24, townDmg: 35, color: '#EF4444', scale: 1.0, special: true },
  swarm: { id: 'swarm', name: 'Swarm', hp: 24, speed: 2.55, armor: 0, rewardBp: 8, townDmg: 5, color: '#A3E635', scale: 0.62, special: false },
  healer: { id: 'healer', name: 'Healer', hp: 115, speed: 1.45, armor: 0, rewardBp: 26, townDmg: 12, color: '#2DD4BF', scale: 0.95, special: true },
  boss_brute: { id: 'boss_brute', name: 'Brute King', hp: 780, speed: 0.95, armor: 0.2, rewardBp: 120, townDmg: 65, color: '#B91C1C', scale: 1.9, isBoss: true, ability: 'stun' },
  boss_toxic: { id: 'boss_toxic', name: 'Toxic Giant', hp: 1050, speed: 0.9, armor: 0.15, rewardBp: 150, townDmg: 75, color: '#16A34A', scale: 2.0, isBoss: true, ability: 'toxic' },
  boss_destroyer: { id: 'boss_destroyer', name: 'Armored Destroyer', hp: 1350, speed: 0.95, armor: 0.6, rewardBp: 180, townDmg: 80, color: '#64748B', scale: 2.05, isBoss: true, ability: 'armor_phases' },
  boss_stalker: { id: 'boss_stalker', name: 'Night Stalker', hp: 1450, speed: 1.25, armor: 0.1, rewardBp: 200, townDmg: 85, color: '#312E81', scale: 1.8, isBoss: true, ability: 'stealth' },
  boss_queen: { id: 'boss_queen', name: 'Plague Queen', hp: 1750, speed: 0.95, armor: 0.15, rewardBp: 220, townDmg: 90, color: '#9333EA', scale: 2.0, isBoss: true, ability: 'summon' },
  boss_overlord: { id: 'boss_overlord', name: 'Zombie Overlord', hp: 2400, speed: 1.0, armor: 0.3, rewardBp: 300, townDmg: 100, color: '#111827', scale: 2.25, isBoss: true, ability: 'overlord' },
};

export const KINGDOM_STAR_UPGRADES = [
  { id: 'wall_tier1', starsRequired: 2, label: 'Timber & Stone Walls (+15% Town HP)' },
  { id: 'starting_bp', starsRequired: 5, label: 'Treasury Grant (+25 Starting BP)' },
  { id: 'tower_dmg', starsRequired: 10, label: 'Sharpened Bolts (+12% Tower Damage)' },
  { id: 'tower_rng', starsRequired: 18, label: 'Watchtowers (+10% Tower Range)' },
  { id: 'grand_keep', starsRequired: 28, label: 'Grand Citadel (+25% Town HP & Repair)' },
];

// Paths terminate at center town (0, 0) in 3D world space (-10..+10)
const LANE_PATHS = [
  [[-10, -2], [-5, -2], [-5, 3], [0, 0]],         // West -> Town
  [[10, 2], [5, 2], [5, -3], [0, 0]],            // East -> Town
  [[2, -10], [2, -5], [-2, -4], [0, 0]],         // North -> Town
  [[-2, 10], [-2, 5], [2, 4], [0, 0]],           // South -> Town
];

const PAD_PRESETS = [
  [-6.5, -5.0],
  [-3.0, 1.5],
  [3.0, -1.5],
  [6.5, 5.0],
  [-2.0, -7.0],
  [5.0, -5.5],
  [-5.5, 5.5],
  [2.5, 6.5],
];

const LEVEL_META = {
  1: { name: 'First Gate', note: 'Guided: Place an Archer Tower on a pad to defend against 5 Walkers!', guided: true },
  2: { name: 'Stronger Arrows', note: 'Upgrade your towers to Tier 2 to repel bigger waves!' },
  3: { name: 'Swift Runners', note: 'Fast yellow Runners arrive—cover corners well.' },
  4: { name: 'Powder & Blast', note: 'Cannon Tower unlocked! Great against grouped undead.' },
  5: { name: 'Brute King', note: 'BOSS LEVEL: Brute King slams towers with brief stuns!' },
  6: { name: 'Frostbite', note: 'Ice Spire unlocked! Chills fast Runners cleanly.' },
  7: { name: 'Heavy Tanks', note: 'Tough Tank Zombies march slowly—focus sustained fire.' },
  8: { name: 'Twin Roads', note: 'Two roads with fewer tower pads—plan placement wisely!' },
  9: { name: 'Iron & Flame', note: 'Armored Zombies resist arrows! Unlock Flame Brazier.' },
  10: { name: 'Toxic Giant', note: 'BOSS LEVEL: Electric Tesla Arc unlocked vs Armored & Boss!' },
  15: { name: 'Armored Destroyer', note: 'BOSS LEVEL: Layered steel plates break in phases!' },
  20: { name: 'Night Stalker', note: 'NIGHT BOSS: Keep an Ice Spire near lanes to reveal stealth!' },
  25: { name: 'Plague Queen', note: 'BOSS LEVEL: Summons extra Swarm crawlers mid-walk!' },
  30: { name: 'Zombie Overlord', note: 'FINAL BOSS: Three-phase siege on all four roads!' },
};

export function getTinyKingdomLevel(levelNum) {
  const level = Math.min(30, Math.max(1, Math.floor(Number(levelNum || 1))));
  const pathCount = level >= 21 ? 4 : level >= 11 ? 3 : level >= 8 ? 2 : 1;
  const padsCount = level === 8 ? 5 : Math.min(8, 4 + Math.floor(level / 4));
  const theme = level === 20 || level === 30 || level % 6 === 0 ? 'night' : 'day';
  const bossMap = {
    5: 'boss_brute',
    10: 'boss_toxic',
    15: 'boss_destroyer',
    20: 'boss_stalker',
    25: 'boss_queen',
    30: 'boss_overlord',
  };
  const bossType = bossMap[level] || null;
  const isBoss = Boolean(bossType);

  const waves = [];
  if (level === 1) {
    waves.push({ enemies: [{ type: 'walker', count: 5, interval: 1.5, lane: 0 }] });
  } else {
    const waveCount = isBoss ? 4 : Math.min(5, 2 + Math.floor(level / 5));
    for (let w = 0; w < waveCount; w++) {
      const enemies = [];
      const baseCount = 4 + Math.floor(level * 0.45) + w * 2;
      enemies.push({ type: 'walker', count: baseCount, interval: 1.05, lane: w % pathCount });
      if (level >= 3) enemies.push({ type: 'runner', count: Math.max(2, Math.floor(baseCount * 0.5)), interval: 0.8, lane: (w + 1) % pathCount });
      if (level >= 7 && w >= 1) enemies.push({ type: 'tank', count: Math.max(1, Math.floor(level / 6)), interval: 2.2, lane: w % pathCount });
      if (level >= 9 && w >= 1) enemies.push({ type: 'armored', count: Math.max(2, Math.floor(level / 5)), interval: 1.7, lane: (w + 1) % pathCount });
      if (level >= 12 && w >= 1) enemies.push({ type: 'swarm', count: 6 + Math.floor(level / 3), interval: 0.45, lane: w % pathCount });
      if (level >= 16 && w >= 2) enemies.push({ type: 'exploder', count: 2 + Math.floor(level / 10), interval: 1.5, lane: 0 });
      if (level >= 18 && w >= 1) enemies.push({ type: 'healer', count: 1 + Math.floor(level / 12), interval: 2.4, lane: w % pathCount });
      if (bossType && w === waveCount - 1) {
        enemies.push({ type: bossType, count: 1, interval: 1.0, lane: 0 });
      }
      waves.push({ enemies });
    }
  }

  const meta = LEVEL_META[level] || {};
  return {
    level,
    name: meta.name || `Stage ${level}`,
    note: meta.note || `Defend all ${pathCount} road${pathCount > 1 ? 's' : ''} against incoming waves.`,
    guided: Boolean(meta.guided),
    theme,
    isBoss,
    bossType,
    startingBp: level === 1 ? 100 : 120 + level * 6,
    townMaxHp: 100 + level * 8,
    paths: LANE_PATHS.slice(0, pathCount),
    pads: PAD_PRESETS.slice(0, padsCount).map((pos, idx) => ({ id: idx, x: pos[0], z: pos[1] })),
    waves,
    rewardText: isBoss ? '1.00 Diamonds (First Clear)' : '0.30 First Clear / 0.05 Replay',
  };
}
