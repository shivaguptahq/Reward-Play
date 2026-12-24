// Parametric & handcrafted level definitions for Zombie Survival (Levels 1..10).
// Logical vertical height = 360. Ground surface y = 296.
// Strict reachability invariant: no required gap > 120, no required step-up > 80.

import { LEVEL_CONFIGS } from './constants.js';

export const FLOOR_Y = 296;
export const PIT_DEATH_Y = 392;

function buildLevel1() {
  const cfg = LEVEL_CONFIGS[0];
  return {
    ...cfg,
    theme: 'graveyard',
    floorY: FLOOR_Y,
    spawn: { x: 110, y: FLOOR_Y },
    finishX: 3500,
    // Playable solid floor segments (5 small gaps strictly 80..105px wide)
    platforms: [
      { id: 'g1', x: 0, y: FLOOR_Y, w: 620, h: 90, kind: 'ground' },
      { id: 'g2', x: 700, y: FLOOR_Y, w: 300, h: 90, kind: 'ground' }, // gap 80px
      { id: 'g3', x: 1095, y: FLOOR_Y, w: 485, h: 90, kind: 'ground' }, // gap 95px
      // Low stepping crypt (step up 44px <= 80px limit)
      { id: 'ledge1', x: 1280, y: FLOOR_Y - 44, w: 180, h: 44, kind: 'stone' },
      { id: 'g4', x: 1680, y: FLOOR_Y, w: 320, h: 90, kind: 'ground' }, // gap 100px
      { id: 'g5', x: 2100, y: FLOOR_Y, w: 550, h: 90, kind: 'ground' }, // gap 100px
      // Second easy crypt step (48px <= 80px limit)
      { id: 'ledge2', x: 2260, y: FLOOR_Y - 48, w: 190, h: 48, kind: 'stone' },
      { id: 'g6', x: 2755, y: FLOOR_Y, w: 960, h: 90, kind: 'ground' }, // gap 105px -> finish
    ],
    // Interactive levers (Level 1: one easy lever opens the gate)
    levers: [
      { id: 'lvl1_gate_lever', x: 2980, y: FLOOR_Y, targetGateId: 'lvl1_main_gate', pulled: false },
    ],
    gates: [
      {
        id: 'lvl1_main_gate',
        x: 3240,
        y: FLOOR_Y - 120,
        w: 24,
        h: 120,
        openOffset: 0,
        isOpen: false,
      },
    ],
    crates: [],
    plates: [],
    hazards: [],
    // Decorative props (gravestones, crooked crosses) for Level 1 tutorial atmosphere
    props: [
      { type: 'gravestone', x: 240, y: FLOOR_Y, w: 28, h: 36 },
      { type: 'gravestone', x: 430, y: FLOOR_Y, w: 32, h: 42 },
      { type: 'gravestone', x: 840, y: FLOOR_Y, w: 26, h: 34 },
      { type: 'gravestone', x: 1350, y: FLOOR_Y - 44, w: 26, h: 34 },
      { type: 'gravestone', x: 1850, y: FLOOR_Y, w: 30, h: 40 },
      { type: 'gravestone', x: 2340, y: FLOOR_Y - 48, w: 28, h: 36 },
      { type: 'gravestone', x: 2860, y: FLOOR_Y, w: 28, h: 38 },
    ],
  };
}

export function createLevelInstance(levelNumber) {
  const lvl = Number(levelNumber) || 1;
  if (lvl === 1) {
    return buildLevel1();
  }
  // Placeholder scalable template for Levels 2..10 until Stage 4 crafts each puzzle level
  const cfg = LEVEL_CONFIGS[Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, lvl - 1))];
  return {
    ...cfg,
    theme: 'graveyard',
    floorY: FLOOR_Y,
    spawn: { x: 110, y: FLOOR_Y },
    finishX: cfg.length - 100,
    platforms: [
      { id: 'base1', x: 0, y: FLOOR_Y, w: 1200, h: 90, kind: 'ground' },
      { id: 'base2', x: 1300, y: FLOOR_Y, w: cfg.length - 1150, h: 90, kind: 'ground' },
    ],
    levers: [
      { id: `lvl${lvl}_lever`, x: cfg.length - 560, y: FLOOR_Y, targetGateId: `lvl${lvl}_gate`, pulled: false },
    ],
    gates: [
      {
        id: `lvl${lvl}_gate`,
        x: cfg.length - 320,
        y: FLOOR_Y - 120,
        w: 24,
        h: 120,
        openOffset: 0,
        isOpen: false,
      },
    ],
    crates: [],
    plates: [],
    hazards: [],
    props: [{ type: 'gravestone', x: 320, y: FLOOR_Y, w: 28, h: 38 }],
  };
}
