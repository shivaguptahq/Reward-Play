import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  QUIZ_CATEGORIES,
  QUIZ_DATA,
  QUIZ_DATA_VERSION,
  QUIZ_STORAGE_DATA_KEY,
  QUIZ_STORAGE_VERSION_KEY,
  ensureQuizDataInStorage,
  getQuizQuestionLookupMap,
} from '../src/games/brain-battle/data.js';
import { BUILTIN_QUIZ_BANK } from '../functions/_lib/quizBank.js';
import { settleVerifiedGameReward } from '../functions/_lib/gamePlatform.js';
import { onRequestPost as startQuizHandler } from '../functions/api/games/quiz/start.js';
import { onRequestPost as answerQuizHandler } from '../functions/api/games/quiz/answer.js';
import { onRequestPost as finishQuizHandler } from '../functions/api/games/quiz/finish.js';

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

// 1. Frontend data.js vs server quizBank 1-to-1 structural, ID & balance match
assert.equal(QUIZ_DATA_VERSION, 2, 'Expected bumped QUIZ_DATA_VERSION = 2');
assert.equal(QUIZ_DATA.length, 5, 'Expected 5 quiz categories');
assert.equal(BUILTIN_QUIZ_BANK.length, 150, 'Expected 150 server questions');

const serverById = new Map(BUILTIN_QUIZ_BANK.map((q) => [q.id, q]));
const clientIds = new Set();
const questionTextSeen = new Set();
const posCounts = [0, 0, 0, 0];

for (const cat of QUIZ_DATA) {
  assert(QUIZ_CATEGORIES.includes(cat.name), `Unexpected category ${cat.name}`);
  assert.equal(cat.questions.length, 30, `Expected 30 questions in ${cat.name}`);
  for (const q of cat.questions) {
    assert(!clientIds.has(q.id), `Duplicate client question id ${q.id}`);
    clientIds.add(q.id);
    const normText = q.text.trim().toLowerCase();
    assert(!questionTextSeen.has(normText), `Duplicate question text: ${q.text}`);
    questionTextSeen.add(normText);
    assert(!('correctId' in q), `correctId leaked into client question ${q.id}`);
    assert(!('correctAnswer' in q), `correctAnswer leaked into client question ${q.id}`);
    assert(!('answer' in q), `answer leaked into client question ${q.id}`);
    assert(!('explanation' in q), `explanation leaked into client question ${q.id}`);

    const srv = serverById.get(q.id);
    assert(srv, `Client ID ${q.id} missing on server`);
    assert.equal(srv.category, cat.name, `Category mismatch on ${q.id}`);
    assert.equal(srv.text, q.text, `Text mismatch on ${q.id}`);
    assert.equal(q.options.length, 4, `Expected 4 options on ${q.id}`);
    assert.equal(new Set(q.options).size, 4, `Duplicate options in ${q.id}`);
    assert.deepEqual([...q.options].sort(), [...srv.options].sort(), `Options mismatch on ${q.id}`);

    const srvAnsText = srv.options[srv.correctId];
    const posIdx = q.options.indexOf(srvAnsText);
    assert(posIdx >= 0 && posIdx < 4, `Server answer missing from data.js options on ${q.id}`);
    posCounts[posIdx] += 1;
  }
}
assert.equal(clientIds.size, serverById.size, 'Frontend/server question counts differ');
for (let i = 0; i < 4; i++) {
  assert(posCounts[i] >= 35 && posCounts[i] <= 40, `Unbalanced position ${i + 1}: ${posCounts[i]}`);
}

// 2. Versioned localStorage sync & fallback
const store = {};
let writes = 0;
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => {
    writes += 1;
    store[k] = String(v);
  },
  removeItem: (k) => {
    delete store[k];
  },
};

ensureQuizDataInStorage();
assert.equal(store[QUIZ_STORAGE_VERSION_KEY], String(QUIZ_DATA_VERSION));
assert.equal(JSON.parse(store[QUIZ_STORAGE_DATA_KEY]).length, 5);
assert.equal(writes, 2);

// Matching version must not rewrite localStorage
writes = 0;
ensureQuizDataInStorage();
assert.equal(writes, 0);

// Corrupted or wrong-version storage triggers repair (v1 -> v2)
store[QUIZ_STORAGE_VERSION_KEY] = '1';
ensureQuizDataInStorage();
assert.equal(store[QUIZ_STORAGE_VERSION_KEY], String(QUIZ_DATA_VERSION));
const lookupMap = getQuizQuestionLookupMap();
assert.equal(lookupMap.size, 150);

// Blocked storage falls back cleanly without throwing
globalThis.localStorage = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('blocked'); },
};
assert.equal(ensureQuizDataInStorage().length, 5);

