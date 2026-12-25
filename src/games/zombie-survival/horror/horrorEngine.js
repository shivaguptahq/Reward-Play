// Phase 2 Horror Survival Engine (60 FPS delta-time, pooled particles, no React dependencies).
// Covers hero movement, melee attack, full bomb system, smooth layered zombies with 3-stage attack,
// strict wave timers, pickups (Medkit/Shield/Radio), falling debris hazards, and horror atmosphere FX.

import {
  BOMB_AIM_TIME_SCALE,
  BOMB_BLAST_RADIUS_SCREEN_PCT,
  BOMB_FUSE_SEC,
  BOMB_GRAVITY,
  BOMB_KILL_ALL_ON_SCREEN_IF_ANY_HIT,
  BOMB_MAX_SPEED,
  BOMB_MIN_SPEED,
  HERO_ATTACK_COOLDOWN_SEC,
  HERO_ATTACK_DURATION_SEC,
  HERO_ATTACK_HEIGHT,
  HERO_ATTACK_KNOCKBACK,
  HERO_ATTACK_RANGE,
  HERO_ATTACK_STRIKE_AT_SEC,
  HORROR_PHYSICS,
  HORROR_ZOMBIE_TYPES,
  PLAYER_ATTACK_DAMAGE,
  PLAYER_INVULN_SEC,
  PLAYER_MAX_HP,
  ZOMBIE_ATTACK_COOLDOWN_SEC,
  ZOMBIE_ATTACK_LUNGE_SEC,
  ZOMBIE_ATTACK_RANGE,
  ZOMBIE_ATTACK_RECOVER_SEC,
  ZOMBIE_ATTACK_STRIKE_AT_SEC,
  ZOMBIE_ATTACK_WINDUP_SEC,
  getZombieMaxHp,
} from './horrorConfig.js';
import { buildHorrorArena, buildWaveSchedule, HORROR_VIEW_H } from './horrorLevels.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function createHorrorSimulation(levelNum, options = {}) {
  const arena = buildHorrorArena(levelNum);
  const { cfg } = arena;
  const startBombs = Number.isFinite(options.startBombs) ? Math.max(0, Math.floor(options.startBombs)) : 2;
  const viewWidth = Number.isFinite(options.viewWidth) && options.viewWidth > 0 ? options.viewWidth : 600;

  return {
    levelNum: cfg.level,
    cfg,
    arena,
    viewWidth,
    timeSec: 0,
    elapsedPlaySec: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    kills: 0,
    totalSpawned: 0,
    totalPlannedZombies: cfg.zombies[0] + cfg.zombies[1] + cfg.zombies[2],
    currentWave: 1,
    waveBanner: { text: 'Wave 1', life: 2.2 },
    waveQueue: buildWaveSchedule(cfg),
    events: [],

    // Camera
    camX: clamp(arena.spawnX - viewWidth / 2, 0, Math.max(0, arena.width - viewWidth)),
    screenShake: 0,
    flashAlpha: 0,
    flashColor: '#FFFFFF',
    redEdgeAlpha: 0,
    lightningAlpha: 0,
    nextLightningIn: 6 + Math.random() * 7,

    // Hero state
    hero: {
      x: arena.spawnX,
      y: arena.floorY,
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
      shieldLeftSec: 0,
      deathProgress: 0,
      animState: 'idle', // idle | walk | run | jump | fall | land | attack | aim | throw | hurt | death
      animTime: 0,
      landTimer: 0,
      // Attack state
      attackActive: false,
      attackTimer: 0,
      attackCooldown: 0,
      attackDidStrike: false,
      throwAnimTimer: 0,
      holdingBomb: false,
      hitIdsThisSwing: new Set(),
    },

    // Bomb state (one active bomb at a time)
    bombs: startBombs,
    startBombsForRetry: startBombs,
    aimMode: false,
    aimDx: 0.72,
    aimDy: -0.68,
    activeBomb: null, // { x, y, vx, vy, rot, bounces, fuseLeft, maxFuse }
    blastFx: null, // { x, y, frameTime, duration, radius }
    scorchMarks: [], // { x, y, r, alpha }

    // Entities
    zombies: [],
    nextZombieId: 1,
    pickups: [],
    nextMedkitIn: cfg.medkitIntervalSec || 30,
    nextShieldIn: cfg.shieldIntervalSec || 0,
    objectiveItems: arena.objectiveItems.map((it) => ({ ...it })),
    debris: [],
    nextDebrisIn: arena.debrisEnabled ? arena.debrisIntervalSec : 0,

    // Visual pools
    particles: [],
    floatingTexts: [],
    rainDrops: arena.hasRain
      ? Array.from({ length: 42 }, () => ({
          x: Math.random() * 760,
          y: Math.random() * HORROR_VIEW_H,
          speed: 250 + Math.random() * 140,
          len: 8 + Math.random() * 7,
        }))
      : [],
    tutorialStep: cfg.level === 1 ? 'move' : 'done',
  };
}

