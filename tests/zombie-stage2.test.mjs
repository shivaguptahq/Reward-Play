import assert from 'node:assert/strict';

import { LOGICAL_HEIGHT, PHYSICS, ZOMBIE_CONFIG, computeStarsForRun } from '../src/games/zombie-survival/constants.js';
import { createZombieSimulation, stepZombieSimulation } from '../src/games/zombie-survival/engine.js';
import { FLOOR_Y, createLevelInstance, getLatestPlayableLevel, isLevelBuilt } from '../src/games/zombie-survival/levels.js';
import { stepDynamicPlatforms, stepPlayerPhysics } from '../src/games/zombie-survival/physics.js';
import { loadZombieSave, markZombieTutorialSeen, recordZombieLevelComplete } from '../src/games/zombie-survival/storage.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
    clear() {
      store.clear();
    },
  };
}

globalThis.localStorage = createMemoryStorage();

// 1. Central physics & Level 1 reachability invariants
{
  assert.equal(LOGICAL_HEIGHT, 300);
  assert.equal(PHYSICS.runSpeed, 170);
  assert.equal(PHYSICS.gravity, 1400);
  assert.equal(PHYSICS.jumpSpeed, 520);
  assert.equal(PHYSICS.speedBoostDurationSec, 4.0);
  assert.ok(PHYSICS.playerRenderH / LOGICAL_HEIGHT >= 0.16 && PHYSICS.playerRenderH / LOGICAL_HEIGHT <= 0.2, 'Hero height ~18% of screen');
  assert.ok(FLOOR_Y / LOGICAL_HEIGHT >= 0.6 && FLOOR_Y / LOGICAL_HEIGHT <= 0.65, 'Ground sits at 60-65% of screen height');

  const lvl1 = createLevelInstance(1);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.length, 3600);
  assert.equal(lvl1.timeSec, 45);
  assert.equal(lvl1.zombieSpeed, 76);

  const groundSegments = lvl1.platforms
    .filter((p) => p.kind === 'earth_grass')
    .sort((a, b) => a.x - b.x);
  assert.equal(groundSegments.length, 6);

  // Adjacent static/dynamic spans must never force a gap > 100px or step-up > 70px
  const mainPlatforms = lvl1.platforms
    .filter((p) => p.y >= FLOOR_Y - 10)
    .sort((a, b) => a.x - b.x);
  for (let i = 1; i < mainPlatforms.length; i++) {
    const prev = mainPlatforms[i - 1];
    const cur = mainPlatforms[i];
    const prevMaxEnd = prev.kind === 'moving' ? prev.baseX + (prev.rangeX || 0) + prev.w : prev.x + prev.w;
    const curMinX = cur.kind === 'moving' ? cur.baseX - (cur.rangeX || 0) : cur.x;
    const gap = curMinX - prevMaxEnd;
    assert.ok(gap <= 100, `Platform gap before ${cur.id} (${gap}px) exceeds 100px`);
  }

  for (const p of lvl1.platforms) {
    if (p.kind === 'wood_plank' || p.kind === 'grass_ledge') {
      assert.ok(FLOOR_Y - p.y <= 90, `Platform ${p.id} height reasonable`);
    }
  }
  assert.equal(lvl1.collectibles.filter((c) => c.type === 'lantern').length, 10);
  assert.ok(lvl1.collectibles.some((c) => c.type === 'speed'));
  assert.ok(lvl1.collectibles.some((c) => c.type === 'shield'));
  assert.ok(lvl1.collectibles.some((c) => c.type === 'key'));
  assert.ok(lvl1.gates.some((g) => g.requiresKey));
}

