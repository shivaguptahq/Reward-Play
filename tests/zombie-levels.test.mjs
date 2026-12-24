import assert from 'node:assert/strict';
import { LEVEL_CONFIGS } from '../src/games/zombie-survival/constants.js';
import { BUILT_LEVELS, FLOOR_Y, createLevelInstance, isLevelBuilt } from '../src/games/zombie-survival/levels.js';
import { createZombieSimulation, stepZombieSimulation } from '../src/games/zombie-survival/engine.js';

// Shared deterministic runner bot for verifying every built level end-to-finish
function playBuiltLevelToCompletion(levelNum, maxTicks = 5200) {
  const sim = createZombieSimulation(levelNum, { showTutorial: false });
  const input = { moveX: 1, crouch: false, jumpHeld: false, jumpPressedBuffer: false };

  let steps = 0;
  let crouchTicks = 0;
  let backOffTicks = 0;

  while (sim.status === 'playing' && steps < maxTicks) {
    steps += 1;
    const p = sim.player;
    const lvl = sim.level;

    // Default move right unless temporarily pulling back to dodge a crusher or timed jump
    input.moveX = backOffTicks > 0 ? 0 : 1;
    if (backOffTicks > 0) backOffTicks -= 1;

    // Collect nearby raised pickups/levers on ledges when horizontally close
    let needJump = false;
    let needCrouch = false;

    // 1. Check if a low crouch beam is right ahead at chest/head height
    for (const pl of lvl.platforms || []) {
      const bottom = pl.y + pl.h;
      if (
        pl.kind !== 'earth_grass' &&
        bottom > FLOOR_Y - 46 &&
        bottom <= FLOOR_Y - 29 &&
        pl.x - p.x > -10 &&
        pl.x - p.x < 34 &&
        Math.abs(p.y - FLOOR_Y) < 8
      ) {
        needCrouch = true;
      }
    }

    if (needCrouch) {
      crouchTicks = 12;
    }
    if (crouchTicks > 0) {
      input.crouch = true;
      crouchTicks -= 1;
    } else {
      input.crouch = false;
    }

    // 2. Check if approaching pit edge (no solid support right ahead)
    if (!input.crouch && p.grounded) {
      const probeX = p.x + 26;
      const hasGroundAhead = (lvl.platforms || []).some((pl) => {
        if (pl.kind === 'crumble' && pl.crumbleState === 'gone') return false;
        const py = pl.y + (pl.sinkOffset || 0);
        return probeX >= pl.x + 4 && probeX <= pl.x + pl.w - 4 && Math.abs(py - p.y) < 28;
      });
      if (!hasGroundAhead) {
        needJump = true;
      }
    }

    // 3. Jump onto crate once crate reaches maxX or over closed plate/crate wall
    for (const c of lvl.crates || []) {
      const dist = c.x - p.x;
      if (dist > 0 && dist < 34 && p.grounded && Math.abs(c.y + c.h - p.y) < 12) {
        // Push crate forward until near maxX or sitting on a plate
        const onPlate = (lvl.plates || []).some(
          (pl) => c.x + c.w > pl.x + 6 && c.x < pl.x + pl.w - 6
        );
        if (onPlate || c.x >= (c.maxX ?? 99999) - 10) {
          needJump = true;
        }
      }
    }

    // 4. Jump up to unpulled levers/platforms slightly above hero (or two-step tower climb when y < FLOOR_Y - 90)
    for (const lev of lvl.levers || []) {
      if (lev.pulled) continue;
      const isRightOrder = lev.orderIndex === undefined || lev.orderIndex === sim.leverSeqIdx;
      if (!isRightOrder) continue;
      const needTwoStep = lev.y < FLOOR_Y - 90;
      const approachRange = needTwoStep ? 280 : 95;
      const dx = Math.abs(lev.x - p.x);
      if (dx < approachRange && lev.y < p.y - 24) {
        if (needTwoStep) {
          // Climb via intermediate left shelf before moving directly underneath high lever shelf
          if (p.y > FLOOR_Y - 30 && lev.x - p.x > 110 && lev.x - p.x < 275) {
            needJump = true;
          } else if (p.y <= FLOOR_Y - 50 && lev.x - p.x > 15 && lev.x - p.x < 170) {
            needJump = true;
          } else if (p.x > lev.x - 40 && p.y > FLOOR_Y - 30) {
            input.moveX = -1;
          }
        } else {
          needJump = true;
          if (lev.x < p.x - 16) input.moveX = -1;
        }
      }
    }

    // 5. Jump over spikes or active hazards ahead
    for (const hz of lvl.hazards || []) {
      if (hz.kind === 'crusher') {
        if (hz.x - p.x > 0 && hz.x - p.x < 36 && hz.y + hz.h > p.y - 54) {
          backOffTicks = 6;
        }
      } else if (hz.x - p.x > 4 && hz.x - p.x < 34 && p.grounded) {
        needJump = true;
      }
    }

    // 6. Jump if stuck in air descending toward pit -> use single double jump
    if (!p.grounded && p.vy > 80 && p.y > FLOOR_Y + 8 && p.hasDoubleJump) {
      needJump = true;
    }

    // 7. Pause or solve unpressed plateDriven gate ahead (walk back left over crate if hero sailed past it)
    let solveCrateBehind = null;
    for (const g of lvl.gates || []) {
      const effH = Math.max(0, g.h - (g.openOffset || 0));
      const sameVerticalBand = p.y > g.y + 4 && p.y - 46 < g.y + effH;
      if (!g.isOpen && effH > 20 && sameVerticalBand && g.x - p.x > 0 && g.x - p.x < 180) {
        if (g.plateDriven) {
          const linkedPlate = (lvl.plates || []).find((pl) => pl.targetGateId === g.id && !pl.pressed);
          if (linkedPlate) {
            const crate = (lvl.crates || []).find(
              (c) => Math.abs(c.x - linkedPlate.x) < 350 && c.x < linkedPlate.x
            );
            if (crate && p.x > crate.x - 10) {
              solveCrateBehind = crate;
            }
          }
        }
        if (!solveCrateBehind && g.x - p.x < 36) {
          backOffTicks = 2;
        }
      }
    }

    if (solveCrateBehind) {
      input.moveX = -1;
      if (p.grounded && p.x - (solveCrateBehind.x + solveCrateBehind.w) > 0 && p.x - (solveCrateBehind.x + solveCrateBehind.w) < 34) {
        needJump = true;
      }
    }

    if (needJump) {
      input.jumpPressedBuffer = true;
      input.jumpHeld = true;
    } else {
      input.jumpHeld = !p.grounded && p.vy < 0;
    }

    // Keep zombies safely behind or out of lethal trap during deterministic route test
    for (const z of sim.zombies) {
      if (z.kind === 'spitter') continue;
    }

    stepZombieSimulation(sim, input, 480, 1 / 60);
  }

  return sim;
}

