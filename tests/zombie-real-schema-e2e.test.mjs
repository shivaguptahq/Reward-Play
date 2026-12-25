import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { onRequestPost as startSession } from '../functions/api/games/session/start.js';
import { onRequestPost as submitSession } from '../functions/api/games/session/submit.js';
import { onRequestPost as claimDiamond } from '../functions/api/games/zombie/claim-diamond.js';

const BOT_TOKEN = '123456:TEST_TOKEN_FOR_REAL_SCHEMA_E2E';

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

function createD1OverSqlite() {
  const sqlite = new DatabaseSync(':memory:');
  const migrationsDir = path.resolve(process.cwd(), 'database/migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    sqlite.exec(sql);
  }

  function makeStmt(sql, args = []) {
    return {
      sql,
      args,
      bind(...a) {
        return makeStmt(sql, a);
      },
      async first() {
        const stmt = sqlite.prepare(sql);
        return stmt.get(...args) ?? null;
      },
      async all() {
        const stmt = sqlite.prepare(sql);
        return { results: stmt.all(...args), success: true };
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...args);
        return {
          success: true,
          meta: {
            changes: Number(info.changes || 0),
            last_row_id: Number(info.lastInsertRowid || 0),
          },
        };
      },
    };
  }

  return {
    sqlite,
    prepare(sql) {
      return makeStmt(sql);
    },
    async batch(stmts) {
      sqlite.exec('BEGIN');
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

function post(url, body, initData = '') {
  return new Request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(initData ? { 'X-Telegram-Init-Data': initData } : {}),
    },
    body: JSON.stringify(body),
  });
}

const db = createD1OverSqlite();
const env = { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, ZOMBIE_DAILY_DIAMOND_CAP: '12' };

// Seed two real users in users table matching 0001_existing_schema.sql
db.sqlite
  .prepare(
    `INSERT INTO users (telegram_id, unique_id, username, first_name, balance)
     VALUES (?, ?, ?, ?, ?)`
  )
  .run('111000', '1000000001', 'player1', 'Player One', 0);
db.sqlite
  .prepare(
    `INSERT INTO users (telegram_id, unique_id, username, first_name, balance)
     VALUES (?, ?, ?, ?, ?)`
  )
  .run('222000', '1000000002', 'legacy_user', 'Legacy Player', 0);

const u1 = makeInitData({ id: 111000, first_name: 'Player One', username: 'player1' });
const u2 = makeInitData({ id: 222000, first_name: 'Legacy Player', username: 'legacy_user' });

// 1. Start Level 1 session via real /api/games/session/start
const startRes = await startSession({
  request: post(
    'https://reward-play.pages.dev/api/games/session/start',
    { gameId: 'tiny_kingdom', level: 1, mode: 'horror_v2' },
    u1
  ),
  env,
});
assert.equal(startRes.status, 200, 'session/start must return 200');
const startJson = await startRes.json();
assert.ok(startJson.sessionId, 'sessionId returned');

const sessRow = db.sqlite
  .prepare('SELECT session_id, status, level, mode, started_at FROM game_sessions WHERE session_id = ?')
  .get(startJson.sessionId);
assert.equal(sessRow.status, 'active');
assert.equal(Number(sessRow.level), 1);
assert.equal(sessRow.mode, 'horror_v2');
assert.equal(typeof Number(sessRow.started_at), 'number');

// 2. Too-early claim blocked and recorded in real zombie_claim_audit table
const earlyRes = await claimDiamond({
  request: post(
    'https://reward-play.pages.dev/api/games/zombie/claim-diamond',
    { sessionId: startJson.sessionId, levelNum: 1, diamondId: 'v3_dia_1' },
    u1
  ),
  env,
});
assert.equal(earlyRes.status, 400);
const auditRows = db.sqlite.prepare('SELECT reason FROM zombie_claim_audit WHERE telegram_id = ?').all('111000');
assert.ok(auditRows.some((r) => r.reason === 'TOO_EARLY'), 'Audit row written to zombie_claim_audit');

