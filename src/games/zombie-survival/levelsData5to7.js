// Handcrafted Zombie Survival Levels 5, 6, and 7.
// Introduces Ordered Symbol Levers + Leaper (L5), Sinking Logs/Mud + Spitter (L6), and Crushers/Switches + Screamer (L7).

export function buildLevel5(cfg, floorY) {
  return {
    ...cfg,
    theme: 'moonlit_cemetery',
    floorY,
    spawn: { x: 130, y: floorY },
    finishX: 4690,
    platforms: [
      // Section 1: Cemetery gate + Symbol sequence plaque (1 -> 2 -> 3) + safe Leaper ambush
      { id: 'l5_g1', x: 0, y: floorY, w: 1120, h: 192, kind: 'earth_grass' },
      { id: 'l5_ledge1', x: 460, y: floorY - 70, w: 130, h: 18, kind: 'grass_ledge' },

      // Section 2: Pit 82px -> Courtyard 1 (Symbol #1 lever + high shield + Medkit #1)
      { id: 'l5_g2', x: 1202, y: floorY, w: 1080, h: 192, kind: 'earth_grass' },
      { id: 'l5_crypt1', x: 1490, y: floorY - 72, w: 140, h: 18, kind: 'wood_plank' },
      { id: 'l5_high1', x: 1710, y: floorY - 102, w: 120, h: 18, kind: 'grass_ledge' },

      // Section 3: Pit 80px -> Moving ferry -> Courtyard 2 (Symbol #2 lever + Medkit #2 + Speed)
      {
        id: 'l5_mov1',
        x: 2362,
        y: floorY - 10,
        baseX: 2362,
        baseY: floorY - 10,
        w: 98,
        h: 18,
        kind: 'moving',
        axis: 'x',
        rangeX: 20,
        rangeY: 0,
        speed: 1.65,
        phase: 0,
      },
      { id: 'l5_g3', x: 2540, y: floorY, w: 980, h: 192, kind: 'earth_grass' },
      { id: 'l5_crypt2', x: 2815, y: floorY - 72, w: 140, h: 18, kind: 'wood_plank' },

      // Section 4: Pit 82px -> Crumble crypt span -> Final Symbol #3 lever & Exit Gate
      {
        id: 'l5_cr1',
        x: 3602,
        y: floorY - 4,
        w: 112,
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
      { id: 'l5_g4', x: 3794, y: floorY, w: 1006, h: 192, kind: 'earth_grass' },
      { id: 'l5_high_med3', x: 3840, y: floorY - 94, w: 115, h: 18, kind: 'grass_ledge' },
      { id: 'l5_crypt3', x: 4075, y: floorY - 70, w: 145, h: 18, kind: 'wood_plank' },
    ],
    // Clue plaques at entrance + matching symbol tags above each ordered lever
    symbols: [
      { x: 260, y: floorY - 82, label: '1:I', color: '#38BDF8' },
      { x: 294, y: floorY - 82, label: '2:II', color: '#FACC15' },
      { x: 328, y: floorY - 82, label: '3:III', color: '#4ADE80' },
      { x: 1560, y: floorY - 108, label: '1:I', color: '#38BDF8' },
      { x: 2885, y: floorY - 108, label: '2:II', color: '#FACC15' },
      { x: 4148, y: floorY - 106, label: '3:III', color: '#4ADE80' },
    ],
    crates: [],
    plates: [],
    collectibles: [
      { id: 'l5_lan1', type: 'lantern', x: 525, y: floorY - 90, collected: false },
      { id: 'l5_shd1', type: 'shield', x: 1770, y: floorY - 122, collected: false },
      { id: 'l5_med1', type: 'medkit', x: 2040, y: floorY - 18, collected: false },
      { id: 'l5_lan2', type: 'lantern', x: 2410, y: floorY - 34, collected: false },
      { id: 'l5_spd1', type: 'speed', x: 3120, y: floorY - 18, collected: false },
      { id: 'l5_med2', type: 'medkit', x: 3280, y: floorY - 18, collected: false },
      { id: 'l5_lan3', type: 'lantern', x: 3658, y: floorY - 26, collected: false },
      { id: 'l5_med3', type: 'medkit', x: 3898, y: floorY - 114, collected: false },
    ],
    levers: [
      { id: 'l5_lev1', x: 1560, y: floorY - 72, targetGateId: 'l5_gate', orderIndex: 0, totalInSequence: 3, pulled: false },
      { id: 'l5_lev2', x: 2885, y: floorY - 72, targetGateId: 'l5_gate', orderIndex: 1, totalInSequence: 3, pulled: false },
      { id: 'l5_lev3', x: 4148, y: floorY - 70, targetGateId: 'l5_gate', orderIndex: 2, totalInSequence: 3, pulled: false },
    ],
    gates: [
      {
        id: 'l5_gate',
        x: 4510,
        y: floorY - 102,
        w: 28,
        h: 102,
        openOffset: 0,
        isOpen: false,
        requiresKey: false,
      },
    ],
    hazards: [],
    graves: [
      { id: 'l5_gr1', kind: 'leaper', x: 860, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l5_gr2', kind: 'tall', x: 2150, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l5_gr3', kind: 'leaper', x: 3390, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l5_gr4', kind: 'brute', x: 4325, y: floorY, state: 'idle', warnTimer: 0 },
    ],
    props: [
      { type: 'fence', x: 210, y: floorY, w: 32, h: 32 },
      { type: 'sign_right', x: 1320, y: floorY, w: 30, h: 30 },
      { type: 'rock', x: 2660, y: floorY, w: 28, h: 28 },
      { type: 'sign_exit', x: 4630, y: floorY, w: 32, h: 32 },
    ],
  };
}

export function buildLevel6(cfg, floorY) {
  return {
    ...cfg,
    theme: 'foggy_swamp',
    floorY,
    spawn: { x: 130, y: floorY },
    finishX: 4990,
    platforms: [
      // Section 1: Swamp bank + first mud strip + safe Spitter reveal
      { id: 'l6_g1', x: 0, y: floorY, w: 1150, h: 192, kind: 'earth_grass' },
      { id: 'l6_pier1', x: 510, y: floorY - 70, w: 135, h: 18, kind: 'wood_plank' },

      // Section 2: Twin Sinking Logs crossing deep bog -> Swamp island
      { id: 'l6_sink1', x: 1228, y: floorY - 4, w: 122, h: 18, kind: 'sink', sinkOffset: 0, maxSink: 26, sinkSpeed: 22 },
      { id: 'l6_sink2', x: 1428, y: floorY - 6, w: 122, h: 18, kind: 'sink', sinkOffset: 0, maxSink: 26, sinkSpeed: 24 },
      { id: 'l6_g2', x: 1628, y: floorY, w: 960, h: 192, kind: 'earth_grass' },
      { id: 'l6_pier2', x: 1960, y: floorY - 72, w: 130, h: 18, kind: 'grass_ledge' },

      // Section 3: Sinking log + high Medkit #2 stump + muddy run + Spitter ambush
      { id: 'l6_sink3', x: 2668, y: floorY - 4, w: 124, h: 18, kind: 'sink', sinkOffset: 0, maxSink: 26, sinkSpeed: 24 },
      { id: 'l6_stump_high', x: 2875, y: floorY - 76, w: 120, h: 18, kind: 'wood_plank' },
      { id: 'l6_sink4', x: 2872, y: floorY - 4, w: 124, h: 18, kind: 'sink', sinkOffset: 0, maxSink: 26, sinkSpeed: 24 },
      { id: 'l6_g3', x: 3076, y: floorY, w: 840, h: 192, kind: 'earth_grass' },

      // Section 4: Moving ferry + final sinking log + swamp gate lever
      {
        id: 'l6_mov1',
        x: 3994,
        y: floorY - 12,
        baseX: 3994,
        baseY: floorY - 12,
        w: 98,
        h: 18,
        kind: 'moving',
        axis: 'x',
        rangeX: 20,
        rangeY: 0,
        speed: 1.65,
        phase: 0.3,
      },
      { id: 'l6_sink5', x: 4170, y: floorY - 6, w: 120, h: 18, kind: 'sink', sinkOffset: 0, maxSink: 26, sinkSpeed: 24 },
      { id: 'l6_g4', x: 4368, y: floorY, w: 732, h: 192, kind: 'earth_grass' },
      { id: 'l6_lever_pier', x: 4460, y: floorY - 70, w: 130, h: 18, kind: 'wood_plank' },
    ],
    mudZones: [
      { id: 'l6_mud1', x: 500, y: floorY, w: 170, h: 14 },
      { id: 'l6_mud2', x: 1790, y: floorY, w: 160, h: 14 },
      { id: 'l6_mud3', x: 3410, y: floorY, w: 180, h: 14 },
    ],
    crates: [],
    plates: [],
    collectibles: [
      { id: 'l6_lan1', type: 'lantern', x: 577, y: floorY - 90, collected: false },
      { id: 'l6_med1', type: 'medkit', x: 1715, y: floorY - 18, collected: false },
      { id: 'l6_shd1', type: 'shield', x: 2025, y: floorY - 92, collected: false },
      { id: 'l6_lan2', type: 'lantern', x: 2730, y: floorY - 26, collected: false },
      { id: 'l6_med2', type: 'medkit', x: 2935, y: floorY - 96, collected: false },
      { id: 'l6_spd1', type: 'speed', x: 3250, y: floorY - 18, collected: false },
      { id: 'l6_med3', type: 'medkit', x: 3740, y: floorY - 18, collected: false },
      { id: 'l6_lan3', type: 'lantern', x: 4230, y: floorY - 28, collected: false },
    ],
    levers: [
      { id: 'l6_lev1', x: 4525, y: floorY - 70, targetGateId: 'l6_gate', pulled: false },
    ],
    gates: [
      {
        id: 'l6_gate',
        x: 4815,
        y: floorY - 102,
        w: 28,
        h: 102,
        openOffset: 0,
        isOpen: false,
        requiresKey: false,
      },
    ],
    hazards: [],
    graves: [
      { id: 'l6_gr1', kind: 'spitter', x: 920, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l6_gr2', kind: 'leaper', x: 2320, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l6_gr3', kind: 'spitter', x: 3640, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l6_gr4', kind: 'runner', x: 4685, y: floorY, state: 'idle', warnTimer: 0 },
    ],
    props: [
      { type: 'grass', x: 240, y: floorY, w: 28, h: 28 },
      { type: 'sign_right', x: 1100, y: floorY, w: 30, h: 30 },
      { type: 'rock', x: 3150, y: floorY, w: 28, h: 28 },
      { type: 'sign_exit', x: 4930, y: floorY, w: 32, h: 32 },
    ],
  };
}

export function buildLevel7(cfg, floorY) {
  return {
    ...cfg,
    theme: 'old_factory',
    floorY,
    spawn: { x: 130, y: floorY },
    finishX: 5290,
    platforms: [
      // Section 1: Factory gate + first single timed crusher + Screamer reveal
      { id: 'l7_g1', x: 0, y: floorY, w: 1520, h: 192, kind: 'earth_grass' },
      { id: 'l7_catwalk1', x: 700, y: floorY - 72, w: 140, h: 18, kind: 'wood_plank' },

      // Section 2: Switch-activated horizontal lift -> Twin crusher foundry + Medkit #1
      {
        id: 'l7_lift1',
        x: 1600,
        y: floorY - 8,
        baseX: 1600,
        baseY: floorY - 8,
        w: 100,
        h: 18,
        kind: 'moving',
        axis: 'x',
        rangeX: 20,
        rangeY: 0,
        speed: 1.85,
        phase: 0,
        requiresSwitch: true,
        activated: false,
      },
      { id: 'l7_g2', x: 1775, y: floorY, w: 1245, h: 192, kind: 'earth_grass' },
      { id: 'l7_catwalk2', x: 2830, y: floorY - 72, w: 135, h: 18, kind: 'wood_plank' },

      // Section 3: Switch-activated vertical lift + Key & Medkit #2 rafters -> Crusher hall
      {
        id: 'l7_lift2',
        x: 3098,
        y: floorY - 18,
        baseX: 3098,
        baseY: floorY - 24,
        w: 100,
        h: 18,
        kind: 'moving',
        axis: 'y',
        rangeX: 0,
        rangeY: 32,
        speed: 1.9,
        phase: 0,
        requiresSwitch: true,
        activated: false,
      },
      { id: 'l7_rafter_high', x: 3250, y: floorY - 94, w: 125, h: 18, kind: 'grass_ledge' },
      { id: 'l7_g3', x: 3272, y: floorY, w: 840, h: 192, kind: 'earth_grass' },

      // Section 4: Final crusher sprint + Exit switch -> Exit gate
      {
        id: 'l7_cr1',
        x: 4190,
        y: floorY - 4,
        w: 112,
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
      { id: 'l7_g4', x: 4380, y: floorY, w: 1020, h: 192, kind: 'earth_grass' },
      { id: 'l7_catwalk3', x: 4780, y: floorY - 72, w: 135, h: 18, kind: 'wood_plank' },
    ],
    crates: [],
    plates: [],
    collectibles: [
      { id: 'l7_lan1', type: 'lantern', x: 770, y: floorY - 92, collected: false },
      { id: 'l7_shd1', type: 'shield', x: 1650, y: floorY - 32, collected: false },
      { id: 'l7_med1', type: 'medkit', x: 2290, y: floorY - 18, collected: false },
      { id: 'l7_lan2', type: 'lantern', x: 2640, y: floorY - 18, collected: false },
      { id: 'l7_med2', type: 'medkit', x: 3312, y: floorY - 114, collected: false },
      { id: 'l7_spd1', type: 'speed', x: 3740, y: floorY - 18, collected: false },
      { id: 'l7_med3', type: 'medkit', x: 4010, y: floorY - 18, collected: false },
      { id: 'l7_lan3', type: 'lantern', x: 4246, y: floorY - 26, collected: false },
    ],
    levers: [
      { id: 'l7_sw1', x: 1440, y: floorY, targetPlatformId: 'l7_lift1', pulled: false },
      { id: 'l7_sw2', x: 2895, y: floorY - 72, targetPlatformId: 'l7_lift2', pulled: false },
      { id: 'l7_lev_exit', x: 4845, y: floorY - 72, targetGateId: 'l7_gate', pulled: false },
    ],
    gates: [
      {
        id: 'l7_gate',
        x: 5115,
        y: floorY - 102,
        w: 28,
        h: 102,
        openOffset: 0,
        isOpen: false,
        requiresKey: false,
      },
    ],
    hazards: [
      { id: 'l7_hz1', kind: 'crusher', x: 560, y: floorY - 108, baseY: floorY - 108, w: 42, h: 42, rangeY: 66, speed: 2.1, phase: 0, damage: 35 },
      { id: 'l7_hz2', kind: 'crusher', x: 1960, y: floorY - 108, baseY: floorY - 108, w: 42, h: 42, rangeY: 66, speed: 2.3, phase: 0.2, damage: 35 },
      { id: 'l7_hz3', kind: 'crusher', x: 2135, y: floorY - 108, baseY: floorY - 108, w: 42, h: 42, rangeY: 66, speed: 2.3, phase: Math.PI, damage: 35 },
      { id: 'l7_hz4', kind: 'crusher', x: 3550, y: floorY - 108, baseY: floorY - 108, w: 42, h: 42, rangeY: 66, speed: 2.4, phase: 0.8, damage: 35 },
      { id: 'l7_hz5', kind: 'crusher', x: 4545, y: floorY - 108, baseY: floorY - 108, w: 42, h: 42, rangeY: 66, speed: 2.5, phase: 1.6, damage: 35 },
    ],
    graves: [
      { id: 'l7_gr1', kind: 'screamer', x: 960, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l7_gr2', kind: 'runner', x: 2450, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l7_gr3', kind: 'screamer', x: 3860, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l7_gr4', kind: 'brute', x: 4960, y: floorY, state: 'idle', warnTimer: 0 },
    ],
    props: [
      { type: 'fence', x: 230, y: floorY, w: 32, h: 32 },
      { type: 'sign_right', x: 1380, y: floorY, w: 30, h: 30 },
      { type: 'rock', x: 3420, y: floorY, w: 28, h: 28 },
      { type: 'sign_exit', x: 5230, y: floorY, w: 32, h: 32 },
    ],
  };
}