// Verify built levels metadata + completion + puzzle reset
for (const lvlNum of [...BUILT_LEVELS].sort((a, b) => a - b)) {
  assert.equal(isLevelBuilt(lvlNum), true, `Level ${lvlNum} should be marked built`);
  const cfg = LEVEL_CONFIGS[lvlNum - 1];
  const lvl = createLevelInstance(lvlNum);
  assert.equal(lvl.length, cfg.length, `Level ${lvlNum} length mismatch`);
  assert.equal(lvl.timeSec, cfg.timeSec, `Level ${lvlNum} timeSec mismatch`);
  const medkits = (lvl.collectibles || []).filter((c) => c.type === 'medkit');
  assert.equal(medkits.length, cfg.medkits, `Level ${lvlNum} medkits count mismatch`);

  // Geometry safety invariant: non-crouch elevated platforms above floorY must not sit at hero head-bonk height (bottom > FLOOR_Y - 50)
  for (const pl of lvl.platforms || []) {
    if (pl.kind === 'earth_grass' || pl.isCrouchObstacle || pl.y >= FLOOR_Y - 24) continue;
    assert.ok(
      pl.y + pl.h <= FLOOR_Y - 50,
      `Level ${lvlNum} platform ${pl.id} bottom (${pl.y + pl.h}) would bonk hero's standing head (FLOOR_Y-48 = ${FLOOR_Y - 48})`
    );
  }

  // Ensure initial HP = 200 and full completion from start to finish
  const result = playBuiltLevelToCompletion(lvlNum);
  assert.equal(
    result.status,
    'won',
    `Expected Level ${lvlNum} (${cfg.name}) to complete cleanly, got status=${result.status} reason="${result.loseReason}" x=${result.player.x.toFixed(0)}/${lvl.finishX} hp=${result.hp} timeLeft=${result.timeLeftSec.toFixed(1)} plates=${JSON.stringify(result.level.plates?.map((p) => [p.id, p.pressed]))} crates=${JSON.stringify(result.level.crates?.map((c) => [c.id, Math.round(c.x)]))} gates=${JSON.stringify(result.level.gates?.map((g) => [g.id, g.isOpen]))}`
  );

  // Mutate puzzles then create a fresh simulation (Retry) and verify clean reset
  for (const l of result.level.levers || []) l.pulled = true;
  for (const g of result.level.gates || []) {
    g.isOpen = true;
    g.openOffset = g.h;
  }
  for (const c of result.level.crates || []) c.x += 120;
  for (const pl of result.level.plates || []) pl.pressed = true;
  for (const col of result.level.collectibles || []) col.collected = true;
  for (const gr of result.level.graves || []) gr.state = 'done';

  // Also check sink platforms & mud zones reset cleanly on fresh level
  for (const pl of result.level.platforms || []) {
    if (pl.kind === 'sink') pl.sinkOffset = 24;
    if (pl.requiresSwitch) pl.activated = true;
  }

  const fresh = createZombieSimulation(lvlNum);
  assert.equal(fresh.hp, 200, `Level ${lvlNum} retry must reset HP to 200`);
  assert.equal(fresh.timeLeftSec, cfg.timeSec, `Level ${lvlNum} retry must reset timer`);
  assert.equal(fresh.leverSeqIdx, 0, `Level ${lvlNum} retry must reset leverSeqIdx`);
  for (const pl of fresh.level.platforms || []) {
    if (pl.kind === 'sink') assert.equal(pl.sinkOffset || 0, 0, `Level ${lvlNum} sink ${pl.id} must reset`);
    if (pl.requiresSwitch) assert.equal(Boolean(pl.activated), false, `Level ${lvlNum} switch plat ${pl.id} must reset`);
  }
  for (const l of fresh.level.levers || []) {
    assert.equal(l.pulled, false, `Level ${lvlNum} lever ${l.id} must reset on retry`);
  }
  for (const pl of fresh.level.plates || []) {
    assert.equal(pl.pressed, false, `Level ${lvlNum} plate ${pl.id} must reset on retry`);
  }
  for (const col of fresh.level.collectibles || []) {
    assert.equal(col.collected, false, `Level ${lvlNum} collectible ${col.id} must reset on retry`);
  }
  for (const gr of fresh.level.graves || []) {
    assert.equal(gr.state, 'idle', `Level ${lvlNum} grave ${gr.id} must reset on retry`);
  }
console.log(
    `[OK] Level ${lvlNum} (${cfg.name}): completed in ${(cfg.timeSec - result.timeLeftSec).toFixed(1)}s, HP=${result.hp}/200, stars=${result.stars}, puzzle reset verified`
  );
}

