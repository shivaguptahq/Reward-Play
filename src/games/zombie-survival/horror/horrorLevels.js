// Handcrafted level layouts, wave spawn schedules, objectives, and hazards for the new 15-level Horror Campaign.
// Levels 1-3 are fully playable right now; Levels 4-15 have full config metadata ready for the next phase.

import { getHorrorLevelConfig, WAVE_START_TIMES } from './horrorConfig.js';

export const HORROR_FLOOR_Y = 262;
export const HORROR_VIEW_H = 300;

/**
 * Generates an exact wave spawn queue spreading all zombies across each wave's time slot.
 * - Wave 1 gets ~15% of total zombies.
 * - Final wave gets the largest share and spawns up to the level target time.
 * - Never spawns before its wave start time, so a fast player cannot skip ahead.
 */
export function buildWaveSchedule(levelCfg) {
  const waveStarts = WAVE_START_TIMES[levelCfg.waves] || WAVE_START_TIMES[4];
  const totalTime = levelCfg.timeSec;
  const [l1Total, l2Total, l3Total] = levelCfg.zombies;
  const total = l1Total + l2Total + l3Total;

  // Share weights: Wave 1 ~15%, middle waves ramp smoothly, final wave largest
  const weights =
    levelCfg.waves === 4
      ? [0.15, 0.22, 0.28, 0.35]
      : levelCfg.waves === 5
      ? [0.15, 0.17, 0.20, 0.22, 0.26]
      : [0.13, 0.14, 0.16, 0.17, 0.19, 0.21];

  const waveCounts = weights.map((w) => Math.max(1, Math.round(total * w)));
  // Adjust rounding drift on the final wave
  const diff = total - waveCounts.reduce((a, b) => a + b, 0);
  waveCounts[waveCounts.length - 1] = Math.max(1, waveCounts[waveCounts.length - 1] + diff);

  // Build typed zombie pool respecting runnersFromWave (e.g., Level 3 Runners arrive in Wave 3+)
  const l2StartWave = (levelCfg.runnersFromWave || 1) - 1;
  const queue = [];

  let l1Left = l1Total;
  let l2Left = l2Total;
  let l3Left = l3Total;

  for (let w = 0; w < levelCfg.waves; w++) {
    const startSec = waveStarts[w];
    const endSec = w + 1 < levelCfg.waves ? waveStarts[w + 1] - 4 : totalTime - 4;
    const span = Math.max(8, endSec - startSec);
    const count = waveCounts[w];

    for (let i = 0; i < count; i++) {
      const progress = count <= 1 ? 0.5 : i / (count - 1);
      const spawnAt = Math.round((startSec + 1.5 + progress * (span - 2)) * 100) / 100;

      let type = 'lvl1';
      if (w >= l2StartWave && l2Left > 0 && (l1Left <= 0 || i % 3 === 1 || w >= levelCfg.waves - 1)) {
        type = 'lvl2';
        l2Left -= 1;
      } else if (l3Left > 0 && w >= 2 && i % 5 === 4) {
        type = 'lvl3';
        l3Left -= 1;
      } else if (l1Left > 0) {
        type = 'lvl1';
        l1Left -= 1;
      } else if (l2Left > 0) {
        type = 'lvl2';
        l2Left -= 1;
      } else if (l3Left > 0) {
        type = 'lvl3';
        l3Left -= 1;
      }

      queue.push({
        wave: w + 1,
        spawnAt,
        type,
        side: (w + i) % 2 === 0 ? 'right' : 'left',
        spawned: false,
      });
    }
  }

  return queue.sort((a, b) => a.spawnAt - b.spawnAt);
}

/**
 * Builds the arena geometry, platforms, and initial objective items for Levels 1-3.
 * Every platform is reachable via single jump (~105px peak) or double jump (~185px total).
 */
