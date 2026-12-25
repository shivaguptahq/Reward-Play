// Level Design Prompt v2: Handcrafted Start-to-End Campaign Maps (Levels 1-3).
// Real physics: runSpeed=185px/s, gravity=1180, jump=500 (105.9px), doubleJump=465 (197.5px).
// All crate ledges are 230px high (impossible to double-jump without the 96px crate).
// All puzzle gates span solidly from ceiling (-240) to floorY (impossible to skip).
// Level 3 countable props (3 Graves, 2 Red Windows, 4 Broken Lamps = 3-2-4) are ONLY in lit sections.

import { buildLevel1V3 } from './horrorLevel1Fast.js';
import { buildLevels2to5 } from './horrorLevels2to5.js';
import { buildLevels6to15 } from './horrorLevels6to15.js';

export const V2_FLOOR_Y = 262;
export const V2_VIEW_H = 300;
export const V2_CRATE_H = 70; // Easy single-jump up; remaining 160px to 230px ledge is a clean double-jump!
export const V2_CRATE_W = 58;
export const V2_HIGH_LEDGE_H = 230; // Strictly > 197.5px double-jump peak (impossible without crate)!
export const V2_CHASE_RUNNER_SPEED = 150; // Strictly < 185px/s hero speed!

export const V2_LEVEL_LIST = [
  { level: 1, name: 'The First Night', bgKey: 'BG1', diamonds: 4, story: 'Run for the red EXIT gate!', targetSec: 55, built: true },
  { level: 2, name: 'Moving Rocks', bgKey: 'BG2', diamonds: 4, story: 'Ride the drifting rocks to EXIT!', targetSec: 55, built: true },
  { level: 3, name: 'Sleeping Runners', bgKey: 'BG3', diamonds: 4, story: 'Move high — do not wake them!', targetSec: 55, built: true },
  { level: 4, name: 'Vanishing Chains', bgKey: 'BG4', diamonds: 4, story: 'Time every rock before it fades!', targetSec: 55, built: true },
  { level: 5, name: 'Poison Pits', bgKey: 'BG5', diamonds: 4, story: 'Stay above the toxic sludge!', targetSec: 55, built: true },
  { level: 6, name: 'Bridge Breaker', bgKey: 'BG1', diamonds: 4, story: 'Brutes smash the bridges behind you!', targetSec: 55, built: true },
  { level: 7, name: 'Falling Debris', bgKey: 'BG2', diamonds: 4, story: 'Watch the shadows above!', targetSec: 55, built: true },
  { level: 8, name: 'Fire Gaps', bgKey: 'BG3', diamonds: 4, story: 'Leap over the burning gaps!', targetSec: 55, built: true },
  { level: 9, name: 'Slippery Ice', bgKey: 'BG4', diamonds: 4, story: 'Low grip — time every stop!', targetSec: 55, built: true },
  { level: 10, name: 'Collapsing Chase', bgKey: 'BG5', diamonds: 4, story: 'Run as the whole bridge drops!', targetSec: 55, built: true },
  { level: 11, name: 'The Lifts', bgKey: 'BG1', diamonds: 4, story: 'Ride the lifts to the roof!', targetSec: 55, built: true },
  { level: 12, name: 'Faster Horde', bgKey: 'BG2', diamonds: 4, story: 'Outrun the relentless horde!', targetSec: 55, built: true },
  { level: 13, name: 'Blackout Flashes', bgKey: 'BG3', diamonds: 4, story: 'Darkness strikes between flashes!', targetSec: 55, built: true },
  { level: 14, name: 'Toxic Flood', bgKey: 'BG4', diamonds: 4, story: 'Climb — the toxic tide is rising!', targetSec: 55, built: true },
  { level: 15, name: 'Boss Escape', bgKey: 'BG5', diamonds: 4, story: 'Bomb the Boss & reach the chopper!', targetSec: 55, built: true },
];

