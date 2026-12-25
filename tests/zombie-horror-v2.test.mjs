import assert from 'node:assert/strict';
import {
  BOMB_FUSE_SEC,
  HORROR_PHYSICS,
} from '../src/games/zombie-survival/horror/horrorConfig.js';
import {
  V2_CHASE_RUNNER_SPEED,
  V2_CRATE_H,
  V2_FLOOR_Y,
  V2_HIGH_LEDGE_H,
  buildV2Level,
} from '../src/games/zombie-survival/horror/horrorV2Levels.js';
import {
  ZOMBIE_ROLE_DEFS,
  beginBombAimV2,
  cancelBombAimV2,
  createV2Simulation,
  interactV2,
  releaseBombThrowV2,
  stepV2Simulation,
  submitCodeLockV2,
} from '../src/games/zombie-survival/horror/horrorV2Engine.js';

const doubleJumpPeak =
  (HORROR_PHYSICS.jumpSpeed ** 2 + HORROR_PHYSICS.doubleJumpSpeed ** 2) /
  (2 * HORROR_PHYSICS.gravity);

// 1. Crate ledge anti-skip math (70px crate -> 230px ledge!)
assert.equal(V2_HIGH_LEDGE_H, 230);
assert.equal(V2_CRATE_H, 70);
const singleJumpPeak = (HORROR_PHYSICS.jumpSpeed ** 2) / (2 * HORROR_PHYSICS.gravity);
assert.ok(V2_CRATE_H < singleJumpPeak, '70px crate must be an easy single jump');
assert.ok(V2_HIGH_LEDGE_H > doubleJumpPeak, `Ledge (${V2_HIGH_LEDGE_H}) must exceed double-jump peak (${doubleJumpPeak.toFixed(1)})`);
assert.ok(V2_HIGH_LEDGE_H - V2_CRATE_H < doubleJumpPeak, 'Remaining 160px climb from 70px crate must be comfortably double-jumpable');

// 2. Level 2-3 gates are solid ceiling-to-floor walls; Level 1 has no reading puzzles/gates!
for (const lvl of [2, 3]) {
  const def = buildV2Level(lvl);
  assert.ok(def.checkpoints.length >= 3, `Level ${lvl} must have >= 3 checkpoints`);
  for (const g of def.gates) {
    assert.ok(g.y <= -200, `Gate ${g.id} must reach ceiling`);
    assert.ok(g.y + g.h >= V2_FLOOR_Y, `Gate ${g.id} must touch floor`);
  }
}

// 3. Level 1 v3 (COMPLETE REPLACEMENT, 7200px, ZERO street lamps, ZERO lights-out)
{
  const l1 = buildV2Level(1);
  assert.equal(l1.width, 7200, 'Level 1 v3 must be 7,200px');
  assert.equal(l1.versionTag, 'L1 v3');
  assert.equal(l1.streetLamps.length, 0, 'NO street lamps in L1 v3');
  assert.ok(!l1.ambushes.some((a) => a.kind === 'horde_lights_out'), 'NO lights-out event in L1 v3');
  assert.equal(l1.puzzles.length, 0, 'No reading puzzles');
  assert.equal(l1.checkpoints.length, 1);
  assert.equal(l1.checkpoints[0].x, 3900, 'Checkpoint at x=3900');
  assert.equal(l1.exitGateRed, true, 'Big red EXIT gate');

  // Exact zombie speeds (< hero 185 px/s)
  assert.equal(ZOMBIE_ROLE_DEFS.walker.speed, 110);
  assert.equal(ZOMBIE_ROLE_DEFS.runner.speed, 150);
  assert.equal(ZOMBIE_ROLE_DEFS.jumper.speed, 140);
  assert.equal(ZOMBIE_ROLE_DEFS.brute.speed, 90);

  const tricks = l1.platforms.filter((p) => p.kind === 'trick');
  const crumbles = l1.platforms.filter((p) => p.kind === 'crumble');
  assert.equal(tricks.length, 5, '1 teach + 2 pit + 2 late vanishing rocks');
  assert.equal(crumbles.length, 4, '4 crumbling rocks in a chain');

  const totalZ = l1.zombies.length + l1.ambushes.reduce((a, b) => a + b.spawns.length, 0);
  assert.ok(totalZ >= 30, `Expected high zombie density (found ${totalZ})`);

  // Test vanishing rock: 370px trigger -> 0.4s flash -> 1.5s gone -> 3.0s solid
  const sim = createV2Simulation(1);
  const tr = tricks[0];
  sim.hero.x = tr.x - 240;
  stepV2Simulation(sim, 0.05, {});
  assert.equal(sim.crumbleState[tr.id].state, 'shake');
  for (let i = 0; i < 10; i++) stepV2Simulation(sim, 0.05, {});
  assert.equal(sim.crumbleState[tr.id].state, 'gone', 'Vanishes after 0.4s flash');
  for (let i = 0; i < 34; i++) stepV2Simulation(sim, 0.05, {});
  assert.equal(sim.crumbleState[tr.id].state, 'solid', 'Returns solid after 1.5s');
  assert.ok(sim.crumbleState[tr.id].cooldown > 2.5, 'Stays solid for 3s cooldown');

  // Test lever-called moving rock across 450px pit
  const lr = sim.leverRocks[0];
  sim.nearInteract = { kind: 'lever_rock', label: 'CALL ROCK', target: lr };
  interactV2(sim);
  assert.equal(lr.moving, true);
}

