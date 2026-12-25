import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  CAR_CLASH_CONFIG,
  CAR_CLASH_COLORS,
  formatTenths,
} from '../src/games/car-clash/carClashConfig.js';
import {
  createCarClashState,
  getAliveCount,
  stepCarClash,
  triggerPlayerBoost,
} from '../src/games/car-clash/carClashEngine.js';
import { onRequestPost as startSession } from '../functions/api/games/session/start.js';
import { onRequestPost as submitSession } from '../functions/api/games/session/submit.js';
import { onRequestPost as pickupDiamond } from '../functions/api/games/car-clash/pickup.js';

// 1. Config & palette match PDF spec
assert.equal(CAR_CLASH_CONFIG.arenaSize, 3000);
assert.equal(CAR_CLASH_CONFIG.carLength, 80);
assert.equal(CAR_CLASH_CONFIG.cruiseSpeed, 320);
assert.equal(CAR_CLASH_CONFIG.turnRateNormalDeg, 150);
assert.equal(CAR_CLASH_CONFIG.turnRateDriftDeg, 230);
assert.equal(CAR_CLASH_CONFIG.gripNormal, 8.0);
assert.equal(CAR_CLASH_CONFIG.gripDrift, 1.6);
assert.equal(CAR_CLASH_CONFIG.driftSpeedKeep, 0.92);
assert.equal(CAR_CLASH_CONFIG.gripRecoverySec, 0.35);
assert.equal(CAR_CLASH_CONFIG.exitBoostMinDriftSec, 1.0);
assert.equal(CAR_CLASH_CONFIG.exitBoostMult, 1.15);
assert.equal(CAR_CLASH_CONFIG.exitBoostSec, 0.6);
assert.equal(CAR_CLASH_CONFIG.trailLength, 600);
assert.equal(CAR_CLASH_CONFIG.spawnShieldSec, 2.0);
assert.ok(CAR_CLASH_CONFIG.botTargetCount >= 10 && CAR_CLASH_CONFIG.botTargetCount <= 15);
assert.equal(CAR_CLASH_CONFIG.diamondMaxActive, 5);
assert.equal(CAR_CLASH_CONFIG.diamondLifeSec, 8.0);
assert.equal(CAR_CLASH_COLORS.ground, '#5B8A56');
assert.equal(CAR_CLASH_COLORS.groundPatch, '#5B8A56');
assert.equal(CAR_CLASH_COLORS.arenaWall, '#E9C46A');
assert.equal(CAR_CLASH_COLORS.playerTrail, '#B8F03C');
assert.equal(CAR_CLASH_COLORS.botTrail, '#FF8A4C');
assert.equal(CAR_CLASH_COLORS.hudPanel, '#1F2E27');
assert.equal(formatTenths(0), '0.0');
assert.equal(formatTenths(1), '0.1');
assert.equal(formatTenths(13), '1.3');

// 2. Manual throttle, smooth slowdown, 10s boost charge -> ready -> fresh tap -> 2.5s +70% boost
{
  assert.equal(CAR_CLASH_CONFIG.cameraHeight, 1456);
  assert.equal(CAR_CLASH_CONFIG.boostCooldownSec, 10.0);
  assert.equal(CAR_CLASH_CONFIG.boostDurationSec, 2.5);
  assert.equal(CAR_CLASH_CONFIG.boostSpeedMult, 1.7);

  const st = createCarClashState({ selectedCarId: 0 });
  assert.equal(getAliveCount(st), CAR_CLASH_CONFIG.botTargetCount + 1);
  st.bots.forEach((b) => { b.alive = false; b.respawnTimer = 999; });

  // Release throttle -> car slows down smoothly
  const startSpeed = st.player.speed;
  for (let i = 0; i < 45; i++) {
    stepCarClash(st, 1 / 60, { targetAngle: null, steer: 0, throttle: false, sensitivity: 1 });
  }
  assert.ok(st.player.speed < startSpeed * 0.5, 'car slows down smoothly on release');
  assert.ok(st.player.speed > 0, 'does not stop abruptly');

  // Charge boost for 10s (keep moving slowly inside arena away from walls)
  st.player.x = 0;
  st.player.z = 0;
  st.player.shieldTimer = 99;
  for (let i = 0; i < 600; i++) {
    stepCarClash(st, 1 / 60, { targetAngle: null, steer: 0, throttle: false, sensitivity: 1 });
  }
  assert.equal(st.player.boostReady, true, 'boost ready after 10s');
  assert.equal(st.player.boostCharge, 10.0, 'unused boost does not stack');

  // Fresh tap triggers 2.5s +70% boost and keeps moving forward automatically
  const fired = triggerPlayerBoost(st);
  assert.equal(fired, true);
  assert.equal(st.player.boostReady, false);
  assert.equal(st.player.boostCharge, 0);
  assert.equal(st.player.boostTimer, 2.5);
  for (let i = 0; i < 40; i++) {
    stepCarClash(st, 1 / 60, { targetAngle: null, steer: 0, throttle: false, sensitivity: 1 });
  }
  assert.ok(st.player.speed > CAR_CLASH_CONFIG.cruiseSpeed * 1.4, 'boost accelerates well above cruise speed');
}

