// Level 1 v3: COMPLETE REPLACEMENT (7,200px, 45-60s sprint, NO street lamps, NO lights-out).
// Real physics: runSpeed=185px/s, singleJump=105.9px, doubleJump=197.5px.
// Tier 1 = 80px above ground (F - 80), Tier 2 = 160px above ground (F - 160).
// Every standard gap is 90-110px (easily jumpable).

export function buildLevel1V3(F) {
  const width = 7200;
  const T1 = F - 80;
  const T2 = F - 160;

  const platforms = [
    // 0-5s (x 0-700): Start ground + 2 low rocks to jump
    { id: 'v3_g0', x: 0, y: F, w: 720, h: 68, kind: 'ground' },
    { id: 'v3_low1', x: 300, y: F - 34, w: 76, h: 34, kind: 'car' },
    { id: 'v3_low2', x: 520, y: F - 42, w: 80, h: 42, kind: 'car' },

    // 5-12s (x 700-1800): Pit with 3 floating rocks (gaps 95-105px) -> landing ground
    { id: 'v3_fl1', x: 820, y: F - 26, w: 150, h: 20, kind: 'ledge' },
    { id: 'v3_fl2', x: 1070, y: F - 54, w: 150, h: 20, kind: 'ledge' },
    { id: 'v3_fl3', x: 1320, y: F - 28, w: 150, h: 20, kind: 'ledge' },
    { id: 'v3_g1', x: 1570, y: F, w: 300, h: 68, kind: 'ground' },

    // 12-20s (x 1800-3000): TWO ROUTES — Low (faster, 4 walkers + 2 runners) & High Tier 2 (safer, 1 bomb pickup)
    { id: 'v3_low_route', x: 1870, y: F, w: 1130, h: 68, kind: 'ground' },
    { id: 'v3_t1_step_l', x: 1890, y: T1, w: 140, h: 18, kind: 'ledge' },
    { id: 'v3_t2_a', x: 2090, y: T2, w: 220, h: 18, kind: 'ledge' },
    { id: 'v3_t2_b', x: 2410, y: T2, w: 240, h: 18, kind: 'ledge' },
    { id: 'v3_t2_c', x: 2750, y: T2, w: 220, h: 18, kind: 'ledge' },

    // 20-27s (x 3000-3900): First vanishing rock over SAFE ground (teaches mechanic!) -> then 2 over a pit -> CHECKPOINT x=3900
    { id: 'v3_g2_safe', x: 3000, y: F, w: 390, h: 68, kind: 'ground' },
    { id: 'v3_van_teach', x: 3130, y: T1, w: 130, h: 20, kind: 'trick' }, // over safe ground!
    // Pit (3390..3830) with 2 vanishing rocks (gaps ~90-100px)
    { id: 'v3_van_p1', x: 3480, y: F - 22, w: 120, h: 20, kind: 'trick' },
    { id: 'v3_van_p2', x: 3690, y: F - 22, w: 120, h: 20, kind: 'trick' },
    { id: 'v3_g3_cp', x: 3860, y: F, w: 240, h: 68, kind: 'ground' },

    // 27-33s (x 3900-4700): 450px pit (4100..4550) crossed ONLY by lever-called moving rock!
    { id: 'v3_g4_land', x: 4550, y: F, w: 240, h: 68, kind: 'ground' },

    // 33-42s (x 4700-5900): 4 crumbling rocks in a chain (vanish 1s after standing) + Tier 1 platforms for 3 jumpers
    { id: 'v3_cr1', x: 4890, y: F - 24, w: 135, h: 20, kind: 'crumble' },
    { id: 'v3_cr2', x: 5120, y: F - 34, w: 135, h: 20, kind: 'crumble' },
    { id: 'v3_cr3', x: 5350, y: F - 24, w: 135, h: 20, kind: 'crumble' },
    { id: 'v3_cr4', x: 5580, y: F - 16, w: 135, h: 20, kind: 'crumble' },
    { id: 'v3_t1_j1', x: 4990, y: T1, w: 160, h: 16, kind: 'ledge' },
    { id: 'v3_t1_j2', x: 5260, y: T1, w: 160, h: 16, kind: 'ledge' },
    { id: 'v3_t1_j3', x: 5530, y: T1, w: 160, h: 16, kind: 'ledge' },
    { id: 'v3_g5', x: 5810, y: F, w: 260, h: 68, kind: 'ground' },

    // 42-49s (x 5900-6500): Brute + 5 runners behind; 2 vanishing rocks ahead
    { id: 'v3_van_end1', x: 6160, y: F - 22, w: 120, h: 20, kind: 'trick' },
    { id: 'v3_van_end2', x: 6370, y: F - 22, w: 120, h: 20, kind: 'trick' },

    // 49-55s (x 6500-7200): Final sprint -> big red EXIT gate slams shut after hero!
    { id: 'v3_g6_exit', x: 6560, y: F, w: 640, h: 68, kind: 'ground' },
  ];

  return {
    level: 1,
    versionTag: 'L1 v3',
    name: 'The First Night',
    story: 'Run for the red EXIT gate!',
    bgKey: 'BG1',
    diamonds: 1,
    width,
    floorY: F,
    startX: 110,
    exitX: 7060,
    exitLabel: 'EXIT',
    exitGateRed: true,
    blackoutZone: null,
    hasRain: true,
    platforms,
    movingPlatforms: [],
    // 450px pit (4100..4550): One tap calls rock that arrives in 1.5s!
    leverRocks: [
      {
        id: 'v3_lr',
        leverX: 4030,
        leverY: F,
        x: 4130,
        startX: 4130,
        endX: 4410,
        y: F - 18,
        w: 130,
        h: 20,
        moving: false,
        dir: 1,
        speed: 190, // traverses pit in ~1.47s!
      },
    ],
    // CHECKPOINT at x = 3900
    checkpoints: [
      { id: 'v3_cp_3900', x: 3900, y: F, section: 4 },
    ],
    crates: [],
    plates: [],
    gates: [],
    hideSpots: [],
    levers: [],
    puzzles: [],
    pickups: [
      // 1 bomb pickup on High (Tier 2) route
      { id: 'v3_bomb_t2', kind: 'bomb', x: 2530, y: T2 - 22, collected: false },
      // Max 4 diamonds per level: 3 on risky spots along the route + 1 hidden! (Each credited only once)
      { id: 'v3_dia_1', kind: 'diamond', x: 2210, y: T2 - 28, collected: false },
      { id: 'v3_dia_2', kind: 'diamond', x: 3540, y: F - 104, collected: false },
      { id: 'v3_dia_3', kind: 'diamond', x: 5415, y: F - 120, collected: false },
      { id: 'v3_dia_hidden', kind: 'diamond', x: 2860, y: T2 - 84, collected: false, hidden: true },
    ],
    clues: [
      // Visual arrow only (no reading needed)
      { x: 4090, y: F - 76, text: '➔', color: '#38BDF8' },
    ],
    decorProps: [],
    silhouettes: [
      { kind: 'pole', x: 260 },
      { kind: 'tree', x: 980 },
      { kind: 'fence', x: 1740 },
      { kind: 'pole', x: 2480 },
      { kind: 'tree', x: 3260 },
      { kind: 'fence', x: 4040 },
      { kind: 'pole', x: 4860 },
      { kind: 'tree', x: 5680 },
      { kind: 'fence', x: 6420 },
    ],
    // ZERO street lamps & ZERO lights-out event!
    streetLamps: [],
    fires: [
      { x: 620, y: F },
      { x: 2220, y: F },
      { x: 4650, y: F },
      { x: 6880, y: F },
    ],
    debrisZones: [],
    // Exact timeline spawns (never on top of hero!)
    ambushes: [
      // 0-5s: At 1s (x >= 180), 3 walkers burst out behind hero with scream
      {
        id: 'v3_t0',
        x: 180,
        triggered: false,
        kind: 'ground',
        banner: '',
        spawns: [
          { role: 'walker', offsetX: -140, facing: 1 },
          { role: 'walker', offsetX: -185, facing: 1 },
          { role: 'walker', offsetX: -230, facing: 1 },
        ],
      },
      // 5-12s: 2 more rise on landing side, at least 250px ahead
      {
        id: 'v3_t5',
        x: 1280,
        triggered: false,
        kind: 'ground',
        banner: '',
        spawns: [
          { role: 'walker', offsetX: 300, facing: -1 },
          { role: 'walker', offsetX: 360, facing: -1 },
        ],
      },
      // 27-33s: 5 zombies close in from behind at the lever rock pit (good bomb moment!)
      {
        id: 'v3_t27',
        x: 3940,
        triggered: false,
        kind: 'horde',
        banner: '',
        spawns: [
          { role: 'walker', offsetX: -160, facing: 1 },
          { role: 'walker', offsetX: -200, facing: 1 },
          { role: 'runner', offsetX: -245, facing: 1 },
          { role: 'walker', offsetX: -290, facing: 1 },
          { role: 'runner', offsetX: -335, facing: 1 },
        ],
      },
      // 42-49s: Brute smashes through from behind with 5 runners!
      {
        id: 'v3_t42',
        x: 5900,
        triggered: false,
        kind: 'horde',
        banner: '',
        spawns: [
          { role: 'brute', offsetX: -170, facing: 1 },
          { role: 'runner', offsetX: -220, facing: 1 },
          { role: 'runner', offsetX: -265, facing: 1 },
          { role: 'runner', offsetX: -310, facing: 1 },
          { role: 'runner', offsetX: -355, facing: 1 },
          { role: 'runner', offsetX: -400, facing: 1 },
        ],
      },
      // 49-55s: Final sprint burst behind hero!
      {
        id: 'v3_t49',
        x: 6580,
        triggered: false,
        kind: 'ground',
        banner: '',
        spawns: [
          { role: 'runner', offsetX: -160, facing: 1 },
          { role: 'walker', offsetX: -210, facing: 1 },
          { role: 'jumper', offsetX: -260, facing: 1 },
        ],
      },
    ],
    // Initial zombies: 4 walkers in pit stretch + 4 walkers & 2 runners on Low route + 3 jumpers on Tier 1
    zombies: [
      { id: 'v3_w1', role: 'walker', x: 760, minX: 600, maxX: 1800, facing: -1 },
      { id: 'v3_w2', role: 'walker', x: 1620, minX: 1580, maxX: 1860, facing: -1 },
      { id: 'v3_w3', role: 'walker', x: 1690, minX: 1580, maxX: 1860, facing: -1 },
      { id: 'v3_w4', role: 'walker', x: 1760, minX: 1580, maxX: 1860, facing: -1 },
      // 12-20s Low route: 4 walkers + 2 runners
      { id: 'v3_lw1', role: 'walker', x: 2040, minX: 1880, maxX: 2980, facing: -1 },
      { id: 'v3_lw2', role: 'walker', x: 2240, minX: 1880, maxX: 2980, facing: -1 },
      { id: 'v3_lw3', role: 'walker', x: 2480, minX: 1880, maxX: 2980, facing: -1 },
      { id: 'v3_lw4', role: 'walker', x: 2740, minX: 1880, maxX: 2980, facing: -1 },
      { id: 'v3_lr1', role: 'runner', x: 2360, minX: 1880, maxX: 2980, facing: -1 },
      { id: 'v3_lr2', role: 'runner', x: 2860, minX: 1880, maxX: 2980, facing: -1 },
      // 33-42s Tier 1: 3 jumpers
      { id: 'v3_j1', role: 'jumper', x: 5060, y: T1, minX: 4990, maxX: 5150, facing: -1 },
      { id: 'v3_j2', role: 'jumper', x: 5330, y: T1, minX: 5260, maxX: 5420, facing: -1 },
      { id: 'v3_j3', role: 'jumper', x: 5600, y: T1, minX: 5530, maxX: 5690, facing: -1 },
    ],
    scares: [],
    hints: {},
    codeLock: null,
    memoryPuzzle: null,
    chase: null,
  };
}
