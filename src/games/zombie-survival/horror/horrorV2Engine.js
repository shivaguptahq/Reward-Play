// Level Design Prompt v2 Engine: Start-to-End Journey (NO waves, NO attack button).
// Keeps exact sounds, bomb blast, horror atmosphere, backgrounds, themed platforms and save data.

import {
  BOMB_AIM_TIME_SCALE,
  BOMB_BLAST_RADIUS_SCREEN_PCT,
  BOMB_FUSE_SEC,
  BOMB_GRAVITY,
  BOMB_KILL_ALL_ON_SCREEN_IF_ANY_HIT,
  BOMB_MAX_SPEED,
  BOMB_MIN_SPEED,
  HORROR_PHYSICS,
  HORROR_ZOMBIE_TYPES,
  PLAYER_INVULN_SEC,
  PLAYER_MAX_HP,
  ZOMBIE_ATTACK_COOLDOWN_SEC,
  ZOMBIE_ATTACK_LUNGE_SEC,
  ZOMBIE_ATTACK_RANGE,
  ZOMBIE_ATTACK_RECOVER_SEC,
  ZOMBIE_ATTACK_STRIKE_AT_SEC,
  ZOMBIE_ATTACK_WINDUP_SEC,
} from './horrorConfig.js';
import { buildV2Level, V2_VIEW_H } from './horrorV2Levels.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

// 5 distinct zombie roles built from the 3 supplied PNGs — ORIGINAL IMAGE COLOURS ONLY (no tints!)
// Roles differ strictly by size (renderH), speed, HP, and movement. All chasers < hero (185 px/s).
export const ZOMBIE_ROLE_DEFS = {
  walker: { type: 'lvl1', speed: 110, hp: 50, renderH: 64, tint: null, canJump: false, breaksCrumble: false },
  runner: { type: 'lvl2', speed: 150, hp: 100, renderH: 68, tint: null, canJump: false, breaksCrumble: false },
  jumper: { type: 'lvl2', speed: 140, hp: 100, renderH: 58, tint: null, canJump: true, breaksCrumble: false },
  brute: { type: 'lvl3', speed: 90, hp: 175, renderH: 96, tint: null, canJump: false, breaksCrumble: true },
  crawler: { type: 'lvl1', speed: 110, hp: 50, renderH: 44, tint: null, canJump: false, breaksCrumble: false },
  boss: { type: 'lvl3', speed: 108, hp: 500, renderH: 122, tint: null, canJump: true, breaksCrumble: true },
};

function makeZombieEntity(z, floorY, idFallback) {
  const role = z.role || (z.type === 'lvl2' ? 'runner' : z.type === 'lvl3' ? 'brute' : 'walker');
  const rDef = ZOMBIE_ROLE_DEFS[role] || ZOMBIE_ROLE_DEFS.walker;
  const cfg = HORROR_ZOMBIE_TYPES[rDef.type] || HORROR_ZOMBIE_TYPES.lvl1;
  return {
    id: z.id || idFallback,
    role,
    type: rDef.type,
    x: z.x,
    y: z.y ?? floorY,
    vx: 0,
    vy: 0,
    grounded: true,
    w: cfg.w,
    h: cfg.h,
    renderH: rDef.renderH,
    tint: rDef.tint,
    canJump: rDef.canJump,
    breaksCrumble: rDef.breaksCrumble,
    minX: z.minX ?? Math.max(20, z.x - 240),
    maxX: z.maxX ?? z.x + 240,
    speed: z.speed ?? rDef.speed,
    facing: z.facing ?? -1,
    hp: z.hp ?? rDef.hp,
    maxHp: z.hp ?? rDef.hp,
    damage: cfg.damage,
    chasing: false,
    behindFence: Boolean(z.behindFence),
    sleeping: Boolean(z.sleeping),
    state: z.startRise ? 'rise' : 'walk',
    stateTimer: z.startRise ? 0.42 : 0,
    riseOffset: z.startRise ? 44 : 0,
    didStrike: false,
    attackCooldown: 0.45,
    hitFlashSec: 0,
    stridePhase: Math.random() * 6,
    deathProgress: 0,
  };
}

export function createV2Simulation(levelNum, options = {}) {
  const level = buildV2Level(levelNum);
  const startBombs = Number.isFinite(options.startBombs) ? Math.max(0, Math.floor(options.startBombs)) : 2;
  const viewWidth = Number.isFinite(options.viewWidth) && options.viewWidth > 0 ? options.viewWidth : 640;

  return {
    levelNum: level.level,
    level,
    viewWidth,
    timeSec: 0,
    elapsedSec: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    kills: 0,
    events: [],
    hasFuse: false,
    radioParts: 0,
    secretFound: false,
    deaths: 0,
    lightsOut: false,
    hidingIn: null, // hideSpot object if hero is hidden inside car/cupboard
    hideSeenTimer: 0,
    puzzleOpen: false,
    sectionTimes: {},
    activeSection: 1,
    lastProgressX: level.startX,
    idleProgressSec: 0,
    activeHint: '',
    bannerText: '',
    bannerLife: 0,
    scareText: '',
    scareLife: 0,

    // Camera & FX
    camX: clamp(level.startX - viewWidth * 0.25, 0, Math.max(0, level.width - viewWidth)),
    screenShake: 0,
    flashAlpha: 0,
    redEdgeAlpha: 0,
    lightningAlpha: 0,
    nextLightningIn: 7 + Math.random() * 9,

    // Hero
    hero: {
      x: level.startX,
      y: level.floorY,
      vx: 0,
      vy: 0,
      w: HORROR_PHYSICS.playerW,
      h: HORROR_PHYSICS.playerH,
      renderH: HORROR_PHYSICS.playerRenderH,
      facing: 1,
      grounded: true,
      coyoteLeft: 0,
      jumpBufferLeft: 0,
      airJumpsLeft: 1,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      invulnLeftSec: 0,
      hurtFlashSec: 0,
      hurtKnockTimer: 0,
      deathProgress: 0,
      animState: 'idle',
      animTime: 0,
      landTimer: 0,
      throwAnimTimer: 0,
      holdingBomb: false,
    },

    // Checkpoints (after S2, S4, S6) — respawn keeps solved puzzles, restores HP & checkpoint bombs
    activeCheckpoint: { x: level.startX, y: level.floorY, bombs: startBombs, section: 1 },
    activatedCheckpointIds: new Set(),

    // Press-and-hold Bomb
    bombs: startBombs,
    startBombsForRetry: startBombs,
    aimMode: false,
    aimDx: 0.72,
    aimDy: -0.68,
    activeBomb: null,
    blastFx: null,
    scorchMarks: [],

    // Entities cloned from level definition
    crates: level.crates.map((c) => ({ ...c })),
    plates: level.plates.map((p) => ({ ...p })),
    gates: level.gates.map((g) => ({ ...g })),
    levers: level.levers.map((l) => ({ ...l, cooldown: 0 })),
    puzzles: level.puzzles.map((pz) => ({ ...pz, progress: pz.progress ? [...pz.progress] : undefined, lamps: pz.lamps ? [...pz.lamps] : undefined })),
    pickups: level.pickups.map((pk) => ({ ...pk })),
    debrisZones: level.debrisZones.map((d) => ({ ...d })),
    movingPlatforms: level.movingPlatforms.map((mp) => ({ ...mp, prevX: mp.x })),
    movingLifts: (level.movingLifts || []).map((ml) => ({ ...ml, prevY: ml.y })),
    toxicFloodY: level.toxicFlood ? level.toxicFlood.startY : null,
    leverRocks: (level.leverRocks || []).map((lr) => ({ ...lr, prevX: lr.x })),
    crumbleState: Object.fromEntries(
      level.platforms
        .filter((p) => p.kind === 'crumble' || p.kind === 'trick')
        .map((p) => [p.id, { state: 'solid', timer: 0, cooldown: 0 }]) // solid | shake | gone
    ),
    scares: level.scares.map((s) => ({ ...s })),
    hideSpots: (level.hideSpots || []).map((h) => ({ ...h })),
    ambushes: (level.ambushes || []).map((a) => ({ ...a })),
    crows: Array.from({ length: 5 }, (_, i) => ({
      x: i * 165,
      y: 34 + (i % 3) * 20,
      speed: 52 + (i % 3) * 14,
      wing: i * 1.4,
    })),
    distantShadows: Array.from({ length: 6 }, (_, i) => ({
      x: i * 150,
      speed: 14 + (i % 2) * 8,
      dir: i % 2 === 0 ? 1 : -1,
    })),
    zombies: level.zombies.map((z, idx) => makeZombieEntity(z, level.floorY, `z_${idx}`)),
    chase: level.chase ? { ...level.chase } : null,
    memory: level.memoryPuzzle
      ? {
          ...level.memoryPuzzle,
          playerInput: [],
          showingSeq: false,
          showTimer: 0,
          litIdx: -1,
        }
      : null,
    codeLock: level.codeLock ? { ...level.codeLock, modalOpen: false, wrongFlash: 0 } : null,

    // Visual pools
    particles: [],
    floatingTexts: [],
    rainDrops: level.hasRain
      ? Array.from({ length: 42 }, () => ({
          x: Math.random() * 760,
          y: Math.random() * V2_VIEW_H,
          speed: 245 + Math.random() * 140,
          len: 8 + Math.random() * 7,
        }))
      : [],

    // Contextual interact button state
    nearInteract: null, // { kind: 'lever'|'reset'|'fuse_panel'|'memory_replay'|'code_lock', label, target }
  };
}

