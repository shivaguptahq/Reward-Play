import assert from 'node:assert/strict';

import { PHYSICS, computeStarsForRun } from '../src/games/zombie-survival/constants.js';
import { createZombieSimulation, stepZombieSimulation } from '../src/games/zombie-survival/engine.js';
import { FLOOR_Y, createLevelInstance } from '../src/games/zombie-survival/levels.js';
import { stepPlayerPhysics } from '../src/games/zombie-survival/physics.js';
import { loadZombieSave, recordZombieLevelComplete } from '../src/games/zombie-survival/storage.js';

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

// 1. Level 1 dimensions & reachability invariants
{
  const lvl1 = createLevelInstance(1);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.length, 3600);
  assert.equal(lvl1.timeSec, 45);
  assert.equal(lvl1.zombieSpeed, 80);

  const groundSegments = lvl1.platforms
    .filter((p) => p.kind === 'ground')
    .sort((a, b) => a.x - b.x);
  assert.equal(groundSegments.length, 6);

  for (let i = 1; i < groundSegments.length; i++) {
    const prevEnd = groundSegments[i - 1].x + groundSegments[i - 1].w;
    const gap = groundSegments[i].x - prevEnd;
    assert.ok(gap > 0 && gap <= 120, `Gap ${i} (${gap}px) must be within <= 120px`);
  }

  for (const p of lvl1.platforms) {
    if (p.kind === 'stone') {
      const stepUp = FLOOR_Y - p.y;
      assert.ok(stepUp > 0 && stepUp <= 80, `Ledge ${p.id} step-up (${stepUp}px) must be <= 80px`);
    }
  }
}

