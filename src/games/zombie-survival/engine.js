// Core simulation engine for Zombie Survival (camera, zombies, interactive objects, win/loss rules).

import { PHYSICS, computeStarsForRun } from './constants.js';
import { PIT_DEATH_Y, createLevelInstance } from './levels.js';
import { getPlayerRect, getSolidRects, rectsOverlap, stepPlayerPhysics } from './physics.js';

export function createZombieSimulation(levelNumber = 1) {
  const level = createLevelInstance(levelNumber);

  const player = {
    x: level.spawn.x,
    y: level.spawn.y,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: true,
    crouching: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    landSquashTimer: 0,
    animTime: 0,
    stepTimer: 0,
  };

  // Three distinct cartoon-horror zombie archetypes chasing from behind
  const zombies = [
    { id: 'z1', kind: 'walker', x: -34, y: level.floorY, w: 26, h: 48, vx: 0, vy: 0, animOffset: 0.0, state: 'wait' },
    { id: 'z2', kind: 'crawler', x: -68, y: level.floorY, w: 30, h: 28, vx: 0, vy: 0, animOffset: 1.7, state: 'wait' },
    { id: 'z3', kind: 'tall', x: -98, y: level.floorY, w: 26, h: 58, vx: 0, vy: 0, animOffset: 3.1, state: 'wait' },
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
    leftDangerGlow: 0,
    closestZombieDist: 999,
    lastTickWholeSec: level.timeSec,
    events: [],
  };
}

function getSupportSurfaceY(level, x, curY) {
  const solids = getSolidRects(level);
  let bestY = level.floorY;
  let found = false;
  for (const s of solids) {
    if (s.kind === 'gate') continue;
    if (x >= s.x - 4 && x <= s.x + s.w + 4 && s.y >= curY - 84) {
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
    // Slight individual pace variation so the pack looks organic without splitting miles apart
    const mult = z.kind === 'crawler' ? 1.03 : z.kind === 'tall' ? 0.97 : 1.0;
    const speed = baseSpeed * mult;

    z.x += speed * dt;

    // Look ahead for obstacles/ledges/closed gates to climb smoothly, never getting stuck
    const frontProbe = {
      x: z.x - z.w / 2 + 4,
      y: z.y - z.h + 4,
      w: z.w + 6,
      h: z.h - 8,
    };
    const blockingSolid = solids.find((s) => rectsOverlap(frontProbe, s));
    const aheadSupport = getSupportSurfaceY(sim.level, z.x + z.w * 0.45, z.y);

    if (blockingSolid) {
      // Climb straight up obstacle or gate edge smoothly
      z.y -= Math.max(130, speed * 1.6) * dt;
      z.vy = 0;
      z.state = 'climb';
    } else if (!aheadSupport.found) {
      // Crawl/vault across pits horizontally so zombies never fall out permanently
      z.state = 'crawl';
      z.y += (sim.level.floorY - z.y) * Math.min(1, 6 * dt);
      z.vy = 0;
    } else if (aheadSupport.y < z.y - 2) {
      // Step/climb up onto raised gravestone or stone ledge
      z.y = Math.max(aheadSupport.y, z.y - 160 * dt);
      z.vy = 0;
      z.state = 'climb';
    } else {
      z.y = Math.min(aheadSupport.y, z.y + 380 * dt);
      z.vy = 0;
      z.state = z.kind === 'crawler' ? 'crawl' : 'walk';
    }
  }
}

export function stepZombieSimulation(sim, input, viewWidth, rawDt) {
  if (sim.status !== 'playing') return;

  // Substep physics <= 1/60s so collision stays rock-solid even at 30 fps
  let remaining = Math.min(0.05, Math.max(0.001, rawDt));
  while (remaining > 0.0001 && sim.status === 'playing') {
    const dt = Math.min(1 / 60, remaining);
    remaining -= dt;

    sim.elapsedSec += dt;
    sim.timeLeftSec = Math.max(0, sim.timeLeftSec - dt);

    const wholeSec = Math.ceil(sim.timeLeftSec);
    if (wholeSec !== sim.lastTickWholeSec && wholeSec <= 10 && wholeSec > 0) {
      sim.lastTickWholeSec = wholeSec;
      sim.events.push({ type: 'tick' });
    }

    const pEvents = stepPlayerPhysics(sim.player, input, sim.level, dt);
    if (pEvents.jumped) sim.events.push({ type: 'jump' });
    if (pEvents.landed) sim.events.push({ type: 'land' });
    if (pEvents.footstep) sim.events.push({ type: 'footstep' });

    // Lever interactions: walking near/into lever automatically pulls it
    const pRect = getPlayerRect(sim.player);
    for (const lever of sim.level.levers || []) {
      if (!lever.pulled) {
        const leverHit = { x: lever.x - 24, y: lever.y - 44, w: 48, h: 46 };
        if (rectsOverlap(pRect, leverHit)) {
          lever.pulled = true;
          sim.events.push({ type: 'lever' });
          const gate = (sim.level.gates || []).find((g) => g.id === lever.targetGateId);
          if (gate && !gate.isOpen) {
            gate.isOpen = true;
            sim.events.push({ type: 'gate' });
          }
        }
      }
    }

    // Smoothly slide open unlocked gates
    for (const gate of sim.level.gates || []) {
      if (gate.isOpen && gate.openOffset < gate.h) {
        gate.openOffset = Math.min(gate.h, gate.openOffset + 240 * dt);
      }
    }

    // Step pursuing zombies
    stepZombies(sim, dt);

    // Check pit fall
    if (sim.player.y > PIT_DEATH_Y) {
      sim.status = 'lost';
      sim.loseReason = 'You fell into a deep grave pit!';
      sim.events.push({ type: 'caught' });
      break;
    }

    // Check hazard collisions
    for (const hz of sim.level.hazards || []) {
      if (rectsOverlap(pRect, hz)) {
        sim.status = 'lost';
        sim.loseReason = 'You touched a deadly trap!';
        sim.events.push({ type: 'caught' });
        break;
      }
    }
    if (sim.status !== 'playing') break;

    // Check zombie catch collision (forgiving inner hitbox so near-misses feel fair)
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
        sim.status = 'lost';
        sim.loseReason = 'A zombie caught you!';
        sim.events.push({ type: 'caught' });
        break;
      }
    }
    if (sim.status !== 'playing') break;

    // Check reach finish gate before timer hits 0
    if (sim.player.x >= sim.level.finishX) {
      sim.status = 'won';
      sim.stars = computeStarsForRun(sim.timeLeftSec, sim.level.timeSec);
      sim.events.push({ type: 'win' });
      break;
    }

    // Check timer expiration
    if (sim.timeLeftSec <= 0) {
      sim.status = 'lost';
      sim.loseReason = 'Time ran out before reaching the finish gate!';
      sim.events.push({ type: 'caught' });
      break;
    }

    // Camera follow with smooth look-ahead
    const lookAhead = sim.player.facing * Math.min(84, viewWidth * 0.14);
    const targetCam = Math.max(
      0,
      Math.min(Math.max(0, sim.level.length - viewWidth), sim.player.x - viewWidth * 0.36 + lookAhead)
    );
    sim.camX += (targetCam - sim.camX) * (1 - Math.exp(-8.5 * dt));

    // Danger metrics for off-screen red edge glow & audio proximity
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
  }
}
