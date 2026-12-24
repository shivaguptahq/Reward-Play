// Handcrafted Zombie Survival Levels 8, 9, and 10.
// Introduces Torch Darkness & Colour Code + Armoured (L8), Clock Tower Lifts & Drop Gate + Stalker (L9), and Combined Finale + Giant Boss (L10).

export function buildLevel8(cfg, floorY) {
  return {
    ...cfg,
    theme: 'dark_tunnel',
    darkness: true,
    floorY,
    spawn: { x: 130, y: floorY },
    finishX: 5590,
    platforms: [
      // Section 1: Tunnel mouth + Colour-code sequence signs (RED -> BLUE -> GOLD) + Armoured ambush behind crate
      { id: 'l8_g1', x: 0, y: floorY, w: 1240, h: 192, kind: 'earth_grass' },
      { id: 'l8_cat1', x: 520, y: floorY - 70, w: 130, h: 18, kind: 'wood_plank' },

      // Section 2: Pit 80px -> Red code lever + Crate passage + Medkit #2 high pipe
      { id: 'l8_g2', x: 1320, y: floorY, w: 1280, h: 192, kind: 'earth_grass' },
      { id: 'l8_red_ledge', x: 1550, y: floorY - 72, w: 140, h: 18, kind: 'wood_plank' },
      { id: 'l8_pipe_high', x: 1810, y: floorY - 94, w: 120, h: 18, kind: 'grass_ledge' },

      // Section 3: Moving tunnel rail cart -> Blue code lever + Crusher tunnel + Medkit #3
      {
        id: 'l8_cart1',
        x: 2678,
        y: floorY - 10,
        baseX: 2678,
        baseY: floorY - 10,
        w: 100,
        h: 18,
        kind: 'moving',
        axis: 'x',
        rangeX: 20,
        rangeY: 0,
        speed: 1.75,
        phase: 0,
      },
      { id: 'l8_g3', x: 2856, y: floorY, w: 1320, h: 192, kind: 'earth_grass' },
      { id: 'l8_blue_ledge', x: 3060, y: floorY - 72, w: 140, h: 18, kind: 'wood_plank' },

      // Section 4: Crumble bridge -> Gold code lever + Final Medkit #4 -> Tunnel Bulkhead Exit
      {
        id: 'l8_cr1',
        x: 4256,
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
      { id: 'l8_g4', x: 4448, y: floorY, w: 1252, h: 192, kind: 'earth_grass' },
      { id: 'l8_high_med4', x: 4510, y: floorY - 94, w: 118, h: 18, kind: 'grass_ledge' },
      { id: 'l8_gold_ledge', x: 4720, y: floorY - 72, w: 140, h: 18, kind: 'wood_plank' },
    ],
    // Torch-revealed painted colour code sequence (1:R -> 2:B -> 3:G)
    symbols: [
      { x: 255, y: floorY - 82, label: '1:R', color: '#EF4444' },
      { x: 290, y: floorY - 82, label: '2:B', color: '#38BDF8' },
      { x: 325, y: floorY - 82, label: '3:G', color: '#FACC15' },
      { x: 1620, y: floorY - 108, label: '1:R', color: '#EF4444' },
      { x: 3130, y: floorY - 108, label: '2:B', color: '#38BDF8' },
      { x: 4790, y: floorY - 108, label: '3:G', color: '#FACC15' },
    ],
    crates: [
      { id: 'l8_c1', x: 740, y: floorY - 36, spawnX: 740, spawnY: floorY - 36, w: 36, h: 36, vy: 0, minX: 680, maxX: 830 },
    ],
    plates: [],
    collectibles: [
      { id: 'l8_lan1', type: 'lantern', x: 585, y: floorY - 90, collected: false },
      { id: 'l8_med1', type: 'medkit', x: 1080, y: floorY - 18, collected: false },
      { id: 'l8_med2', type: 'medkit', x: 1870, y: floorY - 114, collected: false },
      { id: 'l8_shd1', type: 'shield', x: 2180, y: floorY - 18, collected: false },
      { id: 'l8_lan2', type: 'lantern', x: 2728, y: floorY - 34, collected: false },
      { id: 'l8_spd1', type: 'speed', x: 3500, y: floorY - 18, collected: false },
      { id: 'l8_med3', type: 'medkit', x: 3780, y: floorY - 18, collected: false },
      { id: 'l8_med4', type: 'medkit', x: 4568, y: floorY - 114, collected: false },
      { id: 'l8_lan3', type: 'lantern', x: 5180, y: floorY - 18, collected: false },
    ],
    levers: [
      { id: 'l8_lev1', x: 1620, y: floorY - 72, targetGateId: 'l8_gate', orderIndex: 0, totalInSequence: 3, pulled: false },
      { id: 'l8_lev2', x: 3130, y: floorY - 72, targetGateId: 'l8_gate', orderIndex: 1, totalInSequence: 3, pulled: false },
      { id: 'l8_lev3', x: 4790, y: floorY - 72, targetGateId: 'l8_gate', orderIndex: 2, totalInSequence: 3, pulled: false },
    ],
    gates: [
      {
        id: 'l8_gate',
        x: 5400,
        y: floorY - 102,
        w: 28,
        h: 102,
        openOffset: 0,
        isOpen: false,
        requiresKey: false,
      },
    ],
    hazards: [
      { id: 'l8_hz1', kind: 'crusher', x: 3940, y: floorY - 108, baseY: floorY - 108, w: 42, h: 42, rangeY: 66, speed: 2.35, phase: 0, damage: 35 },
    ],
    graves: [
      { id: 'l8_gr1', kind: 'armoured', x: 920, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l8_gr2', kind: 'spitter', x: 2420, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l8_gr3', kind: 'armoured', x: 4980, y: floorY, state: 'idle', warnTimer: 0 },
    ],
    props: [
      { type: 'rock', x: 205, y: floorY, w: 28, h: 28 },
      { type: 'sign_right', x: 1420, y: floorY, w: 30, h: 30 },
      { type: 'fence_broken', x: 2940, y: floorY, w: 32, h: 32 },
      { type: 'sign_exit', x: 5525, y: floorY, w: 32, h: 32 },
    ],
  };
}

export function buildLevel9(cfg, floorY) {
  return {
    ...cfg,
    theme: 'clock_tower',
    floorY,
    spawn: { x: 130, y: floorY },
    finishX: 5890,
    platforms: [
      // Section 1: Tower base + gear climbs + Stalker ambush reveal
      { id: 'l9_g1', x: 0, y: floorY, w: 1340, h: 192, kind: 'earth_grass' },
      { id: 'l9_step1', x: 470, y: floorY - 70, w: 120, h: 18, kind: 'wood_plank' },
      { id: 'l9_step2', x: 645, y: floorY - 122, w: 120, h: 18, kind: 'grass_ledge' },

      // Section 2: Twin Vertical Lifts & Climbing Platforms + Medkit #2
      {
        id: 'l9_lift1',
        x: 1418,
        y: floorY - 12,
        baseX: 1418,
        baseY: floorY - 22,
        w: 98,
        h: 18,
        kind: 'moving',
        axis: 'y',
        rangeX: 0,
        rangeY: 28,
        speed: 1.75,
        phase: 0,
      },
      { id: 'l9_climb1', x: 1595, y: floorY - 70, w: 128, h: 18, kind: 'wood_plank' },
      {
        id: 'l9_lift2',
        x: 1798,
        y: floorY - 18,
        baseX: 1798,
        baseY: floorY - 24,
        w: 98,
        h: 18,
        kind: 'moving',
        axis: 'y',
        rangeX: 0,
        rangeY: 28,
        speed: 1.85,
        phase: 1.4,
      },
      { id: 'l9_g2', x: 1972, y: floorY, w: 1360, h: 192, kind: 'earth_grass' },
      { id: 'l9_high_med2', x: 2010, y: floorY - 82, w: 118, h: 18, kind: 'grass_ledge' },

      // Section 3: Drop-gate behind lever (slams l9_delay_gate down behind hero!) + vertical lift + Medkit #3
      {
        id: 'l9_lift3',
        x: 3412,
        y: floorY - 14,
        baseX: 3412,
        baseY: floorY - 22,
        w: 100,
        h: 18,
        kind: 'moving',
        axis: 'y',
        rangeX: 0,
        rangeY: 30,
        speed: 1.9,
        phase: 0.5,
      },
      { id: 'l9_g3', x: 3592, y: floorY, w: 720, h: 192, kind: 'earth_grass' },

      // Section 4: Belfry crumble -> Dual climb tower -> Exit Gate lever
      {
        id: 'l9_cr1',
        x: 4390,
        y: floorY - 4,
        w: 110,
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
      { id: 'l9_g4', x: 4578, y: floorY, w: 1422, h: 192, kind: 'earth_grass' },
      { id: 'l9_climb_top1', x: 4680, y: floorY - 70, w: 120, h: 18, kind: 'wood_plank' },
      { id: 'l9_climb_top2', x: 4860, y: floorY - 122, w: 130, h: 18, kind: 'grass_ledge' },
    ],
    crates: [],
    plates: [],
    collectibles: [
      { id: 'l9_lan1', type: 'lantern', x: 705, y: floorY - 142, collected: false },
      { id: 'l9_med1', type: 'medkit', x: 1140, y: floorY - 18, collected: false },
      { id: 'l9_med2', type: 'medkit', x: 2070, y: floorY - 102, collected: false },
      { id: 'l9_shd1', type: 'shield', x: 2420, y: floorY - 18, collected: false },
      { id: 'l9_lan2', type: 'lantern', x: 3462, y: floorY - 56, collected: false },
      { id: 'l9_med3', type: 'medkit', x: 3880, y: floorY - 18, collected: false },
      { id: 'l9_spd1', type: 'speed', x: 5160, y: floorY - 18, collected: false },
      { id: 'l9_med4', type: 'medkit', x: 5360, y: floorY - 18, collected: false },
      { id: 'l9_lan3', type: 'lantern', x: 5760, y: floorY - 18, collected: false },
    ],
    levers: [
      // Drop gate lever: hero runs past open delay gate (2880), hits lever (2980) -> slams gate shut behind hero!
      { id: 'l9_drop_lev', x: 2980, y: floorY, targetGateId: 'l9_delay_gate', action: 'closeGate', pulled: false },
      // Belfry exit lever on top tower shelf
      { id: 'l9_lev_exit', x: 4925, y: floorY - 122, targetGateId: 'l9_gate', pulled: false },
    ],
    gates: [
      {
        id: 'l9_delay_gate',
        x: 2860,
        y: floorY - 102,
        w: 28,
        h: 102,
        openOffset: 102,
        isOpen: true,
        requiresKey: false,
      },
      {
        id: 'l9_gate',
        x: 5640,
        y: floorY - 102,
        w: 28,
        h: 102,
        openOffset: 0,
        isOpen: false,
        requiresKey: false,
      },
    ],
    hazards: [
      { id: 'l9_hz1', kind: 'crusher', x: 4060, y: floorY - 108, baseY: floorY - 108, w: 42, h: 42, rangeY: 66, speed: 2.4, phase: 0, damage: 35 },
    ],
    graves: [
      { id: 'l9_gr1', kind: 'stalker', x: 900, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l9_gr2', kind: 'screamer', x: 2620, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l9_gr3', kind: 'leaper', x: 3740, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l9_gr4', kind: 'stalker', x: 5470, y: floorY, state: 'idle', warnTimer: 0 },
    ],
    props: [
      { type: 'fence', x: 230, y: floorY, w: 32, h: 32 },
      { type: 'sign_right', x: 2810, y: floorY, w: 30, h: 30 },
      { type: 'rock', x: 3650, y: floorY, w: 28, h: 28 },
      { type: 'sign_exit', x: 5820, y: floorY, w: 32, h: 32 },
    ],
  };
}

export function buildLevel10(cfg, floorY) {
  return {
    ...cfg,
    theme: 'last_escape',
    floorY,
    spawn: { x: 130, y: floorY },
    finishX: 6290,
    platforms: [
      // Section 1: Low crouch ruins + Giant Boss rises ahead safely -> Medkit #1
      { id: 'l10_g1', x: 0, y: floorY, w: 1480, h: 192, kind: 'earth_grass' },
      { id: 'l10_crouch1', x: 460, y: floorY - 58, w: 92, h: 24, kind: 'wood_plank', isCrouchObstacle: true },
      { id: 'l10_high1', x: 920, y: floorY - 74, w: 130, h: 18, kind: 'grass_ledge' },

      // Section 2: Plate-driven gate courtyard + twin crumbling chasm -> Shield & Medkit #2
      { id: 'l10_g2', x: 1560, y: floorY, w: 560, h: 192, kind: 'earth_grass' },
      {
        id: 'l10_cr1',
        x: 2198,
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
      {
        id: 'l10_cr2',
        x: 2388,
        y: floorY - 8,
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
      { id: 'l10_g3', x: 2578, y: floorY, w: 1120, h: 192, kind: 'earth_grass' },

      // Section 3: Mud + Crusher + Sinking Log + Switch-activated Lift -> Medkit #3
      { id: 'l10_sink1', x: 3776, y: floorY - 4, w: 122, h: 18, kind: 'sink', sinkOffset: 0, maxSink: 26, sinkSpeed: 24 },
      { id: 'l10_g4', x: 3978, y: floorY, w: 420, h: 192, kind: 'earth_grass' },
      {
        id: 'l10_lift1',
        x: 4478,
        y: floorY - 12,
        baseX: 4478,
        baseY: floorY - 12,
        w: 100,
        h: 18,
        kind: 'moving',
        axis: 'x',
        rangeX: 20,
        rangeY: 0,
        speed: 1.9,
        phase: 0,
        requiresSwitch: true,
        activated: false,
      },

      // Section 4: Finale Ordered Twin Locks (1 -> 2) + Medkit #4 + Fortress Exit Gate
      { id: 'l10_g5', x: 4658, y: floorY, w: 1742, h: 192, kind: 'earth_grass' },
      { id: 'l10_lock_plat1', x: 4820, y: floorY - 72, w: 135, h: 18, kind: 'wood_plank' },
      { id: 'l10_high_med4', x: 5160, y: floorY - 94, w: 120, h: 18, kind: 'grass_ledge' },
      { id: 'l10_lock_plat2', x: 5620, y: floorY - 72, w: 135, h: 18, kind: 'wood_plank' },
    ],
    symbols: [
      { x: 4888, y: floorY - 108, label: '1:I', color: '#38BDF8' },
      { x: 5688, y: floorY - 108, label: '2:II', color: '#FACC15' },
    ],
    mudZones: [
      { id: 'l10_mud1', x: 3180, y: floorY, w: 160, h: 14 },
    ],
    crates: [
      { id: 'l10_c1', x: 1680, y: floorY - 36, spawnX: 1680, spawnY: floorY - 36, w: 36, h: 36, vy: 0, minX: 1590, maxX: 1765 },
    ],
    plates: [
      { id: 'l10_pl1', x: 1756, y: floorY, w: 46, targetGateId: 'l10_gate1', pressed: false },
    ],
    collectibles: [
      { id: 'l10_lan1', type: 'lantern', x: 506, y: floorY - 14, collected: false },
      { id: 'l10_med1', type: 'medkit', x: 1240, y: floorY - 18, collected: false },
      { id: 'l10_shd1', type: 'shield', x: 2660, y: floorY - 18, collected: false },
      { id: 'l10_med2', type: 'medkit', x: 2880, y: floorY - 18, collected: false },
      { id: 'l10_lan2', type: 'lantern', x: 3837, y: floorY - 28, collected: false },
      { id: 'l10_med3', type: 'medkit', x: 4320, y: floorY - 18, collected: false },
      { id: 'l10_med4', type: 'medkit', x: 5220, y: floorY - 114, collected: false },
      { id: 'l10_spd1', type: 'speed', x: 5440, y: floorY - 18, collected: false },
      { id: 'l10_lan3', type: 'lantern', x: 6180, y: floorY - 18, collected: false },
    ],
    levers: [
      { id: 'l10_sw_lift', x: 4220, y: floorY, targetPlatformId: 'l10_lift1', pulled: false },
      { id: 'l10_lock1', x: 4888, y: floorY - 72, targetGateId: 'l10_gate_exit', orderIndex: 0, totalInSequence: 2, pulled: false },
      { id: 'l10_lock2', x: 5688, y: floorY - 72, targetGateId: 'l10_gate_exit', orderIndex: 1, totalInSequence: 2, pulled: false },
    ],
    gates: [
      {
        id: 'l10_gate1',
        x: 1940,
        y: floorY - 102,
        w: 28,
        h: 102,
        openOffset: 0,
        isOpen: false,
        plateDriven: true,
        requiresKey: false,
      },
      {
        id: 'l10_gate_exit',
        x: 6045,
        y: floorY - 106,
        w: 30,
        h: 106,
        openOffset: 0,
        isOpen: false,
        requiresKey: false,
      },
    ],
    hazards: [
      { id: 'l10_hz1', kind: 'crusher', x: 3495, y: floorY - 108, baseY: floorY - 108, w: 42, h: 42, rangeY: 66, speed: 2.5, phase: 0, damage: 35 },
    ],
    graves: [
      { id: 'l10_gr_giant', kind: 'giant', x: 740, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l10_gr_spit', kind: 'spitter', x: 3020, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l10_gr_stalk', kind: 'stalker', x: 5050, y: floorY, state: 'idle', warnTimer: 0 },
      { id: 'l10_gr_arm', kind: 'armoured', x: 5860, y: floorY, state: 'idle', warnTimer: 0 },
    ],
    props: [
      { type: 'fence_broken', x: 400, y: floorY, w: 32, h: 32 },
      { type: 'sign_right', x: 1410, y: floorY, w: 30, h: 30 },
      { type: 'rock', x: 2630, y: floorY, w: 28, h: 28 },
      { type: 'fence', x: 4710, y: floorY, w: 32, h: 32 },
      { type: 'sign_exit', x: 6225, y: floorY, w: 32, h: 32 },
    ],
  };
}
