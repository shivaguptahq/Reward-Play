import assert from 'node:assert/strict';
import { HORROR_PHYSICS } from '../src/games/zombie-survival/horror/horrorConfig.js';
import {
  V2_CRATE_H,
  V2_HIGH_LEDGE_H,
  buildV2Level,
} from '../src/games/zombie-survival/horror/horrorV2Levels.js';
import {
  ZOMBIE_ROLE_DEFS,
  createV2Simulation,
  interactV2,
  stepV2Simulation,
} from '../src/games/zombie-survival/horror/horrorV2Engine.js';

const doubleJumpPeak =
  (HORROR_PHYSICS.jumpSpeed ** 2 + HORROR_PHYSICS.doubleJumpSpeed ** 2) /
  (2 * HORROR_PHYSICS.gravity);
const singleJumpPeak = (HORROR_PHYSICS.jumpSpeed ** 2) / (2 * HORROR_PHYSICS.gravity);

// 1. Crate ledge anti-skip math (70px crate -> 230px ledge!)
assert.equal(V2_HIGH_LEDGE_H, 230);
assert.equal(V2_CRATE_H, 70);
assert.ok(V2_CRATE_H < singleJumpPeak, '70px crate must be an easy single jump');
assert.ok(V2_HIGH_LEDGE_H > doubleJumpPeak, '230px ledge must exceed double-jump peak');
assert.ok(V2_HIGH_LEDGE_H - V2_CRATE_H < doubleJumpPeak, 'Remaining 160px climb must be double-jumpable');

// 2. Current single-midpoint checkpoint design across ALL levels 1-15
for (let lvl = 1; lvl <= 15; lvl++) {
  const def = buildV2Level(lvl);
  assert.equal(def.checkpoints.length, 1, `Level ${lvl} must have exactly 1 midpoint checkpoint`);
  const cpX = def.checkpoints[0].x;
  assert.ok(cpX > def.width * 0.4 && cpX < def.width * 0.6, `Level ${lvl} checkpoint (${cpX}) should sit near midpoint of ${def.width}`);
  assert.equal(def.streetLamps.length, 0, `Level ${lvl} must have 0 street lamps`);
  assert.equal(def.pickups.filter((p) => p.kind === 'diamond').length, 4, `Level ${lvl} must have exactly 4 diamonds`);
}

// 3. Level 1 v3 layout, zombie speeds, vanishing rock timing, lever-called rock
{
  const l1 = buildV2Level(1);
  assert.equal(l1.width, 7200);
  assert.equal(l1.versionTag, 'L1 v3');
  assert.equal(l1.puzzles.length, 0);
  assert.equal(l1.checkpoints[0].x, 3900);
  assert.equal(l1.exitGateRed, true);

  assert.equal(ZOMBIE_ROLE_DEFS.walker.speed, 110);
  assert.equal(ZOMBIE_ROLE_DEFS.runner.speed, 150);
  assert.equal(ZOMBIE_ROLE_DEFS.jumper.speed, 140);
  assert.equal(ZOMBIE_ROLE_DEFS.brute.speed, 90);

  const tricks = l1.platforms.filter((p) => p.kind === 'trick');
  const crumbles = l1.platforms.filter((p) => p.kind === 'crumble');
  assert.equal(tricks.length, 5);
  assert.equal(crumbles.length, 4);

  const sim = createV2Simulation(1);
  const tr = tricks[0];
  sim.hero.x = tr.x - 240;
  stepV2Simulation(sim, 0.05, {});
  assert.equal(sim.crumbleState[tr.id].state, 'shake');
  for (let i = 0; i < 10; i++) stepV2Simulation(sim, 0.05, {});
  assert.equal(sim.crumbleState[tr.id].state, 'gone');
  for (let i = 0; i < 34; i++) stepV2Simulation(sim, 0.05, {});
  assert.equal(sim.crumbleState[tr.id].state, 'solid');
  assert.ok(sim.crumbleState[tr.id].cooldown > 2.5);

  const lr = sim.leverRocks[0];
  sim.nearInteract = { kind: 'lever_rock', label: 'CALL ROCK', target: lr };
  interactV2(sim);
  assert.equal(lr.moving, true);
}

console.log('PASS zombie-horror-v2 (single midpoint CP across L1-15, L1 v3 physics, vanishing rock, lever rock, zombie speeds)');