// 3. Age session by 35s to simulate real play, then complete Level 1 (with 0 diamonds collected!)
db.sqlite
  .prepare('UPDATE game_sessions SET started_at = ? WHERE session_id = ?')
  .run(Date.now() - 35_000, startJson.sessionId);

const submitRes = await submitSession({
  request: post(
    'https://reward-play.pages.dev/api/games/session/submit',
    {
      sessionId: startJson.sessionId,
      gameId: 'tiny_kingdom',
      level: 1,
      mode: 'horror_v2',
      result: 'win',
      townHealthPct: 90,
      ordinaryKills: 5,
      durationMs: 35_000,
    },
    u1
  ),
  env,
});
assert.equal(submitRes.status, 200, 'session/submit must return 200');
const submitJson = await submitRes.json();
assert.equal(submitJson.creditedUnits, 0, 'horror_v2 victory does not double-pay bonus reward');

const doneRow = db.sqlite
  .prepare('SELECT status, result FROM game_sessions WHERE session_id = ?')
  .get(startJson.sessionId);
assert.equal(doneRow.status, 'completed', 'victory marks game_sessions.status = completed');
assert.equal(doneRow.result, 'win');

const progRow = db.sqlite
  .prepare("SELECT unlocked_level FROM game_progress WHERE telegram_id = ? AND game_id = 'tiny_kingdom'")
  .get('111000');
assert.equal(Number(progRow.unlocked_level), 2, 'game_progress.unlocked_level advances to 2');

// 4. Level 2 diamond claim succeeds after completing L1 (even with 0 L1 diamonds!)
const startL2 = await startSession({
  request: post(
    'https://reward-play.pages.dev/api/games/session/start',
    { gameId: 'tiny_kingdom', level: 2, mode: 'horror_v2' },
    u1
  ),
  env,
});
const l2Json = await startL2.json();
db.sqlite
  .prepare('UPDATE game_sessions SET started_at = ? WHERE session_id = ?')
  .run(Date.now() - 25_000, l2Json.sessionId);

const l2Claim = await claimDiamond({
  request: post(
    'https://reward-play.pages.dev/api/games/zombie/claim-diamond',
    { sessionId: l2Json.sessionId, levelNum: 2, diamondId: 'l2_dia_1' },
    u1
  ),
  env,
});
assert.equal(l2Claim.status, 200, 'L2 diamond claim succeeds after L1 victory');
const u1Bal = db.sqlite.prepare('SELECT balance FROM users WHERE telegram_id = ?').get('111000');
assert.equal(Number(u1Bal.balance), 1_000_000, 'User balance credited exactly 1 Diamond');

// 5. Existing legacy player with game_progress.unlocked_level = 3 (no claims, no completed sessions) is NOT blocked!
db.sqlite
  .prepare(
    `INSERT INTO game_progress (telegram_id, game_id, unlocked_level, updated_at)
     VALUES (?, 'tiny_kingdom', 3, ?)`
  )
  .run('222000', Date.now());

const startL3 = await startSession({
  request: post(
    'https://reward-play.pages.dev/api/games/session/start',
    { gameId: 'tiny_kingdom', level: 3, mode: 'horror_v2' },
    u2
  ),
  env,
});
const l3Json = await startL3.json();
db.sqlite
  .prepare('UPDATE game_sessions SET started_at = ? WHERE session_id = ?')
  .run(Date.now() - 25_000, l3Json.sessionId);

const l3Claim = await claimDiamond({
  request: post(
    'https://reward-play.pages.dev/api/games/zombie/claim-diamond',
    { sessionId: l3Json.sessionId, levelNum: 3, diamondId: 'l3_dia_1' },
    u2
  ),
  env,
});
assert.equal(l3Claim.status, 200, 'Legacy player with game_progress.unlocked_level=3 must NOT be LEVEL_LOCKED');

console.log('PASS zombie-real-schema-e2e (migrations 0001-0007, start -> audit -> submit completed -> L2 unlock -> legacy game_progress unlock)');