export function getBombLaunchVelocityV2(aimDx, aimDy) {
  const mag = Math.hypot(aimDx, aimDy);
  const clampedMag = Math.min(1, mag);
  let nx = mag > 0.08 ? aimDx / mag : 0.72;
  let ny = mag > 0.08 ? aimDy / mag : -0.68;
  if (ny > 0.15) ny = 0.15;
  const nLen = Math.hypot(nx, ny) || 1;
  nx /= nLen;
  ny /= nLen;
  const speed = BOMB_MIN_SPEED + (BOMB_MAX_SPEED - BOMB_MIN_SPEED) * Math.max(0.28, clampedMag);
  return { vx: nx * speed, vy: ny * speed };
}

export function predictBombTrajectoryV2(sim, steps = 16) {
  const { hero, level } = sim;
  const startX = hero.x + hero.facing * 12;
  const startY = hero.y - 36;
  const { vx, vy } = getBombLaunchVelocityV2(sim.aimDx, sim.aimDy);
  const pts = [];
  let px = startX;
  let py = startY;
  let pvy = vy;
  let landX = startX;
  for (let i = 1; i <= steps; i++) {
    px += vx * 0.06;
    pvy += BOMB_GRAVITY * 0.06;
    py += pvy * 0.06;
    if (py >= level.floorY - 6) {
      py = level.floorY - 6;
      pts.push({ x: px, y: py });
      landX = px;
      break;
    }
    pts.push({ x: px, y: py });
    landX = px;
  }
  return {
    points: pts,
    landX: clamp(landX, 24, level.width - 24),
    landY: level.floorY,
    blastRadius: sim.viewWidth * BOMB_BLAST_RADIUS_SCREEN_PCT,
  };
}

// Press & HOLD BOMB to aim
export function beginBombAimV2(sim) {
  if (sim.status !== 'playing' || sim.activeBomb || sim.bombs <= 0) return false;
  sim.aimMode = true;
  sim.hero.holdingBomb = true;
  sim.aimDx = sim.hero.facing * 0.72;
  sim.aimDy = -0.68;
  sim.events.push({ type: 'click' });
  return true;
}

// Slide onto X and release (or hit / touch cancel) -> cancel without spending bomb
export function cancelBombAimV2(sim) {
  if (!sim.aimMode) return false;
  sim.aimMode = false;
  sim.hero.holdingBomb = false;
  sim.events.push({ type: 'click' });
  return true;
}

// RELEASE BOMB to throw (keeps 1.75s fuse)
export function releaseBombThrowV2(sim) {
  if (sim.status !== 'playing' || !sim.aimMode || sim.bombs <= 0 || sim.activeBomb) return false;
  const { hero } = sim;
  const { vx, vy } = getBombLaunchVelocityV2(sim.aimDx, sim.aimDy);
  sim.bombs -= 1;
  sim.aimMode = false;
  hero.holdingBomb = false;
  hero.throwAnimTimer = 0.24;
  hero.facing = vx >= 0 ? 1 : -1;
  sim.activeBomb = {
    x: hero.x + hero.facing * 14,
    y: hero.y - 36,
    vx,
    vy,
    rot: 0,
    bounces: 0,
    fuseLeft: BOMB_FUSE_SEC,
    maxFuse: BOMB_FUSE_SEC,
  };
  sim.events.push({ type: 'bomb_throw' });
  return true;
}

function addText(sim, x, y, text, color) {
  if (sim.floatingTexts.length > 20) sim.floatingTexts.shift();
  sim.floatingTexts.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
}

function setBanner(sim, text, duration = 2.0) {
  sim.bannerText = text;
  sim.bannerLife = duration;
}

function openGate(sim, gateId) {
  const g = sim.gates.find((x) => x.id === gateId);
  if (g) g.open = true;
}

function closeGate(sim, gateId) {
  const g = sim.gates.find((x) => x.id === gateId);
  if (g) g.open = false;
}

export function triggerMemoryReplayV2(sim) {
  if (!sim.memory || sim.memory.solved) return false;
  sim.memory.showingSeq = true;
  sim.memory.showTimer = 0;
  sim.memory.playerInput = [];
  sim.memory.litIdx = sim.memory.sequence[0];
  sim.events.push({ type: 'click' });
  return true;
}

export function submitCodeLockV2(sim, digits) {
  if (!sim.codeLock || sim.codeLock.solved) return false;
  const ok =
    Array.isArray(digits) &&
    digits.length === sim.codeLock.code.length &&
    digits.every((d, i) => Number(d) === sim.codeLock.code[i]);
  if (ok) {
    sim.codeLock.solved = true;
    sim.codeLock.modalOpen = false;
    openGate(sim, sim.codeLock.gateId);
    setBanner(sim, 'GATE UNLOCKED!', 2.2);
    sim.events.push({ type: 'powerup' });
    return true;
  }
  sim.codeLock.wrongFlash = 0.6;
  sim.events.push({ type: 'click' });
  return false;
}

