// Handcrafted Zombie Survival Levels 2, 3, and 4.
// Uses shared FLOOR_Y = 165 geometry so main ground sits cleanly >=40% above bottom edge.

export function buildLevel2(cfg, floorY) {
  return {
    ...cfg,
    theme: 'broken_fence',
    floorY,
    spawn: { x: 130, y: floorY },
    finishX: 3790,
    platforms: [
      // Section 1: Yard + first crouch fence
      { id: 'l2_g1', x: 0, y: floorY, w: 940, h: 192, kind: 'earth_grass' },
      // Overhead broken-fence crouch beam (bottom y=131 leaves 34px for 28px crouch, blocks 48px standing)
      { id: 'l2_fence_low1', x: 520, y: floorY - 58, w: 92, h: 24, kind: 'wood_plank', isCrouchObstacle: true },
      { id: 'l2_upper1', x: 740, y: floorY - 70, w: 120, h: 18, kind: 'grass_ledge' },

      // Section 2: Pit 82px -> Courtyard with pushable crate step up to raised platform
      { id: 'l2_g2', x: 1022, y: floorY, w: 720, h: 192, kind: 'earth_grass' },
      { id: 'l2_high_step', x: 1265, y: floorY - 70, w: 155, h: 18, kind: 'wood_plank' },
      { id: 'l2_high_med', x: 1480, y: floorY - 74, w: 125, h: 18, kind: 'grass_ledge' },

      // Section 3: Pit 84px -> Twin crouch corridor + moving bridge
      { id: 'l2_g3', x: 1826, y: floorY, w: 690, h: 192, kind: 'earth_grass' },
      { id: 'l2_fence_low2', x: 1935, y: floorY - 58, w: 86, h: 24, kind: 'wood_plank', isCrouchObstacle: true },
      { id: 'l2_fence_low3', x: 2150, y: floorY - 58, w: 96, h: 24, kind: 'wood_plank', isCrouchObstacle: true },
      {
        id: 'l2_mov1',
        x: 2592,
        y: floorY - 8,
        baseX: 2592,
        baseY: floorY - 8,
        w: 98,
        h: 18,
        kind: 'moving',
        axis: 'x',
        rangeX: 22,
        rangeY: 0,
        speed: 1.55,
        phase: 0,
      },

      // Section 4: Crate + Lever wall + Exit gate
      { id: 'l2_g4', x: 2765, y: floorY, w: 1135, h: 192, kind: 'earth_grass' },
      { id: 'l2_risk_high', x: 2925, y: floorY - 94, w: 115, h: 18, kind: 'wood_plank' },
      { id: 'l2_lever_ledge', x: 3255, y: floorY - 70, w: 135, h: 18, kind: 'grass_ledge' },
      { id: 'l2_fence_low4', x: 3435, y: floorY - 58, w: 74, h: 24, kind: 'wood_plank', isCrouchObstacle: true },
    ],
    crates: [
      { id: 'l2_c1', x: 1110, y: floorY - 36, spawnX: 1110, spawnY: floorY - 36, w: 36, h: 36, vy: 0, minX: 1055, maxX: 1235 },
      { id: 'l2_c2', x: 3115, y: floorY - 36, spawnX: 3115, spawnY: floorY - 36, w: 36, h: 36, vy: 0, minX: 3040, maxX: 3220 },
    ],
    plates: [],
    collectibles: [
      { id: 'l2_lan1', type: 'lantern', x: 566, y: floorY - 14, collected: false },
      { id: 'l2_lan2', type: 'lantern', x: 800, y: floorY - 82, collected: false },
      { id: 'l2_shd1', type: 'shield', x: 1340, y: floorY - 88, collected: false },
      { id: 'l2_med1', type: 'medkit', x: 1542, y: floorY - 92, collected: false },
      { id: 'l2_lan3', type: 'lantern', x: 2198, y: floorY - 14, collected: false },
      { id: 'l2_spd1', type: 'speed', x: 2630, y: floorY - 32, collected: false },
      { id: 'l2_med2', type: 'medkit', x: 2982, y: floorY - 114, collected: false },
      { id: 'l2_lan4', type: 'lantern', x: 3472, y: floorY - 14, collected: false },
    ],
    levers: [
      { id: 'l2_lev1', x: 3325, y: floorY - 70, targetGateId: 'l2_gate', pulled: false },
    ],
    gates: [
      {
        id: 'l2_gate',
        x: 3560,
        y: floorY - 96,
        w: 28,
        h: 96,
        openOffset: 0,
        isOpen: false,
        requiresKey: false,
      },
    ],
    hazards: [],
    graves: [
      { id: 'l2_gr1', kind: 'runner', x: 1620, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l2_gr2', kind: 'crawler', x: 2360, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l2_gr3', kind: 'runner', x: 3020, y: floorY, state: 'idle', warnTimer: 0 },
    ],
    props: [
      { type: 'fence_broken', x: 460, y: floorY, w: 32, h: 32 },
      { type: 'sign_right', x: 500, y: floorY, w: 30, h: 30 },
      { type: 'fence_broken', x: 1080, y: floorY, w: 32, h: 32 },
      { type: 'sign_right', x: 1900, y: floorY, w: 30, h: 30 },
      { type: 'fence', x: 2830, y: floorY, w: 32, h: 32 },
      { type: 'sign_exit', x: 3730, y: floorY, w: 32, h: 32 },
    ],
  };
}

