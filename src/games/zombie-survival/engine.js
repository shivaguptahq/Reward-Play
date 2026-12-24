// Core simulation engine for Zombie Survival:
// Ground 55% height framing, smooth vertical climb/jump camera, double jump dust ring,
// 200 HP health system, safe knockback, pit fall -50 HP + safe respawn, medkits (+60 HP), hit feedback.

import { PHYSICS, ZOMBIE_CONFIG, computeStarsForRun } from './constants.js';
import { PIT_DEATH_Y, createLevelInstance } from './levels.js';
import {
  getPlayerRect,
  getSolidRects,
  rectsOverlap,
  stepDynamicPlatforms,
  stepPlayerPhysics,
} from './physics.js';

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
    flipTimer: 0,
    animTime: 0,
    stepTimer: 0,
    animState: 'idle',
  };

  const zombies = [
    {
      id: 'z1',
      kind: 'walker',
      x: -28,
      y: level.floorY,
      w: ZOMBIE_CONFIG.walker.w,
      h: ZOMBIE_CONFIG.walker.h,
      renderH: ZOMBIE_CONFIG.walker.renderH,
      speed: ZOMBIE_CONFIG.walker.speed,
      damage: ZOMBIE_CONFIG.walker.damage,
      animOffset: 0.0,
      state: 'walk',
      attackPauseSec: 0,
      windupSec: 0,
    },
    {
      id: 'z2',
      kind: 'crawler',
      x: -64,
      y: level.floorY,
      w: ZOMBIE_CONFIG.crawler.w,
      h: ZOMBIE_CONFIG.crawler.h,
      renderH: ZOMBIE_CONFIG.crawler.renderH,
      speed: ZOMBIE_CONFIG.crawler.speed,
      damage: ZOMBIE_CONFIG.crawler.damage,
      animOffset: 1.5,
      state: 'walk',
      attackPauseSec: 0,
      windupSec: 0,
    },
    {
      id: 'z3',
      kind: 'tall',
      x: -98,
      y: level.floorY,
      w: ZOMBIE_CONFIG.tall.w,
      h: ZOMBIE_CONFIG.tall.h,
      renderH: ZOMBIE_CONFIG.tall.renderH,
      speed: ZOMBIE_CONFIG.tall.speed,
      damage: ZOMBIE_CONFIG.tall.damage,
      animOffset: 2.9,
      state: 'walk',
      attackPauseSec: 0,
      windupSec: 0,
    },
  ];

  return {
    level,
    player,
    zombies,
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
    // Health & hit feedback
    hp: PHYSICS.maxHp,
    maxHp: PHYSICS.maxHp,
    invulnLeftSec: 0,
    hitFlashLeftSec: 0,
    lastSafePos: { x: level.spawn.x, y: level.spawn.y, groundedOnId: 'g1' },
    // Collectibles & Power-ups
    lanternsCollected: 0,
    lanternsTotal,
    speedBoostLeftSec: 0,
    hasShield: false,
    hasKey: false,
    shortcutOpened: false,
    // Particles, floating text, screen shake, first-time tutorial
    particles: [],
    floatingTexts: [],
    screenShake: 0,
    tutorialStep: options.showTutorial ? 'move' : 'done',
    events: [],
  };
}

