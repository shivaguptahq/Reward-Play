// Core simulation engine for Zombie Survival:
// Ground 55%, double jump, 200 HP + medkits, 11 distinct zombie behaviors, grave ambushes (1s warn), projectiles, & scream waves.

import { PHYSICS, ZOMBIE_CONFIG, computeStarsForRun, getZombieSpeedForLevel } from './constants.js';
import { PIT_DEATH_Y, createLevelInstance } from './levels.js';
import {
  getPlayerRect,
  getSolidRects,
  rectsOverlap,
  stepCratesGravity,
  stepDynamicPlatforms,
  stepPlayerPhysics,
} from './physics.js';

export function createZombieEntity(id, kind, x, y, levelNumber, idx = 0, facing = 1) {
  const cfg = ZOMBIE_CONFIG[kind] || ZOMBIE_CONFIG.walker;
  return {
    id,
    kind,
    x,
    y,
    vy: 0,
    facing,
    w: cfg.w,
    h: cfg.h,
    renderH: cfg.renderH,
    speed: getZombieSpeedForLevel(kind, levelNumber),
    damage: cfg.damage,
    reach: cfg.reach || 4,
    animOffset: idx * 1.4,
    state: 'walk', // 'rise' | 'walk' | 'climb' | 'grab' | 'windup'
    riseOffset: 0,
    attackPauseSec: 0,
    strikeWindupSec: 0,
    actionTimer: 2.2 + idx * 0.9,
    actionPhase: 'idle', // 'idle' | 'windup'
    hasteLeftSec: 0,
  };
}

export function createZombieSimulation(levelNumber = 1, options = {}) {
  const level = createLevelInstance(levelNumber);
  const lanternsTotal = (level.collectibles || []).filter((c) => c.type === 'lantern').length;

  const player = {
    x: level.spawn.x,
    y: level.spawn.y,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: true,
    groundedOnId: 'g1',
    crouching: false,
    pushing: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    landSquashTimer: 0,
    hasDoubleJump: true,
    doubleJumpTrailSec: 0,
    animTime: 0,
    stepTimer: 0,
    animState: 'idle',
  };

  // Start up to 3 chasers behind player (Section 9 active cap: 3 early, 5 late)
  const chaserKinds = level.chaserTypes || ['walker', 'crawler'];
  const zombies = chaserKinds.slice(0, 3).map((kind, i) =>
    createZombieEntity(`z_ch_${i}`, kind, -28 - i * 36, level.floorY, level.level, i, 1)
  );

  return {
    level,
    player,
    zombies,
    projectiles: [],
    screamRings: [],
    status: 'playing', // 'playing' | 'won' | 'lost'
    loseReason: '',
    stars: 0,
    elapsedSec: 0,
    timeLeftSec: level.timeSec,
    warningLeftSec: PHYSICS.zombieWarningSec,
    camX: 0,
    camY: 0,
    leftDangerGlow: 0,
    closestZombieDist: 999,
    lastTickWholeSec: level.timeSec,
    groanCooldownSec: 1.4,
    heartbeatCooldownSec: 0.5,
    hp: PHYSICS.maxHp,
    maxHp: PHYSICS.maxHp,
    invulnLeftSec: 0,
    hitFlashLeftSec: 0,
    lastSafePos: { x: level.spawn.x, y: level.spawn.y, groundedOnId: 'g1' },
    lanternsCollected: 0,
    lanternsTotal,
    speedBoostLeftSec: 0,
    hasShield: false,
    hasKey: false,
    shortcutOpened: false,
    leverSeqIdx: 0,
    particles: [],
    floatingTexts: [],
    screenShake: 0,
    tutorialStep: options.showTutorial ? 'move' : 'done',
    events: [],
  };
}

function spawnParticles(sim, count, x, y, color, speedMin, speedMax, life = 0.45, size = 3.2) {
  if (sim.particles.length > 180) return;
  for (let i = 0; i < count; i++) {
    const ang = -Math.PI + Math.random() * Math.PI * 2;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    sim.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 24,
      life,
      maxLife: life,
      color,
      size: size * (0.7 + Math.random() * 0.6),
    });
  }
}