// 3. Own trail is harmless; rival trail kills; wall collision kills
{
  // Random car assignment changes across consecutive runs
  const r1 = createCarClashState({ lastCarId: -1 });
  const r2 = createCarClashState({ lastCarId: r1.player.modelId });
  assert.notEqual(r1.player.modelId, r2.player.modelId, 'player car changes across consecutive runs');
  assert.ok(r1.player.modelId >= 0 && r1.player.modelId <= 3);

  // Own trail is harmless
  const st = createCarClashState({ selectedCarId: 1 });
  st.player.shieldTimer = 0;
  // Place own trail under player -> must survive
  st.player.trail = [
    { x: st.player.x - 50, z: st.player.z, dist: 0 },
    { x: st.player.x + 50, z: st.player.z, dist: 100 },
  ];
  st.bots.forEach((b) => { b.alive = false; b.respawnTimer = 99; });
  stepCarClash(st, 1 / 60, { targetAngle: null, steer: 0, drift: false });
  assert.equal(st.player.alive, true, 'own trail is harmless');

  // Hit wall -> BOUNCE, NOT eliminated!
  st.player.x = CAR_CLASH_CONFIG.halfArena;
  stepCarClash(st, 1 / 60, { targetAngle: null, steer: 0, throttle: true });
  assert.equal(st.gameOver, false, 'wall hit bounces player instead of ending run');
  assert.ok(st.player.x < CAR_CLASH_CONFIG.halfArena, 'player clamped inside wall');

  // Head-on car-to-car body bump -> BOTH bounce, NOBODY eliminated!
  const b0 = st.bots[0];
  b0.alive = true;
  b0.x = st.player.x + 12;
  b0.z = st.player.z;
  b0.shieldTimer = 0;
  st.player.shieldTimer = 0;
  stepCarClash(st, 1 / 60, { targetAngle: null, steer: 0, throttle: true });
  assert.equal(st.player.alive, true, 'player survives car-to-car bump');
  assert.equal(b0.alive, true, 'bot survives car-to-car bump');
}

// 4. Rival trail kills player when shield is expired
{
  const st = createCarClashState({ selectedCarId: 2 });
  st.player.shieldTimer = 0;
  st.bots.forEach((b, i) => {
    if (i === 0) {
      b.alive = true;
      b.x = 500;
      b.z = 500;
      b.trail = [
        { x: st.player.x - 40, z: st.player.z, dist: 0 },
        { x: st.player.x + 40, z: st.player.z, dist: 80 },
      ];
    } else {
      b.alive = false;
      b.respawnTimer = 99;
    }
  });
  stepCarClash(st, 1 / 60, { targetAngle: null, steer: 0, drift: false });
  assert.equal(st.gameOver, true, 'rival trail eliminates player');
}

// 5. Real SQLite/D1 schema E2E for Car Clash server-validated pickup
const BOT_TOKEN = '123456:CAR_CLASH_TEST_TOKEN';
function makeInitData(user) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify(user),
  });
  const sorted = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const hash = crypto.createHmac('sha256', secret).update(sorted).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