export function interactV2(sim) {
  const ni = sim.nearInteract;
  if (!ni || sim.status !== 'playing') return false;
  sim.events.push({ type: 'click' });

  if (ni.kind === 'lever_rock') {
    const lr = ni.target;
    // Call rock back to the hero's edge if missed, otherwise send across!
    lr.moving = true;
    lr.dir = Math.abs(lr.x - lr.startX) > 20 ? -1 : 1;
    addText(sim, lr.leverX, lr.leverY - 46, 'ROCK CALLED!', '#38BDF8');
    return true;
  }

  if (ni.kind === 'hide') {
    if (sim.hidingIn) {
      sim.hidingIn = null;
      sim.hideSeenTimer = 0;
      addText(sim, sim.hero.x, sim.hero.y - 54, 'EXITED', '#E2E8F0');
      return true;
    }
    const spot = ni.target;
    sim.hidingIn = spot;
    sim.hero.x = spot.x;
    sim.hero.vx = 0;
    // Check if any zombie was close enough to see the hero enter
    const seen = sim.zombies.some((z) => z.state !== 'death' && !z.behindFence && Math.abs(z.x - spot.x) < 135 && Math.abs(z.y - spot.y) < 55);
    sim.hideSeenTimer = seen ? 2.2 : 0;
    addText(sim, spot.x, spot.y - 58, seen ? 'SPOTTED!' : 'HIDDEN', seen ? '#FB923C' : '#38BDF8');
    return true;
  }

  if (ni.kind === 'reset') {
    const c = ni.target;
    c.x = c.homeX;
    c.y = c.homeY;
    addText(sim, c.x + c.w / 2, c.y - 10, 'CRATE RESET', '#7DD3FC');
    return true;
  }

  if (ni.kind === 'memory_replay') {
    return triggerMemoryReplayV2(sim);
  }

  if (ni.kind === 'code_lock') {
    if (sim.codeLock && !sim.codeLock.solved) {
      sim.codeLock.modalOpen = true;
      return true;
    }
    return false;
  }

  if (ni.kind === 'fuse_panel') {
    const pz = ni.target;
    if (sim.hasFuse && !pz.solved) {
      pz.solved = true;
      openGate(sim, pz.gateId);
      setBanner(sim, 'CLINIC POWER RESTORED!', 2.4);
      sim.events.push({ type: 'powerup' });
      return true;
    }
    setBanner(sim, 'Find the Gate Fuse on the balcony!', 2.0);
    return false;
  }

  if (ni.kind === 'lever') {
    const lev = ni.target;
    const pz = sim.puzzles.find((p) => p.id === lev.puzzle);
    if (!pz || pz.solved) return false;
    lev.pulled = !lev.pulled;
    lev.cooldown = 0.35;

    if (pz.type === 'symbol_levers') {
      const nextIdx = pz.progress.length;
      if (lev.symbol === pz.order[nextIdx]) {
        pz.progress.push(lev.symbol);
        addText(sim, lev.x, lev.y - 54, `${lev.label} OK`, '#4ADE80');
        if (pz.progress.length === pz.order.length) {
          pz.solved = true;
          openGate(sim, pz.gateId);
          setBanner(sim, 'YARD GATE OPENED!', 2.2);
          sim.events.push({ type: 'powerup' });
        }
      } else {
        pz.progress = [];
        for (const l of sim.levers) if (l.puzzle === pz.id) l.pulled = false;
        addText(sim, lev.x, lev.y - 54, 'RESET!', '#F87171');
      }
      return true;
    }

    if (pz.type === 'colour_riddle') {
      const nextIdx = pz.progress.length;
      if (lev.colour === pz.order[nextIdx]) {
        pz.progress.push(lev.colour);
        addText(sim, lev.x, lev.y - 54, `${lev.label} OK`, '#4ADE80');
        if (pz.progress.length === pz.order.length) {
          pz.solved = true;
          openGate(sim, pz.gateId);
          setBanner(sim, 'TRANSMITTER READY!', 2.2);
          sim.events.push({ type: 'powerup' });
        }
      } else {
        pz.progress = [];
        for (const l of sim.levers) if (l.puzzle === pz.id) l.pulled = false;
        addText(sim, lev.x, lev.y - 54, 'WRONG ORDER!', '#F87171');
      }
      return true;
    }

    if (pz.type === 'power_lamps') {
      if (lev.switchId === 'A') {
        pz.lamps[0] = !pz.lamps[0];
        pz.lamps[1] = !pz.lamps[1];
      } else if (lev.switchId === 'B') {
        pz.lamps[1] = !pz.lamps[1];
        pz.lamps[2] = !pz.lamps[2];
      } else if (lev.switchId === 'C') {
        pz.lamps[2] = !pz.lamps[2];
      }
      if (pz.lamps[0] && pz.lamps[1] && pz.lamps[2]) {
        pz.solved = true;
        openGate(sim, pz.gateId);
        setBanner(sim, 'ALLEY SHUTTER OPEN!', 2.2);
        sim.events.push({ type: 'powerup' });
      }
      return true;
    }

    if (pz.type === 'timed_door') {
      pz.timeLeft = pz.durationSec;
      openGate(sim, pz.gateId);
      setBanner(sim, `DOOR OPEN: ${pz.durationSec}s!`, 2.0);
      return true;
    }

    if (pz.type === 'plate_crate') {
      const p1 = sim.plates.find((p) => p.id === pz.plate1Id);
      const p2 = sim.plates.find((p) => p.id === pz.plate2Id);
      if (p1?.pressed && p2?.pressed) {
        pz.solved = true;
        openGate(sim, pz.gateId);
        setBanner(sim, 'GATE LATCHED OPEN!', 2.2);
        sim.events.push({ type: 'powerup' });
      } else {
        lev.pulled = false;
        addText(sim, lev.x, lev.y - 54, 'NEED BOTH PLATES', '#FDE047');
      }
      return true;
    }
  }
  return false;
}

function respawnAtCheckpoint(sim, customX, customY) {
  sim.deaths += 1;
  const cp = sim.activeCheckpoint;
  const rx = customX ?? cp.x;
  const ry = customY ?? cp.y;
  sim.hero.x = rx;
  sim.hero.y = ry;
  sim.hero.vx = 0;
  sim.hero.vy = 0;
  sim.hero.hp = PLAYER_MAX_HP;
  sim.hero.invulnLeftSec = 2.0; // 2s breathing room at checkpoint!
  sim.hero.hurtFlashSec = 0;
  sim.aimMode = false;
  sim.hero.holdingBomb = false;
  sim.activeBomb = null;
  if (customX === undefined) {
    sim.bombs = cp.bombs;
  }
  // Push any zombie right on top of the checkpoint back to give fair breathing room
  for (const z of sim.zombies) {
    if (Math.abs(z.x - rx) < 220) {
      z.x = z.x >= rx ? rx + 260 : Math.max(40, rx - 260);
      z.attackCooldown = 1.5;
    }
  }
  if (sim.chase && sim.hero.x >= sim.chase.startX && !sim.chase.done) {
    sim.chase.active = false;
    sim.chase.runnerX = sim.chase.startX - 240;
  }
  setBanner(sim, customX !== undefined ? 'CAUGHT! RESTARTING CHASE' : 'RESPAWNED AT CHECKPOINT', 1.8);
}

function damageHero(sim, amount, sourceX, fromChase = false) {
  const { hero } = sim;
  if (sim.status !== 'playing' || hero.invulnLeftSec > 0) return;

  // Hit cancels bomb aim without spending a bomb!
  if (sim.aimMode) cancelBombAimV2(sim);

  hero.hp = Math.max(0, hero.hp - amount);
  hero.invulnLeftSec = PLAYER_INVULN_SEC;
  hero.hurtFlashSec = 0.28;
  hero.hurtKnockTimer = 0.2;
  const dir = hero.x >= sourceX ? 1 : -1;
  hero.vx = dir * 130;
  hero.vy = Math.min(hero.vy, -130);
  sim.screenShake = Math.max(sim.screenShake, 5.5);
  sim.redEdgeAlpha = 0.85;
  addText(sim, hero.x, hero.y - 56, `-${amount}`, '#F87171');
  sim.events.push({ type: 'hero_hurt', amount });

  if (fromChase && sim.chase) {
    respawnAtCheckpoint(sim, sim.chase.startX, sim.level.floorY);
    return;
  }

  if (hero.hp <= 0) {
    respawnAtCheckpoint(sim);
  }
}