function spawnDoubleJumpSparks(sim, x, y, facing = 1) {
  const sparkColors = ['#FFFFFF', '#FEF08A', '#FBBF24', '#FF7A2F'];
  const count = 16;
  for (let i = 0; i < count; i++) {
    const spread = ((i / (count - 1)) - 0.5) * Math.PI * 0.9;
    const speed = 55 + (i % 4) * 28;
    sim.particles.push({
      x: x + Math.sin(spread) * 6,
      y: y - 2,
      vx: Math.sin(spread) * speed - facing * 18,
      vy: Math.cos(spread) * speed * 0.85 + 24,
      life: 0.34,
      maxLife: 0.34,
      color: sparkColors[i % sparkColors.length],
      size: 2.9,
      glow: true,
    });
  }
}

function spawnFloatingText(sim, x, y, text, color) {
  sim.floatingTexts.push({
    x,
    y,
    vy: -38,
    text,
    color,
    life: 0.85,
    maxLife: 0.85,
  });
}

function stepParticles(sim, dt) {
  for (let i = sim.particles.length - 1; i >= 0; i--) {
    const p = sim.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
    p.life -= dt;
    if (p.life <= 0) sim.particles.splice(i, 1);
  }
  for (let i = sim.floatingTexts.length - 1; i >= 0; i--) {
    const ft = sim.floatingTexts[i];
    ft.y += ft.vy * dt;
    ft.life -= dt;
    if (ft.life <= 0) sim.floatingTexts.splice(i, 1);
  }
  for (let i = sim.screamRings.length - 1; i >= 0; i--) {
    const sr = sim.screamRings[i];
    sr.r += 240 * dt;
    sr.life -= dt;
    if (sr.life <= 0) sim.screamRings.splice(i, 1);
  }
}

function getSupportSurfaceY(level, x, curY) {
  const solids = getSolidRects(level);
  let bestY = level.floorY;
  let found = false;
  for (const s of solids) {
    if (s.kind === 'gate') continue;
    if (x >= s.x - 4 && x <= s.x + s.w + 4 && s.y >= curY - 90) {
      if (!found || s.y < bestY) {
        bestY = s.y;
        found = true;
      }
    }
  }
  return { found, y: bestY };
}

function applySafeKnockback(sim, fromX) {
  const p = sim.player;
  const dir = fromX <= p.x ? 1 : -1;
  const supportPlat = (sim.level.platforms || []).find(
    (pl) => pl.kind !== 'crumble' && p.x >= pl.x && p.x <= pl.x + pl.w && Math.abs(p.y - pl.y) <= 10
  );
  if (supportPlat) {
    const targetX = p.x + dir * 32;
    if (targetX >= supportPlat.x + 14 && targetX <= supportPlat.x + supportPlat.w - 14) {
      p.vx = dir * 135;
    } else {
      const altX = p.x - dir * 24;
      p.vx = altX >= supportPlat.x + 14 && altX <= supportPlat.x + supportPlat.w - 14 ? -dir * 95 : 0;
    }
  } else {
    p.vx = 0;
  }
  p.vy = -170;
  p.grounded = false;
}

function applyDamageToHero(sim, damage, sourceX, zombieKind = '') {
  if (sim.invulnLeftSec > 0) return;

  if (sim.hasShield) {
    sim.hasShield = false;
    sim.invulnLeftSec = PHYSICS.invulnDurationSec;
    applySafeKnockback(sim, sourceX);
    sim.screenShake = 5.0;
    spawnParticles(sim, 16, sim.player.x, sim.player.y - 24, '#38BDF8', 70, 150, 0.5, 3.8);
    spawnFloatingText(sim, sim.player.x, sim.player.y - 46, 'BLOCKED', '#38BDF8');
    sim.events.push({ type: 'shield_break' });
    return;
  }

  sim.hp = Math.max(0, sim.hp - damage);
  sim.invulnLeftSec = PHYSICS.invulnDurationSec;
  sim.hitFlashLeftSec = PHYSICS.hitFlashDurationSec;
  sim.screenShake = 5.2;
  spawnFloatingText(sim, sim.player.x, sim.player.y - 46, `-${damage}`, '#F87171');
  sim.events.push({ type: 'hit_grunt', zombieKind });

  if (sim.hp <= 0) {
    sim.status = 'lost';
    sim.player.animState = 'caught';
    sim.loseReason = 'You ran out of health!';
    sim.events.push({ type: 'caught' });
  } else {
    applySafeKnockback(sim, sourceX);
  }
}

function getActiveZombieLimit(sim) {
  return sim.elapsedSec > 18 || sim.player.x > sim.level.length * 0.55 ? 5 : 3;
}