// 3. Server start + single answer per question enforcement
const sessions = new Map();
const mockDb = {
  prepare(sql) {
    return {
      args: [],
      bind(...args) { this.args = args; return this; },
      async first() {
        if (sql.includes('FROM users WHERE')) {
          return {
            telegram_id: '777',
            unique_id: '1234567890',
            referral_code: 'REF777',
            username: 'quiztester',
            first_name: 'Quiz',
            balance: 0,
            bonus_balance: 0,
            music_enabled: 1,
            effects_enabled: 1,
            vibration_enabled: 1,
            sound_enabled: 1,
            notifications_enabled: 1,
          };
        }
        if (sql.includes('SELECT * FROM game_sessions WHERE session_id')) {
          return sessions.get(this.args[0]) || null;
        }
        if (sql.includes('MAX(quiz_seq)')) return { maxSeq: 0 };
        if (sql.includes('rate_limits')) return { count: 1 };
        return null;
      },
      async all() {
        return { results: [] };
      },
      async run() {
        if (sql.includes('INSERT INTO game_sessions')) {
          sessions.set(this.args[0], {
            session_id: this.args[0],
            telegram_id: this.args[1],
            game_id: 'brain_battle',
            status: 'active',
            started_at: this.args[3],
            mode: this.args[6],
            metrics_json: this.args[8],
          });
        } else if (sql.includes('UPDATE game_sessions SET metrics_json')) {
          const row = sessions.get(this.args[1]);
          if (row) row.metrics_json = this.args[0];
        }
        return { meta: { changes: 1 } };
      },
    };
  },
  async batch(stmts) {
    for (const s of stmts) await s.run();
    return [];
  },
};

const initData = await signInitData({ id: 777, username: 'quiztester', first_name: 'Quiz' });
const startRes = await startQuizHandler({
  env: { DB: mockDb, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/games/quiz/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
    body: JSON.stringify({ category: 'Science', mode: 'standard' }),
  }),
});
const startJson = await startRes.json();
assert.equal(startJson.ok, true);
assert.equal(startJson.questions, undefined, 'Built-in start response must return questionIds only');
assert.equal(startJson.questionIds.length, 10);
assert.equal(new Set(startJson.questionIds).size, 10, 'Expected 10 unique question IDs');
for (const qid of startJson.questionIds) {
  const localQ = lookupMap.get(qid);
  assert(localQ, `Missing question ${qid} in localStorage map`);
  assert.equal(localQ.category, 'Science');
}

// Submit Q0 via option text from localStorage/data.js + reject duplicate Q0 answer
const q0Id = startJson.questionIds[0];
const q0Server = serverById.get(q0Id);
const q0Local = lookupMap.get(q0Id);
const correctText = q0Server.options[q0Server.correctId];
assert(q0Local.options.includes(correctText), 'Correct option missing in local data.js options');

const ans1Res = await answerQuizHandler({
  env: { DB: mockDb, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/games/quiz/answer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
    body: JSON.stringify({
      sessionId: startJson.sessionId,
      questionIndex: 0,
      selectedOptionText: correctText,
    }),
  }),
});
const ans1Json = await ans1Res.json();
assert.equal(ans1Json.ok, true);
assert.equal(ans1Json.correct, true);
assert.equal(ans1Json.correctCount, 1);

const ans2Res = await answerQuizHandler({
  env: { DB: mockDb, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/games/quiz/answer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
    body: JSON.stringify({
      sessionId: startJson.sessionId,
      questionIndex: 0,
      selectedOption: 0,
    }),
  }),
});
assert.equal(ans2Res.status, 409, 'Expected 409 on duplicate answer submission');

// 3b. Daily cap & session limit enforcement even for double payouts
const capDb = {
  prepare(sql) {
    return {
      bind() { return this; },
      async first() {
        if (sql.includes('SELECT balance FROM users')) return { balance: 5000000 };
        return null;
      },
      async all() {
        if (sql.includes('FROM daily_counters')) {
          return {
            results: [
              { scope: 'global', diamonds_earned_units: 5000000, rewarded_sessions: 5, ad_counts_json: '{}' },
              { scope: 'brain_battle', diamonds_earned_units: 5000000, rewarded_sessions: 5, ad_counts_json: '{}' },
            ],
          };
        }
        return { results: [] };
      },
      async run() { return { meta: { changes: 1 } }; },
    };
  },
  async batch() { return []; },
};
const capRes = await settleVerifiedGameReward({
  db: capDb,
  telegramId: '777',
  gameId: 'brain_battle',
  sessionId: 'bb_cap_test',
  sessionRow: { level: 1 },
  configs: { global: { dailyDiamondCapUnits: 5000000 }, brain_battle: { dailyDiamondCapUnits: 5000000, dailySessionLimit: 5 } },
  progress: { starsByLevel: {}, clearedLevels: [], bestScore: 0 },
  evalRes: { won: true, score: 1000, stars: 3, baseRewardUnits: 4000000, exactDoublePayout: true, replayableReward: true },
  sourceType: 'game_session',
  sourceId: 'bb_cap_test',
  boosted: true,
});
assert.equal(capRes.creditedUnits, 0, 'Replay or double payout must credit 0 after daily cap reached');