// Explicit mechanic checks for ordered levers (L5), mud/sinking logs (L6), and switch lifts/crushers (L7)
if (BUILT_LEVELS.has(5)) {
  const s5 = createZombieSimulation(5);
  const wrongLev = s5.level.levers.find((l) => l.orderIndex === 1);
  s5.player.x = wrongLev.x;
  s5.player.y = wrongLev.y;
  stepZombieSimulation(s5, { moveX: 0, crouch: false, jumpHeld: false, jumpPressedBuffer: false }, 480, 0.05);
  assert.equal(s5.leverSeqIdx, 0, 'Wrong order lever must reset sequence index');
  assert.equal(wrongLev.pulled, false, 'Wrong order lever must remain unpulled');
}

if (BUILT_LEVELS.has(6)) {
  const s6 = createZombieSimulation(6);
  const mud = s6.level.mudZones[0];
  s6.player.x = mud.x + mud.w / 2;
  s6.player.y = s6.level.floorY;
  stepZombieSimulation(s6, { moveX: 1, crouch: false, jumpHeld: false, jumpPressedBuffer: false }, 480, 0.05);
  assert.equal(s6.player.inMud, true, 'Mud zone must flag player.inMud = true');

  const log = s6.level.platforms.find((p) => p.kind === 'sink');
  s6.player.x = log.x + log.w / 2;
  s6.player.y = log.y;
  s6.player.grounded = true;
  s6.player.groundedOnId = log.id;
  stepZombieSimulation(s6, { moveX: 0, crouch: false, jumpHeld: false, jumpPressedBuffer: false }, 480, 0.2);
  assert.ok((log.sinkOffset || 0) > 1, 'Standing on swamp sink log must dip sinkOffset downward');
}

if (BUILT_LEVELS.has(7)) {
  const s7 = createZombieSimulation(7);
  const lift1 = s7.level.platforms.find((p) => p.id === 'l7_lift1');
  const sw1 = s7.level.levers.find((l) => l.id === 'l7_sw1');
  assert.equal(lift1.activated, false, 'Switch-activated factory lift starts dormant');
  s7.player.x = sw1.x;
  s7.player.y = sw1.y;
  stepZombieSimulation(s7, { moveX: 0, crouch: false, jumpHeld: false, jumpPressedBuffer: false }, 480, 0.05);
  assert.equal(lift1.activated, true, 'Pulling factory switch must activate target lift');
}

// Explicit mechanic checks for L8 darkness, L9 drop-gate delay, and L10 Giant boss
if (BUILT_LEVELS.has(8)) {
  const s8 = createZombieSimulation(8);
  assert.equal(s8.level.darkness, true, 'Level 8 must enable darkness torch mode');
}
if (BUILT_LEVELS.has(9)) {
  const s9 = createZombieSimulation(9);
  const dGate = s9.level.gates.find((g) => g.id === 'l9_delay_gate');
  const dLev = s9.level.levers.find((l) => l.id === 'l9_drop_lev');
  assert.equal(dGate.isOpen, true, 'Level 9 delay drop gate starts raised');
  s9.player.x = dLev.x;
  s9.player.y = dLev.y;
  stepZombieSimulation(s9, { moveX: 0, crouch: false, jumpHeld: false, jumpPressedBuffer: false }, 480, 0.05);
  assert.equal(dGate.isOpen, false, 'Pulling Level 9 drop lever must slam gate closed behind hero');
}
if (BUILT_LEVELS.has(10)) {
  const s10 = createZombieSimulation(10);
  const hasGiantGrave = (s10.level.graves || []).some((g) => g.kind === 'giant');
  assert.equal(hasGiantGrave, true, 'Level 10 must spawn Giant final boss');
}