function stepGraves(sim, dt) {
  for (const g of sim.level.graves || []) {
    if (g.state === 'done') continue;
    if (g.state === 'idle' && sim.player.x >= g.x - 235) {
      g.state = 'warn';
      g.warnTimer = PHYSICS.graveAmbushWarnSec;
    } else if (g.state === 'warn') {
      g.warnTimer -= dt;
      if (Math.random() < 0.35) {
        spawnParticles(sim, 1, g.x + (Math.random() - 0.5) * 18, g.y - 2, 'rgba(251, 146, 60, 0.8)', 12, 36, 0.3, 2.5);
      }
      if (g.warnTimer <= 0) {
        g.state = 'done';
        const cap = getActiveZombieLimit(sim);
        if (sim.zombies.length >= cap) {
          // Retire oldest far-behind zombie to enforce 3 early / 5 late cap
          let worstIdx = 0;
          let minX = Infinity;
          for (let i = 0; i < sim.zombies.length; i++) {
            if (sim.zombies[i].x < minX) {
              minX = sim.zombies[i].x;
              worstIdx = i;
            }
          }
          sim.zombies.splice(worstIdx, 1);
        }
        const z = createZombieEntity(
          `z_gr_${g.id}`,
          g.kind,
          g.x,
          g.y,
          sim.level.level,
          sim.zombies.length,
          sim.player.x < g.x ? -1 : 1
        );
        z.state = 'rise';
        z.riseOffset = z.h;
        sim.zombies.push(z);
        spawnParticles(sim, 12, g.x, g.y - 4, 'rgba(148, 163, 184, 0.85)', 25, 75, 0.45, 3.4);
      }
    }
  }
}