// 3b-2. Preview must never promise x2 reward it cannot credit at daily cap / session limit
function makeFinishPreviewDb(countersList) {
  const activeMetrics = {
    questionIds: ['sc01', 'sc02'],
    questionDifficulties: ['easy', 'easy'],
    answers: [
      { index: 0, questionId: 'sc01', difficulty: 'easy', correct: true, tenthsEarned: 2, pointsEarned: 100 },
      { index: 1, questionId: 'sc02', difficulty: 'easy', correct: true, tenthsEarned: 2, pointsEarned: 100 },
    ],
    score: 200,
    correctCount: 2,
    baseTenths: 4,
    streak: 2,
    maxStreak: 2,
  };
  let status = 'active';
  return {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() {
          if (sql.includes('FROM users WHERE')) {
            return { telegram_id: '777', unique_id: '1234567890', referral_code: 'REF777', username: 'quiztester', first_name: 'Quiz', balance: 0 };
          }
          if (sql.includes('SELECT * FROM game_sessions')) {
            return { session_id: 'pv_1', telegram_id: '777', game_id: 'brain_battle', mode: 'standard', status, started_at: Date.now() - 20000, metrics_json: JSON.stringify(activeMetrics) };
          }
          return null;
        },
        async all() {
          if (sql.includes('FROM daily_counters')) return { results: countersList };
          return { results: [] };
        },
        async run() {
          if (sql.includes("status = 'previewing'")) {
            status = 'previewing';
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 1 } };
        },
      };
    },
    async batch() { return []; },
  };
}

// Case A: Session limit reached (5/5) -> preview earns 0 and hides x2
const prevFullRes = await finishQuizHandler({
  env: {
    DB: makeFinishPreviewDb([
      { scope: 'global', diamonds_earned_units: 2000000, rewarded_sessions: 5, ad_counts_json: '{}' },
      { scope: 'brain_battle', diamonds_earned_units: 2000000, rewarded_sessions: 5, ad_counts_json: '{}' },
    ]),
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
  },
  request: new Request('https://example.test/api/games/quiz/finish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
    body: JSON.stringify({ sessionId: 'pv_1', action: 'preview' }),
  }),
});
const prevFullJson = await prevFullRes.json();
assert.equal(prevFullJson.earnedTenths, 0);
assert.equal(prevFullJson.doubledAmount, 0);
assert.equal(prevFullJson.canDouble, false);

// Case B: Remaining daily room is 0.4 Diamonds and base earned >= 0.4 -> 1x=0.4, x2 cannot give extra -> canDouble=false
const prevTightRes = await finishQuizHandler({
  env: {
    DB: makeFinishPreviewDb([
      { scope: 'global', diamonds_earned_units: 4600000, rewarded_sessions: 3, ad_counts_json: '{}' },
      { scope: 'brain_battle', diamonds_earned_units: 4600000, rewarded_sessions: 3, ad_counts_json: '{}' },
    ]),
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
  },
  request: new Request('https://example.test/api/games/quiz/finish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
    body: JSON.stringify({ sessionId: 'pv_1', action: 'preview' }),
  }),
});
const prevTightJson = await prevTightRes.json();
assert.equal(prevTightJson.earnedTenths, 4);
assert.equal(prevTightJson.doubledAmount, 0.4);
assert.equal(prevTightJson.canDouble, false);

// 3c. Client live-mode hydration from localStorage matched to server questionIds
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};
globalThis.window = {
  location: { hash: '' },
  Telegram: { WebApp: { initData } },
};
const origFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  if (String(url).includes('/api/games/quiz/start')) {
    return new Response(
      JSON.stringify({ ok: true, sessionId: 'live_hydrate_1', category: 'Science', questionIds: startJson.questionIds }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  throw new Error(`Unexpected fetch ${url}`);
};
try {
  const { startQuizSession } = await import('../src/games/brain-battle/quizClient.js');
  const hydrated = await startQuizSession({ category: 'Science' });
  assert.equal(hydrated.questions.length, 10);
  assert.deepEqual(hydrated.questions.map((q) => q.id), startJson.questionIds);
  for (const q of hydrated.questions) {
    const storedQ = lookupMap.get(q.id);
    assert.equal(q.text, storedQ.text);
    assert.deepEqual([...q.options].sort(), [...storedQ.options].sort());
  }
} finally {
  globalThis.fetch = origFetch;
}

// 4. Built production bundle leak check (must contain ZERO server quiz answers/explanations)
const distAssetsDir = path.resolve('./dist/assets');
assert(fs.existsSync(distAssetsDir), 'Run npm run build before running bundle leak checks');
const jsFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
const bundleText = jsFiles.map((f) => fs.readFileSync(path.join(distAssetsDir, f), 'utf8')).join('\n');

assert(!bundleText.includes('QUIZ_DATA_PART_'), 'Server quizData array identifier found in dist bundle');
assert(!bundleText.includes('questionCorrectTexts'), 'Server answer map identifier found in dist bundle');
for (const q of BUILTIN_QUIZ_BANK) {
  assert(
    !bundleText.includes(q.explanation),
    `Server explanation for ${q.id} leaked into production bundle!`
  );
}

console.log(
  `ALL STAGE 2 CHECKS PASSED: 150 IDs matched, localStorage versioning verified, server 10-question uniqueness & 1-answer lock verified, and ${jsFiles.length} built JS bundles scanned with 0 leaked answers/explanations.`
);