export function buildLevel3(cfg, floorY) {
  return {
    ...cfg,
    theme: 'silent_village',
    floorY,
    spawn: { x: 130, y: floorY },
    finishX: 4090,
    platforms: [
      // Section 1: Silent village entrance + Tall zombie reveal on clean road
      { id: 'l3_g1', x: 0, y: floorY, w: 1040, h: 192, kind: 'earth_grass' },
      { id: 'l3_roof1', x: 420, y: floorY - 70, w: 140, h: 18, kind: 'grass_ledge' },

      // Section 2: Pit 84px -> Courtyard #1 with Crate + Pressure Plate holding gate open
      { id: 'l3_g2', x: 1124, y: floorY, w: 860, h: 192, kind: 'earth_grass' },
      { id: 'l3_roof2', x: 1715, y: floorY - 70, w: 130, h: 18, kind: 'wood_plank' },

      // Section 3: Pit 86px -> Rooftop bridge + moving ferry + Key shortcut
      { id: 'l3_g3', x: 2070, y: floorY, w: 500, h: 192, kind: 'earth_grass' },
      { id: 'l3_key_roof', x: 2295, y: floorY - 82, w: 115, h: 18, kind: 'grass_ledge' },
      {
        id: 'l3_mov1',
        x: 2642,
        y: floorY - 12,
        baseX: 2642,
        baseY: floorY - 12,
        w: 100,
        h: 18,
        kind: 'moving',
        axis: 'x',
        rangeX: 22,
        rangeY: 0,
        speed: 1.65,
        phase: 0.4,
      },
      { id: 'l3_g4', x: 2800, y: floorY, w: 350, h: 192, kind: 'earth_grass' },

      // Section 4: Pit 88px -> Courtyard #2 (Plate-driven village exit gate + optional key shortcut)
      { id: 'l3_g5', x: 3238, y: floorY, w: 962, h: 192, kind: 'earth_grass' },
      { id: 'l3_balcony', x: 3285, y: floorY - 84, w: 120, h: 18, kind: 'wood_plank' },
    ],
    crates: [
      // Crate 1 pushes ~90px onto plate 1 at x=1446
      { id: 'l3_c1', x: 1355, y: floorY - 36, spawnX: 1355, spawnY: floorY - 36, w: 36, h: 36, vy: 0, minX: 1180, maxX: 1456 },
      // Crate 2 pushes ~78px onto plate 2 at x=3780
      { id: 'l3_c2', x: 3700, y: floorY - 36, spawnX: 3700, spawnY: floorY - 36, w: 36, h: 36, vy: 0, minX: 3560, maxX: 3788 },
    ],
    plates: [
      { id: 'l3_pl1', x: 1446, y: floorY, w: 46, targetGateId: 'l3_gate1', pressed: false },
      { id: 'l3_pl2', x: 3780, y: floorY, w: 46, targetGateId: 'l3_gate2', pressed: false },
    ],
    collectibles: [
      { id: 'l3_lan1', type: 'lantern', x: 490, y: floorY - 84, collected: false },
      { id: 'l3_shd1', type: 'shield', x: 680, y: floorY - 18, collected: false },
      { id: 'l3_med1', type: 'medkit', x: 1780, y: floorY - 86, collected: false },
      { id: 'l3_key1', type: 'key', x: 2352, y: floorY - 104, collected: false },
      { id: 'l3_lan2', type: 'lantern', x: 2670, y: floorY - 36, collected: false },
      { id: 'l3_spd1', type: 'speed', x: 2940, y: floorY - 18, collected: false },
      { id: 'l3_med2', type: 'medkit', x: 3345, y: floorY - 104, collected: false },
      { id: 'l3_lan3', type: 'lantern', x: 4010, y: floorY - 18, collected: false },
    ],
    levers: [],
    gates: [
      {
        id: 'l3_gate1',
        x: 1580,
        y: floorY - 102,
        w: 28,
        h: 102,
        openOffset: 0,
        isOpen: false,
        plateDriven: true,
        requiresKey: false,
      },
      {
        id: 'l3_gate2',
        x: 3945,
        y: floorY - 102,
        w: 28,
        h: 102,
        openOffset: 0,
        isOpen: false,
        plateDriven: true,
        requiresKey: false,
      },
    ],
    hazards: [],
    graves: [
      { id: 'l3_gr1', kind: 'tall', x: 840, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l3_gr2', kind: 'runner', x: 2180, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l3_gr3', kind: 'tall', x: 3020, y: floorY, state: 'idle', warnTimer: 0 },
    ],
    props: [
      { type: 'fence', x: 260, y: floorY, w: 32, h: 32 },
      { type: 'sign_right', x: 1200, y: floorY, w: 30, h: 30 },
      { type: 'rock', x: 2130, y: floorY, w: 28, h: 28 },
      { type: 'fence_broken', x: 3030, y: floorY, w: 32, h: 32 },
      { type: 'sign_exit', x: 4030, y: floorY, w: 32, h: 32 },
    ],
  };
}