function stepZombies(sim, dt) {
  if (sim.warningLeftSec > 0) {
    sim.warningLeftSec = Math.max(0, sim.warningLeftSec - dt);
    return;
  }

  const solids = getSolidRects(sim.level);

  for (let i = 0; i < sim.zombies.length; i++) {
    const z = sim.zombies[i];

    if (z.hasteLeftSec > 0) {
      z.hasteLeftSec = Math.max(0, z.hasteLeftSec - dt);
    }

    if (z.state === 'rise') {
      z.riseOffset = Math.max(0, z.riseOffset - 160 * dt);
      if (z.riseOffset <= 0) z.state = 'walk';
      continue;
    }

    if (z.attackPauseSec > 0) {
      z.attackPauseSec = Math.max(0, z.attackPauseSec - dt);
      z.state = 'grab';
      continue;
    }

    const dirToHero = sim.player.x >= z.x ? 1 : -1;
    z.facing = dirToHero;

    // Special ability state machine per zombie type
    let speed = z.speed;
    if (z.kind === 'runner') {
      // Short fast sprint bursts
      z.actionTimer -= dt;
      if (z.actionTimer <= 0) {
        z.actionPhase = z.actionPhase === 'burst' ? 'idle' : 'burst';
        z.actionTimer = z.actionPhase === 'burst' ? 1.1 : 1.6;
      }
      if (z.actionPhase === 'burst') speed *= 1.24;
    } else if (z.kind === 'leaper') {
      z.actionTimer -= dt;
      if (z.actionPhase === 'idle' && z.actionTimer <= 0 && Math.abs(sim.player.x - z.x) < 260) {
        z.actionPhase = 'windup';
        z.actionTimer = 0.45;
      } else if (z.actionPhase === 'windup') {
        z.state = 'grab';
        speed = 0;
        if (z.actionTimer <= 0) {
          z.actionPhase = 'air';
          z.vy = -340;
          z.actionTimer = 2.6;
        }
      }
    } else if (z.kind === 'spitter') {
      z.actionTimer -= dt;
      if (z.actionPhase === 'idle' && z.actionTimer <= 0 && Math.abs(sim.player.x - z.x) < 340) {
        z.actionPhase = 'windup';
        z.actionTimer = 0.35;
      } else if (z.actionPhase === 'windup') {
        z.state = 'grab';
        speed = 0;
        if (z.actionTimer <= 0) {
          sim.projectiles.push({
            x: z.x + dirToHero * 14,
            y: z.y - z.h * 0.65,
            vx: dirToHero * 185,
            vy: -25,
            damage: z.damage,
            r: 6,
            life: 2.2,
          });
          z.actionPhase = 'idle';
          z.actionTimer = 3.2;
        }
      }
    } else if (z.kind === 'screamer') {
      z.actionTimer -= dt;
      if (z.actionPhase === 'idle' && z.actionTimer <= 0 && Math.abs(sim.player.x - z.x) < 420) {
        z.actionPhase = 'windup';
        z.actionTimer = 0.35;
      } else if (z.actionPhase === 'windup') {
        z.state = 'grab';
        speed = 0;
        if (z.actionTimer <= 0) {
          sim.screamRings.push({ x: z.x, y: z.y - z.h * 0.7, r: 10, life: 0.55, maxLife: 0.55 });
          for (const ally of sim.zombies) {
            if (Math.abs(ally.x - z.x) < 420) ally.hasteLeftSec = 3.0;
          }
          sim.events.push({ type: 'groan', proximity: 0.9, zombieKind: 'screamer' });
          z.actionPhase = 'idle';
          z.actionTimer = 5.5;
        }
      }
    }

    if (z.hasteLeftSec > 0) speed *= 1.25;
    speed = Math.min(PHYSICS.zombieSpeedCap, speed);

    // Move horizontally toward hero
    z.x += dirToHero * speed * dt;

    // Vertical physics for jumping Leaper or standard obstacle climbing
    if (z.kind === 'leaper' && z.actionPhase === 'air') {
      z.vy += PHYSICS.gravity * dt;
      z.y += z.vy * dt;
      const sup = getSupportSurfaceY(sim.level, z.x, z.y);
      if (sup.found && z.y >= sup.y && z.vy >= 0) {
        z.y = sup.y;
        z.vy = 0;
        z.actionPhase = 'idle';
      } else if (z.y >= sim.level.floorY) {
        z.y = sim.level.floorY;
        z.vy = 0;
        z.actionPhase = 'idle';
      }
      z.state = 'grab';
      continue;
    }

    const frontProbe = {
      x: z.x - z.w / 2 + dirToHero * 4,
      y: z.y - z.h + 4,
      w: z.w + 4,
      h: z.h - 8,
    };
    const blockingSolid = solids.find((s) => rectsOverlap(frontProbe, s));
    const aheadSupport = getSupportSurfaceY(sim.level, z.x + dirToHero * z.w * 0.45, z.y);
    const distToPlayer = Math.abs(sim.player.x - z.x);

    if (blockingSolid) {
      // Armoured zombies power over crates & closed gates faster without slowing down
      const climbBoost = z.kind === 'armoured' ? 1.85 : 1.0;
      if (z.kind !== 'armoured' && (blockingSolid.kind === 'crate' || blockingSolid.kind === 'gate')) {
        z.x -= dirToHero * speed * 0.52 * dt;
      }
      z.y -= Math.max(130, speed * 1.6) * climbBoost * dt;
      z.state = 'climb';
    } else if (!aheadSupport.found) {
      z.y += (sim.level.floorY - z.y) * Math.min(1, 6 * dt);
      z.state = distToPlayer < 48 ? 'grab' : 'walk';
    } else if (aheadSupport.y < z.y - 2) {
      z.y = Math.max(aheadSupport.y, z.y - 160 * dt);
      z.state = 'climb';
    } else {
      z.y = Math.min(aheadSupport.y, z.y + 380 * dt);
      if (z.actionPhase !== 'windup') {
        z.state = distToPlayer < 54 ? 'grab' : 'walk';
      }
    }
  }
}

