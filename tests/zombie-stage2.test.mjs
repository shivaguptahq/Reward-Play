import assert from 'node:assert/strict';

import { LOGICAL_HEIGHT, PHYSICS, ZOMBIE_CONFIG, computeStarsForRun, getZombieSpeedForLevel } from '../src/games/zombie-survival/constants.js';
import { createZombieEntity, createZombieSimulation, stepZombieSimulation } from '../src/games/zombie-survival/engine.js';
import { BUILT_LEVELS, FLOOR_Y, PIT_DEATH_Y, createLevelInstance, getLatestPlayableLevel, isLevelBuilt } from '../src/games/zombie-survival/levels.js';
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

// 1. Physics constants, Ground >=40% above bottom (55% from top), & Level 1 reachability
{
  assert.equal(LOGICAL_HEIGHT, 300);
  assert.equal(PHYSICS.runSpeed, 170);
  assert.equal(PHYSICS.gravity, 1190);
  assert.equal(PHYSICS.jumpSpeed, 520);
  assert.equal(PHYSICS.doubleJumpSpeed, 480);
  assert.equal(PHYSICS.maxHp, 200);
  assert.equal(PHYSICS.pitDamage, 50);
  assert.equal(PHYSICS.medkitHeal, 60);
  assert.ok(FLOOR_Y / LOGICAL_HEIGHT <= 0.6, `Ground (${FLOOR_Y}/${LOGICAL_HEIGHT}) must leave >=40% space below`);
  assert.ok(PHYSICS.playerRenderH / LOGICAL_HEIGHT >= 0.16 && PHYSICS.playerRenderH / LOGICAL_HEIGHT <= 0.2);

  const lvl1 = createLevelInstance(1);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.length, 3600);
  assert.equal(lvl1.timeSec, 45);

  const groundSegments = lvl1.platforms.filter((p) => p.kind === 'earth_grass').sort((a, b) => a.x - b.x);
  assert.equal(groundSegments.length, 6);
  for (const g of groundSegments) {
    assert.ok(g.y + g.h >= LOGICAL_HEIGHT + 40, `Earth ${g.id} extends cleanly past bottom`);
  }
  assert.equal(lvl1.collectibles.filter((c) => c.type === 'lantern').length, 10);
  assert.equal(lvl1.collectibles.filter((c) => c.type === 'medkit').length, 2);
}

// 2. Coyote time, jump buffer, double jump (spark burst + trail, no backflip, no triple jump, works off ledge)
{
  const sim = createZombieSimulation(1);
  const p = sim.player;

  // First jump
  const ev1 = stepPlayerPhysics(p, { moveX: 0, jumpHeld: true, jumpPressedBuffer: true, crouch: false }, sim.level, 1 / 60);
  assert.equal(ev1.jumped, true);
  assert.equal(p.hasDoubleJump, true);

  // Advance ~0.2s in air, then trigger double jump
  for (let i = 0; i < 12; i++) {
    stepPlayerPhysics(p, { moveX: 0, jumpHeld: true, jumpPressedBuffer: false, crouch: false }, sim.level, 1 / 60);
  }
  const ev2 = stepPlayerPhysics(p, { moveX: 0, jumpHeld: true, jumpPressedBuffer: true, crouch: false }, sim.level, 1 / 60);
  assert.equal(ev2.doubleJumped, true, 'Second tap in air triggers double jump');
  assert.equal(p.hasDoubleJump, false, 'Extra jump consumed');
  assert.ok(p.doubleJumpTrailSec > 0, 'Starts short double-jump spark trail');
  assert.equal(p.flipTimer, undefined, 'Backflip rotation removed');

  // Attempt triple jump in air -> blocked!
  const ev3 = stepPlayerPhysics(p, { moveX: 0, jumpHeld: true, jumpPressedBuffer: true, crouch: false }, sim.level, 1 / 60);
  assert.equal(ev3.jumped, false);
  assert.equal(ev3.doubleJumped, false, 'Triple jump must never be allowed');

  // Landing resets double jump
  while (!p.grounded) {
    stepPlayerPhysics(p, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, sim.level, 1 / 60);
  }
  assert.equal(p.hasDoubleJump, true, 'Landing restores double jump');

  // Double jump allowed after walking off ledge (coyote expired)
  p.x = 468;
  p.y = FLOOR_Y + 2;
  p.grounded = false;
  p.coyoteTimer = 0;
  const evWalkOff = stepPlayerPhysics(p, { moveX: 1, jumpHeld: true, jumpPressedBuffer: true, crouch: false }, sim.level, 1 / 60);
  assert.equal(evWalkOff.doubleJumped, true, 'Double jump allowed after walking off a ledge');
}