export function buildLevel4(cfg, floorY) {
  return {
    ...cfg,
    theme: 'rotten_bridge',
    floorY,
    spawn: { x: 130, y: floorY },
    finishX: 4390,
    platforms: [
      // Section 1: Rotten bridgehead + first single crumble plank
      { id: 'l4_g1', x: 0, y: floorY, w: 540, h: 192, kind: 'earth_grass' },
      {
        id: 'l4_cr1',
        x: 615,
        y: floorY - 2,
        w: 112,
        h: 18,
        kind: 'crumble',
        crumbleState: 'solid',
        shakeTimer: 0,
        shakeDuration: 0.68,
        fallOffset: 0,
        fallVy: 0,
        respawnTimer: 0,
        respawnDuration: 3.0,
      },
      { id: 'l4_g2', x: 805, y: floorY, w: 460, h: 192, kind: 'earth_grass' },

      // Section 2: Twin bridge crumble chain + high double-jump plank + Brute ambush reveal
      {
        id: 'l4_cr2',
        x: 1340,
        y: floorY - 4,
        w: 108,
        h: 18,
        kind: 'crumble',
        crumbleState: 'solid',
        shakeTimer: 0,
        shakeDuration: 0.65,
        fallOffset: 0,
        fallVy: 0,
        respawnTimer: 0,
        respawnDuration: 3.0,
      },
      {
        id: 'l4_cr3',
        x: 1525,
        y: floorY - 10,
        w: 108,
        h: 18,
        kind: 'crumble',
        crumbleState: 'solid',
        shakeTimer: 0,
        shakeDuration: 0.65,
        fallOffset: 0,
        fallVy: 0,
        respawnTimer: 0,
        respawnDuration: 3.0,
      },
      { id: 'l4_high_safe', x: 1415, y: floorY - 76, w: 135, h: 18, kind: 'grass_ledge' },
      { id: 'l4_g3', x: 1710, y: floorY, w: 690, h: 192, kind: 'earth_grass' },

      // Section 3: Moving vertical lift + crumbling upper pier + speed bridge
      {
        id: 'l4_mov_y',
        x: 2475,
        y: floorY - 22,
        baseX: 2475,
        baseY: floorY - 26,
        w: 96,
        h: 18,
        kind: 'moving',
        axis: 'y',
        rangeX: 0,
        rangeY: 36,
        speed: 1.75,
        phase: 0,
      },
      { id: 'l4_high_med', x: 2650, y: floorY - 82, w: 120, h: 18, kind: 'wood_plank' },
      {
        id: 'l4_cr4',
        x: 2655,
        y: floorY,
        w: 115,
        h: 18,
        kind: 'crumble',
        crumbleState: 'solid',
        shakeTimer: 0,
        shakeDuration: 0.62,
        fallOffset: 0,
        fallVy: 0,
        respawnTimer: 0,
        respawnDuration: 3.0,
      },
      { id: 'l4_g4', x: 2850, y: floorY, w: 690, h: 192, kind: 'earth_grass' },

      // Section 4: High lever tower + final crumbling sprint to gate
      {
        id: 'l4_cr5',
        x: 3620,
        y: floorY - 4,
        w: 114,
        h: 18,
        kind: 'crumble',
        crumbleState: 'solid',
        shakeTimer: 0,
        shakeDuration: 0.62,
        fallOffset: 0,
        fallVy: 0,
        respawnTimer: 0,
        respawnDuration: 3.0,
      },
      { id: 'l4_g5', x: 3812, y: floorY, w: 688, h: 192, kind: 'earth_grass' },
      { id: 'l4_lever_plat', x: 3865, y: floorY - 70, w: 130, h: 18, kind: 'wood_plank' },
    ],
    crates: [],
    plates: [],
    collectibles: [
      { id: 'l4_lan1', type: 'lantern', x: 670, y: floorY - 26, collected: false },
      { id: 'l4_med1', type: 'medkit', x: 960, y: floorY - 18, collected: false },
      { id: 'l4_shd1', type: 'shield', x: 1480, y: floorY - 96, collected: false },
      { id: 'l4_lan2', type: 'lantern', x: 1880, y: floorY - 18, collected: false },
      { id: 'l4_med2', type: 'medkit', x: 2710, y: floorY - 102, collected: false },
      { id: 'l4_spd1', type: 'speed', x: 3060, y: floorY - 18, collected: false },
      { id: 'l4_med3', type: 'medkit', x: 3420, y: floorY - 18, collected: false },
      { id: 'l4_lan3', type: 'lantern', x: 3677, y: floorY - 26, collected: false },
    ],
    levers: [
      { id: 'l4_lev1', x: 3930, y: floorY - 70, targetGateId: 'l4_gate', pulled: false },
    ],
    gates: [
      {
        id: 'l4_gate',
        x: 4215,
        y: floorY - 98,
        w: 28,
        h: 98,
        openOffset: 0,
        isOpen: false,
        requiresKey: false,
      },
    ],
    hazards: [],
    graves: [
      { id: 'l4_gr1', kind: 'brute', x: 2040, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l4_gr2', kind: 'runner', x: 3180, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l4_gr3', kind: 'brute', x: 4055, y: floorY, state: 'idle', warnTimer: 0 },
    ],
    props: [
      { type: 'fence_broken', x: 470, y: floorY, w: 32, h: 32 },
      { type: 'sign_right', x: 1200, y: floorY, w: 30, h: 30 },
      { type: 'rock', x: 2920, y: floorY, w: 28, h: 28 },
      { type: 'sign_exit', x: 4325, y: floorY, w: 32, h: 32 },
    ],
  };
}
