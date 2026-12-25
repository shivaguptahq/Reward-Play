import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { onRequestPost as quizStart } from '../functions/api/games/quiz/start.js';
import { onRequestPost as quizAnswer } from '../functions/api/games/quiz/answer.js';

const BOT_TOKEN = '123456:QUIZ_OPT_ID_TEST_TOKEN';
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

sqlite.prepare('INSERT INTO users (telegram_id, unique_id, username, first_name, balance) VALUES (?, ?, ?, ?, ?)').run('555123', '5000000001', 'quizzer', 'Quizzer', 0);
const u1 = makeInitData({ id: 555123, first_name: 'Quizzer' });
const env = { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN };
const post = (url, body) =>
  new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': u1 },
    body: JSON.stringify(body),
  });

// 1. Start quiz -> returns 10 questions with 4 unique stable option IDs each
const startRes = await quizStart({
  request: post('https://reward-play.pages.dev/api/games/quiz/start', { category: 'General', mode: 'standard' }),
  env,
});
assert.equal(startRes.status, 200);
const started = await startRes.json();
assert.equal(started.questionIds.length, 10);
assert.equal(started.questionOptionIds.length, 10);
for (let i = 0; i < 10; i++) {
  assert.equal(started.questionOptionIds[i].length, 4);
  assert.equal(new Set(started.questionOptionIds[i]).size, 4, 'option IDs must be unique per question');
}

// Read authoritative server metrics for Q0 to test shuffled-index grading
const sessRow = sqlite.prepare('SELECT metrics_json FROM game_sessions WHERE session_id = ?').get(started.sessionId);
const metrics = JSON.parse(sessRow.metrics_json);
const q0CorrectOptId = metrics.questionCorrectOptionIds[0];
const q0CorrectIdx = metrics.questionCorrectIds[0];
// Pass a deliberately wrong shuffled array index while passing the real stable option ID!
const fakeShuffledIdx = (q0CorrectIdx + 2) % 4;

const ansRes = await quizAnswer({
  request: post('https://reward-play.pages.dev/api/games/quiz/answer', {
    sessionId: started.sessionId,
    questionIndex: 0,
    selectedOption: fakeShuffledIdx,
    selectedOptionId: q0CorrectOptId,
    timedOut: false,
  }),
  env,
});
assert.equal(ansRes.status, 200);
const ansJson = await ansRes.json();
assert.equal(ansJson.correct, true, 'server must grade by stable selectedOptionId even when array index is shuffled');
assert.equal(ansJson.correctOptionId, q0CorrectOptId, 'response must return stable correctOptionId');

// 2. Duplicate answer for Q0 rejected with 409
const dupRes = await quizAnswer({
  request: post('https://reward-play.pages.dev/api/games/quiz/answer', {
    sessionId: started.sessionId,
    questionIndex: 0,
    selectedOptionId: q0CorrectOptId,
    timedOut: false,
  }),
  env,
});
assert.equal(dupRes.status, 409);

// 3. Invalid foreign option ID rejected with 400
const badOpt = await quizAnswer({
  request: post('https://reward-play.pages.dev/api/games/quiz/answer', {
    sessionId: started.sessionId,
    questionIndex: 1,
    selectedOptionId: 'fake_option_id_999',
    timedOut: false,
  }),
  env,
});
assert.equal(badOpt.status, 400);

console.log('PASS brain-battle-option-ids (stable server option IDs, shuffled index immunity, duplicate 409, invalid ID 400)');