export function stepZombieSimulation(sim, input, viewWidth, rawDt) {
  if (sim.status !== 'playing') return;

  let remaining = Math.min(0.05, Math.max(0.001, rawDt));
  while (remaining > 0.0001 && sim.status === 'playing') {
    const dt = Math.min(1 / 60, remaining);
    remaining -= dt;

    sim.elapsedSec += dt;
    sim.timeLeftSec = Math.max(0, sim.timeLeftSec - dt);
    if (sim.speedBoostLeftSec > 0) sim.speedBoostLeftSec = Math.max(0, sim.speedBoostLeftSec - dt);
    if (sim.invulnLeftSec > 0) sim.invulnLeftSec = Math.max(0, sim.invulnLeftSec - dt);
    if (sim.hitFlashLeftSec > 0) sim.hitFlashLeftSec = Math.max(0, sim.hitFlashLeftSec - dt);
    if (sim.screenShake > 0) sim.screenShake = Math.max(0, sim.screenShake - 28 * dt);

    const wholeSec = Math.ceil(sim.timeLeftSec);
    if (wholeSec !== sim.lastTickWholeSec && wholeSec <= 10 && wholeSec > 0) {
      sim.lastTickWholeSec = wholeSec;
      sim.events.push({ type: 'tick' });
    }

    // 1. Dynamic platforms & hero carrier + crate gravity
    const dynEv = stepDynamicPlatforms(sim.level, sim.player, sim.elapsedSec, dt);
    stepCratesGravity(sim.level, dt);
    if (dynEv.crumbled) {
      sim.events.push({ type: 'crumble' });
      sim.screenShake = Math.max(sim.screenShake, 2.5);
    }

    // Dynamic hazards (crushers)
    for (const hz of sim.level.hazards || []) {
      if (hz.kind === 'crusher') {
        const speed = hz.speed || 2.1;
        const phase = hz.phase || 0;
        hz.y = hz.baseY + (0.5 + 0.5 * Math.sin(sim.elapsedSec * speed + phase)) * (hz.rangeY || 64);
      }
    }

    // 2. Player physics
    const pEvents = stepPlayerPhysics(
      sim.player,
      input,
      sim.level,
      dt,
      sim.speedBoostLeftSec > 0
    );
    if (pEvents.jumped) {
      sim.events.push({ type: 'jump' });
      spawnParticles(sim, 5, sim.player.x, sim.player.y, 'rgba(203, 213, 225, 0.85)', 25, 65, 0.32, 3.0);
    }
    if (pEvents.doubleJumped) {
      sim.events.push({ type: 'double_jump' });
      spawnDoubleJumpSparks(sim, sim.player.x, sim.player.y, sim.player.facing);
    }
    if (sim.player.doubleJumpTrailSec > 0 && !sim.player.grounded) {
      sim.particles.push({
        x: sim.player.x - sim.player.facing * 7 + (Math.random() - 0.5) * 6,
        y: sim.player.y - 3 + Math.random() * 5,
        vx: -sim.player.facing * (35 + Math.random() * 30),
        vy: 35 + Math.random() * 45,
        life: 0.22,
        maxLife: 0.22,
        color: Math.random() < 0.5 ? '#FEF08A' : '#FF7A2F',
        size: 2.3,
        glow: true,
      });
    }
    if (pEvents.landed) {
      sim.events.push({ type: 'land' });
      spawnParticles(sim, 7, sim.player.x, sim.player.y, 'rgba(186, 200, 175, 0.9)', 30, 80, 0.36, 3.4);
      if (pEvents.hardLand) sim.screenShake = Math.max(sim.screenShake, 2.2);
    }
    if (pEvents.footstep) {
      sim.events.push({ type: 'footstep' });
      spawnParticles(sim, 2, sim.player.x - sim.player.facing * 6, sim.player.y, 'rgba(180, 196, 168, 0.65)', 12, 34, 0.24, 2.4);
    }

    if (sim.player.grounded && sim.player.groundedOnId) {
      const sp = (sim.level.platforms || []).find((pl) => pl.id === sim.player.groundedOnId);
      if (
        sp &&
        (sp.kind === 'earth_grass' || sp.kind === 'wood_plank' || sp.kind === 'grass_ledge') &&
        sim.player.x >= sp.x + 18 &&
        sim.player.x <= sp.x + sp.w - 18 &&
        !(sim.level.mudZones || []).some((m) => sim.player.x >= m.x && sim.player.x <= m.x + m.w) &&
        !(sim.level.hazards || []).some((hz) => hz.kind !== 'crusher' && sim.player.x >= hz.x - 10 && sim.player.x <= hz.x + hz.w + 10)
      ) {
        sim.lastSafePos = { x: sim.player.x, y: sp.y, groundedOnId: sp.id };
      }
    }

    if (sim.tutorialStep === 'move' && Math.abs(sim.player.x - sim.level.spawn.x) > 48) {
      sim.tutorialStep = 'jump';
    } else if (sim.tutorialStep === 'jump' && (pEvents.jumped || sim.player.x > 620)) {
      sim.tutorialStep = 'lever';
    }

    // 3. Collectibles
    const pRect = getPlayerRect(sim.player);
    for (const item of sim.level.collectibles || []) {
      if (item.collected) continue;
      const itemRect = { x: item.x - 15, y: item.y - 16, w: 30, h: 32 };
      if (!rectsOverlap(pRect, itemRect)) continue;

      if (item.type === 'medkit') {
        if (sim.hp >= sim.maxHp) continue;
        item.collected = true;
        sim.hp = Math.min(sim.maxHp, sim.hp + PHYSICS.medkitHeal);
        sim.events.push({ type: 'medkit' });
        spawnParticles(sim, 14, item.x, item.y, '#4ADE80', 45, 115, 0.5, 3.4);
        spawnFloatingText(sim, item.x, item.y - 12, `+${PHYSICS.medkitHeal}`, '#4ADE80');
      } else {
        item.collected = true;
        if (item.type === 'lantern') {
          sim.lanternsCollected += 1;
          sim.events.push({ type: 'pickup_lantern' });
          spawnParticles(sim, 10, item.x, item.y, '#FBBF24', 45, 110, 0.45, 3.2);
        } else if (item.type === 'speed') {
          sim.speedBoostLeftSec = PHYSICS.speedBoostDurationSec;
          sim.events.push({ type: 'pickup_power' });
          spawnParticles(sim, 14, item.x, item.y, '#F59E0B', 55, 130, 0.5, 3.6);
        } else if (item.type === 'shield') {
          sim.hasShield = true;
          sim.events.push({ type: 'pickup_power' });
          spawnParticles(sim, 14, item.x, item.y, '#38BDF8', 55, 130, 0.5, 3.6);
        } else if (item.type === 'key') {
          sim.hasKey = true;
          sim.events.push({ type: 'pickup_key' });
          spawnParticles(sim, 14, item.x, item.y, '#FACC15', 55, 135, 0.55, 3.6);
        }
      }
    }

    // 4. Levers, Ordered Levers, Platform Switches, Drop Gates, Pressure Plates & Shortcut Doors
    for (const lever of sim.level.levers || []) {
      if (lever.pulled) continue;
      const leverHit = { x: lever.x - 24, y: lever.y - 44, w: 48, h: 46 };
      if (!rectsOverlap(pRect, leverHit)) continue;

      if (lever.orderIndex !== undefined) {
        if (lever.orderIndex === sim.leverSeqIdx) {
          lever.pulled = true;
          sim.leverSeqIdx += 1;
          sim.events.push({ type: 'lever' });
          sim.screenShake = Math.max(sim.screenShake, 2.4);
          spawnFloatingText(sim, lever.x, lever.y - 42, `${sim.leverSeqIdx}/${lever.totalInSequence || 2}`, '#4ADE80');
          if (sim.leverSeqIdx >= (lever.totalInSequence || 2)) {
            const gate = (sim.level.gates || []).find((g) => g.id === lever.targetGateId);
            if (gate && !gate.isOpen) {
              gate.isOpen = true;
              sim.events.push({ type: 'gate' });
            }
          }
        } else {
          // Safe reset of ordered sequence levers when pulled out of order
          const hadProgress = sim.leverSeqIdx > 0;
          sim.leverSeqIdx = 0;
          for (const ol of sim.level.levers || []) {
            if (ol.orderIndex !== undefined) ol.pulled = false;
          }
          if (hadProgress) {
            sim.events.push({ type: 'crumble' });
            sim.screenShake = Math.max(sim.screenShake, 3.0);
            spawnFloatingText(sim, lever.x, lever.y - 42, 'Reset Order!', '#FB923C');
          } else {
            lever.pulled = false;
            sim.events.push({ type: 'crumble' });
            spawnFloatingText(sim, lever.x, lever.y - 42, 'Check Symbols!', '#FB923C');
          }
        }
        continue;
      }

      lever.pulled = true;
      if (sim.tutorialStep === 'lever') sim.tutorialStep = 'done';
      sim.events.push({ type: 'lever' });
      sim.screenShake = Math.max(sim.screenShake, 2.8);

      if (lever.targetPlatformId) {
        const plat = (sim.level.platforms || []).find((pl) => pl.id === lever.targetPlatformId);
        if (plat) plat.activated = true;
      }
      if (lever.targetGateId) {
        const gate = (sim.level.gates || []).find((g) => g.id === lever.targetGateId);
        if (gate) {
          if (lever.action === 'closeGate') {
            gate.isOpen = false;
            gate.dropClosed = true;
            sim.events.push({ type: 'gate' });
          } else if (!gate.isOpen) {
            gate.isOpen = true;
            sim.events.push({ type: 'gate' });
          }
        }
      }
    }

    for (const pl of sim.level.plates || []) {
      const plateZone = { x: pl.x, y: pl.y - 10, w: pl.w, h: 14 };
      let pressed = rectsOverlap(pRect, plateZone);
      if (!pressed) {
        for (const c of sim.level.crates || []) {
          if (rectsOverlap({ x: c.x, y: c.y, w: c.w, h: c.h }, plateZone)) {
            pressed = true;
            break;
          }
        }
      }
      pl.pressed = pressed;
    }

    if (sim.hasKey) {
      for (const gate of sim.level.gates || []) {
        if (gate.requiresKey && !gate.isOpen) {
          const doorTrigger = { x: gate.x - 36, y: gate.y - 8, w: gate.w + 60, h: gate.h + 16 };
          if (rectsOverlap(pRect, doorTrigger)) {
            gate.isOpen = true;
            sim.shortcutOpened = true;
            sim.events.push({ type: 'gate' });
            sim.screenShake = Math.max(sim.screenShake, 2.4);
            spawnParticles(sim, 14, gate.x + gate.w / 2, gate.y + gate.h / 2, '#FACC15', 45, 120, 0.5, 3.5);
          }
        }
      }
    }

    for (const gate of sim.level.gates || []) {
      if (gate.plateDriven) {
        const linked = (sim.level.plates || []).filter((pl) => pl.targetGateId === gate.id);
        gate.isOpen = linked.length > 0 && linked.every((pl) => pl.pressed);
      }
      if (gate.isOpen && gate.openOffset < gate.h) {
        gate.openOffset = Math.min(gate.h, gate.openOffset + 240 * dt);
      } else if (!gate.isOpen && (gate.plateDriven || gate.dropClosed) && gate.openOffset > 0) {
        gate.openOffset = Math.max(0, gate.openOffset - 280 * dt);
      }
    }

    // 5. Marked Grave Ambushes & Pursuing Zombies
    stepGraves(sim, dt);
    stepZombies(sim, dt);

    // 6. Spitter toxic projectiles
    for (let i = sim.projectiles.length - 1; i >= 0; i--) {
      const pr = sim.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.vy += 90 * dt;
      pr.life -= dt;
      const orbRect = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };
      if (rectsOverlap(pRect, orbRect)) {
        sim.projectiles.splice(i, 1);
        applyDamageToHero(sim, pr.damage, pr.x, 'spitter');
        continue;
      }
      if (pr.life <= 0 || pr.y > PIT_DEATH_Y) {
        sim.projectiles.splice(i, 1);
      }
    }
    if (sim.status !== 'playing') break;

    // 7. Pit fall: -50 HP & safe return
    if (sim.player.y > PIT_DEATH_Y) {
      sim.hp = Math.max(0, sim.hp - PHYSICS.pitDamage);
      sim.hitFlashLeftSec = PHYSICS.hitFlashDurationSec;
      sim.screenShake = 5.5;
      sim.events.push({ type: 'hit_grunt' });
      if (sim.hp <= 0) {
        sim.status = 'lost';
        sim.player.animState = 'caught';
        sim.loseReason = 'You ran out of health!';
        sim.events.push({ type: 'caught' });
        break;
      } else {
        const safe = sim.lastSafePos || { x: sim.level.spawn.x, y: sim.level.spawn.y, groundedOnId: 'g1' };
        sim.player.x = safe.x;
        sim.player.y = safe.y;
        sim.player.vx = 0;
        sim.player.vy = 0;
        sim.player.grounded = true;
        sim.player.groundedOnId = safe.groundedOnId || null;
        sim.player.doubleJumpTrailSec = 0;
        sim.player.hasDoubleJump = true;
        sim.invulnLeftSec = Math.max(sim.invulnLeftSec, PHYSICS.invulnDurationSec);
        spawnFloatingText(sim, safe.x, safe.y - 36, `-${PHYSICS.pitDamage}`, '#F87171');
        for (const z of sim.zombies) {
          if (z.x > safe.x - 125 && z.x < safe.x + 125) {
            z.x = safe.x - 125;
            z.attackPauseSec = 0.5;
          }
        }
      }
    }

    // 8. Non-lethal hazards (spikes / crushers) & zombie attacks
    const pHurt = {
      x: pRect.x + 4,
      y: pRect.y + 4,
      w: Math.max(8, pRect.w - 8),
      h: Math.max(12, pRect.h - 6),
    };
    for (const hz of sim.level.hazards || []) {
      const hzRect = { x: hz.x + 2, y: hz.y + 2, w: Math.max(6, hz.w - 4), h: Math.max(6, hz.h - 4) };
      if (rectsOverlap(pHurt, hzRect)) {
        applyDamageToHero(sim, hz.damage || 35, hz.x + hz.w / 2);
        break;
      }
    }
    if (sim.status !== 'playing') break;

    for (const z of sim.zombies) {
      if (z.state === 'rise' || z.attackPauseSec > 0) continue;
      const reach = z.reach || 4;
      const zHurt = {
        x: z.x - z.w / 2 - (z.facing < 0 ? reach : 0) + 4,
        y: z.y - z.h + 4,
        w: Math.max(10, z.w - 8 + reach),
        h: Math.max(12, z.h - 6),
      };
      if (rectsOverlap(pHurt, zHurt)) {
        if (sim.invulnLeftSec > 0) continue;
        z.attackPauseSec = 0.65;
        z.state = 'grab';
        applyDamageToHero(sim, z.damage, z.x, z.kind);
        break;
      }
    }
    if (sim.status !== 'playing') break;

    // 9. Finish gate win
    if (sim.player.x >= sim.level.finishX) {
      sim.status = 'won';
      sim.player.animState = 'victory';
      sim.stars = computeStarsForRun(sim.timeLeftSec, sim.level.timeSec);
      sim.events.push({ type: 'win' });
      break;
    }

    // 10. Timer expiration
    if (sim.timeLeftSec <= 0) {
      sim.status = 'lost';
      sim.player.animState = 'caught';
      sim.loseReason = 'Time ran out before reaching the finish gate!';
      sim.screenShake = 5;
      sim.events.push({ type: 'caught' });
      break;
    }

    // 11. Smooth Camera
    const lookAhead = sim.player.facing * Math.min(48, viewWidth * 0.08);
    const targetCamX = Math.max(
      0,
      Math.min(Math.max(0, sim.level.length - viewWidth), sim.player.x - viewWidth * 0.33 + lookAhead)
    );
    sim.camX += (targetCamX - sim.camX) * (1 - Math.exp(-8.2 * dt));

    const climbThresholdY = sim.level.floorY - 48;
    const targetCamY =
      sim.player.y < climbThresholdY
        ? Math.max(-165, sim.player.y - climbThresholdY)
        : 0;
    const yLerpRate = targetCamY < sim.camY ? 8.5 : 5.0;
    sim.camY += (targetCamY - sim.camY) * (1 - Math.exp(-yLerpRate * dt));

    // 12. Danger vignette & audio proximity
    let minBehindDist = 999;
    let maxZombieX = -Infinity;
    let closestKind = 'walker';
    for (const z of sim.zombies) {
      if (z.x <= sim.player.x) {
        const d = sim.player.x - z.x;
        if (d < minBehindDist) {
          minBehindDist = d;
          closestKind = z.kind;
        }
        if (z.x > maxZombieX) maxZombieX = z.x;
      }
    }
    sim.closestZombieDist = minBehindDist;
    const isOffscreenLeft = maxZombieX > -Infinity && maxZombieX < sim.camX + 16;
    sim.leftDangerGlow =
      sim.warningLeftSec <= 0 && isOffscreenLeft && minBehindDist < 340
        ? Math.max(0, Math.min(1, (340 - minBehindDist) / 340))
        : 0;

    if (sim.warningLeftSec <= 0 && minBehindDist < 260) {
      sim.groanCooldownSec -= dt;
      if (sim.groanCooldownSec <= 0) {
        sim.groanCooldownSec = 1.6 + Math.max(0.2, minBehindDist / 220);
        sim.events.push({ type: 'groan', proximity: 1 - minBehindDist / 260, zombieKind: closestKind });
      }
      if (minBehindDist < 150) {
        sim.heartbeatCooldownSec -= dt;
        if (sim.heartbeatCooldownSec <= 0) {
          sim.heartbeatCooldownSec = 0.42 + (minBehindDist / 150) * 0.25;
          sim.events.push({ type: 'heartbeat', proximity: 1 - minBehindDist / 150 });
        }
      }
    }

    stepParticles(sim, dt);
  }
}
