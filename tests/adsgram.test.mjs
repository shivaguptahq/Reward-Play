import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  ADSGRAM_BLOCK_ID,
  ADSGRAM_INTERSTITIAL_BLOCK_ID,
  ADSGRAM_REWARDED_BLOCK_ID,
  ADSGRAM_TASK_BLOCK_ID,
  resetAdsgramStateForTests,
  showInterstitialAd,
  showRewardedAd,
} from '../src/ads/showRewardedAd.js';
import { TASKS_CONFIG } from '../src/config/tasks.js';
import { TASKS_META, WATCH_ADS_DAILY_LIMIT } from '../functions/_lib/units.js';
import { onRequestPost as adStartHandler } from '../functions/api/ads/start.js';
import { onRequestPost as adRewardHandler } from '../functions/api/ads/reward.js';
import { onRequestPost as taskStartHandler } from '../functions/api/ads/task/start.js';
import { onRequestPost as taskRewardHandler } from '../functions/api/ads/task/reward.js';
import { onRequestGet as adsgramCallbackHandler } from '../functions/api/adsgram/reward.js';

// 1. Exact block IDs & configurable daily limit (20)
assert.equal(ADSGRAM_REWARDED_BLOCK_ID, '67529');
assert.equal(ADSGRAM_BLOCK_ID, '67529');
assert.equal(ADSGRAM_INTERSTITIAL_BLOCK_ID, 'int-67558');
assert.equal(ADSGRAM_TASK_BLOCK_ID, 'task-67559');
assert.equal(WATCH_ADS_DAILY_LIMIT, 20);

const watchAdCfg = TASKS_CONFIG.find((t) => t.id === 'watch_ads');
assert.equal(watchAdCfg.maxPerDay, 20);
assert.equal(watchAdCfg.rewardPerAd, 1);

assert.equal(TASKS_META.watch_ads.maxPerDay, 20);
assert.equal(TASKS_META.watch_ads.rewardPerAd, 1);
assert.equal(TASKS_META.adsgram_task.rewardPerTask, 1);
assert.equal(TASKS_META.adsgram_task.cooldownMs, 30 * 60 * 1000);

// 2. SDK wrapper strict completion checks
delete globalThis.window;
resetAdsgramStateForTests();
assert.equal((await showRewardedAd()).completed, false);

globalThis.window = {
  Adsgram: {
    init: ({ blockId }) => ({
      async show() {
        return blockId === '67529'
          ? { done: false, error: false }
          : { done: true, error: true };
      },
    }),
  },
};
resetAdsgramStateForTests();
assert.equal((await showRewardedAd()).completed, false);
assert.equal((await showInterstitialAd()).completed, false);

globalThis.window.Adsgram.init = () => ({
  async show() { return { done: true, error: false }; },
});
resetAdsgramStateForTests();
assert.equal((await showRewardedAd()).completed, true);
assert.equal((await showInterstitialAd()).completed, true);

// 3. Local SQLite security verification: direct API bypass MUST be impossible
const BOT_TOKEN = '123456:TEST_TOKEN_ADSGRAM';
const CALLBACK_SECRET = 'super_secret_test_token_12345';