export function getBombLaunchVelocity(aimDx, aimDy) {
  const mag = Math.hypot(aimDx, aimDy);
  const clampedMag = Math.min(1, mag);
  let nx = mag > 0.08 ? aimDx / mag : 0.72;
  let ny = mag > 0.08 ? aimDy / mag : -0.68;
  // Slightly lift flat throws so the arc feels great
  if (ny > 0.15) ny = 0.15;
  const nLen = Math.hypot(nx, ny) || 1;
  nx /= nLen;
  ny /= nLen;
  const speed = BOMB_MIN_SPEED + (BOMB_MAX_SPEED - BOMB_MIN_SPEED) * Math.max(0.28, clampedMag);
  return { vx: nx * speed, vy: ny * speed };
}

export function predictBombTrajectory(sim, steps = 16) {
  const { hero, arena } = sim;
  const startX = hero.x + hero.facing * 12;
  const startY = hero.y - 36;
  const { vx, vy } = getBombLaunchVelocity(sim.aimDx, sim.aimDy);
  const pts = [];
  let landX = startX;
  let landY = arena.floorY;
  const dt = 0.06;
  let px = startX;
  let py = startY;
  let pvy = vy;

  for (let i = 1; i <= steps; i++) {
    px += vx * dt;
    pvy += BOMB_GRAVITY * dt;
    py += pvy * dt;
    if (py >= arena.floorY - 6) {
      py = arena.floorY - 6;
      pts.push({ x: px, y: py });
      landX = px;
      landY = arena.floorY;
      break;
    }
    pts.push({ x: px, y: py });
    landX = px;
    landY = arena.floorY;
  }
  const blastRadius = sim.viewWidth * BOMB_BLAST_RADIUS_SCREEN_PCT;
  return { points: pts, landX: clamp(landX, 24, arena.width - 24), landY, blastRadius };
}

export function toggleBombAim(sim) {
  if (sim.status !== 'playing') return false;
  if (sim.activeBomb) return false; // only one bomb active at a time
  if (!sim.aimMode) {
    if (sim.bombs <= 0) return false;
    sim.aimMode = true;
    sim.hero.holdingBomb = true;
    sim.hero.animState = 'aim';
    sim.aimDx = sim.hero.facing * 0.72;
    sim.aimDy = -0.68;
    sim.events.push({ type: 'bomb_aim' });
    return true;
  }
  // Second tap on BOMB throws the bomb
  return throwBomb(sim);
}

export function cancelBombAim(sim) {
  if (!sim.aimMode) return false;
  sim.aimMode = false;
  sim.hero.holdingBomb = false;
  sim.events.push({ type: 'bomb_cancel' });
  return true;
}

export function throwBomb(sim) {
  if (sim.status !== 'playing' || !sim.aimMode || sim.bombs <= 0 || sim.activeBomb) return false;
  const { hero } = sim;
  const { vx, vy } = getBombLaunchVelocity(sim.aimDx, sim.aimDy);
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
  if (sim.tutorialStep === 'bomb') sim.tutorialStep = 'done';
  sim.events.push({ type: 'bomb_throw' });
  return true;
}

export function triggerHeroAttack(sim) {
  if (sim.status !== 'playing' || sim.aimMode) return false;
  const { hero } = sim;
  if (hero.attackCooldown > 0 || hero.attackActive) return false;
  hero.attackActive = true;
  hero.attackTimer = 0;
  hero.attackCooldown = HERO_ATTACK_COOLDOWN_SEC;
  hero.attackDidStrike = false;
  hero.hitIdsThisSwing.clear();
  hero.animState = 'attack';
  if (sim.tutorialStep === 'attack') sim.tutorialStep = 'bomb';
  sim.events.push({ type: 'hero_attack' });
  return true;
}

function addFloatingText(sim, x, y, text, color) {
  if (sim.floatingTexts.length > 24) sim.floatingTexts.shift();
  sim.floatingTexts.push({ x, y, text, color, life: 0.78, maxLife: 0.78 });
}

