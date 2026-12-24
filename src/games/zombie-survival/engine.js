// Core simulation engine for Zombie Survival:
// Camera framing (hero at 1/3 left, feet ~64% screen height, gentle vertical climb),
// 3 zombie types (walk/climb/grab), collectibles, power-ups, hidden key shortcut, particles, and screen shake.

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
    animTime: 0,
    stepTimer: 0,
    animState: 'idle',
  };

  // Three distinct zombie archetypes from ZOMBIE_CONFIG
  const zombies = [
    {
      id: 'z1',
      kind: 'walker',
      x: -28,
      y: level.floorY,
      w: ZOMBIE_CONFIG.walker.w,
      h: ZOMBIE_CONFIG.walker.h,
      renderH: ZOMBIE_CONFIG.walker.renderH,
      animOffset: 0.0,
      state: 'walk',
    },
    {
      id: 'z2',
      kind: 'crawler',
      x: -64,
      y: level.floorY,
      w: ZOMBIE_CONFIG.crawler.w,
      h: ZOMBIE_CONFIG.crawler.h,
      renderH: ZOMBIE_CONFIG.crawler.renderH,
      animOffset: 1.5,
      state: 'walk',
    },
    {
      id: 'z3',
      kind: 'tall',
      x: -98,
      y: level.floorY,
      w: ZOMBIE_CONFIG.tall.w,
      h: ZOMBIE_CONFIG.tall.h,
      renderH: ZOMBIE_CONFIG.tall.renderH,
      animOffset: 2.9,
      state: 'walk',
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
    // Collectibles & Power-ups
    lanternsCollected: 0,
    lanternsTotal,
    speedBoostLeftSec: 0,
    hasShield: false,
    invulnLeftSec: 0,
    hasKey: false,
    shortcutOpened: false,
    // Polish: particles, subtle screen shake, first-time tutorial
    particles: [],
    screenShake: 0,
    tutorialStep: options.showTutorial ? 'move' : 'done', // 'move' | 'jump' | 'lever' | 'done'
    events: [],
  };
}

