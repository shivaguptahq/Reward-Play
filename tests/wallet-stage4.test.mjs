import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequestGet as searchHandler } from '../functions/api/wallet/search.js';
import {
  onRequestGet as transferStatusHandler,
  onRequestPost as transferHandler,
} from '../functions/api/wallet/transfer.js';
import { UNIT_SCALE } from '../functions/_lib/units.js';

const BOT_TOKEN = '123456:TEST_TOKEN_DO_NOT_USE';

async function signInitData(userObj) {
  const enc = new TextEncoder();
  const authDate = Math.floor(Date.now() / 1000).toString();
  const params = new URLSearchParams({
    auth_date: authDate,
    user: JSON.stringify(userObj),
  });
  const pairs = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const checkStr = pairs.map(([k, v]) => `${k}=${v}`).join('\n');
  const k1 = await crypto.subtle.importKey('raw', enc.encode('WebAppData'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const secretKey = await crypto.subtle.sign('HMAC', k1, enc.encode(BOT_TOKEN));
  const k2 = await crypto.subtle.importKey('raw', secretKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const hashBytes = new Uint8Array(await crypto.subtle.sign('HMAC', k2, enc.encode(checkStr)));
  const hashHex = [...hashBytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  params.set('hash', hashHex);
  return params.toString();
}

function createLocalD1Adapter() {
  const sqlite = new DatabaseSync(':memory:');
  const migrations = [
    './database/migrations/0001_existing_schema.sql',
    './database/migrations/0002_app_tables.sql',
    './database/migrations/0003_referral_system.sql',
    './database/migrations/0004_redesign_additive.sql',
    './database/migrations/0005_master_games_platform.sql',
  ];
  for (const file of migrations) {
    sqlite.exec(fs.readFileSync(file, 'utf8'));
  }

  class BoundStmt {
    constructor(sql, args = []) {
      this.sql = sql;
      this.args = args;
    }
    bind(...args) {
      return new BoundStmt(this.sql, args);
    }
    async first() {
      const row = sqlite.prepare(this.sql).get(...this.args);
      return row ?? null;
    }
    async all() {
      const results = sqlite.prepare(this.sql).all(...this.args);
      return { results };
    }
    async run() {
      const info = sqlite.prepare(this.sql).run(...this.args);
      return { meta: { changes: Number(info.changes || 0), last_row_id: info.lastInsertRowid } };
    }
  }

  return {
    sqlite,
    prepare(sql) {
      return new BoundStmt(sql);
    },
    async batch(stmts) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const out = [];
        for (const s of stmts) {
          const info = sqlite.prepare(s.sql).run(...s.args);
          out.push({ meta: { changes: Number(info.changes || 0) } });
        }
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        try {
          sqlite.exec('ROLLBACK');
        } catch {
          // ignore
        }
        throw err;
      }
    },
  };
}

const db = createLocalD1Adapter();

// Seed sender, recipient with fractional balance case, other user, and 12 additional prefix-matching users
const seedUser = db.sqlite.prepare(
  `INSERT INTO users (telegram_id, unique_id, referral_code, username, first_name, balance, avatar_id)
   VALUES (?, ?, ?, ?, ?, ?, ?)`
);

// Sender: 10.75 Diamonds (10_750_000 micro-diamonds)
seedUser.run('1001', '9001000000', 'RP00000001', 'sender_user', 'SenderAlice', 10_750_000, 'leaf_2');
// Recipient: exact + prefix match user
seedUser.run('1002', '900100', 'RP00000002', 'bob_user', 'BobReceiver', 2_000_000, 'crown_1');
// Another distinct user for sender-only status isolation check
seedUser.run('1003', '8882221110', 'RP00000003', 'charlie_u', 'Charlie', 5_000_000, 'gem_1');

// 12 more users starting with '900100' so limit <= 10 and sorting/exact-first are verified
for (let i = 1; i <= 12; i++) {
  const uid = `900100${String(i).padStart(4, '0')}`;
  seedUser.run(
    String(2000 + i),
    uid,
    `RP000001${String(i).padStart(2, '0')}`,
    `user_${i}`,
    `Player ${i}`,
    0,
    `leaf_${(i % 4) + 1}`
  );
}

const senderInit = await signInitData({ id: 1001, username: 'sender_user', first_name: 'SenderAlice' });
const bobInit = await signInitData({ id: 1002, username: 'bob_user', first_name: 'BobReceiver' });
const charlieInit = await signInitData({ id: 1003, username: 'charlie_u', first_name: 'Charlie' });

// 1. Prefix search tests
const unauthSearch = await searchHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/wallet/search?q=900100'),
});
assert.equal(unauthSearch.status, 401, 'Search must require login');