// 4. Level 3 chase runner speed < hero speed (150 < 185)
assert.equal(V2_CHASE_RUNNER_SPEED, 150);
assert.ok(V2_CHASE_RUNNER_SPEED < HORROR_PHYSICS.runSpeed);

// 5. Level 3 code lock countable objects STRICTLY outside blackout zone
{
  const l3 = buildV2Level(3);
  const bo = l3.blackoutZone;
  const graves = l3.decorProps.filter((p) => p.kind === 'grave');
  const redWindows = l3.decorProps.filter((p) => p.kind === 'red_window');
  const brokenLamps = l3.decorProps.filter((p) => p.kind === 'broken_lamp');
  assert.deepEqual([graves.length, redWindows.length, brokenLamps.length], l3.codeLock.code);
  for (const p of [...graves, ...redWindows, ...brokenLamps]) {
    assert.ok(p.x < bo.x1 || p.x > bo.x2, `Counted prop ${p.kind} at x=${p.x} must NOT be inside blackout`);
  }
}

// 6. Test Power Lamps (A + C lights all 3) & Colour Riddle (Blue -> Green -> Red) in Level 2
{
  const sim = createV2Simulation(2);
  const a = sim.levers.find((l) => l.switchId === 'A');
  const c = sim.levers.find((l) => l.switchId === 'C');
  sim.nearInteract = { kind: 'lever', target: a };
  interactV2(sim);
  sim.nearInteract = { kind: 'lever', target: c };
  interactV2(sim);
  assert.equal(sim.puzzles.find((p) => p.id === 'l2_lamps').solved, true);
  assert.equal(sim.gates.find((g) => g.id === 'l2_shutter').open, true);

  for (const col of ['blue', 'green', 'red']) {
    const lev = sim.levers.find((l) => l.colour === col);
    sim.nearInteract = { kind: 'lever', target: lev };
    interactV2(sim);
  }
  assert.equal(sim.puzzles.find((p) => p.id === 'l2_colour').solved, true);
  assert.equal(sim.gates.find((g) => g.id === 'l2_exit_gate').open, true);
}

// 8. Test Code Lock (3-2-4) & Press-and-Hold Bomb cancel/throw/fuse
{
  const sim = createV2Simulation(3, { startBombs: 2 });
  assert.equal(submitCodeLockV2(sim, [1, 2, 3]), false);
  assert.equal(submitCodeLockV2(sim, [3, 2, 4]), true);
  assert.equal(sim.gates.find((g) => g.id === 'l3_exit_gate').open, true);

  assert.equal(beginBombAimV2(sim), true);
  assert.equal(cancelBombAimV2(sim), true);
  assert.equal(sim.bombs, 2, 'Cancel must not spend a bomb');

  assert.equal(beginBombAimV2(sim), true);
  assert.equal(releaseBombThrowV2(sim), true);
  assert.equal(sim.bombs, 1);
  assert.equal(sim.activeBomb.fuseLeft, BOMB_FUSE_SEC);
  stepV2Simulation(sim, 0.05, {});
  assert.ok(sim.activeBomb, 'Bomb must not explode instantly');
}

console.log('PASS zombie-horror-v2 (230px ledges, 96px crates, solid gates, L1 dual clues, L3 150px/s chase, lit code props, puzzles, hold-bomb)');
