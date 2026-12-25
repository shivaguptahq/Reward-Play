import assert from 'node:assert/strict';
import { buildV2Level } from '../src/games/zombie-survival/horror/horrorV2Levels.js';
import {
  ZOMBIE_ROLE_DEFS,
  createV2Simulation,
  stepV2Simulation,
} from '../src/games/zombie-survival/horror/horrorV2Engine.js';

// 1. Verify ALL 15 levels: 4 diamonds, midpoint CP, zero street lamps, valid BG, reachable ledges
const VALID_BGS = new Set(['BG1', 'BG2', 'BG3', 'BG4', 'BG5']);
for (let n = 1; n <= 15; n++) {
  const lv = buildV2Level(n);
  assert.ok(VALID_BGS.has(lv.bgKey), `L${n} invalid BG ${lv.bgKey}`);
  const dias = lv.pickups.filter((p) => p.kind === 'diamond');
  assert.equal(dias.length, 4, `L${n} must have 4 diamonds (found ${dias.length})`);
  assert.equal(lv.checkpoints.length, 1, `L${n} must have 1 midpoint checkpoint`);
  assert.equal(lv.streetLamps.length, 0, `L${n} must have 0 street lamps`);
  assert.ok(lv.width >= 6800 && lv.width <= 7600, `L${n} length out of 45-60s range: ${lv.width}`);
}

// 2. Verify Bomb Damage HP rules: walker 50, runner 100, jumper 100, brute 175, boss 500
assert.equal(ZOMBIE_ROLE_DEFS.walker.hp, 50);
assert.equal(ZOMBIE_ROLE_DEFS.runner.hp, 100);
assert.equal(ZOMBIE_ROLE_DEFS.jumper.hp, 100);
assert.equal(ZOMBIE_ROLE_DEFS.brute.hp, 175);
assert.equal(ZOMBIE_ROLE_DEFS.boss.hp, 500);

// 3. Verify NO colour tints on any zombie role
for (const [role, cfg] of Object.entries(ZOMBIE_ROLE_DEFS)) {
  assert.equal(cfg.tint, null, `Role ${role} must have tint=null`);
}

// 4. Verify zombie lunge FIX: chasing zombie outside [minX, maxX] does NOT teleport back when lunging!
{
  const sim = createV2Simulation(1);
  sim.zombies = [
    {
      id: 'lunge_test',
      role: 'walker',
      type: 'lvl1',
      x: 500, // far outside patrol zone [100, 200]
      y: sim.level.floorY,
      vx: 0,
      vy: 0,
      grounded: true,
      w: 28,
      h: 52,
      renderH: 64,
      tint: null,
      canJump: false,
      breaksCrumble: false,
      minX: 100,
      maxX: 200,
      speed: 110,
      facing: 1,
      hp: 50,
      maxHp: 50,
      damage: 8,
      chasing: true,
      behindFence: false,
      sleeping: false,
      state: 'lunge',
      stateTimer: 0,
      riseOffset: 0,
      didStrike: false,
      attackCooldown: 0,
      hitFlashSec: 0,
      stridePhase: 0,
      deathProgress: 0,
    },
  ];
  sim.hero.x = 528;
  sim.hero.y = sim.level.floorY;
  sim.hero.invulnLeftSec = 0;
  sim.hero.hp = 100;
  for (let i = 0; i < 6; i++) stepV2Simulation(sim, 0.03, {});
  assert.ok(sim.zombies[0].x >= 500, `Zombie must NOT teleport back to maxX=200 (x=${sim.zombies[0].x})`);
  assert.equal(sim.hero.hp, 92, 'Zombie lunge must damage hero on strike frame');
}

// 5. Verify Brute survives 1 bomb (75/175) & dies on 2nd bomb; Boss loses 20% (100/500) per bomb
{
  const sim = createV2Simulation(15);
  const boss = sim.zombies.find((z) => z.role === 'boss');
  assert.ok(boss);
  assert.equal(boss.maxHp, 500);
  sim.zombies.push({
    id: 'test_brute', role: 'brute', type: 'lvl3', x: 420, y: sim.level.floorY,
    vx: 0, vy: 0, grounded: true, w: 38, h: 66, renderH: 96, tint: null, canJump: false, breaksCrumble: true,
    minX: 100, maxX: 800, speed: 90, facing: 1, hp: 175, maxHp: 175, damage: 20,
    chasing: false, behindFence: false, sleeping: false, state: 'walk', stateTimer: 0, riseOffset: 0,
    didStrike: false, attackCooldown: 99, hitFlashSec: 0, stridePhase: 0, deathProgress: 0,
  });
  // Detonate bomb #1 right on boss & brute
  sim.activeBomb = { x: 420, y: sim.level.floorY - 12, vx: 0, vy: 0, rot: 0, bounces: 1, fuseLeft: 0.01, maxFuse: 1.75 };
  stepV2Simulation(sim, 0.02, {});
  assert.equal(boss.hp, 400, 'Boss must lose 20% (100 HP) per bomb');
  const brute = sim.zombies.find((z) => z.id === 'test_brute');
  assert.equal(brute.hp, 75, 'Brute must survive 1st bomb with 75 HP');
  // Detonate bomb #2
  sim.activeBomb = { x: 420, y: sim.level.floorY - 12, vx: 0, vy: 0, rot: 0, bounces: 1, fuseLeft: 0.01, maxFuse: 1.75 };
  stepV2Simulation(sim, 0.02, {});
  assert.equal(boss.hp, 300, 'Boss loses another 20% (100 HP)');
  assert.equal(brute.state, 'death', 'Brute must die on 2nd bomb');
}

console.log('PASS zombie-release (15 levels, 0 tints, lunge fix, bomb 100dmg/brute/boss)');