async function signInitData(userObj) {
  const enc = new TextEncoder();
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(userObj) });
  const checkStr = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const k1 = await crypto.subtle.importKey('raw', enc.encode('WebAppData'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sk = await crypto.subtle.sign('HMAC', k1, enc.encode(BOT_TOKEN));
  const k2 = await crypto.subtle.importKey('raw', sk, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const h = [...new Uint8Array(await crypto.subtle.sign('HMAC', k2, enc.encode(checkStr)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  params.set('hash', h);
  return params.toString();
}

function makeDb() {
  const sql = new DatabaseSync(':memory:');
  for (const f of ['0001_existing_schema.sql', '0002_app_tables.sql', '0003_referral_system.sql', '0004_redesign_additive.sql', '0005_master_games_platform.sql']) {
    sql.exec(fs.readFileSync(`database/migrations/${f}`, 'utf8'));
  }
  sql.exec(`INSERT INTO users (telegram_id, unique_id, username, first_name, balance) VALUES ('777001', '700001', 'alice', 'Alice', 0)`);
  const wrap = (stmtSql, params = []) => ({
    bind: (...p) => wrap(stmtSql, p),
    first: async () => sql.prepare(stmtSql).get(...params) || null,
    all: async () => ({ results: sql.prepare(stmtSql).all(...params) }),
    run: async () => ({ meta: { changes: Number(sql.prepare(stmtSql).run(...params).changes || 0) } }),
    _sql: stmtSql,
    _params: params,
  });
  return {
    prepare: (s) => wrap(s),
    batch: async (stmts) => {
      sql.exec('BEGIN');
      try {
        const out = stmts.map((st) => ({ meta: { changes: Number(sql.prepare(st._sql).run(...st._params).changes || 0) } }));
        sql.exec('COMMIT');
        return out;
      } catch (e) {
        sql.exec('ROLLBACK');
        throw e;
      }
    },
    _raw: sql,
  };
}

const db = makeDb();
const initData = await signInitData({ id: 777001, first_name: 'Alice', username: 'alice' });
const postReq = (url, body) => new Request(`https://reward-play.pages.dev${url}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
  body: JSON.stringify(body || {}),
});
const getBal = () => db._raw.prepare('SELECT balance FROM users WHERE telegram_id = ?').get('777001').balance / 1_000_000;

// 3a. Missing secret fails closed (503) on start, reward, and callback
const envNoSecret = { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN };
assert.equal((await adStartHandler({ request: postReq('/api/ads/start'), env: envNoSecret })).status, 503);
assert.equal((await adRewardHandler({ request: postReq('/api/ads/reward', { nonce: 'x' }), env: envNoSecret })).status, 503);
assert.equal((await taskStartHandler({ request: postReq('/api/ads/task/start'), env: envNoSecret })).status, 503);
assert.equal((await taskRewardHandler({ request: postReq('/api/ads/task/reward', { nonce: 'x' }), env: envNoSecret })).status, 503);
assert.equal((await adsgramCallbackHandler({ request: new Request('https://reward-play.pages.dev/api/adsgram/reward?userid=777001'), env: envNoSecret })).status, 503);
assert.equal(getBal(), 0);

// 3b. Direct client reward call WITHOUT callback credits ZERO diamonds (202 pending)
const env = { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, ADSGRAM_REWARD_SECRET: CALLBACK_SECRET };
const s1 = await (await adStartHandler({ request: postReq('/api/ads/start'), env })).json();
assert.ok(s1.nonce);
const directR1 = await adRewardHandler({ request: postReq('/api/ads/reward', { nonce: s1.nonce }), env });
assert.equal(directR1.status, 202);
assert.equal((await directR1.json()).pending, true);
assert.equal(getBal(), 0, 'Direct call to /api/ads/reward must NEVER credit diamonds');

// 3c. Forged callback with wrong/missing secret is rejected (403)
assert.equal((await adsgramCallbackHandler({ request: new Request('https://reward-play.pages.dev/api/adsgram/reward?userid=777001&type=watch_ads'), env })).status, 403);
assert.equal((await adsgramCallbackHandler({ request: new Request('https://reward-play.pages.dev/api/adsgram/reward?userid=777001&type=watch_ads&secret=wrong'), env })).status, 403);
assert.equal(getBal(), 0);

// 3d. Valid callback credits +1 Diamond ONCE; replay returns 404 (no double credit)
const validCb = await adsgramCallbackHandler({
  request: new Request(`https://reward-play.pages.dev/api/adsgram/reward?userid=777001&type=watch_ads&secret=${CALLBACK_SECRET}`),
  env,
});
assert.equal(validCb.status, 200);
assert.equal(getBal(), 1);
const replayCb = await adsgramCallbackHandler({
  request: new Request(`https://reward-play.pages.dev/api/adsgram/reward?userid=777001&type=watch_ads&secret=${CALLBACK_SECRET}`),
  env,
});
assert.equal(replayCb.status, 404);
assert.equal(getBal(), 1, 'Replay callback must not double credit');

// Client poll now sees verified: true
const verifiedR1 = await adRewardHandler({ request: postReq('/api/ads/reward', { nonce: s1.nonce }), env });
assert.equal(verifiedR1.status, 200);
const verifiedBody = await verifiedR1.json();
assert.equal(verifiedBody.verified, true);
assert.equal(verifiedBody.balance, 1);

// 3e. Task direct call blocked, callback credits +1 Diamond, 30-min cooldown enforced
const tStart = await (await taskStartHandler({ request: postReq('/api/ads/task/start'), env })).json();
assert.equal((await taskRewardHandler({ request: postReq('/api/ads/task/reward', { nonce: tStart.nonce }), env })).status, 202);
assert.equal(getBal(), 1, 'Direct call to /api/ads/task/reward must NEVER credit diamonds');

const tCb = await adsgramCallbackHandler({
  request: new Request(`https://reward-play.pages.dev/api/adsgram/reward?userid=777001&type=adsgram_task&secret=${CALLBACK_SECRET}`),
  env,
});
assert.equal(tCb.status, 200);
assert.equal(getBal(), 2);

const tStartCooldown = await taskStartHandler({ request: postReq('/api/ads/task/start'), env });
assert.equal(tStartCooldown.status, 429, '30-minute cooldown must block immediate second task');

// 3f. Watch Ad & Earn daily limit (20) enforced server-side
db._raw.prepare(`DELETE FROM rate_limits`).run();
for (let i = 2; i <= 20; i++) {
  const si = await (await adStartHandler({ request: postReq('/api/ads/start'), env })).json();
  db._raw.prepare(`DELETE FROM rate_limits`).run();
  const cbi = await adsgramCallbackHandler({
    request: new Request(`https://reward-play.pages.dev/api/adsgram/reward?userid=777001&type=watch_ads&secret=${CALLBACK_SECRET}`),
    env,
  });
  assert.equal(cbi.status, 200, `Ad #${i} should succeed (nonce=${si.nonce})`);
}
assert.equal(getBal(), 21); // 20 watch ads + 1 task
const overLimit = await adStartHandler({ request: postReq('/api/ads/start'), env });
assert.equal(overLimit.status, 400, '21st watch ad in one day must be blocked');

console.log('ALL ADSGRAM S2S SECURITY & UNIT TESTS PASSED (fail-closed 503, no direct client bypass, 403 bad secret, no replay, 20/day limit, 30m cooldown).');