// 3. Health (200 HP), single hit doesn't kill, invuln prevents per-frame drain, safe knockback, pit -50 HP, medkit +60 HP
{
  const sim = createZombieSimulation(1);
  assert.equal(sim.hp, 200);

  // Medkit NOT consumed at full health
  const med = sim.level.collectibles.find((c) => c.type === 'medkit');
  sim.player.x = med.x;
  sim.player.y = med.y + 18;
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.equal(med.collected, false, 'Medkit must not be consumed at full health');

  // Single zombie hit deals 30 dmg -> 170 HP, 1.2s invuln, red edge flash 0.3s, doesn't drain next frames
  sim.player.x = 200;
  sim.player.y = FLOOR_Y;
  sim.warningLeftSec = 0;
  sim.zombies[0].x = 200;
  sim.zombies[0].y = FLOOR_Y;
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.equal(sim.status, 'playing');
  assert.equal(sim.hp, 200 - ZOMBIE_CONFIG.walker.damage);
  assert.ok(sim.invulnLeftSec > 1.0, '1.2s invulnerability activated');
  assert.ok(sim.hitFlashLeftSec > 0.2, 'Hit edge flash activated');
  assert.ok(sim.zombies[0].attackPauseSec > 0.4, 'Zombie pauses briefly after hit');

  // Second zombie overlapping during invuln -> zero extra damage
  sim.zombies[1].x = sim.player.x;
  sim.zombies[1].y = sim.player.y;
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.equal(sim.hp, 170, 'Damage must not drain during invuln');

  // Knockback near pit edge never pushes hero off g1 (x <= 460)
  sim.invulnLeftSec = 0;
  sim.player.x = 446;
  sim.player.y = FLOOR_Y;
  sim.zombies[1].attackPauseSec = 0;
  sim.zombies[1].x = 434;
  sim.zombies[1].y = FLOOR_Y;
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.ok(sim.player.vx <= 0, `Knockback near right pit edge must not push right (vx=${sim.player.vx})`);

  // Medkit restores +60 HP (never above 200)
  sim.hp = 160;
  sim.player.x = med.x;
  sim.player.y = med.y + 18;
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.equal(med.collected, true, 'Medkit consumed when HP < 200');
  assert.equal(sim.hp, 200, 'Medkit heals +60 capped at 200');

  // Shield still blocks one hit completely
  sim.hasShield = true;
  sim.invulnLeftSec = 0;
  sim.zombies[0].attackPauseSec = 0;
  sim.zombies[0].x = sim.player.x;
  sim.zombies[0].y = sim.player.y;
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.equal(sim.hasShield, false);
  assert.equal(sim.hp, 200, 'Shield blocks hit without HP loss');

  // Pit fall costs 50 HP, returns to lastSafePos, timer keeps running
  const prevTime = sim.timeLeftSec;
  sim.lastSafePos = { x: 240, y: FLOOR_Y, groundedOnId: 'g1' };
  sim.player.x = 500;
  sim.player.y = PIT_DEATH_Y + 4;
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.equal(sim.hp, 150, 'Pit fall costs 50 HP');
  assert.equal(sim.player.x, 240, 'Pit fall returns hero to last safe ground');
  assert.equal(sim.status, 'playing');
  assert.ok(sim.timeLeftSec < prevTime, 'Timer continues running after pit recovery');

  // Reaching 0 HP causes Game Over
  sim.hp = 30;
  sim.player.x = 500;
  sim.player.y = PIT_DEATH_Y + 4;
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.equal(sim.hp, 0);
  assert.equal(sim.status, 'lost');
}

// 4. Moving platform carrier & crumbling plank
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
    assert.ok(Math.abs((sim.player.x - movH.x) - startOffsetX) < 0.01);
  }
}

// 5. Full Level 1 simulated escape run with new gravity 1190 & runSpeed 170
{
  const sim = createZombieSimulation(1);
  for (let frame = 0; frame < 45 * 60 && sim.status === 'playing'; frame++) {
    const px = sim.player.x;
    let triggerJump = false;
    let holdJump = !sim.player.grounded;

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

    stepZombieSimulation(sim, { moveX: 1, jumpHeld: holdJump, jumpPressedBuffer: triggerJump, crouch: false }, 540, 1 / 60);
  }

  assert.equal(sim.status, 'won', `Expected Level 1 win, got ${sim.status} (${sim.loseReason})`);
  assert.equal(sim.level.levers[0].pulled, true);
  assert.equal(sim.level.gates[0].isOpen, true);
  assert.ok(sim.timeLeftSec >= sim.level.timeSec * 0.2);
}