function spawnBurst(sim, x, y, color, count, speedMax = 140, size = 3.2) {
  for (let i = 0; i < count; i++) {
    if (sim.particles.length > 160) sim.particles.shift();
    const ang = Math.random() * Math.PI * 2;
    const spd = 28 + Math.random() * speedMax;
    sim.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 35,
      size: size * (0.65 + Math.random() * 0.7),
      color,
      life: 0.35 + Math.random() * 0.38,
      maxLife: 0.72,
      gravity: 240,
    });
  }
}

function damageHero(sim, amount, sourceX) {
  const { hero } = sim;
  if (sim.status !== 'playing' || hero.invulnLeftSec > 0) return;

  if (hero.shieldLeftSec > 0) {
    addFloatingText(sim, hero.x, hero.y - 58, 'BLOCKED', '#38BDF8');
    sim.events.push({ type: 'shield_block' });
    return;
  }

  // Auto-cancel bomb aim if hit
  if (sim.aimMode) cancelBombAim(sim);

  hero.hp = Math.max(0, hero.hp - amount);
  hero.invulnLeftSec = PLAYER_INVULN_SEC;
  hero.hurtFlashSec = 0.28;
  hero.hurtKnockTimer = 0.2;
  hero.attackActive = false;
  const dir = hero.x >= sourceX ? 1 : -1;
  hero.vx = dir * 135;
  hero.vy = Math.min(hero.vy, -140);
  sim.screenShake = Math.max(sim.screenShake, 5.5);
  sim.redEdgeAlpha = 0.85;
  addFloatingText(sim, hero.x, hero.y - 58, `-${amount}`, '#F87171');
  sim.events.push({ type: 'hero_hurt', amount });

  if (hero.hp <= 0) {
    sim.status = 'lost';
    hero.animState = 'death';
    hero.deathProgress = 0;
    sim.events.push({ type: 'defeat' });
  }
}

function killZombie(sim, z) {
  if (z.state === 'death') return;
  z.state = 'death';
  z.hp = 0;
  z.deathProgress = 0;
  sim.kills += 1;
  spawnBurst(sim, z.x, z.y - z.h * 0.5, '#94A3B8', 8, 95, 2.8);
}

function detonateBomb(sim) {
  const b = sim.activeBomb;
  if (!b) return;
  const blastRadius = sim.viewWidth * BOMB_BLAST_RADIUS_SCREEN_PCT;
  sim.activeBomb = null;
  sim.blastFx = {
    x: b.x,
    y: b.y,
    frameTime: 0,
    duration: 0.62,
    radius: blastRadius,
  };
  sim.scorchMarks.push({
    x: b.x,
    y: sim.arena.floorY,
    r: 34,
    alpha: 0.68,
  });
  if (sim.scorchMarks.length > 6) sim.scorchMarks.shift();

  sim.screenShake = 11;
  sim.flashAlpha = 0.68;
  sim.flashColor = '#FFF3D1';
  spawnBurst(sim, b.x, b.y, '#FB923C', 24, 210, 4.5);
  spawnBurst(sim, b.x, b.y, '#475569', 18, 120, 6.5);
  sim.events.push({ type: 'bomb_explode', x: b.x, y: b.y });

  // Kill rule: if at least 1 alive zombie is inside blast radius, kill ALL zombies on screen!
  const aliveZombies = sim.zombies.filter((z) => z.state !== 'death');
  const hitAny = aliveZombies.some((z) => {
    const dist = Math.hypot(z.x - b.x, z.y - z.h * 0.5 - b.y);
    return dist <= blastRadius;
  });

  if (hitAny && BOMB_KILL_ALL_ON_SCREEN_IF_ANY_HIT) {
    let killedNow = 0;
    for (const z of aliveZombies) {
      const onScreen = z.x >= sim.camX - 40 && z.x <= sim.camX + sim.viewWidth + 40;
      if (onScreen || Math.hypot(z.x - b.x, z.y - z.h * 0.5 - b.y) <= blastRadius) {
        killZombie(sim, z);
        killedNow += 1;
      }
    }
    if (killedNow > 0) {
      addFloatingText(sim, b.x, b.y - 34, `BOOM! x${killedNow}`, '#FDE047');
    }
  } else if (hitAny) {
    for (const z of aliveZombies) {
      if (Math.hypot(z.x - b.x, z.y - z.h * 0.5 - b.y) <= blastRadius) {
        killZombie(sim, z);
      }
    }
  }
}