function detonateBomb(sim) {
  const b = sim.activeBomb;
  if (!b) return;
  const blastRadius = sim.viewWidth * BOMB_BLAST_RADIUS_SCREEN_PCT;
  sim.activeBomb = null;
  sim.blastFx = { x: b.x, y: b.y, frameTime: 0, duration: 0.62, radius: blastRadius };
  sim.scorchMarks.push({ x: b.x, y: sim.level.floorY, r: 34, alpha: 0.72 });
  if (sim.scorchMarks.length > 6) sim.scorchMarks.shift();
  sim.screenShake = 11;
  sim.flashAlpha = 0.66;
  sim.events.push({ type: 'bomb_explode' });

  // Bomb deals 100 damage inside blast radius (boss loses 20% of max HP per bomb).
  // HP: walker 50, runner 100, jumper 100, brute 175 (survives 1 bomb, dies on 2nd).
  const alive = sim.zombies.filter((z) => z.state !== 'death' && !z.behindFence);
  let hitCount = 0;
  let killCount = 0;
  for (const z of alive) {
    const dist = Math.hypot(z.x - b.x, z.y - z.h * 0.5 - b.y);
    if (dist <= blastRadius) {
      const dmg = z.role === 'boss' ? Math.round(z.maxHp * 0.2) : 100;
      z.hp = Math.max(0, z.hp - dmg);
      z.hitFlashSec = 0.24;
      addText(sim, z.x, z.y - z.renderH - 6, `-${dmg}`, '#FDE047');
      hitCount += 1;
      if (z.hp <= 0) {
        z.state = 'death';
        z.deathProgress = 0;
        sim.kills += 1;
        killCount += 1;
      }
    }
  }
  if (killCount > 0) addText(sim, b.x, b.y - 34, `BOOM! x${killCount}`, '#FDE047');
  else if (hitCount > 0) addText(sim, b.x, b.y - 34, 'HIT!', '#FB923C');
}