const shortSearch = await searchHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/wallet/search?q=90', {
    headers: { 'X-Telegram-Init-Data': senderInit },
  }),
});
assert.equal(shortSearch.status, 400, 'Search under 3 digits must be rejected');

const nonDigitSearch = await searchHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/wallet/search?q=90a', {
    headers: { 'X-Telegram-Init-Data': senderInit },
  }),
});
assert.equal(nonDigitSearch.status, 400, 'Non-digit search must be rejected');

// Self excluded even on exact prefix match of own ID
const selfSearchRes = await searchHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/wallet/search?q=9001000000', {
    headers: { 'X-Telegram-Init-Data': senderInit },
  }),
});
const selfSearchJson = await selfSearchRes.json();
assert.equal(selfSearchJson.ok, true);
assert.equal(selfSearchJson.results.length, 0, 'Sender own ID must be excluded from search');

// Exact match first, prefix matches after, max 10, strictly uniqueId/name/avatarId
const prefixRes = await searchHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/wallet/search?q=900100', {
    headers: { 'X-Telegram-Init-Data': senderInit },
  }),
});
const prefixJson = await prefixRes.json();
assert.equal(prefixJson.ok, true);
assert.equal(prefixJson.results.length, 10, 'Search must return max 10 results');
assert.equal(prefixJson.results[0].uniqueId, '900100', 'Exact match must be ordered first');
for (const row of prefixJson.results) {
  assert.notEqual(row.uniqueId, '9001000000', 'Self must not appear in results');
  assert.deepEqual(Object.keys(row).sort(), ['avatarId', 'name', 'uniqueId']);
}

// 2. Self-transfer test
const selfTxRes = await transferHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/wallet/transfer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': senderInit },
    body: JSON.stringify({ recipientUniqueId: '9001000000', amount: 1, requestId: 'req_self_1' }),
  }),
});
assert.equal(selfTxRes.status, 400);
assert.equal((await selfTxRes.json()).error, 'SELF_TRANSFER');

// 3. Fractional / 0 / >1,000,000 / >whole-balance rejections
for (const badAmount of [0, -2, 1.5, '1.5', 1_000_001]) {
  const badRes = await transferHandler({
    env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
    request: new Request('https://example.test/api/wallet/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': senderInit },
      body: JSON.stringify({ recipientUniqueId: '900100', amount: badAmount, requestId: `bad_${badAmount}` }),
    }),
  });
  assert.equal(badRes.status, 400, `Amount ${badAmount} must be rejected`);
}

// Balance is 10.75 -> trying to send 11 must fail INSUFFICIENT_BALANCE
const overBalRes = await transferHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/wallet/transfer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': senderInit },
    body: JSON.stringify({ recipientUniqueId: '900100', amount: 11, requestId: 'req_over_11' }),
  }),
});
assert.equal(overBalRes.status, 400);
assert.equal((await overBalRes.json()).error, 'INSUFFICIENT_BALANCE');

// 4. Two concurrent transfers at once: balance 10.75, two requests of 8 each -> 1 succeeds, 1 fails
const [conc1, conc2] = await Promise.all([
  transferHandler({
    env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
    request: new Request('https://example.test/api/wallet/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': senderInit },
      body: JSON.stringify({
        senderId: '1003', // Attempted sender spoofing must be ignored
        recipientUniqueId: '900100',
        amount: 8,
        requestId: 'req_conc_A',
      }),
    }),
  }),
  transferHandler({
    env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
    request: new Request('https://example.test/api/wallet/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': senderInit },
      body: JSON.stringify({
        recipientUniqueId: '900100',
        amount: 8,
        requestId: 'req_conc_B',
      }),
    }),
  }),
]);
const statuses = [conc1.status, conc2.status].sort((a, b) => a - b);
assert.deepEqual(statuses, [200, 400], 'One concurrent transfer succeeds and the other must fail');
const concOkBody = await (conc1.status === 200 ? conc1 : conc2).json();
const winningRequestId = concOkBody.requestId;
assert.match(concOkBody.transactionId, /^TR[A-Z0-9]{10}$/, 'Transaction ID must match TR + 10 uppercase alphanumeric');

