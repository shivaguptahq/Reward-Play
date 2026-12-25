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

function createMockDb(initialSessions = [], { todayClaimsCount = 0 } = {}) {
  const sessions = new Map(initialSessions.map((s) => [s.session_id, s]));
  const claims = new Set();
  const users = new Map([
    ['999111', { id: 1, telegram_id: 999111, unique_id: '1234567890', balance: 0, username: 'u1', first_name: 'U1' }],
    ['999222', { id: 2, telegram_id: 999222, unique_id: '2345678901', balance: 0, username: 'u2', first_name: 'U2' }],
  ]);
  const txs = new Map();
  const rateLimits = new Map();
  const audits = [];

  return {
    users,
    claims,
    audits,
    prepare(sql) {
      return {
        args: [],
        bind(...a) {
          this.args = a;
          return this;
        },
        async first() {
          if (sql.includes('FROM rate_limits')) {
            return rateLimits.get(this.args[0]) || null;
          }
          if (sql.includes('FROM users')) {
            return users.get(String(this.args[0])) || null;
          }
          if (sql.includes('FROM game_sessions') && sql.includes('WHERE session_id = ?')) {
            return sessions.get(this.args[0]) || null;
          }
          if (sql.includes('FROM game_sessions') && sql.includes("status = 'completed'")) {
            for (const s of sessions.values()) {
              if (String(s.telegram_id) === String(this.args[0]) && s.game_id === 'tiny_kingdom' && s.level >= this.args[1] && s.status === 'completed') {
                return { ok: 1 };
              }
            }
            return null;
          }
          if (sql.includes('COUNT(*) AS cnt FROM zombie_diamond_claims')) {
            let cnt = todayClaimsCount;
            for (const k of claims) if (k.startsWith(`${this.args[0]}:`)) cnt += 1;
            return { cnt };
          }
          if (sql.includes('FROM zombie_diamond_claims') && sql.includes('level_num >= ?')) {
            for (const k of claims) {
              const [uid, lvl] = k.split(':');
              if (uid === String(this.args[0]) && Number(lvl) >= Number(this.args[1])) return { ok: 1 };
            }
            return null;
          }
          if (sql.includes('FROM zombie_diamond_claims')) {
            const key = `${this.args[0]}:${this.args[1]}:${this.args[2]}`;
            return claims.has(key) ? { found: 1 } : null;
          }
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO rate_limits')) {
            rateLimits.set(this.args[0], { count: 1, window_start: this.args[1] });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes('UPDATE rate_limits')) {
            const r = rateLimits.get(this.args[0]);
            if (r) r.count += 1;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes('INSERT INTO zombie_claim_audit')) {
            audits.push({ telegramId: this.args[0], reason: this.args[4] });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes('INSERT INTO zombie_diamond_claims')) {
            const key = `${this.args[0]}:${this.args[1]}:${this.args[2]}`;
            if (claims.has(key)) throw new Error('UNIQUE constraint failed');
            claims.add(key);
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes('INSERT INTO transactions')) {
            const idem = this.args[5];
            if (txs.has(idem)) throw new Error('UNIQUE constraint failed');
            txs.set(idem, this.args);
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes('UPDATE users') && sql.includes('balance = balance +')) {
            const u = users.get(String(this.args[1]));
            if (u) u.balance += Number(this.args[0]);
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

const u1 = makeInitData({ id: 999111, first_name: 'U1' });
const now = Date.now();
const validSession = { session_id: 's_valid', telegram_id: '999111', game_id: 'tiny_kingdom', level: 1, status: 'active', started_at: now - 30_000 };
const otherSession = { session_id: 's_other', telegram_id: '999222', game_id: 'tiny_kingdom', level: 1, status: 'active', started_at: now - 30_000 };
const earlySession = { session_id: 's_early', telegram_id: '999111', game_id: 'tiny_kingdom', level: 1, status: 'active', started_at: now - 1_000 };
const expiredSession = { session_id: 's_expired', telegram_id: '999111', game_id: 'tiny_kingdom', level: 1, status: 'active', started_at: now - 15 * 60_000 };
const lockedSession = { session_id: 's_l3', telegram_id: '999111', game_id: 'tiny_kingdom', level: 3, status: 'active', started_at: now - 30_000 };

// 1. Unauthenticated -> 401
{
  const db = createMockDb([validSession]);
  const r = await onRequestPost({ request: makeReq({ sessionId: 's_valid', levelNum: 1, diamondId: 'v3_dia_1' }), env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN } });
  assert.equal(r.status, 401);
}

// 2. Fake session -> 403 + logged
{
  const db = createMockDb([validSession]);
  const r = await onRequestPost({ request: makeReq({ sessionId: 'does_not_exist', levelNum: 1, diamondId: 'v3_dia_1' }, u1), env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN } });
  assert.equal(r.status, 403);
  assert.ok(db.audits.some((a) => a.reason === 'FAKE_SESSION'));
}

// 3. Another user's session -> 403 + logged
{
  const db = createMockDb([otherSession]);
  const r = await onRequestPost({ request: makeReq({ sessionId: 's_other', levelNum: 1, diamondId: 'v3_dia_1' }, u1), env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN } });
  assert.equal(r.status, 403);
  assert.ok(db.audits.some((a) => a.reason === 'OTHER_USERS_SESSION'));
}

// 4. Session reused on wrong level -> 403 + logged
{
  const db = createMockDb([validSession]);
  const r = await onRequestPost({ request: makeReq({ sessionId: 's_valid', levelNum: 2, diamondId: 'l2_dia_1' }, u1), env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN } });
  assert.equal(r.status, 403);
  assert.ok(db.audits.some((a) => a.reason === 'SESSION_LEVEL_MISMATCH'));
}

// 5. Locked level -> 403 + logged
{
  const db = createMockDb([lockedSession]);
  const r = await onRequestPost({ request: makeReq({ sessionId: 's_l3', levelNum: 3, diamondId: 'l3_dia_1' }, u1), env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN } });
  assert.equal(r.status, 403);
  assert.ok(db.audits.some((a) => a.reason === 'LOCKED_LEVEL'));
}