function spawnParticles(sim, count, x, y, color, speedMin, speedMax, life = 0.45, size = 3.2) {
  if (sim.particles.length > 140) return;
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

function stepParticles(sim, dt) {
  for (let i = sim.particles.length - 1; i >= 0; i--) {
    const p = sim.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
    p.life -= dt;
    if (p.life <= 0) {
      sim.particles.splice(i, 1);
    }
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

function stepZombies(sim, dt) {
  if (sim.warningLeftSec > 0) {
    sim.warningLeftSec = Math.max(0, sim.warningLeftSec - dt);
    return;
  }

  const baseSpeed = sim.level.zombieSpeed;
  const solids = getSolidRects(sim.level);

  for (let i = 0; i < sim.zombies.length; i++) {
    const z = sim.zombies[i];
    const mult = ZOMBIE_CONFIG[z.kind]?.speedMult || 1.0;
    const speed = baseSpeed * mult;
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
      // Traverse pits smoothly without falling out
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
    if (sim.screenShake > 0) {
      sim.screenShake = Math.max(0, sim.screenShake - 28 * dt);
    }

    const wholeSec = Math.ceil(sim.timeLeftSec);
    if (wholeSec !== sim.lastTickWholeSec && wholeSec <= 10 && wholeSec > 0) {
      sim.lastTickWholeSec = wholeSec;
      sim.events.push({ type: 'tick' });
    }

    // 1. Update dynamic platforms & carry hero cleanly
    const dynEv = stepDynamicPlatforms(sim.level, sim.player, sim.elapsedSec, dt);
    if (dynEv.crumbled) {
      sim.events.push({ type: 'crumble' });
      sim.screenShake = Math.max(sim.screenShake, 2.5);
    }

    // 2. Step player movement physics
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
    if (pEvents.landed) {
      sim.events.push({ type: 'land' });
      spawnParticles(sim, 7, sim.player.x, sim.player.y, 'rgba(186, 200, 175, 0.9)', 30, 80, 0.36, 3.4);
      if (pEvents.hardLand) sim.screenShake = Math.max(sim.screenShake, 2.2);
    }
    if (pEvents.footstep) {
      sim.events.push({ type: 'footstep' });
      spawnParticles(sim, 2, sim.player.x - sim.player.facing * 6, sim.player.y, 'rgba(180, 196, 168, 0.65)', 12, 34, 0.24, 2.4);
    }

    // Tutorial progression
    if (sim.tutorialStep === 'move' && Math.abs(sim.player.x - sim.level.spawn.x) > 48) {
      sim.tutorialStep = 'jump';
    } else if (sim.tutorialStep === 'jump' && (pEvents.jumped || sim.player.x > 620)) {
      sim.tutorialStep = 'lever';
    }

    // 3. Collectibles (Lanterns, Speed Boost 4s, Shield 1-hit, Hidden Key)
    const pRect = getPlayerRect(sim.player);
    for (const item of sim.level.collectibles || []) {
      if (item.collected) continue;
      const itemRect = { x: item.x - 15, y: item.y - 16, w: 30, h: 32 };
      if (rectsOverlap(pRect, itemRect)) {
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

    // Auto-unlock key door when player approaches carrying the Hidden Key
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

    // Slide open unlocked gates
    for (const gate of sim.level.gates || []) {
      if (gate.isOpen && gate.openOffset < gate.h) {
        gate.openOffset = Math.min(gate.h, gate.openOffset + 240 * dt);
      }
    }

    // 5. Step pursuing zombies
    stepZombies(sim, dt);

    // 6. Pit fall check
    if (sim.player.y > PIT_DEATH_Y) {
      sim.status = 'lost';
      sim.player.animState = 'caught';
      sim.loseReason = 'You fell into a deep grave pit!';
      sim.screenShake = 6;
      sim.events.push({ type: 'caught' });
      break;
    }

    // 7. Hazard collisions
    for (const hz of sim.level.hazards || []) {
      if (rectsOverlap(pRect, hz)) {
        if (sim.hasShield) {
          sim.hasShield = false;
          sim.invulnLeftSec = 1.4;
          sim.player.vy = -260;
          sim.screenShake = 5.5;
          spawnParticles(sim, 16, sim.player.x, sim.player.y - 24, '#38BDF8', 60, 140, 0.45, 3.5);
          sim.events.push({ type: 'shield_break' });
        } else if (sim.invulnLeftSec <= 0) {
          sim.status = 'lost';
          sim.player.animState = 'caught';
          sim.loseReason = 'You touched a deadly trap!';
          sim.screenShake = 6;
          sim.events.push({ type: 'caught' });
        }
        break;
      }
    }
    if (sim.status !== 'playing') break;

    // 8. Zombie catch collision (Shield absorbs 1 hit + knocks zombies back safely)
    const pHurt = {
      x: pRect.x + 4,
      y: pRect.y + 4,
      w: Math.max(8, pRect.w - 8),
      h: Math.max(12, pRect.h - 6),
    };
    for (const z of sim.zombies) {
      const zHurt = {
        x: z.x - z.w / 2 + 4,
        y: z.y - z.h + 4,
        w: Math.max(10, z.w - 8),
        h: Math.max(12, z.h - 6),
      };
      if (rectsOverlap(pHurt, zHurt)) {
        if (sim.hasShield) {
          sim.hasShield = false;
          sim.invulnLeftSec = 1.4;
          sim.player.vy = -280;
          sim.player.vx = 185;
          sim.screenShake = 6;
          for (const zz of sim.zombies) zz.x -= 36;
          spawnParticles(sim, 18, sim.player.x, sim.player.y - 24, '#38BDF8', 70, 150, 0.5, 3.8);
          sim.events.push({ type: 'shield_break' });
          break;
        } else if (sim.invulnLeftSec <= 0) {
          z.state = 'grab';
          sim.status = 'lost';
          sim.player.animState = 'caught';
          sim.loseReason = 'A zombie caught you!';
          sim.screenShake = 6.5;
          sim.events.push({ type: 'caught' });
          break;
        }
      }
    }
    if (sim.status !== 'playing') break;

    // 9. Finish gate check
    if (sim.player.x >= sim.level.finishX) {
      sim.status = 'won';
      sim.player.animState = 'victory';
      sim.stars = computeStarsForRun(sim.timeLeftSec, sim.level.timeSec);
      sim.events.push({ type: 'win' });
      break;
    }

    // 10. Timer expiration check
    if (sim.timeLeftSec <= 0) {
      sim.status = 'lost';
      sim.player.animState = 'caught';
      sim.loseReason = 'Time ran out before reaching the finish gate!';
      sim.screenShake = 5;
      sim.events.push({ type: 'caught' });
      break;
    }

    // 11. Smooth Camera (hero ~1/3 from left; vertical follow only gently when climbing)
    const lookAhead = sim.player.facing * Math.min(48, viewWidth * 0.08);
    const targetCamX = Math.max(
      0,
      Math.min(Math.max(0, sim.level.length - viewWidth), sim.player.x - viewWidth * 0.33 + lookAhead)
    );
    sim.camX += (targetCamX - sim.camX) * (1 - Math.exp(-8.2 * dt));

    // Ground sits at 64% (camY = 0); gently lift camera ONLY when hero climbs higher platforms
    let targetCamY = 0;
    if (sim.player.y < sim.level.floorY - 42) {
      targetCamY = Math.max(-72, sim.player.y - (sim.level.floorY - 42));
    }
    sim.camY += (targetCamY - sim.camY) * (1 - Math.exp(-4.8 * dt));

    // 12. Proximity glow + groan/heartbeat cues
    let maxZombieX = -Infinity;
    for (const z of sim.zombies) {
      if (z.x > maxZombieX) maxZombieX = z.x;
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
        sim.events.push({ type: 'groan', proximity: 1 - dist / 260 });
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
