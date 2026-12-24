// Parametric & handcrafted level definitions for Zombie Survival.
// Logical viewport height = 300. Ground surface FLOOR_Y = 165 (55% from top -> 45% above bottom edge).
// Strict reachability invariant: no required gap > 100px, no required step-up > 70px.

import { LEVEL_CONFIGS } from './constants.js';
import { buildLevel2, buildLevel3, buildLevel4 } from './levelsData2to4.js';
import { buildLevel5, buildLevel6, buildLevel7 } from './levelsData5to7.js';
import { buildLevel8, buildLevel9, buildLevel10 } from './levelsData8to10.js';

export const FLOOR_Y = 165;
export const PIT_DEATH_Y = 278;
export const BUILT_LEVELS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

export function isLevelBuilt(levelNumber) {
  return BUILT_LEVELS.has(Number(levelNumber));
}

export function getLatestPlayableLevel(unlockedLevel) {
  const maxBuilt = Math.max(...BUILT_LEVELS);
  return Math.max(1, Math.min(Number(unlockedLevel) || 1, maxBuilt));
}

function buildLevel1() {
  const cfg = LEVEL_CONFIGS[0];
  return {
    ...cfg,
    theme: 'graveyard',
    floorY: FLOOR_Y,
    spawn: { x: 130, y: FLOOR_Y },
    finishX: 3500,
    // Playable platforms (earth extends h: 192 below floor so no empty strip ever appears)
    platforms: [
      // Section A: Start & gentle gap jump
      { id: 'g1', x: 0, y: FLOOR_Y, w: 460, h: 192, kind: 'earth_grass' },
      { id: 'g2', x: 540, y: FLOOR_Y, w: 280, h: 192, kind: 'earth_grass' }, // gap 80px
      { id: 'w1', x: 575, y: FLOOR_Y - 68, w: 96, h: 18, kind: 'wood_plank' },

      // Section B: Horizontal moving wooden plank over pit + elevated grass shield island
      {
        id: 'mov_horiz',
        x: 852,
        y: FLOOR_Y - 8,
        baseX: 852,
        baseY: FLOOR_Y - 8,
        w: 96,
        h: 18,
        kind: 'moving',
        axis: 'x',
        rangeX: 38,
        rangeY: 0,
        speed: 1.35,
        phase: 0,
        dx: 0,
        dy: 0,
      },
      { id: 'g3', x: 980, y: FLOOR_Y, w: 420, h: 192, kind: 'earth_grass' },
      { id: 'ledge_grass_1', x: 1090, y: FLOOR_Y - 68, w: 128, h: 18, kind: 'grass_ledge' },

      // Crumbling wooden plank bridge (shakes 0.65s then falls, respawns cleanly)
      {
        id: 'crumble1',
        x: 1430,
        y: FLOOR_Y,
        baseY: FLOOR_Y,
        w: 96,
        h: 18,
        kind: 'crumble',
        crumbleState: 'solid',
        shakeTimer: 0,
        shakeDuration: 0.65,
        respawnTimer: 0,
        respawnDuration: 3.2,
        fallOffset: 0,
        fallVy: 0,
      },

      // Section C: Vertical lift to hidden Key & Medkit balcony + lower Speed Boost lane
      { id: 'g4', x: 1580, y: FLOOR_Y, w: 480, h: 192, kind: 'earth_grass' },
      {
        id: 'mov_vert',
        x: 1660,
        y: FLOOR_Y - 80,
        baseX: 1660,
        baseY: FLOOR_Y - 80,
        w: 96,
        h: 16,
        kind: 'moving',
        axis: 'y',
        rangeX: 0,
        rangeY: 14,
        speed: 1.5,
        phase: 1.1,
        dx: 0,
        dy: 0,
      },
      { id: 'balcony_top', x: 1790, y: FLOOR_Y - 90, w: 220, h: 16, kind: 'wood_plank' },

      // Section D: Elevated plank + crumbling bonus route
      { id: 'g5', x: 2150, y: FLOOR_Y, w: 510, h: 192, kind: 'earth_grass' }, // gap 90px
      { id: 'wood_mid', x: 2260, y: FLOOR_Y - 68, w: 128, h: 18, kind: 'wood_plank' },
      {
        id: 'crumble2',
        x: 2450,
        y: FLOOR_Y - 68,
        baseY: FLOOR_Y - 68,
        w: 96,
        h: 18,
        kind: 'crumble',
        crumbleState: 'solid',
        shakeTimer: 0,
        shakeDuration: 0.65,
        respawnTimer: 0,
        respawnDuration: 3.2,
        fallOffset: 0,
        fallVy: 0,
      },

      // Section E: Shortcut overpass (unlocked by Hidden Key) + Lever -> Exit Gate
      { id: 'g6', x: 2750, y: FLOOR_Y, w: 950, h: 192, kind: 'earth_grass' }, // gap 90px
      { id: 'shortcut_step', x: 2835, y: FLOOR_Y - 66, w: 68, h: 16, kind: 'wood_plank' },
      { id: 'shortcut_bridge', x: 2920, y: FLOOR_Y - 72, w: 330, h: 18, kind: 'wood_plank' },
    ],

    // Collectibles (10 glowing lanterns, 2 medkits, 1 speed boost, 1 shield, 1 hidden key)
    collectibles: [
      { id: 'lan_1', type: 'lantern', x: 290, y: FLOOR_Y - 18, collected: false },
      { id: 'lan_2', type: 'lantern', x: 623, y: FLOOR_Y - 86, collected: false },
      { id: 'lan_3', type: 'lantern', x: 690, y: FLOOR_Y - 18, collected: false },
      { id: 'lan_4', type: 'lantern', x: 900, y: FLOOR_Y - 50, collected: false },
      { id: 'lan_5', type: 'lantern', x: 1478, y: FLOOR_Y - 22, collected: false },
      { id: 'lan_6', type: 'lantern', x: 1850, y: FLOOR_Y - 108, collected: false },
      { id: 'lan_7', type: 'lantern', x: 1935, y: FLOOR_Y - 108, collected: false },
      { id: 'lan_8', type: 'lantern', x: 2324, y: FLOOR_Y - 86, collected: false },
      { id: 'lan_9', type: 'lantern', x: 2498, y: FLOOR_Y - 86, collected: false },
      { id: 'lan_10', type: 'lantern', x: 3340, y: FLOOR_Y - 18, collected: false },
      { id: 'pwr_shield', type: 'shield', x: 1154, y: FLOOR_Y - 88, collected: false },
      { id: 'pwr_speed', type: 'speed', x: 1870, y: FLOOR_Y - 20, collected: false },
      { id: 'med_1', type: 'medkit', x: 1265, y: FLOOR_Y - 20, collected: false },
      { id: 'med_2', type: 'medkit', x: 1900, y: FLOOR_Y - 110, collected: false },
      { id: 'item_key', type: 'key', x: 1985, y: FLOOR_Y - 110, collected: false },
    ],

    // Interactive levers & doors/gates
    levers: [
      { id: 'lvl1_gate_lever', x: 2950, y: FLOOR_Y, targetGateId: 'lvl1_main_gate', pulled: false },
    ],
    gates: [
      {
        id: 'lvl1_main_gate',
        x: 3200,
        y: FLOOR_Y - 96,
        w: 28,
        h: 96,
        openOffset: 0,
        isOpen: false,
        requiresKey: false,
      },
      {
        id: 'lvl1_shortcut_door',
        x: 2945,
        y: FLOOR_Y - 144,
        w: 28,
        h: 72,
        openOffset: 0,
        isOpen: false,
        requiresKey: true,
      },
    ],
    crates: [],
    plates: [],
    hazards: [],
    graves: [
      { id: 'lvl1_gr_crawler', kind: 'crawler', x: 1740, y: FLOOR_Y, state: 'idle', warnTimer: 0 },
    ],

    // Decorative props
    props: [
      { type: 'fence', x: 195, y: FLOOR_Y, w: 32, h: 32 },
      { type: 'grass', x: 250, y: FLOOR_Y, w: 28, h: 28 },
      { type: 'rock', x: 380, y: FLOOR_Y, w: 28, h: 28 },
      { type: 'fence_broken', x: 605, y: FLOOR_Y, w: 32, h: 32 },
      { type: 'grass', x: 1030, y: FLOOR_Y, w: 28, h: 28 },
      { type: 'rock', x: 1320, y: FLOOR_Y, w: 28, h: 28 },
      { type: 'sign_right', x: 1620, y: FLOOR_Y, w: 30, h: 30 },
      { type: 'fence', x: 2195, y: FLOOR_Y, w: 32, h: 32 },
      { type: 'grass', x: 2580, y: FLOOR_Y, w: 28, h: 28 },
      { type: 'fence_broken', x: 2810, y: FLOOR_Y, w: 32, h: 32 },
      { type: 'sign_exit', x: 3440, y: FLOOR_Y, w: 32, h: 32 },
    ],
  };
}

