import assert from 'node:assert/strict';
import {
  BOMB_AIM_TIME_SCALE,
  BOMB_FUSE_SEC,
  HORROR_LEVELS,
  PLAYER_ATTACK_DAMAGE,
  getZombieMaxHp,
} from '../src/games/zombie-survival/horror/horrorConfig.js';
import {
  cancelBombAim,
  createHorrorSimulation,
  predictBombTrajectory,
  stepHorrorSimulation,
  toggleBombAim,
  triggerHeroAttack,
} from '../src/games/zombie-survival/horror/horrorEngine.js';
import {
  loadZombieSave,
  recordZombieLevelComplete,
} from '../src/games/zombie-survival/storage.js';

// Mock localStorage for migration test
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

// 1. All 15 level definitions exist and are >= 3:00 (180s)
assert.equal(HORROR_LEVELS.length, 15);
for (const lv of HORROR_LEVELS) {
  assert.ok(lv.timeSec >= 180, `Level ${lv.level} too short: ${lv.timeSec}s`);
  assert.ok(lv.diamonds >= 1 && lv.diamonds <= 3);
}

// 2. Non-destructive 10 -> 15 save migration
mem.set(
  'rp_zombie_survival_save_v1',
  JSON.stringify({
    unlockedLevel: 10,
    starsByLevel: { '1': 3, '10': 2 },
    bestTimeByLevel: { '1': 12.5 },
    music: false,
    soundEffects: true,
    tutorialSeen: true,
  })
);
const migrated = loadZombieSave();
assert.equal(migrated.unlockedLevel, 11, 'Beating L10 should unlock L11');
assert.equal(migrated.starsByLevel['1'], 3);
assert.equal(migrated.starsByLevel['10'], 2);
assert.equal(migrated.music, false);
assert.equal(migrated.soundEffects, true);
assert.equal(migrated.bombs, 2);
assert.ok(mem.has('rp_zombie_survival_save_v1'), 'Legacy v1 save must remain intact');

// First completion grants +2 bombs & diamonds; replay grants 0 extra
mem.clear();
const win1 = recordZombieLevelComplete(1, 3, 10, 0, { diamonds: 1, bombReward: 2, remainingBombs: 1 });
assert.equal(win1.firstCompletion, true);
assert.equal(win1.bombReward, 2);
assert.equal(win1.diamondReward, 1);
assert.equal(win1.save.bombs, 3);
const win1Replay = recordZombieLevelComplete(1, 3, 15, 0, { diamonds: 1, bombReward: 2, remainingBombs: 3 });
assert.equal(win1Replay.firstCompletion, false);
assert.equal(win1Replay.bombReward, 0);
assert.equal(win1Replay.diamondReward, 0);
assert.equal(win1Replay.save.bombs, 3);

// 3. Real play-time & wave schedule simulation for Levels 1-3
function verifyLevelRun(lvlNum) {
  const sim = createHorrorSimulation(lvlNum, { startBombs: 2, viewWidth: 640 });
  assert.equal(sim.totalPlannedZombies, sim.cfg.zombies[0] + sim.cfg.zombies[1] + sim.cfg.zombies[2]);
  assert.equal(sim.waveQueue.length, sim.totalPlannedZombies);
  // Check Level 3 runners strictly start at Wave 3+
  if (lvlNum === 3) {
    const earlyRunners = sim.waveQueue.filter((w) => w.wave < 3 && w.type === 'lvl2');
    assert.equal(earlyRunners.length, 0, 'L3 runners must not arrive before Wave 3');
    const lateRunners = sim.waveQueue.filter((w) => w.wave >= 3 && w.type === 'lvl2');
    assert.equal(lateRunners.length, 10);
  }
  // Check Level 2 radio parts objective
  if (lvlNum === 2) {
    assert.equal(sim.objectiveItems.length, 5);
  }
  // Step forward until all waves spawn & kill zombies instantaneously to measure minimum real play time
  let maxSteps = 20000;
  while (sim.status === 'playing' && maxSteps-- > 0) {
    for (const z of sim.zombies) {
      if (z.state !== 'death') {
        z.state = 'death';
        z.deathProgress = 1;
      }
    }
    for (const it of sim.objectiveItems) it.collected = true;
    sim.hero.invulnLeftSec = 10;
    stepHorrorSimulation(sim, 0.05, {});
  }
  assert.equal(sim.status, 'won', `Level ${lvlNum} did not finish cleanly`);
  assert.ok(sim.elapsedPlaySec >= sim.cfg.timeSec - 0.6, `Level ${lvlNum} ended too early: ${sim.elapsedPlaySec}s`);
  return sim.elapsedPlaySec;
}

const t1 = verifyLevelRun(1);
const t2 = verifyLevelRun(2);
const t3 = verifyLevelRun(3);