// 6. Too-early claim -> 400 + logged
{
  const db = createMockDb([earlySession]);
  const r = await onRequestPost({ request: makeReq({ sessionId: 's_early', levelNum: 1, diamondId: 'v3_dia_1' }, u1), env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN } });
  assert.equal(r.status, 400);
  assert.ok(db.audits.some((a) => a.reason === 'TOO_EARLY'));
}

// 7. Expired session -> 403 + logged
{
  const db = createMockDb([expiredSession]);
  const r = await onRequestPost({ request: makeReq({ sessionId: 's_expired', levelNum: 1, diamondId: 'v3_dia_1' }, u1), env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN } });
  assert.equal(r.status, 403);
  assert.ok(db.audits.some((a) => a.reason === 'SESSION_EXPIRED'));
}

// 8. Normal player collects ALL 4 diamonds + repeated & parallel claims credit ONLY ONCE each!
{
  const db = createMockDb([validSession]);
  const env = { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, ZOMBIE_DAILY_DIAMOND_CAP: '12' };
  for (const id of ['v3_dia_1', 'v3_dia_2', 'v3_dia_3', 'v3_dia_hidden']) {
    const [r1, r2] = await Promise.all([
      onRequestPost({ request: makeReq({ sessionId: 's_valid', levelNum: 1, diamondId: id }, u1), env }),
      onRequestPost({ request: makeReq({ sessionId: 's_valid', levelNum: 1, diamondId: id }, u1), env }),
    ]);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
  }
  assert.equal(db.users.get('999111').balance, 4_000_000, 'All 4 unique diamonds credited exactly once despite parallel duplicates');
}

// 9. Daily cap reached -> 429
{
  const db = createMockDb([validSession], { todayClaimsCount: 12 });
  const r = await onRequestPost({
    request: makeReq({ sessionId: 's_valid', levelNum: 1, diamondId: 'v3_dia_1' }, u1),
    env: { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, ZOMBIE_DAILY_DIAMOND_CAP: '12' },
  });
  assert.equal(r.status, 429);
}

console.log('PASS zombie-wallet-claim (unauth, fake, other user, mismatch, locked, too-early, expired, 4 normal + parallel dedup, daily cap)');