export function createLevelInstance(levelNumber) {
  const lvl = Number(levelNumber) || 1;
  if (lvl === 1) {
    return buildLevel1();
  }
  const cfg = LEVEL_CONFIGS[Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, lvl - 1))];
  if (lvl === 2) return buildLevel2(cfg, FLOOR_Y);
  if (lvl === 3) return buildLevel3(cfg, FLOOR_Y);
  if (lvl === 4) return buildLevel4(cfg, FLOOR_Y);
  if (lvl === 5) return buildLevel5(cfg, FLOOR_Y);
  if (lvl === 6) return buildLevel6(cfg, FLOOR_Y);
  if (lvl === 7) return buildLevel7(cfg, FLOOR_Y);
  if (lvl === 8) return buildLevel8(cfg, FLOOR_Y);
  if (lvl === 9) return buildLevel9(cfg, FLOOR_Y);
  if (lvl === 10) return buildLevel10(cfg, FLOOR_Y);
  return {
    ...cfg,
    theme: 'graveyard',
    floorY: FLOOR_Y,
    spawn: { x: 130, y: FLOOR_Y },
    finishX: cfg.length - 100,
    platforms: [
      { id: 'base1', x: 0, y: FLOOR_Y, w: 1200, h: 192, kind: 'earth_grass' },
      { id: 'base2', x: 1290, y: FLOOR_Y, w: cfg.length - 1150, h: 192, kind: 'earth_grass' },
    ],
    collectibles: [
      { id: `l${lvl}_1`, type: 'lantern', x: 340, y: FLOOR_Y - 18, collected: false },
      { id: `l${lvl}_2`, type: 'lantern', x: 860, y: FLOOR_Y - 18, collected: false },
    ],
    levers: [
      { id: `lvl${lvl}_lever`, x: cfg.length - 560, y: FLOOR_Y, targetGateId: `lvl${lvl}_gate`, pulled: false },
    ],
    gates: [
      {
        id: `lvl${lvl}_gate`,
        x: cfg.length - 320,
        y: FLOOR_Y - 96,
        w: 28,
        h: 96,
        openOffset: 0,
        isOpen: false,
        requiresKey: false,
      },
    ],
    crates: [],
    plates: [],
    hazards: [],
    graves: [],
    props: [{ type: 'sign_exit', x: cfg.length - 160, y: FLOOR_Y, w: 32, h: 32 }],
  };
}