// 4. Hero Attack deals exactly PLAYER_ATTACK_DAMAGE = 25 (2 hits L1)
{
  const sim = createHorrorSimulation(1, { startBombs: 2, viewWidth: 640 });
  sim.zombies.push({
    id: 999,
    type: 'lvl1',
    x: sim.hero.x + 36,
    y: sim.hero.y,
    vx: 0,
    w: 28,
    h: 52,
    renderH: 66,
    facing: -1,
    hp: getZombieMaxHp('lvl1'),
    maxHp: getZombieMaxHp('lvl1'),
    damage: 8,
    speed: 74,
    knockbackResist: 0,
    state: 'walk',
    stateTimer: 0,
    riseOffset: 0,
    didStrikeThisAttack: false,
    attackCooldown: 10,
    hitFlashSec: 0,
    animOffset: 0,
    stridePhase: 0,
    deathProgress: 0,
  });
  assert.equal(triggerHeroAttack(sim), true);
  for (let i = 0; i < 12; i++) stepHorrorSimulation(sim, 0.03, {});
  const z = sim.zombies[0];
  assert.equal(z.hp, 25, `Expected 1 hit (${PLAYER_ATTACK_DAMAGE}) to leave 25 HP`);
}

// 5. Zombie 3-stage attack: damage lands ONLY on strike frame (not during windup)
{
  const sim = createHorrorSimulation(1, { startBombs: 2, viewWidth: 640 });
  sim.zombies.push({
    id: 888,
    type: 'lvl1',
    x: sim.hero.x + 30,
    y: sim.hero.y,
    vx: 0,
    w: 28,
    h: 52,
    renderH: 66,
    facing: -1,
    hp: 50,
    maxHp: 50,
    damage: 8,
    speed: 74,
    knockbackResist: 0,
    state: 'walk',
    stateTimer: 0,
    riseOffset: 0,
    didStrikeThisAttack: false,
    attackCooldown: 0,
    hitFlashSec: 0,
    animOffset: 0,
    stridePhase: 0,
    deathProgress: 0,
  });
  // Enter windup
  stepHorrorSimulation(sim, 0.05, {});
  assert.equal(sim.zombies[0].state, 'windup');
  assert.equal(sim.hero.hp, 100, 'Hero must NOT take damage during windup');
  // Advance past windup + strike frame
  for (let i = 0; i < 18; i++) stepHorrorSimulation(sim, 0.04, {});
  assert.equal(sim.hero.hp, 92, 'Hero should take 8 damage on L1 strike frame');
}

// 6. Full Bomb System: aim (0.6x time), cancel, 1.75s fuse, kill-all on screen rule, hero unharmed
{
  const sim = createHorrorSimulation(1, { startBombs: 2, viewWidth: 600 });
  assert.equal(toggleBombAim(sim), true);
  assert.equal(sim.aimMode, true);
  const pred = predictBombTrajectory(sim);
  assert.ok(pred.points.length > 3);
  assert.equal(pred.blastRadius, 600 * 0.22);

  // Cancel preserves bomb count
  assert.equal(cancelBombAim(sim), true);
  assert.equal(sim.bombs, 2);

  // Aim + throw
  toggleBombAim(sim);
  const beforeElapsed = sim.elapsedPlaySec;
  stepHorrorSimulation(sim, 0.05, {});
  assert.ok(Math.abs((sim.elapsedPlaySec - beforeElapsed) - 0.05 * BOMB_AIM_TIME_SCALE) < 0.005);

  // Place 1 zombie near landing and 1 far away on screen
  const pred2 = predictBombTrajectory(sim);
  sim.zombies.push(
    {
      id: 101, type: 'lvl1', x: pred2.landX, y: sim.arena.floorY, vx: 0, w: 28, h: 52, renderH: 66,
      facing: -1, hp: 50, maxHp: 50, damage: 8, speed: 0, knockbackResist: 0,
      state: 'walk', stateTimer: 0, riseOffset: 0, didStrikeThisAttack: false, attackCooldown: 99,
      hitFlashSec: 0, animOffset: 0, stridePhase: 0, deathProgress: 0,
    },
    {
      id: 102, type: 'lvl1', x: sim.camX + 20, y: sim.arena.floorY, vx: 0, w: 28, h: 52, renderH: 66,
      facing: 1, hp: 50, maxHp: 50, damage: 8, speed: 0, knockbackResist: 0,
      state: 'walk', stateTimer: 0, riseOffset: 0, didStrikeThisAttack: false, attackCooldown: 99,
      hitFlashSec: 0, animOffset: 0, stridePhase: 0, deathProgress: 0,
    }
  );
  assert.equal(toggleBombAim(sim), true); // throws bomb
  assert.equal(sim.bombs, 1);
  assert.ok(sim.activeBomb);
  assert.equal(sim.activeBomb.fuseLeft, BOMB_FUSE_SEC);

  // Still not exploded right after throw
  stepHorrorSimulation(sim, 0.2, {});
  assert.ok(sim.activeBomb, 'Bomb must NOT explode instantly on throw');

  // Advance past 1.75s fuse
  for (let i = 0; i < 40; i++) stepHorrorSimulation(sim, 0.05, {});
  assert.equal(sim.activeBomb, null);
  assert.ok(sim.blastFx, 'Blast animation should play on detonation');
  assert.equal(sim.zombies.filter((z) => z.state !== 'death').length, 0, 'Kill-all rule must clear all on-screen zombies');
  assert.equal(sim.hero.hp, 100, 'Bomb must NEVER hurt the hero');
}

console.log(`PASS zombie-horror-phase2 (L1=${t1.toFixed(1)}s, L2=${t2.toFixed(1)}s, L3=${t3.toFixed(1)}s, 10->15 migration, attack, 3-stage zombie, bomb kill-all)`);