export function buildV2Level(levelNum) {
  const F = V2_FLOOR_Y;

  if (levelNum === 1) return buildLevel1V3(F);
  if (levelNum >= 2 && levelNum <= 5) return buildLevels2to5(levelNum, F);
  return buildLevels6to15(levelNum, F);

  if (levelNum === 2) {
    // Level 2: Empty Streets (BG1) — 18,100px end-to-end
    const width = 18100;
    const platforms = [
      // S1 (0-2700): Market street with low awnings and moving carts
      { id: 'l2_g1', x: 0, y: F, w: 2700, h: 68, kind: 'ground' },
      { id: 'l2_awn1', x: 640, y: F - 74, w: 220, h: 16, kind: 'ledge' },
      { id: 'l2_awn2', x: 1480, y: F - 76, w: 240, h: 16, kind: 'ledge' },

      // S2 (2700-5200): Radio Part 1 in shop loft (230px high! needs 96px crate!) + CP1
      { id: 'l2_g2', x: 2700, y: F, w: 1500, h: 68, kind: 'ground' },
      { id: 'l2_loft', x: 4200, y: F - V2_HIGH_LEDGE_H, w: 1000, h: V2_HIGH_LEDGE_H + 68, kind: 'solid_wall' },

      // S3 (5200-7700): Power Lamps puzzle (A flips 1&2, B flips 2&3, C flips 3; Answer: A + C)
      { id: 'l2_g3', x: 5200, y: F, w: 2500, h: 68, kind: 'ground' },

      // S4 (7700-10600): Sewer moving platforms + walkers on ledges + Radio Part 2 + CP2
      { id: 'l2_g4a', x: 7700, y: F, w: 420, h: 68, kind: 'ground' },
      { id: 'l2_s4_l1', x: 8380, y: F - 56, w: 340, h: 18, kind: 'ledge' },
      { id: 'l2_s4_l2', x: 9040, y: F - 72, w: 380, h: 18, kind: 'ledge' },
      { id: 'l2_s4_l3', x: 9700, y: F - 56, w: 340, h: 18, kind: 'ledge' },
      { id: 'l2_g4b', x: 10180, y: F, w: 440, h: 68, kind: 'ground' },

      // S5 (10600-13100): Timed door with short jump course (18s = ~12s perfect x 1.5)
      { id: 'l2_g5a', x: 10600, y: F, w: 620, h: 68, kind: 'ground' },
      { id: 'l2_g5b', x: 11320, y: F, w: 360, h: 68, kind: 'ground' },
      { id: 'l2_g5c', x: 11790, y: F, w: 400, h: 68, kind: 'ground' },
      { id: 'l2_g5d', x: 12300, y: F, w: 800, h: 68, kind: 'ground' },
      { id: 'l2_secret_b', x: 11920, y: F - 122, w: 130, h: 16, kind: 'ledge' },

      // S6 (13100-15700): Climb Radio Tower base while debris falls + Part 3 + CP3
      { id: 'l2_g6', x: 13100, y: F, w: 2600, h: 68, kind: 'ground' },
      { id: 'l2_tw1', x: 13840, y: F - 76, w: 220, h: 16, kind: 'ledge' },
      { id: 'l2_tw2', x: 14120, y: F - 148, w: 220, h: 16, kind: 'ledge' },
      { id: 'l2_tw3', x: 14410, y: F - 148, w: 240, h: 16, kind: 'ledge' },

      // S7 (15700-18100): Colour Riddle at Transmitter (Blue -> Green -> Red) -> EXIT
      { id: 'l2_g7', x: 15700, y: F, w: 2400, h: 68, kind: 'ground' },
    ];

    return {
      level: 2,
      name: 'Empty Streets',
      story: 'A radio voice asks you to restore the signal.',
      bgKey: 'BG1',
      diamonds: 2,
      width,
      floorY: F,
      startX: 140,
      exitX: 17960,
      exitLabel: 'TRANSMITTER EXIT',
      blackoutZone: null,
      hasRain: true,
      platforms,
      movingPlatforms: [
        { id: 'l2_cart1', x: 1020, baseX: 1020, y: F - 34, w: 120, h: 20, rangeX: 200, speed: 62, phase: 0 },
        { id: 'l2_cart2', x: 1960, baseX: 1960, y: F - 34, w: 120, h: 20, rangeX: 190, speed: 66, phase: 1.5 },
        { id: 'l2_sew1', x: 8160, baseX: 8160, y: F - 28, w: 130, h: 18, rangeX: 90, speed: 58, phase: 0 },
        { id: 'l2_sew2', x: 8820, baseX: 8820, y: F - 44, w: 130, h: 18, rangeX: 90, speed: 60, phase: 1.1 },
        { id: 'l2_sew3', x: 9480, baseX: 9480, y: F - 44, w: 130, h: 18, rangeX: 90, speed: 62, phase: 2.2 },
      ],
      checkpoints: [
        { id: 'l2_cp1', x: 5040, y: F - V2_HIGH_LEDGE_H, section: 2 },
        { id: 'l2_cp2', x: 10440, y: F, section: 4 },
        { id: 'l2_cp3', x: 15540, y: F, section: 6 },
      ],
      crates: [
        {
          id: 'l2_crate1',
          x: 3560,
          y: F - V2_CRATE_H,
          w: V2_CRATE_W,
          h: V2_CRATE_H,
          homeX: 3560,
          homeY: F - V2_CRATE_H,
          minX: 2780,
          maxX: 4200 - V2_CRATE_W,
          resetX: 3400,
        },
        {
          id: 'l2_crate2',
          x: 3820,
          y: F - V2_CRATE_H,
          w: V2_CRATE_W,
          h: V2_CRATE_H,
          homeX: 3820,
          homeY: F - V2_CRATE_H,
          minX: 2780,
          maxX: 4200 - V2_CRATE_W,
          resetX: 3400,
        },
      ],
      plates: [],
      gates: [
        { id: 'l2_shutter', x: 7520, y: -240, w: 36, h: F + 240, open: false, label: 'ALLEY SHUTTER' },
        { id: 'l2_timed_gate', x: 12860, y: -240, w: 36, h: F + 240, open: false, label: 'TIMED DOOR' },
        { id: 'l2_exit_gate', x: 17820, y: -240, w: 36, h: F + 240, open: false, label: 'TRANSMITTER' },
      ],
      levers: [
        // S3 Power Lamps: A flips (1,2), B flips (2,3), C flips (3). Answer: A + C
        { id: 'l2_amp_a', x: 6400, y: F, puzzle: 'l2_lamps', switchId: 'A', label: 'A', pulled: false },
        { id: 'l2_amp_b', x: 6720, y: F, puzzle: 'l2_lamps', switchId: 'B', label: 'B', pulled: false },
        { id: 'l2_amp_c', x: 7040, y: F, puzzle: 'l2_lamps', switchId: 'C', label: 'C', pulled: false },
        // S5 Timed door lever
        { id: 'l2_timed_lev', x: 11060, y: F, puzzle: 'l2_timed', label: 'OPEN 18s', pulled: false },
        // S7 Colour riddle: Blue -> Green -> Red
        { id: 'l2_col_r', x: 16900, y: F, puzzle: 'l2_colour', colour: 'red', label: 'RED', pulled: false },
        { id: 'l2_col_b', x: 17180, y: F, puzzle: 'l2_colour', colour: 'blue', label: 'BLUE', pulled: false },
        { id: 'l2_col_g', x: 17460, y: F, puzzle: 'l2_colour', colour: 'green', label: 'GREEN', pulled: false },
      ],
      puzzles: [
        {
          id: 'l2_lamps',
          type: 'power_lamps',
          lamps: [false, false, false],
          gateId: 'l2_shutter',
          solved: false,
          hint60: 'A flips lamps 1 & 2, B flips 2 & 3, C flips 3.',
          hint120: 'Light all three by flipping A and C only.',
        },
        {
          id: 'l2_timed',
          type: 'timed_door',
          gateId: 'l2_timed_gate',
          durationSec: 18,
          timeLeft: 0,
          solved: false,
          hint60: 'Pull the lever and run across the gaps before the door closes.',
          hint120: 'You have 18 seconds (more than enough). Re-pull if needed.',
        },
        {
          id: 'l2_colour',
          type: 'colour_riddle',
          order: ['blue', 'green', 'red'],
          progress: [],
          gateId: 'l2_exit_gate',
          solved: false,
          hint60: 'Blue comes just before green. Red is not first.',
          hint120: 'Pull BLUE, then GREEN, then RED.',
        },
      ],
      pickups: [
        { id: 'l2_part1', kind: 'radio', x: 4650, y: F - V2_HIGH_LEDGE_H - 22, collected: false },
        { id: 'l2_part2', kind: 'radio', x: 9220, y: F - 96, collected: false },
        { id: 'l2_part3', kind: 'radio', x: 14530, y: F - 172, collected: false },
        { id: 'l2_secret_med', kind: 'medkit', x: 11985, y: F - 142, collected: false, secret: true },
        { id: 'l2_mid_med', kind: 'medkit', x: 6040, y: F - 18, collected: false },
      ],
      clues: [
        { x: 6720, y: F - 120, text: 'A:(1,2)  B:(2,3)  C:(3)', color: '#7DD3FC' },
        { x: 16560, y: F - 110, text: '“Blue before Green. Red is not first.”', color: '#FDE047' },
      ],
      decorProps: [],
      debrisZones: [
        { x: 13680, timer: 0.4, interval: 2.7, state: 'idle', y: -20 },
        { x: 14240, timer: 1.4, interval: 2.8, state: 'idle', y: -20 },
        { x: 14920, timer: 2.0, interval: 2.6, state: 'idle', y: -20 },
      ],
      zombies: [
        { id: 'l2_z1', type: 'lvl1', x: 8540, minX: 8400, maxX: 8690, y: F - 56, speed: 62, facing: -1 },
        { id: 'l2_z2', type: 'lvl1', x: 9860, minX: 9720, maxX: 10010, y: F - 56, speed: 64, facing: 1 },
        { id: 'l2_z3', type: 'lvl1', x: 13440, minX: 13180, maxX: 13720, speed: 68, facing: -1 },
      ],
      scares: [
        { x: 2450, triggered: false, text: 'Lightning flashes — a figure stands on the awning!' },
      ],
      hints: {},
      codeLock: null,
      memoryPuzzle: null,
      chase: null,
    };
  }

  // Level 3: They Run Now (BG2) — 18,400px end-to-end
  // Countable objects strictly in LIT sections (S1, S2, S3, S5 — ZERO in S4 blackout!):
  //   3 Graves, 2 Red Windows, 4 Broken Lamps  =>  Code Lock = 3 - 2 - 4
  const width = 18400;
  const platforms = [
    // S1 (0-2600): Courtyard; Runner shown behind iron fence
    { id: 'l3_g1', x: 0, y: F, w: 2600, h: 68, kind: 'ground' },

    // S2 (2600-5400): Runner corridor with high shelves to escape onto + CP1
    { id: 'l3_g2', x: 2600, y: F, w: 2800, h: 68, kind: 'ground' },
    { id: 'l3_sh1', x: 3060, y: F - 78, w: 280, h: 18, kind: 'ledge' },
    { id: 'l3_sh2', x: 3560, y: F - 78, w: 280, h: 18, kind: 'ledge' },
    { id: 'l3_sh3', x: 4060, y: F - 78, w: 280, h: 18, kind: 'ledge' },
    { id: 'l3_sh4', x: 4560, y: F - 78, w: 280, h: 18, kind: 'ledge' },

    // S3 (5400-8000): Plate and crate gate (Latch lever reachable from Plate 2)
    { id: 'l3_g3', x: 5400, y: F, w: 2600, h: 68, kind: 'ground' },

    // S4 (8000-10600): Blackout hall (candles mark gaps; ZERO countable code props here!) + CP2
    { id: 'l3_g4a', x: 8000, y: F, w: 640, h: 68, kind: 'ground' },
    { id: 'l3_g4b', x: 8740, y: F, w: 540, h: 68, kind: 'ground' },
    { id: 'l3_g4c', x: 9385, y: F, w: 560, h: 68, kind: 'ground' },
    { id: 'l3_g4d', x: 10050, y: F, w: 550, h: 68, kind: 'ground' },

    // S5 (10600-13100): Memory Lamps in Music Room (4-step sequence + Replay button)
    { id: 'l3_g5', x: 10600, y: F, w: 2500, h: 68, kind: 'ground' },
    { id: 'l3_secret_bal', x: 11880, y: F - 122, w: 150, h: 16, kind: 'ledge' },

    // S6 (13100-16000): Chase! Runner (150px/s < 185px/s hero!) behind, fair jumps, reset to S6 start if caught + CP3
    { id: 'l3_g6a', x: 13100, y: F, w: 860, h: 68, kind: 'ground' },
    { id: 'l3_g6b', x: 14065, y: F, w: 620, h: 68, kind: 'ground' },
    { id: 'l3_g6c', x: 14790, y: F, w: 640, h: 68, kind: 'ground' },
    { id: 'l3_g6d', x: 15540, y: F, w: 460, h: 68, kind: 'ground' },

    // S7 (16000-18400): Code lock at back gate (3-2-4), EXIT
    { id: 'l3_g7', x: 16000, y: F, w: 2400, h: 68, kind: 'ground' },
  ];

  return {
    level: 3,
    name: 'They Run Now',
    story: 'Something fast is hunting you through the old school.',
    bgKey: 'BG2',
    diamonds: 1,
    width,
    floorY: F,
    startX: 140,
    exitX: 18260,
    exitLabel: 'BACK GATE',
    blackoutZone: { x1: 8000, x2: 10600 },
    hasRain: true,
    platforms,
    movingPlatforms: [],
    checkpoints: [
      { id: 'l3_cp1', x: 5240, y: F, section: 2 },
      { id: 'l3_cp2', x: 10440, y: F, section: 4 },
      { id: 'l3_cp3', x: 15840, y: F, section: 6 },
    ],
    crates: [
      {
        id: 'l3_crate1',
        x: 6820,
        y: F - V2_CRATE_H,
        w: V2_CRATE_W,
        h: V2_CRATE_H,
        homeX: 6820,
        homeY: F - V2_CRATE_H,
        minX: 5500,
        maxX: 7780 - V2_CRATE_W,
        resetX: 6620,
      },
    ],
    plates: [
      { id: 'l3_plate1', x: 7180, y: F, w: 72, pressed: false },
      { id: 'l3_plate2', x: 7520, y: F, w: 72, pressed: false },
    ],
    gates: [
      { id: 'l3_plate_gate', x: 7820, y: -240, w: 36, h: F + 240, open: false, label: 'HALL GATE' },
      { id: 'l3_mem_gate', x: 12920, y: -240, w: 36, h: F + 240, open: false, label: 'STAGE DOOR' },
      { id: 'l3_exit_gate', x: 18120, y: -240, w: 36, h: F + 240, open: false, label: 'CODE LOCK' },
    ],
    levers: [
      // Reachable directly from Plate 2!
      { id: 'l3_latch', x: 7640, y: F, puzzle: 'l3_plate', label: 'LATCH', pulled: false },
    ],
    puzzles: [
      {
        id: 'l3_plate',
        type: 'plate_crate',
        plate1Id: 'l3_plate1',
        plate2Id: 'l3_plate2',
        latchLeverId: 'l3_latch',
        gateId: 'l3_plate_gate',
        solved: false,
        hint60: 'Push the crate onto Plate 1, stand on Plate 2, then pull the LATCH lever.',
        hint120: 'Crate -> left plate. You -> right plate. Press LATCH right beside you.',
      },
    ],
    memoryPuzzle: {
      id: 'l3_memory',
      gateId: 'l3_mem_gate',
      zoneX: 11400,
      sequence: [0, 2, 1, 3], // 4-step sequence
      tiles: [
        { idx: 0, x: 11520, y: F, w: 68, color: '#38BDF8', label: '1' },
        { idx: 1, x: 11680, y: F, w: 68, color: '#4ADE80', label: '2' },
        { idx: 2, x: 11840, y: F, w: 68, color: '#FACC15', label: '3' },
        { idx: 3, x: 12000, y: F, w: 68, color: '#F87171', label: '4' },
      ],
      solved: false,
    },
    codeLock: {
      id: 'l3_codelock',
      x: 17960,
      y: F,
      gateId: 'l3_exit_gate',
      code: [3, 2, 4], // 3 Graves, 2 Red Windows, 4 Broken Lamps (all clearly lit!)
      solved: false,
    },
    pickups: [
      { id: 'l3_secret_med', kind: 'medkit', x: 11955, y: F - 142, collected: false, secret: true },
      { id: 'l3_mid_med', kind: 'medkit', x: 6180, y: F - 18, collected: false },
    ],
    clues: [
      { x: 1720, y: F - 115, text: 'COUNT IN LIT ROOMS: GRAVES • RED WINDOWS • BROKEN LAMPS', color: '#FDE047' },
    ],
    // Strictly placed in LIT sections (S1, S2, S3, S5 — NONE in S4 blackout!)
    decorProps: [
      // 3 Graves
      { kind: 'grave', x: 760, y: F },
      { kind: 'grave', x: 2180, y: F },
      { kind: 'grave', x: 5980, y: F },
      // 2 Red Windows
      { kind: 'red_window', x: 1320, y: F - 118 },
      { kind: 'red_window', x: 4380, y: F - 142 },
      // 4 Broken Lamps
      { kind: 'broken_lamp', x: 1020, y: F },
      { kind: 'broken_lamp', x: 3440, y: F },
      { kind: 'broken_lamp', x: 6420, y: F },
      { kind: 'broken_lamp', x: 11120, y: F },
      // Candles ONLY inside S4 blackout to light gaps
      { kind: 'candle', x: 8620, y: F },
      { kind: 'candle', x: 8760, y: F },
      { kind: 'candle', x: 9260, y: F },
      { kind: 'candle', x: 9405, y: F },
      { kind: 'candle', x: 9925, y: F },
      { kind: 'candle', x: 10070, y: F },
    ],
    debrisZones: [],
    zombies: [
      // S1: Runner shown safely behind fence (visual intro)
      { id: 'l3_z_fence', type: 'lvl2', x: 1960, minX: 1840, maxX: 2120, speed: 100, facing: -1, behindFence: true },
      // S2: Patrolling Runner with high shelves above
      { id: 'l3_z_s2', type: 'lvl2', x: 3920, minX: 3000, maxX: 4860, speed: 120, facing: -1 },
    ],
    chase: {
      startX: 13220,
      endX: 15640,
      runnerSpeed: V2_CHASE_RUNNER_SPEED, // 150px/s < 185px/s hero!
      active: false,
      done: false,
      runnerX: 12960,
      runnerY: F,
    },
    scares: [
      { x: 3680, triggered: false, text: 'A zombie bursts past the window!' },
    ],
    hints: {},
  };
}