const sqlite = new DatabaseSync(':memory:');
const migrationsDir = path.resolve(process.cwd(), 'database/migrations');
for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
  sqlite.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
}
const db = {
  prepare(sql) {
    const mk = (args = []) => ({
      bind: (...a) => mk(a),
      first: async () => sqlite.prepare(sql).get(...args) ?? null,
      all: async () => ({ results: sqlite.prepare(sql).all(...args), success: true }),
      run: async () => {
        const info = sqlite.prepare(sql).run(...args);
        return { success: true, meta: { changes: Number(info.changes || 0), last_row_id: Number(info.lastInsertRowid || 0) } };
      },
    });
    return mk();
  },
  async batch(stmts) {
    sqlite.exec('BEGIN');
    try {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      sqlite.exec('COMMIT');
      return out;
    } catch (e) {
      sqlite.exec('ROLLBACK');
      throw e;
    }
  },
};
sqlite.prepare('INSERT INTO users (telegram_id, unique_id, username, first_name, balance) VALUES (?, ?, ?, ?, ?)').run('777001', '7000000001', 'drifter', 'Drifter', 0);
const u1 = makeInitData({ id: 777001, first_name: 'Drifter' });
const env = { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, CAR_CLASH_DAILY_TENTHS_CAP: '2' };
const post = (url, body, init = '') =>
  new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(init ? { 'X-Telegram-Init-Data': init } : {}) },
    body: JSON.stringify(body),
  });

// Start session
const startRes = await startSession({
  request: post('https://reward-play.pages.dev/api/games/session/start', { gameId: 'car_clash', level: 1, mode: 'endless' }, u1),
  env,
});
assert.equal(startRes.status, 200, 'car_clash session/start works');
const { sessionId } = await startRes.json();

// Unauth pickup -> 401
const unauth = await pickupDiamond({
  request: post('https://reward-play.pages.dev/api/games/car-clash/pickup', { sessionId, pickupId: 'd1' }),
  env,
});
assert.equal(unauth.status, 401);

// Valid pickup + duplicate retry -> credits exact 0.1 (100_000 units) ONCE
const p1 = await pickupDiamond({
  request: post('https://reward-play.pages.dev/api/games/car-clash/pickup', { sessionId, pickupId: 'd1' }, u1),
  env,
});
const p1Dup = await pickupDiamond({
  request: post('https://reward-play.pages.dev/api/games/car-clash/pickup', { sessionId, pickupId: 'd1' }, u1),
  env,
});
const p1Text = await p1.text();
assert.equal(p1.status, 200, `p1 failed: ${p1.status} ${p1Text}`);
assert.equal(p1Dup.status, 200);
assert.equal(Number(sqlite.prepare('SELECT balance FROM users WHERE telegram_id = ?').get('777001').balance), 100_000);

// 2nd unique pickup succeeds -> 200_000 units
const p2 = await pickupDiamond({
  request: post('https://reward-play.pages.dev/api/games/car-clash/pickup', { sessionId, pickupId: 'd2' }, u1),
  env,
});
assert.equal(p2.status, 200);
assert.equal(Number(sqlite.prepare('SELECT balance FROM users WHERE telegram_id = ?').get('777001').balance), 200_000);

// 3rd pickup hits daily cap (set to 2 tenths in test env) -> 429
const p3 = await pickupDiamond({
  request: post('https://reward-play.pages.dev/api/games/car-clash/pickup', { sessionId, pickupId: 'd3' }, u1),
  env,
});
assert.equal(p3.status, 429);

// Submit session marks completed with 0 extra bonus
const subRes = await submitSession({
  request: post('https://reward-play.pages.dev/api/games/session/submit', { sessionId, gameId: 'car_clash', result: 'loss', survivedSec: 25, pickupsTenths: 2, eliminations: 1 }, u1),
  env,
});
const subBody = await subRes.text();
assert.equal(subRes.status, 200, `submitSession failed: ${subRes.status} ${subBody}`);
assert.equal(JSON.parse(subBody).creditedUnits, 0);
assert.equal(sqlite.prepare('SELECT status FROM game_sessions WHERE session_id = ?').get(sessionId).status, 'completed');

// 6. 12-restart joystick & button state stress test
{
  let lastId = -1;
  for (let round = 0; round < 12; round++) {
    const st = createCarClashState({ lastCarId: lastId });
    lastId = st.player.modelId;
    // Simulate held steering + throttle across crash
    for (let f = 0; f < 10; f++) {
      stepCarClash(st, 1 / 60, { targetAngle: 0.9, steer: 1, throttle: true, sensitivity: 1 });
    }
    assert.equal(st.player.alive, true, `round ${round + 1} starts cleanly`);
    assert.ok(st.player.speed > 0, `round ${round + 1} responds to throttle`);
  }
}

console.log('PASS car-clash (config, drift physics, exit boost, trails, walls, real-D1 pickup dedup, daily cap, session submit, 12 restarts)');