// 2. Coyote time, jump buffer, variable jump height, and crisp accel/stop at runSpeed 170
{
  const level = createLevelInstance(1);
  const player = {
    x: 462,
    y: FLOOR_Y + 1,
    vx: 170,
    vy: 20,
    facing: 1,
    grounded: false,
    groundedOnId: null,
    crouching: false,
    pushing: false,
    coyoteTimer: PHYSICS.coyoteTimeSec,
    jumpBufferTimer: 0,
    landSquashTimer: 0,
    animTime: 0,
    stepTimer: 0,
    animState: 'fall',
  };

  stepPlayerPhysics(player, { moveX: 1, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, level, 0.06);
  const res = stepPlayerPhysics(
    player,
    { moveX: 1, jumpHeld: true, jumpPressedBuffer: true, crouch: false },
    level,
    1 / 60
  );
  assert.equal(res.jumped, true, 'Coyote time must permit jumping briefly after leaving ledge');

  // Jump buffer right before landing
  const bufPlayer = {
    x: 200,
    y: FLOOR_Y - 3,
    vx: 0,
    vy: 300,
    facing: 1,
    grounded: false,
    groundedOnId: null,
    crouching: false,
    pushing: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    landSquashTimer: 0,
    animTime: 0,
    stepTimer: 0,
    animState: 'fall',
  };
  const inputBuf = { moveX: 0, jumpHeld: true, jumpPressedBuffer: true, crouch: false };
  stepPlayerPhysics(bufPlayer, inputBuf, level, 0.005);
  const bufRes = stepPlayerPhysics(bufPlayer, inputBuf, level, 0.02);
  assert.equal(bufRes.jumped, true, 'Buffered jump must execute on landing frame');

  // Variable jump height: full hold vs quick release
  const simHold = createZombieSimulation(1);
  const simTap = createZombieSimulation(1);
  let minHoldY = FLOOR_Y;
  let minTapY = FLOOR_Y;
  for (let i = 0; i < 45; i++) {
    stepPlayerPhysics(
      simHold.player,
      { moveX: 0, jumpHeld: true, jumpPressedBuffer: i === 0, crouch: false },
      simHold.level,
      1 / 60
    );
    stepPlayerPhysics(
      simTap.player,
      { moveX: 0, jumpHeld: i === 0, jumpPressedBuffer: i === 0, crouch: false },
      simTap.level,
      1 / 60
    );
    minHoldY = Math.min(minHoldY, simHold.player.y);
    minTapY = Math.min(minTapY, simTap.player.y);
  }
  assert.ok(minHoldY < minTapY - 25, `Hold jump (${minHoldY}) must rise higher than quick tap (${minTapY})`);
}

// 3. Moving platform carrier (zero sliding/shaking) & Crumbling planks
{
  const sim = createZombieSimulation(1);
  const movH = sim.level.platforms.find((p) => p.id === 'mov_horiz');
  sim.player.x = movH.x + movH.w / 2;
  sim.player.y = movH.y;
  sim.player.grounded = true;
  sim.player.groundedOnId = 'mov_horiz';

  const startOffsetX = sim.player.x - movH.x;
  for (let i = 0; i < 30; i++) {
    stepDynamicPlatforms(sim.level, sim.player, (i + 1) / 60, 1 / 60);
    stepPlayerPhysics(sim.player, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, sim.level, 1 / 60);
    assert.equal(sim.player.grounded, true, 'Player stays stably grounded on horizontal moving platform');
    assert.ok(Math.abs((sim.player.x - movH.x) - startOffsetX) < 0.01, 'Player must ride moving plank without sliding');
  }

  // Vertical moving platform downward carry check (no bounce)
  const movV = sim.level.platforms.find((p) => p.id === 'mov_vert');
  sim.player.x = movV.x + movV.w / 2;
  sim.player.y = movV.y;
  sim.player.grounded = true;
  sim.player.groundedOnId = 'mov_vert';
  for (let i = 0; i < 60; i++) {
    stepDynamicPlatforms(sim.level, sim.player, (i + 1) / 60, 1 / 60);
    stepPlayerPhysics(sim.player, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, sim.level, 1 / 60);
    assert.equal(sim.player.y, movV.y, 'Player y stays locked to vertical moving platform with zero bounce');
  }

  // Crumbling plank shakes then drops then respawns
  const crumble = sim.level.platforms.find((p) => p.id === 'crumble1');
  sim.player.x = crumble.x + crumble.w / 2;
  sim.player.y = crumble.y;
  sim.player.grounded = true;
  sim.player.groundedOnId = 'crumble1';
  stepPlayerPhysics(sim.player, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, sim.level, 1 / 60);
  assert.equal(crumble.crumbleState, 'shaking');
  for (let i = 0; i < 55; i++) {
    stepDynamicPlatforms(sim.level, sim.player, i / 60, 1 / 60);
  }
  assert.ok(crumble.crumbleState === 'falling' || crumble.crumbleState === 'gone', 'Crumble plank drops after shake delay');
}

// 4. Shield (one hit) & Speed Boost (4s) & Hidden Key Shortcut & Lanterns
{
  const sim = createZombieSimulation(1);
  // Shield absorbs 1 zombie hit and knocks zombies back
  sim.hasShield = true;
  sim.warningLeftSec = 0;
  sim.zombies[0].x = sim.player.x - 2;
  sim.zombies[0].y = sim.player.y;
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.equal(sim.status, 'playing', 'Shield must save player from one hit');
  assert.equal(sim.hasShield, false, 'Shield is consumed on hit');
  assert.ok(sim.invulnLeftSec > 0.5, 'Shield hit grants brief escape grace period');

  // Speed boost 4s runs faster than 170
  sim.speedBoostLeftSec = PHYSICS.speedBoostDurationSec;
  assert.equal(sim.speedBoostLeftSec, 4.0);
  sim.player.grounded = true;
  sim.player.vx = 0;
  for (let i = 0; i < 30; i++) {
    stepPlayerPhysics(sim.player, { moveX: 1, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, sim.level, 1 / 60, true);
  }
  assert.ok(sim.player.vx > PHYSICS.runSpeed + 40, `Speed boost increases speed (${sim.player.vx.toFixed(1)} > ${PHYSICS.runSpeed})`);

  // Key opens locked shortcut door automatically
  sim.hasKey = true;
  const shortcutDoor = sim.level.gates.find((g) => g.requiresKey);
  sim.player.x = shortcutDoor.x - 16;
  sim.player.y = shortcutDoor.y + shortcutDoor.h;
  stepZombieSimulation(sim, { moveX: 1, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.equal(shortcutDoor.isOpen, true, 'Carrying hidden key unlocks shortcut door');
}

// 5. Zombies wait 2s then traverse all Level 1 gaps/gates smoothly
{
  const sim = createZombieSimulation(1);
  const startXs = sim.zombies.map((z) => z.x);
  const neutral = { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false };

  assert.equal(sim.zombies[0].kind, 'walker');
  assert.equal(sim.zombies[1].kind, 'crawler');
  assert.equal(sim.zombies[2].kind, 'tall');
  assert.equal(sim.zombies[2].h, ZOMBIE_CONFIG.tall.h);

  for (let i = 0; i < 110; i++) {
    sim.player.x = 200;
    sim.player.y = 60;
    sim.player.vy = 0;
    stepZombieSimulation(sim, neutral, 540, 1 / 60);
  }
  assert.deepEqual(
    sim.zombies.map((z) => z.x),
    startXs,
    'Zombies wait full 2s warning before advancing'
  );

  sim.timeLeftSec = 100;
  for (let i = 0; i < 3100; i++) {
    sim.player.x = 3460;
    sim.player.y = 60;
    sim.player.vy = 0;
    stepZombieSimulation(sim, neutral, 540, 1 / 60);
    for (const z of sim.zombies) {
      assert.ok(z.y <= FLOOR_Y + 4, `Zombie ${z.id} stays on/above ground (${z.y})`);
    }
  }
  assert.ok(sim.zombies.every((z) => z.x > 3350), 'All 3 zombie archetypes cross Level 1 gaps and gate');
}

// 6. Full Level 1 simulated escape run with runSpeed = 170 (moving bridge, crumble plank, lever, finish)
{
  const sim = createZombieSimulation(1);
  for (let frame = 0; frame < 45 * 60 && sim.status === 'playing'; frame++) {
    const px = sim.player.x;
    let triggerJump = false;
    let holdJump = !sim.player.grounded;

    // Jump before gaps, onto mov_horiz, over crumble gap, and over final gaps
    const movH = sim.level.platforms.find((p) => p.id === 'mov_horiz');
    const nearG1Edge = px >= 435 && px <= 462;
    const nearG2Edge = px >= 795 && px <= 822;
    const leaveMovH = px >= movH.x + movH.w - 22 && px <= movH.x + movH.w + 4 && sim.player.groundedOnId === 'mov_horiz';
    const nearG3Edge = px >= 1380 && px <= 1404;
    const leaveCrumble = px >= 1500 && px <= 1528;
    const nearG4Edge = px >= 2035 && px <= 2062;
    const nearG5Edge = px >= 2635 && px <= 2662;

    if (sim.player.grounded && (nearG1Edge || nearG2Edge || leaveMovH || nearG3Edge || leaveCrumble || nearG4Edge || nearG5Edge)) {
      triggerJump = true;
      holdJump = true;
    }

    stepZombieSimulation(
      sim,
      { moveX: 1, jumpHeld: holdJump, jumpPressedBuffer: triggerJump, crouch: false },
      540,
      1 / 60
    );
  }

  assert.equal(sim.status, 'won', `Expected win on reworked Level 1 run, got ${sim.status} (${sim.loseReason})`);
  assert.ok(sim.lanternsCollected >= 2, `Expected lanterns collected during run, got ${sim.lanternsCollected}`);
  assert.equal(sim.level.levers[0].pulled, true);
  assert.equal(sim.level.gates[0].isOpen, true);
  assert.ok(sim.timeLeftSec >= sim.level.timeSec * 0.2, `Expected >=20% spare time (>=9s), got ${sim.timeLeftSec.toFixed(2)}s`);
  assert.equal(sim.stars, 3);
}

// 7. Camera framing & Save persistence
{
  const sim = createZombieSimulation(1, { showTutorial: true });
  assert.equal(sim.tutorialStep, 'move');
  assert.equal(sim.camY, 0, 'Start camera keeps ground at 64% height');

  // Climbing high raises camY gently; staying on flat keeps camY = 0
  sim.player.y = FLOOR_Y - 70;
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 0.05);
  assert.ok(sim.camY < 0, 'Camera pans upward gently when hero climbs high platform');

  assert.equal(computeStarsForRun(15, 45), 3);
  assert.equal(computeStarsForRun(9, 45), 2);
  assert.equal(computeStarsForRun(4, 45), 1);

  localStorage.clear();
  recordZombieLevelComplete(1, 3, 18.2, 8);
  markZombieTutorialSeen();
  const saved = loadZombieSave();
  assert.equal(saved.unlockedLevel, 2);
  assert.equal(isLevelBuilt(1), true);
  assert.equal(isLevelBuilt(2), false);
  assert.equal(getLatestPlayableLevel(saved.unlockedLevel), 1);
  assert.equal(saved.starsByLevel['1'], 3);
  assert.equal(saved.bestLanternsByLevel['1'], 8);
  assert.equal(saved.tutorialSeen, true);
}

console.log('Reworked Level 1 & Zombie Survival tests passed.');