export function buildHorrorArena(levelNum) {
  const cfg = getHorrorLevelConfig(levelNum);
  const floorY = HORROR_FLOOR_Y;

  if (cfg.level === 1) {
    // Level 1: The First Night — Graveyard Gate (BG1, wide arena, easy verticality, no hazards)
    const width = 980;
    return {
      cfg,
      width,
      floorY,
      spawnX: width * 0.5,
      platforms: [
        { id: 'l1_g', x: 0, y: floorY, w: width, h: 64, kind: 'ground' },
        { id: 'l1_p1', x: 130, y: floorY - 68, w: 145, h: 18, kind: 'ledge' },
        { id: 'l1_p2', x: 420, y: floorY - 78, w: 140, h: 18, kind: 'ledge' },
        { id: 'l1_p3', x: 705, y: floorY - 68, w: 145, h: 18, kind: 'ledge' },
        { id: 'l1_p4', x: 280, y: floorY - 134, w: 120, h: 16, kind: 'ledge' },
        { id: 'l1_p5', x: 580, y: floorY - 134, w: 120, h: 16, kind: 'ledge' },
      ],
      objectiveItems: [],
      debrisEnabled: false,
      debrisIntervalSec: 0,
      hasRain: false,
    };
  }

  if (cfg.level === 2) {
    // Level 2: Empty Streets — Ruined street (BG1, falling debris, 5 Radio Parts across platforms)
    const width = 1120;
    return {
      cfg,
      width,
      floorY,
      spawnX: width * 0.5,
      platforms: [
        { id: 'l2_g', x: 0, y: floorY, w: width, h: 64, kind: 'ground' },
        { id: 'l2_p1', x: 110, y: floorY - 66, w: 150, h: 18, kind: 'ledge' },
        { id: 'l2_p2', x: 350, y: floorY - 82, w: 135, h: 18, kind: 'ledge' },
        { id: 'l2_p3', x: 585, y: floorY - 82, w: 135, h: 18, kind: 'ledge' },
        { id: 'l2_p4', x: 855, y: floorY - 66, w: 150, h: 18, kind: 'ledge' },
        { id: 'l2_p5', x: 215, y: floorY - 140, w: 125, h: 16, kind: 'ledge' },
        { id: 'l2_p6', x: 485, y: floorY - 148, w: 150, h: 16, kind: 'ledge' },
        { id: 'l2_p7', x: 760, y: floorY - 140, w: 125, h: 16, kind: 'ledge' },
      ],
      objectiveItems: [
        { id: 'radio_1', kind: 'radio', x: 185, y: floorY - 88, collected: false },
        { id: 'radio_2', kind: 'radio', x: 277, y: floorY - 162, collected: false },
        { id: 'radio_3', kind: 'radio', x: 560, y: floorY - 170, collected: false },
        { id: 'radio_4', kind: 'radio', x: 822, y: floorY - 162, collected: false },
        { id: 'radio_5', kind: 'radio', x: 930, y: floorY - 88, collected: false },
      ],
      debrisEnabled: true,
      debrisIntervalSec: 6.5,
      hasRain: true,
    };
  }

  // Level 3: They Run Now — Misty Forest Outpost (BG2, Runners from Wave 3, Shield, falling debris)
  const width = 1180;
  return {
    cfg,
    width,
    floorY,
    spawnX: width * 0.5,
    platforms: [
      { id: 'l3_g', x: 0, y: floorY, w: width, h: 64, kind: 'ground' },
      { id: 'l3_p1', x: 90, y: floorY - 66, w: 145, h: 18, kind: 'ledge' },
      { id: 'l3_p2', x: 315, y: floorY - 90, w: 140, h: 18, kind: 'ledge' },
      { id: 'l3_p3', x: 540, y: floorY - 72, w: 130, h: 18, kind: 'ledge' },
      { id: 'l3_p4', x: 755, y: floorY - 90, w: 140, h: 18, kind: 'ledge' },
      { id: 'l3_p5', x: 960, y: floorY - 66, w: 145, h: 18, kind: 'ledge' },
      { id: 'l3_p6', x: 430, y: floorY - 146, w: 145, h: 16, kind: 'ledge' },
      { id: 'l3_p7', x: 640, y: floorY - 146, w: 145, h: 16, kind: 'ledge' },
    ],
    objectiveItems: [],
    debrisEnabled: true,
    debrisIntervalSec: 5.5,
    hasRain: true,
  };
}