// 6. Camera double-jump upward tracking & persistence checks
{
  const sim = createZombieSimulation(1, { showTutorial: true });
  assert.equal(sim.camY, 0);
  sim.player.y = -30; // high double-jump peak
  stepZombieSimulation(sim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 0.2);
  assert.ok(sim.camY < -20, 'Camera moves up smoothly during high jumps so hero never leaves screen');

  assert.equal(computeStarsForRun(15, 45), 3);
  assert.equal(computeStarsForRun(9, 45), 2);
  assert.equal(computeStarsForRun(4, 45), 1);

  localStorage.clear();
  recordZombieLevelComplete(1, 3, 18.2, 8);
  markZombieTutorialSeen();
  const saved = loadZombieSave();
  assert.equal(saved.unlockedLevel, 2);
  assert.equal(isLevelBuilt(1), true);
  assert.equal(isLevelBuilt(99), false);
  assert.equal(getLatestPlayableLevel(saved.unlockedLevel), BUILT_LEVELS.has(2) ? 2 : 1);
}

// 7. All 11 zombie types, +3% scaling capped at 145, grave 1s warn ambush, spitter projectile, screamer haste, leaper jump
{
  const expectedTypes = [
    ['walker', 1, 80, 30],
    ['crawler', 1, 70, 25],
    ['runner', 2, 125, 25],
    ['tall', 3, 95, 40],
    ['brute', 4, 65, 60],
    ['leaper', 5, 105, 35],
    ['spitter', 6, 75, 20],
    ['screamer', 7, 90, 15],
    ['armoured', 8, 85, 45],
    ['stalker', 9, 135, 40],
    ['giant', 10, 100, 70],
  ];
  for (const [kind, fl, spd, dmg] of expectedTypes) {
    const cfg = ZOMBIE_CONFIG[kind];
    assert.ok(cfg, `Missing config for zombie ${kind}`);
    assert.equal(cfg.firstLevel, fl);
    assert.equal(cfg.speed, spd);
    assert.equal(cfg.damage, dmg);
    assert.ok(getZombieSpeedForLevel(kind, 10) <= 145, `${kind} speed on lvl 10 exceeds 145`);
  }
  assert.ok(getZombieSpeedForLevel('walker', 4) > 80, '3% per level increase applies');
  assert.equal(getZombieSpeedForLevel('runner', 10), 145, 'Zombie speed strictly capped at 145');

  // Marked grave 1s warning -> spawn rising zombie -> max 3 early limit
  const gSim = createZombieSimulation(1);
  gSim.warningLeftSec = 0;
  gSim.level.graves = [{ id: 'test_g1', kind: 'brute', x: 350, y: FLOOR_Y, state: 'idle', warnTimer: 0 }];
  gSim.player.x = 200;
  stepZombieSimulation(gSim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  assert.equal(gSim.level.graves[0].state, 'warn', 'Grave warns 1s ahead of arrival');
  for (let i = 0; i < 65; i++) {
    stepZombieSimulation(gSim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  }
  assert.equal(gSim.level.graves[0].state, 'done');
  assert.ok(gSim.zombies.some((z) => z.kind === 'brute'), 'Brute rises from marked grave after 1s');
  assert.ok(gSim.zombies.length <= 3, 'Active zombies capped at 3 early');

  // Spitter shoots slow projectile & Screamer boosts speed for 3s
  const zSim = createZombieSimulation(1);
  zSim.warningLeftSec = 0;
  const sp = createZombieEntity('z_sp', 'spitter', 320, FLOOR_Y, 6, 0, -1);
  sp.actionTimer = 0.05;
  const sc = createZombieEntity('z_sc', 'screamer', 360, FLOOR_Y, 7, 1, -1);
  sc.actionTimer = 0.05;
  zSim.zombies = [sp, sc];
  zSim.player.x = 160;
  for (let i = 0; i < 40; i++) {
    stepZombieSimulation(zSim, { moveX: 0, jumpHeld: false, jumpPressedBuffer: false, crouch: false }, 540, 1 / 60);
  }
  assert.ok(zSim.projectiles.length >= 1, 'Spitter fires visible acid projectile after windup');
  assert.ok(zSim.screamRings.length >= 1, 'Screamer emits sonic ring');
  assert.ok(sp.hasteLeftSec > 2.0, 'Screamer speeds up nearby zombies for 3s');
}

console.log('Step 1 & Step 2 (11 Zombie Types & Behaviors) tests passed.');