// 2. Coyote time, jump buffer, and variable jump height
{
  const level = createLevelInstance(1);
  const player = {
    x: 622,
    y: FLOOR_Y + 1,
    vx: 200,
    vy: 20,
    facing: 1,
    grounded: false,
    crouching: false,
    coyoteTimer: PHYSICS.coyoteTimeSec,
    jumpBufferTimer: 0,
    landSquashTimer: 0,
    animTime: 0,
    stepTimer: 0,
  };

  // Step 0.06s in air (< 0.1s coyote time), then request jump
  stepPlayerPhysics(player, { moveX: 1, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, level, 0.06);
  const res = stepPlayerPhysics(
    player,
    { moveX: 1, jumpHeld: true, jumpPressedBuffer: true, crouch: false },
    level,
    1 / 60
  );
  assert.equal(res.jumped, true, 'Coyote time must permit jumping briefly after stepping off ledge');
  assert.ok(player.vy < 0, 'Coyote jump must produce upward velocity');

  // Jump buffer right before landing
  const bufPlayer = {
    x: 200,
    y: FLOOR_Y - 3,
    vx: 0,
    vy: 300,
    facing: 1,
    grounded: false,
    crouching: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    landSquashTimer: 0,
    animTime: 0,
    stepTimer: 0,
  };
  const inputBuf = { moveX: 0, jumpHeld: true, jumpPressedBuffer: true, crouch: false };
  stepPlayerPhysics(bufPlayer, inputBuf, level, 0.005);
  const bufRes = stepPlayerPhysics(bufPlayer, inputBuf, level, 0.02);
  assert.equal(bufRes.jumped, true, 'Buffered jump input must fire on landing frame');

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
  assert.ok(minHoldY < minTapY - 25, `Full hold apex (${minHoldY}) must be higher than quick tap (${minTapY})`);
}

// 3. Zombie 2s warning & full gap/gate traversal without getting stuck or falling into pits
{
  const sim = createZombieSimulation(1);
  const startXs = sim.zombies.map((z) => z.x);
  const neutral = { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false };

  // Park player safely above so catch check doesn't end simulation while verifying zombie traversal
  for (let i = 0; i < 110; i++) {
    sim.player.x = 200;
    sim.player.y = 80;
    sim.player.vy = 0;
    stepZombieSimulation(sim, neutral, 640, 1 / 60);
  }
  assert.deepEqual(
    sim.zombies.map((z) => z.x),
    startXs,
    'Zombies must hold position during the 2-second warning window'
  );

  // Run forward up to 48s with high time budget so zombies cross every Level 1 gap and climb gate
  sim.timeLeftSec = 100;
  for (let i = 0; i < 2900; i++) {
    sim.player.x = 3450;
    sim.player.y = 80;
    sim.player.vy = 0;
    stepZombieSimulation(sim, neutral, 640, 1 / 60);
    for (const z of sim.zombies) {
      assert.ok(z.y <= FLOOR_Y + 4, `Zombie ${z.id} fell below floor (${z.y})`);
    }
  }
  assert.ok(
    sim.zombies.every((z) => z.x > 3400),
    `All 3 zombies must traverse gaps & gate past x=3400 (got ${sim.zombies.map((z) => Math.round(z.x)).join(', ')})`
  );
}

// 4. Full Level 1 escape run: jump 5 gaps & 2 crypt ledges, pull lever, open gate, reach finish with >20% time left & 3 stars
{
  const sim = createZombieSimulation(1);
  const jumpStarts = [
    [590, 622],
    [970, 1002],
    [1245, 1270],
    [1550, 1582],
    [1970, 2002],
    [2225, 2250],
    [2620, 2652],
  ];
  let jumpingGapIdx = -1;

  for (let frame = 0; frame < 45 * 60 && sim.status === 'playing'; frame++) {
    let triggerJump = false;
    let holdJump = false;

    for (let g = 0; g < jumpStarts.length; g++) {
      const [lo, hi] = jumpStarts[g];
      if (sim.player.x >= lo && sim.player.x <= hi && sim.player.grounded && jumpingGapIdx !== g) {
        triggerJump = true;
        jumpingGapIdx = g;
        break;
      }
    }
    if (!sim.player.grounded) {
      holdJump = true;
    }

    stepZombieSimulation(
      sim,
      { moveX: 1, jumpHeld: holdJump, jumpPressedBuffer: triggerJump, crouch: false },
      640,
      1 / 60
    );
  }

  assert.equal(sim.status, 'won', `Expected win on Level 1 clear run, got ${sim.status} (${sim.loseReason})`);
  assert.equal(sim.level.levers[0].pulled, true, 'Lever must be pulled on the way to finish');
  assert.equal(sim.level.gates[0].isOpen, true, 'Gate must open after lever pull');
  assert.ok(
    sim.timeLeftSec >= sim.level.timeSec * 0.2,
    `Expected >= 20% spare time (>=9.0s), got ${sim.timeLeftSec.toFixed(2)}s`
  );
  assert.equal(sim.stars, 3, 'Should earn 3 stars when >30% time remains');
}

// 5. Loss conditions: pit fall, zombie catch, timeout
{
  // Pit fall (run right without jumping)
  const pitSim = createZombieSimulation(1);
  for (let i = 0; i < 600 && pitSim.status === 'playing'; i++) {
    stepZombieSimulation(pitSim, { moveX: 1, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 640, 1 / 60);
  }
  assert.equal(pitSim.status, 'lost');
  assert.match(pitSim.loseReason, /pit/i);

  // Zombie catch (stand still)
  const catchSim = createZombieSimulation(1);
  for (let i = 0; i < 400 && catchSim.status === 'playing'; i++) {
    stepZombieSimulation(catchSim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 640, 1 / 60);
  }
  assert.equal(catchSim.status, 'lost');
  assert.match(catchSim.loseReason, /zombie caught/i);

  // Timer expiration
  const timeSim = createZombieSimulation(1);
  timeSim.timeLeftSec = 0.01;
  stepZombieSimulation(timeSim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 640, 0.05);
  assert.equal(timeSim.status, 'lost');
  assert.match(timeSim.loseReason, /time ran out/i);
}

// 6. Stars & local unlock persistence
{
  assert.equal(computeStarsForRun(15, 45), 3); // 33.3% > 30%
  assert.equal(computeStarsForRun(9, 45), 2);  // 20% > 15%
  assert.equal(computeStarsForRun(4, 45), 1);  // <= 15%

  localStorage.clear();
  recordZombieLevelComplete(1, 3, 21.4);
  const saved = loadZombieSave();
  assert.equal(saved.unlockedLevel, 2);
  assert.equal(saved.starsByLevel['1'], 3);
  assert.equal(saved.bestTimeByLevel['1'], 21.4);
}

console.log('Zombie Survival Stage 2 verification passed.');