// Verify real DB balances after concurrent race: Sender 2.75 (2_750_000), Bob 10 (10_000_000), Charlie untouched 5_000_000
const senderAfterConc = db.sqlite.prepare('SELECT balance FROM users WHERE telegram_id = ?').get('1001');
const bobAfterConc = db.sqlite.prepare('SELECT balance FROM users WHERE telegram_id = ?').get('1002');
const charlieAfterConc = db.sqlite.prepare('SELECT balance FROM users WHERE telegram_id = ?').get('1003');
assert.equal(senderAfterConc.balance, 2_750_000);
assert.equal(bobAfterConc.balance, 10_000_000);
assert.equal(charlieAfterConc.balance, 5_000_000, 'Spoofed senderId must never touch another account');

// 5. Whole-number transfer leaving fractional remainder untouched: send 2 out of 2.75 -> leaves 0.75
const fracWholeRes = await transferHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/wallet/transfer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': senderInit },
    body: JSON.stringify({ recipientUniqueId: '900100', amount: 2, requestId: 'req_rem_2' }),
  }),
});
assert.equal(fracWholeRes.status, 200);
const senderAfterFrac = db.sqlite.prepare('SELECT balance FROM users WHERE telegram_id = ?').get('1001');
assert.equal(senderAfterFrac.balance, 750_000, '0.75 fractional balance must remain intact');

// 6. Retry with same requestId -> idempotent replay, same transactionId, no extra deduction
const replayRes = await transferHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/wallet/transfer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': senderInit },
    body: JSON.stringify({ recipientUniqueId: '900100', amount: 8, requestId: winningRequestId }),
  }),
});
assert.equal(replayRes.status, 200);
const replayJson = await replayRes.json();
assert.equal(replayJson.idempotentReplay, true);
assert.equal(replayJson.transactionId, concOkBody.transactionId);
assert.equal(db.sqlite.prepare('SELECT balance FROM users WHERE telegram_id = ?').get('1001').balance, 750_000);

// Conflict with same requestId and changed payload -> 409
const conflictRes = await transferHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/wallet/transfer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': senderInit },
    body: JSON.stringify({ recipientUniqueId: '900100', amount: 1, requestId: winningRequestId }),
  }),
});
assert.equal(conflictRes.status, 409);

// 7. Status lookup by requestId (sender-only visibility)
const senderStatusRes = await transferStatusHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request(`https://example.test/api/wallet/transfer?requestId=${winningRequestId}`, {
    headers: { 'X-Telegram-Init-Data': senderInit },
  }),
});
assert.equal(senderStatusRes.status, 200);
const senderStatusJson = await senderStatusRes.json();
assert.equal(senderStatusJson.status, 'completed');
assert.equal(senderStatusJson.transactionId, concOkBody.transactionId);

const bobStatusRes = await transferStatusHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request(`https://example.test/api/wallet/transfer?requestId=${winningRequestId}`, {
    headers: { 'X-Telegram-Init-Data': bobInit },
  }),
});
assert.equal(bobStatusRes.status, 404, 'Recipient must not view sender requestId status');

const charlieStatusRes = await transferStatusHandler({
  env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request(`https://example.test/api/wallet/transfer?requestId=${winningRequestId}`, {
    headers: { 'X-Telegram-Init-Data': charlieInit },
  }),
});
assert.equal(charlieStatusRes.status, 404, 'Third-party user must not view sender requestId status');

// 8. Rate-limit check on search (40/min limit)
for (let i = 0; i < 42; i++) {
  const rlRes = await searchHandler({
    env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
    request: new Request('https://example.test/api/wallet/search?q=900100', {
      headers: { 'X-Telegram-Init-Data': charlieInit },
    }),
  });
  if (i < 40) assert.equal(rlRes.status, 200);
  else assert.equal(rlRes.status, 429, 'Expected 429 rate limit on 41st search in 1 minute');
}

assert.equal(UNIT_SCALE, 1_000_000);
console.log('ALL STAGE 4 LOCAL SQLITE TESTS PASSED (search, rate limit, TR+10 ID, whole numbers, self-transfer, insufficient balance, concurrency, idempotency, sender-only status).');