export function stepV2Simulation(sim, rawDt, input = {}) {
  const dtRaw = Math.min(0.05, Math.max(0.001, rawDt));
  const dt = dtRaw * (sim.aimMode ? BOMB_AIM_TIME_SCALE : 1);
  sim.timeSec += dtRaw;

  if (sim.status !== 'playing' || sim.codeLock?.modalOpen || sim.puzzleOpen) return;
  sim.elapsedSec += dtRaw;

  const { hero, level } = sim;

  // Ambient living-background crows & distant shadows
  for (const c of sim.crows) {
    c.x += c.speed * dtRaw;
    c.wing += dtRaw * 9.5;
    if (c.x > sim.viewWidth + 60) {
      c.x = -50;
      c.y = 26 + Math.random() * 58;
    }
  }
  for (const ds of sim.distantShadows) {
    ds.x += ds.dir * ds.speed * dtRaw;
    if (ds.x > sim.viewWidth + 40) ds.x = -40;
    if (ds.x < -40) ds.x = sim.viewWidth + 40;
  }
  if (sim.hideSeenTimer > 0) sim.hideSeenTimer = Math.max(0, sim.hideSeenTimer - dtRaw);

  // FX timers
  sim.screenShake = Math.max(0, sim.screenShake - dtRaw * 22);
  sim.flashAlpha = Math.max(0, sim.flashAlpha - dtRaw * 2.5);
  sim.redEdgeAlpha = Math.max(0, sim.redEdgeAlpha - dtRaw * 1.9);
  sim.lightningAlpha = Math.max(0, sim.lightningAlpha - dtRaw * 2.7);
  sim.nextLightningIn -= dtRaw;
  if (sim.nextLightningIn <= 0) {
    sim.lightningAlpha = 0.36 + Math.random() * 0.25;
    sim.nextLightningIn = 10 + Math.random() * 14;
  }
  if (sim.bannerLife > 0) sim.bannerLife = Math.max(0, sim.bannerLife - dtRaw);
  if (sim.scareLife > 0) sim.scareLife = Math.max(0, sim.scareLife - dtRaw);
  if (sim.codeLock && sim.codeLock.wrongFlash > 0) sim.codeLock.wrongFlash -= dtRaw;

  // Rain
  for (const r of sim.rainDrops) {
    r.x -= r.speed * 0.14 * dtRaw;
    r.y += r.speed * dtRaw;
    if (r.y > V2_VIEW_H + 10) {
      r.y = -12;
      r.x = Math.random() * 760;
    }
    if (r.x < -10) r.x += 770;
  }

  // Moving platforms & lever-called moving rocks
  for (const ml of sim.movingLifts) {
    const hw = hero.w * 0.45;
    if (hero.x + hw > ml.x && hero.x - hw < ml.x + ml.w && hero.vy >= 0 && prevY <= ml.prevY + 14 && hero.y >= ml.y) {
      hero.y = ml.y;
      hero.vy = 0;
      hero.grounded = true;
    }
  }

  for (const mp of sim.movingPlatforms) {
    mp.prevX = mp.x;
    mp.x = mp.baseX + Math.sin(sim.elapsedSec * (mp.speed / Math.max(40, mp.rangeX)) + mp.phase) * mp.rangeX;
  }
  for (const lr of sim.leverRocks) {
    lr.prevX = lr.x;
    if (lr.moving) {
      lr.x += lr.dir * lr.speed * dtRaw;
      if (lr.x >= lr.endX) {
        lr.x = lr.endX;
        lr.moving = false;
        lr.dir = -1;
      } else if (lr.x <= lr.startX) {
        lr.x = lr.startX;
        lr.moving = false;
        lr.dir = 1;
      }
    }
  }

  // Crumbling rocks (1s shake -> vanish -> 3s return) & Trick platforms (vanish ~2s away -> 1.5s return)
  for (const pl of level.platforms) {
    if (pl.kind !== 'crumble' && pl.kind !== 'trick') continue;
    const cs = sim.crumbleState[pl.id];
    if (!cs) continue;
    if (pl.kind === 'trick' && cs.state === 'solid') {
      if (cs.cooldown > 0) {
        cs.cooldown -= dtRaw;
        continue;
      }
      // Vanishing rock: when hero is 370px away -> flash 0.4s -> disappear 1.5s -> solid 3s!
      const dist = Math.abs(hero.x - (pl.x + pl.w * 0.5));
      if (dist <= 370) {
        cs.state = 'shake';
        cs.timer = 0.4;
      }
      continue;
    }
    if (cs.state === 'solid') continue;
    cs.timer -= dtRaw;
    if (cs.state === 'shake' && cs.timer <= 0) {
      cs.state = 'gone';
      cs.timer = pl.kind === 'trick' ? 1.5 : 3.0;
    } else if (cs.state === 'gone' && cs.timer <= 0) {
      cs.state = 'solid';
      cs.timer = 0;
      cs.cooldown = pl.kind === 'trick' ? 3.0 : 0;
    }
  }

  // Vertical lifts (Level 11)
  for (const ml of sim.movingLifts) {
    ml.prevY = ml.y;
    ml.y = ml.baseY + Math.sin(sim.elapsedSec * (ml.speed / Math.max(30, ml.rangeY)) + ml.phase) * ml.rangeY;
  }
  // Rising toxic flood (Level 14)
  if (level.toxicFlood && sim.toxicFloodY !== null) {
    sim.toxicFloodY = Math.max(level.toxicFlood.minY, sim.toxicFloodY - level.toxicFlood.riseSpeed * dtRaw);
    if (hero.y >= sim.toxicFloodY + 6) damageHero(sim, 15, hero.x);
  }
  // Fire gaps (Level 8)
  for (const fg of level.fireGaps || []) {
    if (hero.x > fg.x && hero.x < fg.x + fg.w && hero.y >= level.floorY - 12) {
      damageHero(sim, 15, fg.x + fg.w / 2);
    }
  }

  // Hero timers
  if (hero.invulnLeftSec > 0) hero.invulnLeftSec = Math.max(0, hero.invulnLeftSec - dt);
  if (hero.hurtFlashSec > 0) hero.hurtFlashSec = Math.max(0, hero.hurtFlashSec - dt);
  if (hero.hurtKnockTimer > 0) hero.hurtKnockTimer = Math.max(0, hero.hurtKnockTimer - dt);
  if (hero.landTimer > 0) hero.landTimer = Math.max(0, hero.landTimer - dt);
  if (hero.throwAnimTimer > 0) hero.throwAnimTimer = Math.max(0, hero.throwAnimTimer - dt);

  // Movement paused while hiding inside car/cupboard
  const moveX = sim.hidingIn ? 0 : clamp(Number(input.moveX) || 0, -1, 1);
  const moveY = sim.hidingIn ? 0 : clamp(Number(input.moveY) || 0, -1, 1);
  if (sim.aimMode) {
    if (Math.hypot(moveX, moveY) > 0.12) {
      sim.aimDx = moveX;
      sim.aimDy = moveY;
      hero.facing = moveX >= 0 ? 1 : -1;
    }
    hero.vx *= 0.8;
  } else if (hero.hurtKnockTimer <= 0) {
    const targetVx = moveX * HORROR_PHYSICS.runSpeed;
    const accel = level.iceLevel ? (Math.abs(targetVx) > 1 ? 3.2 : 1.6) : (Math.abs(targetVx) > 1 ? 15 : 18);
    hero.vx += (targetVx - hero.vx) * Math.min(1, accel * dt);
    if (Math.abs(moveX) > 0.1) hero.facing = moveX > 0 ? 1 : -1;
  } else {
    hero.vx *= Math.pow(0.2, dt);
  }

  // Jump & double jump
  if (input.jumpPressed && !sim.aimMode) hero.jumpBufferLeft = HORROR_PHYSICS.jumpBufferSec;
  else if (hero.jumpBufferLeft > 0) hero.jumpBufferLeft = Math.max(0, hero.jumpBufferLeft - dt);

  if (hero.grounded) {
    hero.coyoteLeft = HORROR_PHYSICS.coyoteTimeSec;
    hero.airJumpsLeft = 1;
  } else if (hero.coyoteLeft > 0) {
    hero.coyoteLeft = Math.max(0, hero.coyoteLeft - dt);
  }

  if (hero.jumpBufferLeft > 0 && !sim.aimMode) {
    if (hero.coyoteLeft > 0) {
      hero.vy = -HORROR_PHYSICS.jumpSpeed;
      hero.grounded = false;
      hero.coyoteLeft = 0;
      hero.jumpBufferLeft = 0;
    } else if (hero.airJumpsLeft > 0) {
      hero.vy = -HORROR_PHYSICS.doubleJumpSpeed;
      hero.airJumpsLeft -= 1;
      hero.jumpBufferLeft = 0;
      sim.events.push({ type: 'double_jump' });
    }
  }
  if (!input.jumpHeld && hero.vy < -180) hero.vy *= Math.pow(0.45, dt * 8);

  const prevX = hero.x;
  const prevY = hero.y;
  hero.x = clamp(hero.x + hero.vx * dt, 24, level.width - 24);
  hero.vy = Math.min(HORROR_PHYSICS.maxFallSpeed, hero.vy + HORROR_PHYSICS.gravity * dt);
  hero.y += hero.vy * dt;

  // Solid gates (ceiling-to-floor, impossible to skip!)
  for (const g of sim.gates) {
    if (g.open) continue;
    const hw = hero.w * 0.45;
    if (hero.x + hw > g.x && hero.x - hw < g.x + g.w) {
      if (prevX <= g.x) hero.x = g.x - hw;
      else hero.x = g.x + g.w + hw;
      hero.vx = 0;
    }
  }

  // Pushable 96px crates (horizontal push + solid top collision)
  for (const c of sim.crates) {
    const overlapY = hero.y > c.y + 8 && hero.y - hero.h < c.y + c.h;
    const hw = hero.w * 0.45;
    if (overlapY && hero.x + hw > c.x && hero.x - hw < c.x + c.w) {
      if (prevX + hw <= c.x + 8) {
        c.x = clamp(c.x + Math.max(0, hero.vx * dt), c.minX, c.maxX);
        hero.x = c.x - hw;
      } else if (prevX - hw >= c.x + c.w - 8) {
        c.x = clamp(c.x + Math.min(0, hero.vx * dt), c.minX, c.maxX);
        hero.x = c.x + c.w + hw;
      }
    }
  }

  // Solid walls (230px high ledges) & ground & one-way ledges & moving platforms
  const wasGrounded = hero.grounded;
  hero.grounded = false;

  for (const pl of level.platforms) {
    if ((pl.kind === 'crumble' || pl.kind === 'trick') && sim.crumbleState[pl.id]?.state === 'gone') continue;
    const hw = hero.w * 0.45;
    const overlapX = hero.x + hw > pl.x && hero.x - hw < pl.x + pl.w;
    if (pl.kind === 'solid_wall' || pl.kind === 'car') {
      // Side block
      if (overlapX && hero.y > pl.y + 8 && hero.y - hero.h < pl.y + pl.h) {
        if (prevX + hw <= pl.x + 10) {
          hero.x = pl.x - hw;
          hero.vx = 0;
        } else if (prevX - hw >= pl.x + pl.w - 10) {
          hero.x = pl.x + pl.w + hw;
          hero.vx = 0;
        }
      }
      // Solid top landing
      if (hero.x + hw > pl.x && hero.x - hw < pl.x + pl.w && hero.vy >= 0 && prevY <= pl.y + 8 && hero.y >= pl.y) {
        hero.y = pl.y;
        hero.vy = 0;
        hero.grounded = true;
      }
    } else if (overlapX && hero.vy >= 0 && prevY <= pl.y + 10 && hero.y >= pl.y) {
      hero.y = pl.y;
      hero.vy = 0;
      hero.grounded = true;
      if (pl.kind === 'crumble' && sim.crumbleState[pl.id]?.state === 'solid') {
        sim.crumbleState[pl.id].state = 'shake';
        sim.crumbleState[pl.id].timer = 1.0;
      }
    }
  }

  for (const lr of sim.leverRocks) {
    const hw = hero.w * 0.45;
    if (hero.x + hw > lr.x && hero.x - hw < lr.x + lr.w && hero.vy >= 0 && prevY <= lr.y + 10 && hero.y >= lr.y) {
      hero.y = lr.y;
      hero.vy = 0;
      hero.grounded = true;
      hero.x += lr.x - lr.prevX;
      // Auto-start carrying the hero across once they land on it
      if (!lr.moving && Math.abs(lr.x - lr.startX) < 16) {
        lr.moving = true;
        lr.dir = 1;
      }
    }
  }

  for (const ml of sim.movingLifts) {
    const hw = hero.w * 0.45;
    if (hero.x + hw > ml.x && hero.x - hw < ml.x + ml.w && hero.vy >= 0 && prevY <= ml.prevY + 14 && hero.y >= ml.y) {
      hero.y = ml.y;
      hero.vy = 0;
      hero.grounded = true;
    }
  }

  for (const mp of sim.movingPlatforms) {
    const hw = hero.w * 0.45;
    if (hero.x + hw > mp.x && hero.x - hw < mp.x + mp.w && hero.vy >= 0 && prevY <= mp.y + 10 && hero.y >= mp.y) {
      hero.y = mp.y;
      hero.vy = 0;
      hero.grounded = true;
      hero.x += mp.x - mp.prevX; // ride smoothly with zero sliding!
    }
  }

  for (const c of sim.crates) {
    const hw = hero.w * 0.45;
    if (hero.x + hw > c.x && hero.x - hw < c.x + c.w && hero.vy >= 0 && prevY <= c.y + 10 && hero.y >= c.y) {
      hero.y = c.y;
      hero.vy = 0;
      hero.grounded = true;
    }
  }

  if (!wasGrounded && hero.grounded) hero.landTimer = 0.14;

  // Poison pits (Level 5): bubbling green hazard dealing 15 damage/s while hero touches ground
  for (const pp of level.poisonPits || []) {
    if (hero.x > pp.x && hero.x < pp.x + pp.w && hero.y >= level.floorY - 10) {
      damageHero(sim, 15, pp.x + pp.w / 2);
    }
  }

  // Pit fall -> lose 20 HP and respawn at active checkpoint
  if (hero.y > level.floorY + 120) {
    hero.hp = Math.max(0, hero.hp - 20);
    respawnAtCheckpoint(sim, sim.activeCheckpoint.x, sim.activeCheckpoint.y);
  }

  // Hero animation state
  if (sim.aimMode) hero.animState = 'aim';
  else if (hero.throwAnimTimer > 0) hero.animState = 'throw';
  else if (hero.hurtKnockTimer > 0) hero.animState = 'hurt';
  else if (!hero.grounded) hero.animState = hero.vy < 0 ? 'jump' : 'fall';
  else if (hero.landTimer > 0) hero.animState = 'land';
  else if (Math.abs(hero.vx) > 18) {
    hero.animState = Math.abs(hero.vx) > 135 ? 'run' : 'walk';
    hero.animTime += dt * (Math.abs(hero.vx) / HORROR_PHYSICS.runSpeed);
  } else hero.animState = 'idle';

  // Plates (Plate & Crate puzzle)
  for (const p of sim.plates) {
    const crateOn = sim.crates.some((c) => c.x + c.w > p.x && c.x < p.x + p.w && Math.abs(c.y + c.h - p.y) < 8);
    const heroOn = hero.x > p.x - 10 && hero.x < p.x + p.w + 10 && Math.abs(hero.y - p.y) < 10;
    p.pressed = crateOn || heroOn;
  }

  // Timed doors
  for (const pz of sim.puzzles) {
    if (pz.type === 'timed_door' && !pz.solved && pz.timeLeft > 0) {
      pz.timeLeft -= dtRaw;
      const g = sim.gates.find((x) => x.id === pz.gateId);
      if (g && hero.x > g.x + g.w + 20) {
        pz.solved = true;
      } else if (pz.timeLeft <= 0) {
        closeGate(sim, pz.gateId);
        setBanner(sim, 'DOOR CLOSED! Pull lever again.', 1.8);
      }
    }
  }

  // Memory lamps puzzle (L3 S5)
  if (sim.memory && !sim.memory.solved) {
    const m = sim.memory;
    if (m.showingSeq) {
      m.showTimer += dtRaw;
      const stepIdx = Math.floor(m.showTimer / 0.65);
      if (stepIdx >= m.sequence.length) {
        m.showingSeq = false;
        m.litIdx = -1;
      } else {
        m.litIdx = m.showTimer % 0.65 < 0.45 ? m.sequence[stepIdx] : -1;
      }
    } else if (Math.abs(hero.x - m.zoneX) < 70 && m.playerInput.length === 0 && !m.autoPlayed) {
      m.autoPlayed = true;
      triggerMemoryReplayV2(sim);
    } else if (!m.showingSeq) {
      for (const tile of m.tiles) {
        if (hero.x > tile.x && hero.x < tile.x + tile.w && Math.abs(hero.y - tile.y) < 12) {
          if (m.lastTile !== tile.idx) {
            m.lastTile = tile.idx;
            const expected = m.sequence[m.playerInput.length];
            if (tile.idx === expected) {
              m.playerInput.push(tile.idx);
              addText(sim, tile.x + tile.w / 2, tile.y - 36, `${tile.label} ✓`, '#4ADE80');
              if (m.playerInput.length === m.sequence.length) {
                m.solved = true;
                openGate(sim, m.gateId);
                setBanner(sim, 'STAGE DOOR OPEN!', 2.2);
                sim.events.push({ type: 'powerup' });
              }
            } else {
              m.playerInput = [];
              addText(sim, tile.x + tile.w / 2, tile.y - 36, 'WRONG! REPLAY', '#F87171');
            }
          }
        } else if (m.lastTile === tile.idx) {
          m.lastTile = -1;
        }
      }
    }
  }

  // Contextual interact lookup (hide / lever / crate reset / fuse panel / replay / code lock)
  sim.nearInteract = null;
  if (sim.hidingIn) {
    sim.nearInteract = { kind: 'hide', label: 'EXIT', target: sim.hidingIn };
  }
  if (!sim.nearInteract) {
    for (const hs of sim.hideSpots) {
      if (Math.abs(hero.x - hs.x) < 58 && Math.abs(hero.y - hs.y) < 60) {
        sim.nearInteract = { kind: 'hide', label: `HIDE (${hs.label})`, target: hs };
        break;
      }
    }
  }
  if (!sim.nearInteract) {
    for (const lr of sim.leverRocks) {
      if (Math.abs(hero.x - lr.leverX) < 58 && Math.abs(hero.y - lr.leverY) < 64) {
        sim.nearInteract = { kind: 'lever_rock', label: 'CALL ROCK', target: lr };
        break;
      }
    }
  }
  if (!sim.nearInteract) {
    for (const l of sim.levers) {
      if (l.cooldown > 0) l.cooldown -= dtRaw;
      if (Math.abs(hero.x - l.x) < 52 && Math.abs(hero.y - l.y) < 60) {
        sim.nearInteract = { kind: 'lever', label: `PULL ${l.label}`, target: l };
        break;
      }
    }
  }
  if (!sim.nearInteract) {
    for (const c of sim.crates) {
      if (Math.abs(hero.x - c.resetX) < 48 && Math.abs(hero.y - level.floorY) < 60) {
        sim.nearInteract = { kind: 'reset', label: 'RESET CRATE', target: c };
        break;
      }
    }
  }
  if (!sim.nearInteract) {
    for (const pz of sim.puzzles) {
      if (pz.type === 'fuse_panel' && !pz.solved && Math.abs(hero.x - pz.panelX) < 60) {
        sim.nearInteract = { kind: 'fuse_panel', label: sim.hasFuse ? 'FIT FUSE' : 'NEED FUSE', target: pz };
        break;
      }
    }
  }
  if (!sim.nearInteract && sim.memory && !sim.memory.solved && Math.abs(hero.x - sim.memory.zoneX - 360) < 460) {
    sim.nearInteract = { kind: 'memory_replay', label: 'REPLAY LAMPS', target: sim.memory };
  }
  if (!sim.nearInteract && sim.codeLock && !sim.codeLock.solved && Math.abs(hero.x - sim.codeLock.x) < 64) {
    sim.nearInteract = { kind: 'code_lock', label: 'ENTER CODE', target: sim.codeLock };
  }

  // Pickups
  for (const pk of sim.pickups) {
    if (pk.collected) continue;
    if (Math.hypot(hero.x - pk.x, hero.y - 26 - pk.y) < 34) {
      pk.collected = true;
      sim.events.push({ type: 'powerup' });
      if (pk.kind === 'medkit') {
        hero.hp = Math.min(hero.maxHp, hero.hp + 35);
        if (pk.secret) sim.secretFound = true;
        addText(sim, pk.x, pk.y - 16, pk.secret ? 'SECRET FOUND!' : '+35 HP', '#4ADE80');
      } else if (pk.kind === 'bomb') {
        sim.bombs += 1;
        addText(sim, pk.x, pk.y - 16, '+1 BOMB', '#FB923C');
      } else if (pk.kind === 'diamond') {
        sim.events.push({ type: 'diamond_collect', diamondId: pk.id, hidden: Boolean(pk.hidden) });
        addText(sim, pk.x, pk.y - 18, pk.hidden ? 'SECRET +1' : '+1', '#38BDF8');
      } else if (pk.kind === 'fuse') {
        sim.hasFuse = true;
        addText(sim, pk.x, pk.y - 16, 'GATE FUSE!', '#FDE047');
        setBanner(sim, 'Got Fuse! Return to Clinic Gate', 2.4);
      } else if (pk.kind === 'radio') {
        sim.radioParts += 1;
        addText(sim, pk.x, pk.y - 16, `PART ${sim.radioParts}/3`, '#FDE047');
      }
    }
  }

  // Checkpoints (after S2, S4, S6)
  for (const cp of level.checkpoints) {
    if (sim.activatedCheckpointIds.has(cp.id)) continue;
    if (hero.x >= cp.x - 36 && Math.abs(hero.y - cp.y) < 68) {
      sim.activatedCheckpointIds.add(cp.id);
      sim.activeCheckpoint = { x: cp.x, y: cp.y, bombs: sim.bombs, section: cp.section };
      addText(sim, cp.x, cp.y - 54, 'CHECKPOINT SAVED', '#38BDF8');
      setBanner(sim, 'CHECKPOINT REACHED', 1.8);
      sim.events.push({ type: 'powerup' });
    }
  }

  // Scripted ambushes (burst from ground & windows + street lamps die!)
  for (const amb of sim.ambushes) {
    if (amb.triggered || hero.x < amb.x) continue;
    amb.triggered = true;
    if (amb.kind === 'horde_lights_out') {
      sim.lightsOut = true;
      sim.lightningAlpha = 0.58;
      sim.screenShake = Math.max(sim.screenShake, 6);
    }
    if (amb.banner) setBanner(sim, amb.banner, 2.3);
    for (const sp of amb.spawns) {
      const sx = clamp(hero.x + sp.offsetX, 40, level.width - 40);
      sim.zombies.push(
        makeZombieEntity(
          {
            id: `amb_${amb.id}_${Math.random()}`,
            role: sp.role || (sp.type === 'lvl2' ? 'runner' : 'walker'),
            x: sx,
            y: hero.y,
            minX: Math.max(30, sx - 680),
            maxX: Math.min(level.width - 30, sx + 880),
            facing: sp.facing || 1,
            startRise: true,
          },
          level.floorY,
          `amb_${Math.random()}`
        )
      );
    }
    sim.events.push({ type: 'hero_hurt', amount: 0 });
  }

  // Non-blocking horror scares
  for (const s of sim.scares) {
    if (!s.triggered && hero.x >= s.x) {
      s.triggered = true;
      sim.scareText = s.text;
      sim.scareLife = 2.6;
    }
  }

  // Falling debris zones
  for (const d of sim.debrisZones) {
    if (Math.abs(hero.x - d.x) > 540) continue;
    d.timer -= dtRaw;
    if (d.state === 'idle' && d.timer <= 0) {
      d.state = 'warn';
      d.timer = 1.0;
      d.y = -20;
    } else if (d.state === 'warn' && d.timer <= 0) {
      d.state = 'fall';
    } else if (d.state === 'fall') {
      d.y += 420 * dtRaw;
      if (d.y >= level.floorY - 8) {
        if (Math.abs(hero.x - d.x) < 28 && hero.y >= level.floorY - 30) {
          damageHero(sim, 15, d.x);
        }
        d.state = 'idle';
        d.timer = d.interval;
      }
    }
  }

  // Active bomb physics (1.75s fuse, spin, max 1 bounce)
  if (sim.activeBomb) {
    const b = sim.activeBomb;
    b.fuseLeft -= dtRaw;
    b.vy += BOMB_GRAVITY * dtRaw;
    b.x = clamp(b.x + b.vx * dtRaw, 16, level.width - 16);
    b.y += b.vy * dtRaw;
    b.rot += (b.vx >= 0 ? 1 : -1) * dtRaw * 7.5;
    if (b.y >= level.floorY - 9) {
      b.y = level.floorY - 9;
      if (b.bounces < 1 && Math.abs(b.vy) > 90) {
        b.vy = -Math.abs(b.vy) * 0.4;
        b.vx *= 0.62;
        b.bounces += 1;
      } else {
        b.vy = 0;
        b.vx *= 0.85;
      }
    }
    if (b.fuseLeft <= 0) detonateBomb(sim);
  }
  if (sim.blastFx) {
    sim.blastFx.frameTime += dtRaw;
    if (sim.blastFx.frameTime >= sim.blastFx.duration) sim.blastFx = null;
  }

  // Patrolling zombies (fixed zones, planted feet, windup -> lunge -> strike)
  for (let i = sim.zombies.length - 1; i >= 0; i--) {
    const z = sim.zombies[i];
    if (z.hitFlashSec > 0) z.hitFlashSec -= dt;
    if (z.attackCooldown > 0) z.attackCooldown -= dt;
    if (z.state === 'death') {
      z.deathProgress += dtRaw * 1.9;
      if (z.deathProgress >= 1) sim.zombies.splice(i, 1);
      continue;
    }

    if (z.behindFence) {
      z.x += z.facing * z.speed * 0.55 * dt;
      if (z.x <= z.minX) z.facing = 1;
      if (z.x >= z.maxX) z.facing = -1;
      z.stridePhase += dt * 4.5;
      continue;
    }

    if (z.state === 'rise') {
      z.stateTimer -= dt;
      z.riseOffset = Math.max(0, (z.stateTimer / 0.42) * 44);
      if (z.stateTimer <= 0) {
        z.state = 'walk';
        z.riseOffset = 0;
      }
      continue;
    }

    const dx = hero.x - z.x;
    const absDx = Math.abs(dx);
    const sameY = Math.abs(hero.y - z.y) < 58;
    const heroHiddenSafely = Boolean(sim.hidingIn && sim.hideSeenTimer <= 0);

    // Sleeping runners (Level 3): wake when hero gets within 180px!
    if (z.sleeping) {
      if (absDx < 180 && Math.abs(hero.y - z.y) < 95 && !heroHiddenSafely) {
        z.sleeping = false;
        z.chasing = true;
        addText(sim, z.x, z.y - z.renderH - 8, '!', '#F87171');
      } else {
        continue;
      }
    }

    // Real Persistent Chase AI: once a zombie sees the hero, it keeps chasing until hidden, bombed, or fallen!
    if (heroHiddenSafely) {
      z.chasing = false;
    } else if (absDx < 270 && Math.abs(hero.y - z.y) < 120) {
      z.chasing = true;
    }

    if (z.state === 'walk') {
      if (z.chasing && !heroHiddenSafely) {
        z.facing = dx >= 0 ? 1 : -1;
        z.x = clamp(z.x + z.facing * z.speed * dt, 24, level.width - 24);
        z.stridePhase += (z.speed / 72) * dt * 6.2;

        // Jumpers (and chasers near low steps) leap up onto elevated platforms!
        if (z.grounded && (z.canJump || absDx < 120) && hero.y < z.y - 36) {
          z.vy = -440;
          z.grounded = false;
        }
        // Apply simple gravity + platform landing for chasing zombies
        if (!z.grounded || z.y < level.floorY) {
          const prevZy = z.y;
          z.vy = Math.min(720, z.vy + HORROR_PHYSICS.gravity * dt);
          z.y += z.vy * dt;
          z.grounded = false;
          for (const pl of level.platforms) {
            if (pl.kind === 'crumble' && sim.crumbleState[pl.id]?.state === 'gone') continue;
            if (z.x > pl.x && z.x < pl.x + pl.w && z.vy >= 0 && prevZy <= pl.y + 12 && z.y >= pl.y) {
              z.y = pl.y;
              z.vy = 0;
              z.grounded = true;
              if (z.breaksCrumble && pl.kind === 'crumble' && sim.crumbleState[pl.id]?.state === 'solid') {
                sim.crumbleState[pl.id].state = 'shake';
                sim.crumbleState[pl.id].timer = 0.55;
              }
              break;
            }
          }
          // Despawn if zombie falls into a deadly pit!
          if (z.y > level.floorY + 110) {
            sim.zombies.splice(i, 1);
            continue;
          }
        } else if (z.breaksCrumble) {
          for (const pl of level.platforms) {
            if (pl.kind === 'crumble' && z.x > pl.x && z.x < pl.x + pl.w && Math.abs(z.y - pl.y) < 10) {
              if (sim.crumbleState[pl.id]?.state === 'solid') {
                sim.crumbleState[pl.id].state = 'shake';
                sim.crumbleState[pl.id].timer = 0.55;
              }
            }
          }
        }

        if (absDx <= ZOMBIE_ATTACK_RANGE && sameY && z.attackCooldown <= 0 && !sim.hidingIn) {
          z.state = 'windup';
          z.stateTimer = 0;
          z.didStrike = false;
        }
      } else {
        z.x += z.facing * z.speed * 0.55 * dt;
        if (z.x <= z.minX) z.facing = 1;
        if (z.x >= z.maxX) z.facing = -1;
        z.stridePhase += dt * 3.8;
      }
    } else if (z.state === 'windup') {
      z.stateTimer += dt;
      if (z.stateTimer >= ZOMBIE_ATTACK_WINDUP_SEC) {
        z.state = 'lunge';
        z.stateTimer = 0;
      }
    } else if (z.state === 'lunge') {
      z.stateTimer += dt;
      // FIX: Clamp lunge to full world bounds (NOT patrol minX/maxX — that caused zombies to teleport/vanish!)
      z.x = clamp(z.x + z.facing * z.speed * 1.2 * dt, 24, level.width - 24);
      if (!z.didStrike && ZOMBIE_ATTACK_WINDUP_SEC + z.stateTimer >= ZOMBIE_ATTACK_STRIKE_AT_SEC) {
        z.didStrike = true;
        if (Math.abs(hero.x - z.x) <= ZOMBIE_ATTACK_RANGE + 18 && Math.abs(hero.y - z.y) < 58) {
          damageHero(sim, z.damage, z.x);
        }
      }
      if (z.stateTimer >= ZOMBIE_ATTACK_LUNGE_SEC) {
        z.state = 'recover';
        z.stateTimer = 0;
      }
    } else if (z.state === 'recover') {
      z.stateTimer += dt;
      if (z.stateTimer >= ZOMBIE_ATTACK_RECOVER_SEC) {
        z.state = 'walk';
        z.attackCooldown = ZOMBIE_ATTACK_COOLDOWN_SEC;
      }
    }
  }

  // Level 3 S6 Chase Runner (150px/s < 185px/s hero!)
  if (sim.chase && !sim.chase.done) {
    const ch = sim.chase;
    if (!ch.active && hero.x >= ch.startX + 40) {
      ch.active = true;
      ch.runnerX = ch.startX - 220;
      setBanner(sim, 'RUN! SOMETHING IS BEHIND YOU!', 2.2);
    }
    if (ch.active) {
      ch.runnerX += ch.runnerSpeed * dt;
      if (hero.x >= ch.endX) {
        ch.done = true;
        ch.active = false;
        setBanner(sim, 'ESCAPED!', 1.8);
      } else if (!sim.hidingIn && Math.abs(ch.runnerX - hero.x) < 28 && Math.abs(hero.y - level.floorY) < 42) {
        damageHero(sim, 20, ch.runnerX, true);
      } else if (sim.hidingIn && sim.hideSeenTimer <= 0 && ch.runnerX > hero.x + 140) {
        // Horde passed right by the hiding car!
        ch.done = true;
        ch.active = false;
        setBanner(sim, 'THEY PASSED YOU!', 1.8);
      }
    }
  }

  // Progress hint timer (60s short hint, 120s clearer hint)
  if (Math.abs(hero.x - sim.lastProgressX) > 260) {
    sim.lastProgressX = hero.x;
    sim.idleProgressSec = 0;
    sim.activeHint = '';
  } else {
    sim.idleProgressSec += dtRaw;
    if (sim.idleProgressSec >= 60) {
      const unsolvedPz = sim.puzzles.find((p) => !p.solved && Math.abs(hero.x - (p.panelX || 0)) < 1800) || sim.puzzles.find((p) => !p.solved);
      if (unsolvedPz) {
        sim.activeHint = sim.idleProgressSec >= 120 ? unsolvedPz.hint120 : unsolvedPz.hint60;
      } else if (sim.codeLock && !sim.codeLock.solved && hero.x > 15800) {
        sim.activeHint = sim.idleProgressSec >= 120 ? 'Count Graves (3), Red Windows (2), Broken Lamps (4) in lit rooms.' : 'Count the lit Graves, Red Windows, and Broken Lamps.';
      }
    }
  }

  // Section tracker for reported timing
  const secNum = Math.min(7, Math.max(1, Math.floor((hero.x / level.width) * 7) + 1));
  sim.activeSection = secNum;
  sim.sectionTimes[secNum] = (sim.sectionTimes[secNum] || 0) + dtRaw;

  // Floating texts
  for (let i = sim.floatingTexts.length - 1; i >= 0; i--) {
    const ft = sim.floatingTexts[i];
    ft.life -= dtRaw;
    ft.y -= 26 * dtRaw;
    if (ft.life <= 0) sim.floatingTexts.splice(i, 1);
  }

  // Camera follow
  const targetCamX = clamp(hero.x - sim.viewWidth * 0.38, 0, Math.max(0, level.width - sim.viewWidth));
  sim.camX += (targetCamX - sim.camX) * Math.min(1, 8.2 * dtRaw);

  // Victory: reach END exit gate!
  if (hero.x >= level.exitX - 24) {
    sim.status = 'won';
    sim.events.push({ type: 'victory' });
  }
}
