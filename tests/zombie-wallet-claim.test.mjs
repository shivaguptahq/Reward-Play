import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { onRequestPost } from '../functions/api/games/zombie/claim-diamond.js';

const BOT_TOKEN = '123456:TEST_TOKEN_FOR_LOCAL_VERIFICATION';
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

function createMockDb(sessionStartedAtIso) {
  const claims = new Set();
  const users = new Map([[999111, { id: 1, telegram_id: 999111, unique_id: '1234567890', balance: 0, username: 'tester', first_name: 'Tester' }]]);
  const txs = new Map();

  return {
    users,
    claims,
    prepare(sql) {
      return {
        args: [],
        bind(...a) {
          this.args = a;
          return this;
        },
        async first() {
          if (sql.includes('FROM users')) return users.get(Number(this.args[0])) || null;
          if (sql.includes('FROM game_sessions')) {
            return {
              id: this.args[0],
              game_id: 'tiny_kingdom',
              level: 1,
              started_at: sessionStartedAtIso,
            };
          }
          if (sql.includes('FROM zombie_diamond_claims')) {
            const key = `${this.args[0]}:${this.args[1]}:${this.args[2]}`;
            return claims.has(key) ? { found: 1 } : null;
          }
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO zombie_diamond_claims')) {
            const key = `${this.args[0]}:${this.args[1]}:${this.args[2]}`;
            if (claims.has(key)) throw new Error('UNIQUE constraint failed');
            claims.add(key);
            return { success: true };
          }
          if (sql.includes('INSERT INTO transactions')) {
            const idem = this.args[5];
            if (txs.has(idem)) throw new Error('UNIQUE constraint failed');
            txs.set(idem, this.args);
            return { success: true };
          }
          if (sql.includes('UPDATE users')) {
            const u = users.get(Number(this.args[1]));
            if (u && typeof this.args[0] === 'number') u.balance += Number(this.args[0]);
            return { success: true, meta: { changes: 1 } };
          }
          return { success: true, meta: { changes: 1 } };
        },
      };
    },
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

function makeReq(body, initData = '') {
  return new Request('https://reward-play.pages.dev/api/games/zombie/claim-diamond', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(initData ? { 'X-Telegram-Init-Data': initData } : {}),
    },
    body: JSON.stringify(body),
  });
}

const initData = makeInitData({ id: 999111, first_name: 'Tester' });

// 1. Unauthenticated -> 401
{
  const db = createMockDb(new Date(Date.now() - 30000).toISOString());
  const res = await onRequestPost({ request: makeReq({ sessionId: 's1', levelNum: 1, diamondId: 'v3_dia_1' }), env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN } });
  assert.equal(res.status, 401);
}

// 2. Unknown diamondId -> 400
{
  const db = createMockDb(new Date(Date.now() - 30000).toISOString());
  const res = await onRequestPost({ request: makeReq({ sessionId: 's1', levelNum: 1, diamondId: 'fake_dia' }, initData), env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN } });
  assert.equal(res.status, 400);
}

// 3. Impossible completion time -> 400 TOO_FAST
{
  const db = createMockDb(new Date().toISOString());
  const res = await onRequestPost({ request: makeReq({ sessionId: 's1', levelNum: 1, diamondId: 'v3_dia_1' }, initData), env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN } });
  assert.equal(res.status, 400);
}

// 4. Valid claim -> credited ONCE; replay/retry -> alreadyClaimed: true, credited: 0!
{
  const db = createMockDb(new Date(Date.now() - 30000).toISOString());
  const env = { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN };
  const r1 = await onRequestPost({ request: makeReq({ sessionId: 's1', levelNum: 1, diamondId: 'v3_dia_1' }, initData), env });
  const j1 = await r1.json();
  assert.equal(r1.status, 200);
  assert.equal(j1.credited, 1);
  assert.equal(j1.alreadyClaimed, false);

  const r2 = await onRequestPost({ request: makeReq({ sessionId: 's1', levelNum: 1, diamondId: 'v3_dia_1' }, initData), env });
  const j2 = await r2.json();
  assert.equal(r2.status, 200);
  assert.equal(j2.credited, 0);
  assert.equal(j2.alreadyClaimed, true);
  assert.equal(db.users.get(999111).balance, 1_000_000, 'Must credit exactly 1 Diamond total');
}

console.log('PASS zombie-wallet-claim (401 unauth, 400 fake ID, 400 too fast, single-credit idempotency)');