function spawnParticles(sim, count, x, y, color, speedMin, speedMax, life = 0.45, size = 3.2) {
  if (sim.particles.length > 160) return;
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

function spawnDustRing(sim, x, y) {
  const count = 12;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    sim.particles.push({
      x: x + Math.cos(a) * 10,
      y: y - 4 + Math.sin(a) * 4,
      vx: Math.cos(a) * 68,
      vy: Math.sin(a) * 18,
      life: 0.38,
      maxLife: 0.38,
      color: 'rgba(226, 232, 240, 0.92)',
      size: 3.1,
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
  // Check whether current supporting platform stays safe >= 32px in push direction
  const supportPlat = (sim.level.platforms || []).find(
    (pl) => pl.kind !== 'crumble' && p.x >= pl.x && p.x <= pl.x + pl.w && Math.abs(p.y - pl.y) <= 10
  );
  if (supportPlat) {
    const targetX = p.x + dir * 32;
    if (targetX >= supportPlat.x + 14 && targetX <= supportPlat.x + supportPlat.w - 14) {
      p.vx = dir * 135;
    } else {
      // Opposite edge or stay horizontally safe so knockback NEVER pushes hero into a pit
      const altX = p.x - dir * 24;
      p.vx = altX >= supportPlat.x + 14 && altX <= supportPlat.x + supportPlat.w - 14 ? -dir * 95 : 0;
    }
  } else {
    p.vx = 0;
  }
  p.vy = -170;
  p.grounded = false;
}

function stepZombies(sim, dt) {
  if (sim.warningLeftSec > 0) {
    sim.warningLeftSec = Math.max(0, sim.warningLeftSec - dt);
    return;
  }

  const solids = getSolidRects(sim.level);

  for (let i = 0; i < sim.zombies.length; i++) {
    const z = sim.zombies[i];
    if (z.attackPauseSec > 0) {
      z.attackPauseSec = Math.max(0, z.attackPauseSec - dt);
      z.state = 'grab';
      continue;
    }

    const baseSpeed = z.speed || sim.level.zombieSpeed;
    const speed = baseSpeed;
    z.x += speed * dt;

    const frontProbe = {
      x: z.x - z.w / 2 + 4,
      y: z.y - z.h + 4,
      w: z.w + 6,
      h: z.h - 8,
    };
    const blockingSolid = solids.find((s) => rectsOverlap(frontProbe, s));
    const aheadSupport = getSupportSurfaceY(sim.level, z.x + z.w * 0.45, z.y);
    const distToPlayer = Math.abs(sim.player.x - z.x);

    if (blockingSolid) {
      z.y -= Math.max(130, speed * 1.6) * dt;
      z.state = 'climb';
    } else if (!aheadSupport.found) {
      z.y += (sim.level.floorY - z.y) * Math.min(1, 6 * dt);
      z.state = distToPlayer < 48 ? 'grab' : 'walk';
    } else if (aheadSupport.y < z.y - 2) {
      z.y = Math.max(aheadSupport.y, z.y - 160 * dt);
      z.state = 'climb';
    } else {
      z.y = Math.min(aheadSupport.y, z.y + 380 * dt);
      z.state = distToPlayer < 52 ? 'grab' : 'walk';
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
    if (sim.speedBoostLeftSec > 0) {
      sim.speedBoostLeftSec = Math.max(0, sim.speedBoostLeftSec - dt);
    }
    if (sim.invulnLeftSec > 0) {
      sim.invulnLeftSec = Math.max(0, sim.invulnLeftSec - dt);
    }
    if (sim.hitFlashLeftSec > 0) {
      sim.hitFlashLeftSec = Math.max(0, sim.hitFlashLeftSec - dt);
    }
    if (sim.screenShake > 0) {
      sim.screenShake = Math.max(0, sim.screenShake - 28 * dt);
    }

    const wholeSec = Math.ceil(sim.timeLeftSec);
    if (wholeSec !== sim.lastTickWholeSec && wholeSec <= 10 && wholeSec > 0) {
      sim.lastTickWholeSec = wholeSec;
      sim.events.push({ type: 'tick' });
    }

    // 1. Dynamic platforms & hero carrier
    const dynEv = stepDynamicPlatforms(sim.level, sim.player, sim.elapsedSec, dt);
    if (dynEv.crumbled) {
      sim.events.push({ type: 'crumble' });
      sim.screenShake = Math.max(sim.screenShake, 2.5);
    }

    // 2. Player physics (gravity 1190, double jump 450 + backflip)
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
      spawnDustRing(sim, sim.player.x, sim.player.y);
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

    // Record safe respawn spot when grounded securely on static solid ground
    if (sim.player.grounded && sim.player.groundedOnId) {
      const sp = (sim.level.platforms || []).find((pl) => pl.id === sim.player.groundedOnId);
      if (
        sp &&
        (sp.kind === 'earth_grass' || sp.kind === 'wood_plank' || sp.kind === 'grass_ledge') &&
        sim.player.x >= sp.x + 18 &&
        sim.player.x <= sp.x + sp.w - 18
      ) {
        sim.lastSafePos = { x: sim.player.x, y: sp.y, groundedOnId: sp.id };
      }
    }

    if (sim.tutorialStep === 'move' && Math.abs(sim.player.x - sim.level.spawn.x) > 48) {
      sim.tutorialStep = 'jump';
    } else if (sim.tutorialStep === 'jump' && (pEvents.jumped || sim.player.x > 620)) {
      sim.tutorialStep = 'lever';
    }

    // 3. Collectibles (Lanterns, Speed Boost, Shield, Medkit +60 HP, Hidden Key)
    const pRect = getPlayerRect(sim.player);
    for (const item of sim.level.collectibles || []) {
      if (item.collected) continue;
      const itemRect = { x: item.x - 15, y: item.y - 16, w: 30, h: 32 };
      if (!rectsOverlap(pRect, itemRect)) continue;

      if (item.type === 'medkit') {
        if (sim.hp >= sim.maxHp) continue; // Do not consume at full health!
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

    // 4. Lever & Locked Shortcut Door interactions
    for (const lever of sim.level.levers || []) {
      if (!lever.pulled) {
        const leverHit = { x: lever.x - 24, y: lever.y - 44, w: 48, h: 46 };
        if (rectsOverlap(pRect, leverHit)) {
          lever.pulled = true;
          if (sim.tutorialStep === 'lever') sim.tutorialStep = 'done';
          sim.events.push({ type: 'lever' });
          sim.screenShake = Math.max(sim.screenShake, 2.8);
          const gate = (sim.level.gates || []).find((g) => g.id === lever.targetGateId);
          if (gate && !gate.isOpen) {
            gate.isOpen = true;
            sim.events.push({ type: 'gate' });
          }
        }
      }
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
      if (gate.isOpen && gate.openOffset < gate.h) {
        gate.openOffset = Math.min(gate.h, gate.openOffset + 240 * dt);
      }
    }

    // 5. Step pursuing zombies
    stepZombies(sim, dt);

    // 6. Pit fall: -50 HP & safe return to last safe ground (timer keeps running)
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
        sim.player.flipTimer = 0;
        sim.player.hasDoubleJump = true;
        sim.invulnLeftSec = Math.max(sim.invulnLeftSec, PHYSICS.invulnDurationSec);
        spawnFloatingText(sim, safe.x, safe.y - 36, `-${PHYSICS.pitDamage}`, '#F87171');
        // Keep zombies at safe distance behind respawned hero
        for (const z of sim.zombies) {
          if (z.x > safe.x - 125 && z.x < safe.x + 125) {
            z.x = safe.x - 125;
            z.attackPauseSec = 0.5;
          }
        }
      }
    }

    // 7. Zombie contact & health damage (with wind-up pause, shield block, 1.2s invuln, safe knockback)
    const pHurt = {
      x: pRect.x + 4,
      y: pRect.y + 4,
      w: Math.max(8, pRect.w - 8),
      h: Math.max(12, pRect.h - 6),
    };
    for (const z of sim.zombies) {
      if (z.attackPauseSec > 0) continue;
      const zHurt = {
        x: z.x - z.w / 2 + 4,
        y: z.y - z.h + 4,
        w: Math.max(10, z.w - 8),
        h: Math.max(12, z.h - 6),
      };
      if (rectsOverlap(pHurt, zHurt)) {
        if (sim.invulnLeftSec > 0) continue;

        if (sim.hasShield) {
          sim.hasShield = false;
          sim.invulnLeftSec = PHYSICS.invulnDurationSec;
          z.attackPauseSec = 0.65;
          applySafeKnockback(sim, z.x);
          sim.screenShake = 5.0;
          spawnParticles(sim, 16, sim.player.x, sim.player.y - 24, '#38BDF8', 70, 150, 0.5, 3.8);
          spawnFloatingText(sim, sim.player.x, sim.player.y - 46, 'BLOCKED', '#38BDF8');
          sim.events.push({ type: 'shield_break' });
          break;
        }

        const dmg = z.damage || 30;
        sim.hp = Math.max(0, sim.hp - dmg);
        sim.invulnLeftSec = PHYSICS.invulnDurationSec;
        sim.hitFlashLeftSec = PHYSICS.hitFlashDurationSec;
        z.attackPauseSec = 0.65;
        z.state = 'grab';
        sim.screenShake = 5.2;
        spawnFloatingText(sim, sim.player.x, sim.player.y - 46, `-${dmg}`, '#F87171');
        sim.events.push({ type: 'hit_grunt', zombieKind: z.kind });

        if (sim.hp <= 0) {
          sim.status = 'lost';
          sim.player.animState = 'caught';
          sim.loseReason = 'You ran out of health!';
          sim.events.push({ type: 'caught' });
          break;
        } else {
          applySafeKnockback(sim, z.x);
          break;
        }
      }
    }
    if (sim.status !== 'playing') break;

    // 8. Finish gate win
    if (sim.player.x >= sim.level.finishX) {
      sim.status = 'won';
      sim.player.animState = 'victory';
      sim.stars = computeStarsForRun(sim.timeLeftSec, sim.level.timeSec);
      sim.events.push({ type: 'win' });
      break;
    }

    // 9. Timer expiration
    if (sim.timeLeftSec <= 0) {
      sim.status = 'lost';
      sim.player.animState = 'caught';
      sim.loseReason = 'Time ran out before reaching the finish gate!';
      sim.screenShake = 5;
      sim.events.push({ type: 'caught' });
      break;
    }

    // 10. Smooth Camera (hero ~1/3 from left, smooth vertical upward tracking for high double-jumps)
    const lookAhead = sim.player.facing * Math.min(48, viewWidth * 0.08);
    const targetCamX = Math.max(
      0,
      Math.min(Math.max(0, sim.level.length - viewWidth), sim.player.x - viewWidth * 0.33 + lookAhead)
    );
    sim.camX += (targetCamX - sim.camX) * (1 - Math.exp(-8.2 * dt));

    // FLOOR_Y = 165 -> 55% from top when camY = 0; raise camY smoothly when player rises above y = 115
    const climbThresholdY = sim.level.floorY - 48;
    const targetCamY =
      sim.player.y < climbThresholdY
        ? Math.max(-165, sim.player.y - climbThresholdY)
        : 0;
    const yLerpRate = targetCamY < sim.camY ? 8.5 : 5.0;
    sim.camY += (targetCamY - sim.camY) * (1 - Math.exp(-yLerpRate * dt));

    // 11. Danger vignette & audio proximity
    let maxZombieX = -Infinity;
    let closestKind = 'walker';
    for (const z of sim.zombies) {
      if (z.x > maxZombieX) {
        maxZombieX = z.x;
        closestKind = z.kind;
      }
    }
    const dist = Math.max(0, sim.player.x - maxZombieX);
    sim.closestZombieDist = dist;
    const isOffscreenLeft = maxZombieX < sim.camX + 16;
    sim.leftDangerGlow =
      sim.warningLeftSec <= 0 && isOffscreenLeft && dist < 340
        ? Math.max(0, Math.min(1, (340 - dist) / 340))
        : 0;

    if (sim.warningLeftSec <= 0 && dist < 260) {
      sim.groanCooldownSec -= dt;
      if (sim.groanCooldownSec <= 0) {
        sim.groanCooldownSec = 1.6 + Math.max(0.2, dist / 220);
        sim.events.push({ type: 'groan', proximity: 1 - dist / 260, zombieKind: closestKind });
      }
      if (dist < 150) {
        sim.heartbeatCooldownSec -= dt;
        if (sim.heartbeatCooldownSec <= 0) {
          sim.heartbeatCooldownSec = 0.42 + (dist / 150) * 0.25;
          sim.events.push({ type: 'heartbeat', proximity: 1 - dist / 150 });
        }
      }
    }

    stepParticles(sim, dt);
  }
}
