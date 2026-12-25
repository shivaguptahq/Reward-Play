// Levels 6-15 in exact L1 v3 style:
// 45-60s (~7,000-7,300px), 1 new idea each, midpoint CP, max 4 diamonds (3 risky + 1 hidden),
// unique BG rotation (BG1-BG5, one per level), 0 street lamps, red EXIT gate (helicopter on L15).

export function buildLevels6to15(levelNum, F) {
  const T1 = F - 80;
  const T2 = F - 160;
  const bgMap = { 6: 'BG1', 7: 'BG2', 8: 'BG3', 9: 'BG4', 10: 'BG5', 11: 'BG1', 12: 'BG2', 13: 'BG3', 14: 'BG4', 15: 'BG5' };
  const names = {
    6: 'Bridge Breaker',
    7: 'Falling Debris',
    8: 'Fire Gaps',
    9: 'Slippery Ice',
    10: 'Collapsing Chase',
    11: 'The Lifts',
    12: 'Faster Horde',
    13: 'Blackout Flashes',
    14: 'Toxic Flood',
    15: 'Boss Escape',
  };
  const stories = {
    6: 'Brutes smash the bridges behind you!',
    7: 'Watch the shadows above!',
    8: 'Leap over the burning gaps!',
    9: 'Low grip — time every stop!',
    10: 'Run as the whole bridge drops!',
    11: 'Ride the lifts to the roof!',
    12: 'Outrun the relentless horde!',
    13: 'Darkness strikes between flashes!',
    14: 'Climb — the toxic tide is rising!',
    15: 'Bomb the Boss & reach the chopper!',
  };

  const width = levelNum === 15 ? 7400 : 7100;
  const exitX = width - 140;
  const bgKey = bgMap[levelNum] || 'BG1';

  const base = {
    level: levelNum,
    versionTag: `L${levelNum} v3`,
    name: names[levelNum],
    story: stories[levelNum],
    bgKey,
    diamonds: 4,
    width,
    floorY: F,
    startX: 110,
    exitX,
    exitLabel: levelNum === 15 ? 'CHOPPER' : 'EXIT',
    exitGateRed: true,
    isHelicopterExit: levelNum === 15,
    blackoutZone: null,
    blackoutFlash: levelNum === 13,
    iceLevel: levelNum === 9,
    toxicFlood: levelNum === 14 ? { startY: F + 38, minY: F - 64, riseSpeed: 4.5 } : null,
    hasRain: levelNum % 2 === 1,
    platforms: [],
    movingPlatforms: [],
    movingLifts: [],
    leverRocks: [],
    poisonPits: [],
    fireGaps: [],
    checkpoints: [{ id: `l${levelNum}_cp_mid`, x: 3560, y: F, section: 4 }],
    crates: [],
    plates: [],
    gates: [],
    hideSpots: [],
    levers: [],
    puzzles: [],
    pickups: [
      { id: `l${levelNum}_bomb1`, kind: 'bomb', x: 1840, y: T1 - 24, collected: false },
      { id: `l${levelNum}_dia_1`, kind: 'diamond', x: 1220, y: T1 - 28, collected: false },
      { id: `l${levelNum}_dia_2`, kind: 'diamond', x: 2660, y: T2 - 26, collected: false },
      { id: `l${levelNum}_dia_3`, kind: 'diamond', x: 5280, y: T1 - 28, collected: false },
      { id: `l${levelNum}_dia_hidden`, kind: 'diamond', x: 4280, y: T2 - 66, collected: false, hidden: true },
    ],
    clues: [],
    decorProps: [],
    silhouettes: [
      { kind: 'pole', x: 340 }, { kind: 'tree', x: 1420 }, { kind: 'fence', x: 2620 },
      { kind: 'pole', x: 3780 }, { kind: 'tree', x: 5040 }, { kind: 'fence', x: 6340 },
    ],
    streetLamps: [],
    fires: [{ x: 580, y: F }, { x: 2920, y: F }, { x: 5480, y: F }, { x: width - 380, y: F }],
    debrisZones: [],
    ambushes: [],
    zombies: [],
    scares: [],
    hints: { 1: stories[levelNum] },
    codeLock: null,
    memoryPuzzle: null,
    chase: null,
  };

  // Standard reachable 7,100px backbone tailored with each level's signature idea
  if (levelNum === 6) {
    // Brute breaks crumbling bridges
    base.platforms = [
      { id: 'l6_g0', x: 0, y: F, w: 900, h: 68, kind: 'ground' },
      { id: 'l6_cr1', x: 990, y: F - 16, w: 150, h: 20, kind: 'crumble' },
      { id: 'l6_cr2', x: 1230, y: F - 16, w: 150, h: 20, kind: 'crumble' },
      { id: 'l6_g1', x: 1470, y: F, w: 1980, h: 68, kind: 'ground' },
      { id: 'l6_t1', x: 1740, y: T1, w: 220, h: 18, kind: 'ledge' },
      { id: 'l6_t2', x: 2560, y: T2, w: 220, h: 18, kind: 'ledge' },
      { id: 'l6_g2', x: 3450, y: F, w: 580, h: 68, kind: 'ground' },
      { id: 'l6_cr3', x: 4120, y: F - 18, w: 140, h: 20, kind: 'crumble' },
      { id: 'l6_t2h', x: 4190, y: T2, w: 190, h: 18, kind: 'ledge' },
      { id: 'l6_cr4', x: 4350, y: F - 18, w: 140, h: 20, kind: 'crumble' },
      { id: 'l6_cr5', x: 4580, y: F - 18, w: 140, h: 20, kind: 'crumble' },
      { id: 'l6_g3', x: 4810, y: F, w: 2290, h: 68, kind: 'ground' },
      { id: 'l6_t3', x: 5180, y: T1, w: 220, h: 18, kind: 'ledge' },
    ];
    base.zombies = [
      { id: 'l6_b1', role: 'brute', x: 640, minX: 200, maxX: 880, facing: -1 },
      { id: 'l6_b2', role: 'brute', x: 1940, minX: 1500, maxX: 3300, facing: -1 },
      { id: 'l6_r1', role: 'runner', x: 2820, minX: 1500, maxX: 3300, facing: -1 },
      { id: 'l6_b3', role: 'brute', x: 5400, minX: 4860, maxX: 6800, facing: -1 },
      { id: 'l6_j1', role: 'jumper', x: 6100, minX: 4860, maxX: 6800, facing: -1 },
    ];
    base.ambushes = [
      { id: 'l6_a1', x: 360, triggered: false, kind: 'ground', banner: '', spawns: [{ role: 'brute', offsetX: -180, facing: 1 }, { role: 'walker', offsetX: -230, facing: 1 }] },
      { id: 'l6_a2', x: 3680, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'brute', offsetX: -170, facing: 1 }, { role: 'runner', offsetX: -230, facing: 1 }, { role: 'runner', offsetX: -280, facing: 1 }] },
    ];
    return base;
  }

  if (levelNum === 7) {
    // Falling debris gauntlet
    base.platforms = [
      { id: 'l7_g0', x: 0, y: F, w: 7100, h: 68, kind: 'ground' },
      { id: 'l7_t1', x: 1120, y: T1, w: 220, h: 18, kind: 'ledge' },
      { id: 'l7_t1b', x: 1740, y: T1, w: 220, h: 18, kind: 'ledge' },
      { id: 'l7_t2', x: 2560, y: T2, w: 220, h: 18, kind: 'ledge' },
      { id: 'l7_t2h', x: 4190, y: T2, w: 190, h: 18, kind: 'ledge' },
      { id: 'l7_t3', x: 5180, y: T1, w: 220, h: 18, kind: 'ledge' },
      { id: 'l7_tr1', x: 3040, y: T1, w: 160, h: 18, kind: 'trick' },
    ];
    base.debrisZones = [620, 1080, 1520, 2140, 2720, 3260, 3920, 4460, 5020, 5660, 6240].map((x, i) => ({
      x, timer: (i % 3) * 0.7, interval: 2.3, state: 'idle', y: -20,
    }));
    base.zombies = [
      { id: 'l7_w1', role: 'walker', x: 740, facing: -1 },
      { id: 'l7_r1', role: 'runner', x: 1820, facing: -1 },
      { id: 'l7_j1', role: 'jumper', x: 2880, facing: -1 },
      { id: 'l7_b1', role: 'brute', x: 4220, facing: -1 },
      { id: 'l7_r2', role: 'runner', x: 5560, facing: -1 },
      { id: 'l7_j2', role: 'jumper', x: 6420, facing: -1 },
    ];
    base.ambushes = [
      { id: 'l7_a1', x: 320, triggered: false, kind: 'ground', banner: '', spawns: [{ role: 'runner', offsetX: -160, facing: 1 }, { role: 'walker', offsetX: -210, facing: 1 }] },
      { id: 'l7_a2', x: 3680, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'runner', offsetX: -160, facing: 1 }, { role: 'jumper', offsetX: 220, facing: -1 }, { role: 'crawler', offsetX: 260, facing: -1 }] },
    ];
    return base;
  }

  if (levelNum === 8) {
    // Fire gaps
    base.platforms = [
      { id: 'l8_g0', x: 0, y: F, w: 7100, h: 68, kind: 'ground' },
      { id: 'l8_t1', x: 1120, y: T1, w: 220, h: 18, kind: 'ledge' },
      { id: 'l8_t1b', x: 1740, y: T1, w: 220, h: 18, kind: 'ledge' },
      { id: 'l8_t2', x: 2560, y: T2, w: 220, h: 18, kind: 'ledge' },
      { id: 'l8_t2h', x: 4190, y: T2, w: 190, h: 18, kind: 'ledge' },
      { id: 'l8_t3', x: 5180, y: T1, w: 220, h: 18, kind: 'ledge' },
    ];
    base.fireGaps = [
      { x: 680, w: 96 }, { x: 1380, w: 102 }, { x: 2120, w: 108 },
      { x: 2940, w: 110 }, { x: 3860, w: 104 }, { x: 4620, w: 112 },
      { x: 5520, w: 110 }, { x: 6180, w: 114 },
    ];
    base.zombies = [
      { id: 'l8_r1', role: 'runner', x: 960, facing: -1 },
      { id: 'l8_j1', role: 'jumper', x: 1920, facing: -1 },
      { id: 'l8_w1', role: 'walker', x: 2740, facing: -1 },
      { id: 'l8_b1', role: 'brute', x: 4320, facing: -1 },
      { id: 'l8_r2', role: 'runner', x: 5840, facing: -1 },
      { id: 'l8_j2', role: 'jumper', x: 6540, facing: -1 },
    ];
    base.ambushes = [
      { id: 'l8_a1', x: 340, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'runner', offsetX: -160, facing: 1 }, { role: 'walker', offsetX: -210, facing: 1 }] },
      { id: 'l8_a2', x: 3680, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'runner', offsetX: -170, facing: 1 }, { role: 'runner', offsetX: -220, facing: 1 }] },
    ];
    return base;
  }

  if (levelNum === 9 || levelNum === 10 || levelNum === 12 || levelNum === 13) {
    // 9: Slippery ice, 10: Collapsing bridge chase, 12: Faster horde, 13: Blackout flashes
    const isBridge = levelNum === 10;
    base.platforms = [
      { id: `l${levelNum}_g0`, x: 0, y: F, w: isBridge ? 880 : 7100, h: 68, kind: 'ground' },
      { id: `l${levelNum}_t1`, x: 1120, y: T1, w: 220, h: 18, kind: 'ledge' },
      { id: `l${levelNum}_t1b`, x: 1740, y: T1, w: 220, h: 18, kind: 'ledge' },
      { id: `l${levelNum}_t2`, x: 2560, y: T2, w: 220, h: 18, kind: 'ledge' },
      { id: `l${levelNum}_t2h`, x: 4190, y: T2, w: 190, h: 18, kind: 'ledge' },
      { id: `l${levelNum}_t3`, x: 5180, y: T1, w: 220, h: 18, kind: 'ledge' },
    ];
    if (isBridge) {
      for (let bx = 970; bx < 6300; bx += 220) {
        base.platforms.push({ id: `l10_cr_${bx}`, x: bx, y: F - 16, w: 130, h: 20, kind: 'crumble' });
      }
      base.platforms.push({ id: 'l10_g_mid', x: 3440, y: F, w: 320, h: 68, kind: 'ground' });
      base.platforms.push({ id: 'l10_g_end', x: 6320, y: F, w: 780, h: 68, kind: 'ground' });
    }
    const density = levelNum === 12 ? 12 : 7;
    const roles = ['walker', 'runner', 'jumper', 'brute', 'crawler'];
    for (let i = 0; i < density; i++) {
      base.zombies.push({
        id: `l${levelNum}_z_${i}`,
        role: roles[i % roles.length],
        x: 680 + i * Math.floor(5800 / density),
        facing: -1,
      });
    }
    base.ambushes = [
      { id: `l${levelNum}_a1`, x: 300, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'runner', offsetX: -160, facing: 1 }, { role: 'runner', offsetX: -210, facing: 1 }] },
      { id: `l${levelNum}_a2`, x: 3680, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'brute', offsetX: -170, facing: 1 }, { role: 'runner', offsetX: -220, facing: 1 }, { role: 'jumper', offsetX: 240, facing: -1 }] },
      { id: `l${levelNum}_a3`, x: 5600, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'runner', offsetX: -150, facing: 1 }, { role: 'runner', offsetX: -200, facing: 1 }, { role: 'runner', offsetX: -250, facing: 1 }] },
    ];
    return base;
  }

  if (levelNum === 11) {
    // Vertical lifts
    base.platforms = [
      { id: 'l11_g0', x: 0, y: F, w: 7100, h: 68, kind: 'ground' },
      { id: 'l11_t1', x: 1120, y: T1, w: 220, h: 18, kind: 'ledge' },
      { id: 'l11_t1b', x: 1740, y: T1, w: 220, h: 18, kind: 'ledge' },
      { id: 'l11_t2', x: 2560, y: T2, w: 220, h: 18, kind: 'ledge' },
      { id: 'l11_t2h', x: 4190, y: T2, w: 190, h: 18, kind: 'ledge' },
      { id: 'l11_t3', x: 5180, y: T1, w: 220, h: 18, kind: 'ledge' },
    ];
    base.movingLifts = [
      { id: 'l11_lift1', x: 920, baseY: F - 64, y: F - 64, w: 120, h: 18, rangeY: 56, speed: 65, phase: 0 },
      { id: 'l11_lift2', x: 2340, baseY: F - 96, y: F - 96, w: 120, h: 18, rangeY: 64, speed: 70, phase: 1.2 },
      { id: 'l11_lift3', x: 4000, baseY: F - 88, y: F - 88, w: 120, h: 18, rangeY: 68, speed: 74, phase: 2.1 },
    ];
    base.zombies = [
      { id: 'l11_w1', role: 'walker', x: 760, facing: -1 },
      { id: 'l11_r1', role: 'runner', x: 1960, facing: -1 },
      { id: 'l11_j1', role: 'jumper', x: 3120, facing: -1 },
      { id: 'l11_b1', role: 'brute', x: 4860, facing: -1 },
      { id: 'l11_r2', role: 'runner', x: 5980, facing: -1 },
    ];
    base.ambushes = [
      { id: 'l11_a1', x: 360, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'runner', offsetX: -160, facing: 1 }, { role: 'jumper', offsetX: 220, facing: -1 }] },
      { id: 'l11_a2', x: 3680, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'brute', offsetX: -180, facing: 1 }, { role: 'runner', offsetX: -230, facing: 1 }] },
    ];
    return base;
  }

  if (levelNum === 14) {
    // Rising toxic flood — climb elevated rocks!
    base.platforms = [
      { id: 'l14_g0', x: 0, y: F, w: 7100, h: 68, kind: 'ground' },
      { id: 'l14_e1', x: 420, y: T1, w: 300, h: 18, kind: 'ledge' },
      { id: 'l14_e2', x: 840, y: T1, w: 300, h: 18, kind: 'ledge' },
      { id: 'l14_e3', x: 1260, y: T1, w: 300, h: 18, kind: 'ledge' },
      { id: 'l14_e4', x: 1680, y: T1, w: 300, h: 18, kind: 'ledge' },
      { id: 'l14_e5', x: 2100, y: T1, w: 300, h: 18, kind: 'ledge' },
      { id: 'l14_t2', x: 2560, y: T2, w: 260, h: 18, kind: 'ledge' },
      { id: 'l14_e6', x: 2940, y: T1, w: 300, h: 18, kind: 'ledge' },
      { id: 'l14_e7', x: 3360, y: T1, w: 420, h: 18, kind: 'ledge' },
      { id: 'l14_e8', x: 3900, y: T1, w: 260, h: 18, kind: 'ledge' },
      { id: 'l14_t2h', x: 4190, y: T2, w: 210, h: 18, kind: 'ledge' },
      { id: 'l14_e9', x: 4520, y: T1, w: 300, h: 18, kind: 'ledge' },
      { id: 'l14_e10', x: 4940, y: T1, w: 460, h: 18, kind: 'ledge' },
      { id: 'l14_e11', x: 5520, y: T1, w: 300, h: 18, kind: 'ledge' },
      { id: 'l14_e12', x: 5940, y: T1, w: 300, h: 18, kind: 'ledge' },
      { id: 'l14_e13', x: 6360, y: T1, w: 360, h: 18, kind: 'ledge' },
    ];
    base.zombies = [
      { id: 'l14_j1', role: 'jumper', x: 1380, y: T1, facing: -1 },
      { id: 'l14_r1', role: 'runner', x: 2220, y: T1, facing: -1 },
      { id: 'l14_j2', role: 'jumper', x: 4660, y: T1, facing: -1 },
      { id: 'l14_b1', role: 'brute', x: 5120, y: T1, facing: -1 },
      { id: 'l14_r2', role: 'runner', x: 6480, y: T1, facing: -1 },
    ];
    base.ambushes = [
      { id: 'l14_a1', x: 360, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'jumper', offsetX: -160, facing: 1 }] },
      { id: 'l14_a2', x: 3680, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'runner', offsetX: -170, facing: 1 }, { role: 'jumper', offsetX: 220, facing: -1 }] },
    ];
    return base;
  }

  // Level 15: Boss chase & Helicopter Escape (BG5) — Boss has 500 HP, loses 20% (100) per bomb!
  base.platforms = [
    { id: 'l15_g0', x: 0, y: F, w: 7400, h: 68, kind: 'ground' },
    { id: 'l15_t1', x: 1120, y: T1, w: 240, h: 18, kind: 'ledge' },
    { id: 'l15_t1b', x: 1740, y: T1, w: 240, h: 18, kind: 'ledge' },
    { id: 'l15_t2', x: 2560, y: T2, w: 240, h: 18, kind: 'ledge' },
    { id: 'l15_t2h', x: 4190, y: T2, w: 210, h: 18, kind: 'ledge' },
    { id: 'l15_t3', x: 5180, y: T1, w: 240, h: 18, kind: 'ledge' },
    { id: 'l15_tr1', x: 3120, y: T1, w: 160, h: 18, kind: 'trick' },
    { id: 'l15_cr1', x: 5620, y: T1, w: 150, h: 18, kind: 'crumble' },
  ];
  base.pickups.push({ id: 'l15_bomb2', kind: 'bomb', x: 3820, y: F - 26, collected: false });
  base.pickups.push({ id: 'l15_bomb3', kind: 'bomb', x: 5300, y: T1 - 24, collected: false });
  base.zombies = [
    { id: 'l15_boss', role: 'boss', x: 420, minX: 120, maxX: 7200, facing: 1 },
    { id: 'l15_r1', role: 'runner', x: 1860, facing: -1 },
    { id: 'l15_j1', role: 'jumper', x: 3200, facing: -1 },
    { id: 'l15_r2', role: 'runner', x: 4880, facing: -1 },
    { id: 'l15_b1', role: 'brute', x: 6120, facing: -1 },
  ];
  base.ambushes = [
    { id: 'l15_a1', x: 2000, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'runner', offsetX: -180, facing: 1 }, { role: 'walker', offsetX: -230, facing: 1 }] },
    { id: 'l15_a2', x: 4600, triggered: false, kind: 'horde', banner: '', spawns: [{ role: 'runner', offsetX: -170, facing: 1 }, { role: 'jumper', offsetX: 230, facing: -1 }] },
  ];
  return base;
}