function spawnZombieFromQueue(sim, entry) {
  const { arena, hero, cfg } = sim;
  const zCfg = HORROR_ZOMBIE_TYPES[entry.type] || HORROR_ZOMBIE_TYPES.lvl1;
  // Spawn from left/right edge, never on top of the hero
  let sx = entry.side === 'right' ? arena.width - 36 : 36;
  if (Math.abs(sx - hero.x) < 160) {
    sx = entry.side === 'right' ? 36 : arena.width - 36;
  }
  const maxHp = getZombieMaxHp(entry.type, cfg.hpMult);
  sim.zombies.push({
    id: sim.nextZombieId++,
    type: entry.type,
    x: sx,
    y: arena.floorY,
    vx: 0,
    w: zCfg.w,
    h: zCfg.h,
    renderH: zCfg.renderH,
    facing: sx < hero.x ? 1 : -1,
    hp: maxHp,
    maxHp,
    damage: zCfg.damage,
    speed: zCfg.speed * cfg.speedMult,
    knockbackResist: zCfg.knockbackResist,
    state: 'rise', // rise | walk | windup | lunge | recover | death
    stateTimer: 0.45,
    riseOffset: 48,
    didStrikeThisAttack: false,
    attackCooldown: 0.4,
    hitFlashSec: 0,
    animOffset: Math.random() * 10,
    stridePhase: Math.random() * Math.PI * 2,
    deathProgress: 0,
  });
  sim.totalSpawned += 1;
}

export function stepHorrorSimulation(sim, rawDt, input = {}) {
  const dtRaw = Math.min(0.05, Math.max(0.001, rawDt));
  const timeScale = sim.aimMode ? BOMB_AIM_TIME_SCALE : 1;
  const dt = dtRaw * timeScale;
  sim.timeSec += dtRaw;

  if (sim.status === 'lost') {
    sim.hero.deathProgress = Math.min(1, sim.hero.deathProgress + dtRaw * 2.2);
    sim.screenShake = Math.max(0, sim.screenShake - dtRaw * 16);
    sim.redEdgeAlpha = Math.max(0.28, sim.redEdgeAlpha - dtRaw * 0.9);
    return;
  }
  if (sim.status === 'won') {
    sim.screenShake = Math.max(0, sim.screenShake - dtRaw * 16);
    sim.flashAlpha = Math.max(0, sim.flashAlpha - dtRaw * 2.2);
    return;
  }

  sim.elapsedPlaySec += dt;
  const { hero, arena, cfg } = sim;

  // Update screen FX
  sim.screenShake = Math.max(0, sim.screenShake - dtRaw * 22);
  sim.flashAlpha = Math.max(0, sim.flashAlpha - dtRaw * 2.6);
  sim.redEdgeAlpha = Math.max(0, sim.redEdgeAlpha - dtRaw * 1.9);
  sim.lightningAlpha = Math.max(0, sim.lightningAlpha - dtRaw * 2.8);
  sim.nextLightningIn -= dtRaw;
  if (sim.nextLightningIn <= 0) {
    sim.lightningAlpha = 0.42 + Math.random() * 0.28;
    sim.nextLightningIn = 9 + Math.random() * 12;
  }
  if (sim.waveBanner.life > 0) sim.waveBanner.life = Math.max(0, sim.waveBanner.life - dtRaw);

  // Update rain particles
  for (const r of sim.rainDrops) {
    r.x -= r.speed * 0.14 * dtRaw;
    r.y += r.speed * dtRaw;
    if (r.y > HORROR_VIEW_H + 10) {
      r.y = -12;
      r.x = Math.random() * 760;
    }
    if (r.x < -10) r.x += 770;
  }

  // Hero timers
  if (hero.invulnLeftSec > 0) hero.invulnLeftSec = Math.max(0, hero.invulnLeftSec - dt);
  if (hero.hurtFlashSec > 0) hero.hurtFlashSec = Math.max(0, hero.hurtFlashSec - dt);
  if (hero.hurtKnockTimer > 0) hero.hurtKnockTimer = Math.max(0, hero.hurtKnockTimer - dt);
  if (hero.shieldLeftSec > 0) hero.shieldLeftSec = Math.max(0, hero.shieldLeftSec - dt);
  if (hero.attackCooldown > 0) hero.attackCooldown = Math.max(0, hero.attackCooldown - dt);
  if (hero.landTimer > 0) hero.landTimer = Math.max(0, hero.landTimer - dt);
  if (hero.throwAnimTimer > 0) hero.throwAnimTimer = Math.max(0, hero.throwAnimTimer - dt);

  // Movement or Aim
  const moveX = clamp(Number(input.moveX) || 0, -1, 1);
  const moveY = clamp(Number(input.moveY) || 0, -1, 1);

  if (sim.aimMode) {
    // Hero stands still while aiming; joystick sets direction & strength
    if (Math.hypot(moveX, moveY) > 0.12) {
      sim.aimDx = moveX;
      sim.aimDy = moveY;
      hero.facing = moveX >= 0 ? 1 : -1;
    }
    hero.vx *= 0.8;
  } else if (hero.hurtKnockTimer <= 0) {
    const targetVx = moveX * HORROR_PHYSICS.runSpeed;
    const accel = Math.abs(targetVx) > 1 ? 15 : 18;
    hero.vx += (targetVx - hero.vx) * Math.min(1, accel * dt);
    if (Math.abs(moveX) > 0.1) {
      hero.facing = moveX > 0 ? 1 : -1;
      if (sim.tutorialStep === 'move') sim.tutorialStep = 'jump';
    }
  } else {
    hero.vx *= Math.pow(0.18, dt);
  }

  // Jump & double jump
  if (input.jumpPressed && !sim.aimMode) {
    hero.jumpBufferLeft = HORROR_PHYSICS.jumpBufferSec;
  } else if (hero.jumpBufferLeft > 0) {
    hero.jumpBufferLeft = Math.max(0, hero.jumpBufferLeft - dt);
  }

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
      if (sim.tutorialStep === 'jump') sim.tutorialStep = 'attack';
    } else if (hero.airJumpsLeft > 0) {
      hero.vy = -HORROR_PHYSICS.doubleJumpSpeed;
      hero.airJumpsLeft -= 1;
      hero.jumpBufferLeft = 0;
      spawnBurst(sim, hero.x, hero.y, '#FDE047', 10, 95, 2.5);
      sim.events.push({ type: 'double_jump' });
    }
  }

  if (!input.jumpHeld && hero.vy < -180) {
    hero.vy *= Math.pow(0.45, dt * 8);
  }

  // Integrate hero physics
  const prevY = hero.y;
  hero.x = clamp(hero.x + hero.vx * dt, 24, arena.width - 24);
  hero.vy = Math.min(HORROR_PHYSICS.maxFallSpeed, hero.vy + HORROR_PHYSICS.gravity * dt);
  hero.y += hero.vy * dt;

  // One-way ledge + solid ground collisions
  const wasGrounded = hero.grounded;
  hero.grounded = false;
  const dropping = moveY > 0.65 && input.jumpPressed;
  for (const pl of arena.platforms) {
    const overlapX = hero.x + hero.w * 0.45 > pl.x && hero.x - hero.w * 0.45 < pl.x + pl.w;
    if (!overlapX || hero.vy < 0) continue;
    if (pl.kind === 'ground' && hero.y >= pl.y) {
      hero.y = pl.y;
      hero.vy = 0;
      hero.grounded = true;
    } else if (pl.kind === 'ledge' && !dropping && prevY <= pl.y + 6 && hero.y >= pl.y) {
      hero.y = pl.y;
      hero.vy = 0;
      hero.grounded = true;
    }
  }
  if (hero.y >= arena.floorY) {
    hero.y = arena.floorY;
    hero.vy = 0;
    hero.grounded = true;
  }
  if (!wasGrounded && hero.grounded) {
    hero.landTimer = 0.14;
    spawnBurst(sim, hero.x, hero.y, '#94A3B8', 4, 48, 2.2);
  }

  // Hero melee attack resolution (strike lands at HERO_ATTACK_STRIKE_AT_SEC)
  if (hero.attackActive) {
    hero.attackTimer += dt;
    if (!hero.attackDidStrike && hero.attackTimer >= HERO_ATTACK_STRIKE_AT_SEC) {
      hero.attackDidStrike = true;
      const hx1 = hero.facing > 0 ? hero.x - 10 : hero.x - HERO_ATTACK_RANGE;
      const hx2 = hero.facing > 0 ? hero.x + HERO_ATTACK_RANGE : hero.x + 10;
      let hitCount = 0;
      for (const z of sim.zombies) {
        if (z.state === 'death' || hero.hitIdsThisSwing.has(z.id)) continue;
        const inX = z.x + z.w * 0.5 >= hx1 && z.x - z.w * 0.5 <= hx2;
        const inY = Math.abs(z.y - hero.y) <= HERO_ATTACK_HEIGHT;
        if (inX && inY) {
          hero.hitIdsThisSwing.add(z.id);
          z.hp = Math.max(0, z.hp - PLAYER_ATTACK_DAMAGE);
          z.hitFlashSec = 0.16;
          const kb = HERO_ATTACK_KNOCKBACK * (1 - z.knockbackResist);
          z.x = clamp(z.x + hero.facing * kb * 0.18, 20, arena.width - 20);
          if (z.state !== 'windup' && z.state !== 'lunge') {
            z.vx = hero.facing * kb;
          }
          spawnBurst(sim, z.x, z.y - z.h * 0.55, '#FCA5A5', 5, 80, 2.4);
          addFloatingText(sim, z.x, z.y - z.h - 6, `-${PLAYER_ATTACK_DAMAGE}`, '#FDE047');
          hitCount += 1;
          if (z.hp <= 0) {
            killZombie(sim, z);
          }
        }
      }
      if (hitCount > 0) {
        sim.screenShake = Math.max(sim.screenShake, 2.8);
      }
    }
    if (hero.attackTimer >= HERO_ATTACK_DURATION_SEC) {
      hero.attackActive = false;
    }
  }

  // Hero animation state selection
  if (sim.aimMode) {
    hero.animState = 'aim';
  } else if (hero.throwAnimTimer > 0) {
    hero.animState = 'throw';
  } else if (hero.attackActive) {
    hero.animState = 'attack';
  } else if (hero.hurtKnockTimer > 0) {
    hero.animState = 'hurt';
  } else if (!hero.grounded) {
    hero.animState = hero.vy < 0 ? 'jump' : 'fall';
  } else if (hero.landTimer > 0) {
    hero.animState = 'land';
  } else if (Math.abs(hero.vx) > 18) {
    hero.animState = Math.abs(hero.vx) > 135 ? 'run' : 'walk';
    hero.animTime += dt * (Math.abs(hero.vx) / HORROR_PHYSICS.runSpeed);
  } else {
    hero.animState = 'idle';
  }

  // Active thrown bomb physics (1.75s fuse, spin, max 1 bounce)
  if (sim.activeBomb) {
    const b = sim.activeBomb;
    b.fuseLeft -= dtRaw;
    b.vy += BOMB_GRAVITY * dtRaw;
    b.x += b.vx * dtRaw;
    b.y += b.vy * dtRaw;
    b.rot += (b.vx >= 0 ? 1 : -1) * dtRaw * 7.5;

    if (b.x < 16) {
      b.x = 16;
      b.vx = Math.abs(b.vx) * 0.48;
    } else if (b.x > arena.width - 16) {
      b.x = arena.width - 16;
      b.vx = -Math.abs(b.vx) * 0.48;
    }

    if (b.y >= arena.floorY - 9) {
      b.y = arena.floorY - 9;
      if (b.bounces < 1 && Math.abs(b.vy) > 95) {
        b.vy = -Math.abs(b.vy) * 0.42;
        b.vx *= 0.62;
        b.bounces += 1;
      } else {
        b.vy = 0;
        b.vx *= 0.85;
      }
    }

    if (b.fuseLeft <= 0) {
      detonateBomb(sim);
    }
  }

  // Blast animation frame advance (plays once)
  if (sim.blastFx) {
    sim.blastFx.frameTime += dtRaw;
    if (sim.blastFx.frameTime >= sim.blastFx.duration) {
      sim.blastFx = null;
    }
  }

  // Wave spawning (capped at maxAlive)
  const aliveCount = sim.zombies.filter((z) => z.state !== 'death').length;
  for (const entry of sim.waveQueue) {
    if (entry.spawned) continue;
    if (sim.elapsedPlaySec >= entry.spawnAt) {
      if (aliveCount < cfg.maxAlive) {
        entry.spawned = true;
        if (entry.wave > sim.currentWave) {
          sim.currentWave = entry.wave;
          sim.waveBanner = { text: `Wave ${entry.wave}`, life: 2.3 };
        }
        spawnZombieFromQueue(sim, entry);
      }
      break;
    }
  }

  // Smooth layered zombies with 3-stage attack (windup -> lunge -> strike damage -> recover)
  for (let i = sim.zombies.length - 1; i >= 0; i--) {
    const z = sim.zombies[i];
    if (z.hitFlashSec > 0) z.hitFlashSec = Math.max(0, z.hitFlashSec - dt);
    if (z.attackCooldown > 0) z.attackCooldown = Math.max(0, z.attackCooldown - dt);

    if (z.state === 'death') {
      z.deathProgress += dtRaw * 1.9;
      if (z.deathProgress >= 1) sim.zombies.splice(i, 1);
      continue;
    }

    if (z.state === 'rise') {
      z.stateTimer -= dt;
      z.riseOffset = Math.max(0, (z.stateTimer / 0.45) * 48);
      if (z.stateTimer <= 0) {
        z.state = 'walk';
        z.riseOffset = 0;
      }
      continue;
    }

    const dx = hero.x - z.x;
    const absDx = Math.abs(dx);
    const sameLevelY = Math.abs(hero.y - z.y) < 58;

    if (z.state === 'walk') {
      z.facing = dx >= 0 ? 1 : -1;
      // Gentle separation so zombies form groups instead of overlapping into one sprite
      let sep = 0;
      for (let j = 0; j < sim.zombies.length; j++) {
        if (i === j) continue;
        const o = sim.zombies[j];
        if (o.state === 'death') continue;
        const sdx = z.x - o.x;
        if (Math.abs(sdx) < 26 && Math.abs(sdx) > 0.1) {
          sep += (sdx > 0 ? 1 : -1) * 28;
        }
      }
      const targetVx = absDx > ZOMBIE_ATTACK_RANGE * 0.78 ? z.facing * z.speed + sep : sep * 0.5;
      z.vx += (targetVx - z.vx) * Math.min(1, 8.5 * dt);
      z.x = clamp(z.x + z.vx * dt, 20, arena.width - 20);
      // Advance stride strictly in sync with actual horizontal speed -> zero sliding!
      z.stridePhase += (Math.abs(z.vx) / 72) * dt * 6.2;

      if (absDx <= ZOMBIE_ATTACK_RANGE && sameLevelY && z.attackCooldown <= 0) {
        z.state = 'windup';
        z.stateTimer = 0;
        z.didStrikeThisAttack = false;
        z.vx = 0;
      }
    } else if (z.state === 'windup') {
      z.stateTimer += dt;
      if (z.stateTimer >= ZOMBIE_ATTACK_WINDUP_SEC) {
        z.state = 'lunge';
        z.stateTimer = 0;
      }
    } else if (z.state === 'lunge') {
      z.stateTimer += dt;
      const total = ZOMBIE_ATTACK_WINDUP_SEC + z.stateTimer;
      // Lunge forward smoothly toward hero
      z.x = clamp(z.x + z.facing * z.speed * 1.45 * dt, 20, arena.width - 20);

      // Damage lands strictly on the strike frame!
      if (!z.didStrikeThisAttack && total >= ZOMBIE_ATTACK_STRIKE_AT_SEC) {
        z.didStrikeThisAttack = true;
        if (Math.abs(hero.x - z.x) <= ZOMBIE_ATTACK_RANGE + 14 && Math.abs(hero.y - z.y) < 54) {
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

  // Pickups: Medkit (35 HP) & Shield (8s from Level 3)
  sim.nextMedkitIn -= dt;
  if (sim.nextMedkitIn <= 0) {
    sim.nextMedkitIn = cfg.medkitIntervalSec || 30;
    const plat = arena.platforms[Math.floor(Math.random() * arena.platforms.length)];
    sim.pickups.push({
      id: Math.random().toString(36).slice(2),
      kind: 'medkit',
      x: plat.x + 30 + Math.random() * Math.max(20, plat.w - 60),
      y: plat.y - 16,
    });
  }
  if (cfg.shieldIntervalSec > 0) {
    sim.nextShieldIn -= dt;
    if (sim.nextShieldIn <= 0) {
      sim.nextShieldIn = cfg.shieldIntervalSec;
      const ledges = arena.platforms.filter((p) => p.kind === 'ledge');
      const plat = ledges[Math.floor(Math.random() * ledges.length)] || arena.platforms[0];
      sim.pickups.push({
        id: Math.random().toString(36).slice(2),
        kind: 'shield',
        x: plat.x + plat.w * 0.5,
        y: plat.y - 16,
      });
    }
  }

  for (let i = sim.pickups.length - 1; i >= 0; i--) {
    const pk = sim.pickups[i];
    if (Math.hypot(hero.x - pk.x, hero.y - 26 - pk.y) < 34) {
      if (pk.kind === 'medkit') {
        hero.hp = Math.min(hero.maxHp, hero.hp + 35);
        addFloatingText(sim, pk.x, pk.y - 14, '+35 HP', '#4ADE80');
      } else if (pk.kind === 'shield') {
        hero.shieldLeftSec = 8;
        addFloatingText(sim, pk.x, pk.y - 14, 'SHIELD 8s', '#38BDF8');
      }
      sim.events.push({ type: 'powerup', kind: pk.kind });
      sim.pickups.splice(i, 1);
    }
  }

  // Objective items (e.g. Level 2 Radio Parts)
  for (const it of sim.objectiveItems) {
    if (it.collected) continue;
    if (Math.hypot(hero.x - it.x, hero.y - 26 - it.y) < 34) {
      it.collected = true;
      addFloatingText(sim, it.x, it.y - 14, '+1 RADIO', '#FACC15');
      sim.events.push({ type: 'powerup', kind: 'objective' });
    }
  }

  // Falling debris hazard (Levels 2 & 3)
  if (arena.debrisEnabled) {
    sim.nextDebrisIn -= dt;
    if (sim.nextDebrisIn <= 0) {
      sim.nextDebrisIn = arena.debrisIntervalSec * (0.85 + Math.random() * 0.3);
      sim.debris.push({
        x: clamp(hero.x + (Math.random() - 0.5) * 190, 60, arena.width - 60),
        y: -24,
        warnLeft: 1.0,
        falling: false,
      });
    }
  }
  for (let i = sim.debris.length - 1; i >= 0; i--) {
    const d = sim.debris[i];
    if (!d.falling) {
      d.warnLeft -= dt;
      if (d.warnLeft <= 0) d.falling = true;
    } else {
      d.y += 420 * dt;
      if (d.y >= arena.floorY - 8) {
        spawnBurst(sim, d.x, arena.floorY - 4, '#94A3B8', 8, 95, 3);
        sim.screenShake = Math.max(sim.screenShake, 2.5);
        if (Math.abs(hero.x - d.x) < 28 && hero.y >= arena.floorY - 26) {
          damageHero(sim, 15, d.x);
        }
        sim.debris.splice(i, 1);
      }
    }
  }

  // Particles & floating text
  for (let i = sim.particles.length - 1; i >= 0; i--) {
    const pt = sim.particles[i];
    pt.life -= dtRaw;
    pt.vy += (pt.gravity || 0) * dtRaw;
    pt.x += pt.vx * dtRaw;
    pt.y += pt.vy * dtRaw;
    if (pt.life <= 0) sim.particles.splice(i, 1);
  }
  for (let i = sim.floatingTexts.length - 1; i >= 0; i--) {
    const ft = sim.floatingTexts[i];
    ft.life -= dtRaw;
    ft.y -= 26 * dtRaw;
    if (ft.life <= 0) sim.floatingTexts.splice(i, 1);
  }
  for (let i = sim.scorchMarks.length - 1; i >= 0; i--) {
    sim.scorchMarks[i].alpha -= dtRaw * 0.015;
    if (sim.scorchMarks[i].alpha <= 0.05) sim.scorchMarks.splice(i, 1);
  }

  // Smooth camera follow
  const targetCamX = clamp(hero.x - sim.viewWidth * 0.5, 0, Math.max(0, arena.width - sim.viewWidth));
  sim.camX += (targetCamX - sim.camX) * Math.min(1, 7.5 * dtRaw);

  // Victory check: all waves spawned, all zombies dead, target time reached, objective complete
  const allSpawned = sim.waveQueue.every((w) => w.spawned);
  const aliveLeft = sim.zombies.some((z) => z.state !== 'death');
  const objectiveDone =
    cfg.objectiveType !== 'collect_radio' ||
    sim.objectiveItems.every((it) => it.collected);

  if (allSpawned && !aliveLeft && objectiveDone && sim.elapsedPlaySec >= cfg.timeSec - 0.5) {
    sim.status = 'won';
    sim.events.push({ type: 'victory' });
  }
}

export function getHorrorHudSnapshot(sim) {
  const objectiveDone =
    sim.cfg.objectiveType === 'collect_radio'
      ? sim.objectiveItems.filter((it) => it.collected).length
      : 0;
  return {
    level: sim.levelNum,
    name: sim.cfg.name,
    bgKey: sim.cfg.bgKey,
    wave: sim.currentWave,
    wavesTotal: sim.cfg.waves,
    waveBanner: sim.waveBanner.life > 0 ? sim.waveBanner.text : '',
    hp: Math.ceil(sim.hero.hp),
    maxHp: sim.hero.maxHp,
    shieldLeft: sim.hero.shieldLeftSec,
    bombs: sim.bombs,
    aimMode: sim.aimMode,
    timeLeftSec: Math.max(0, sim.cfg.timeSec - sim.elapsedPlaySec),
    elapsedSec: sim.elapsedPlaySec,
    kills: sim.kills,
    aliveZombies: sim.zombies.filter((z) => z.state !== 'death').length,
    objectiveType: sim.cfg.objectiveType,
    objectiveLabel: sim.cfg.objectiveLabel,
    objectiveCurrent: objectiveDone,
    objectiveTarget: sim.cfg.objectiveTarget,
    diamondsReward: sim.cfg.diamonds,
    tutorialStep: sim.tutorialStep,
  };
}
