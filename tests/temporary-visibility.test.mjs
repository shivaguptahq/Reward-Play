import assert from 'node:assert/strict';
import {
  FEATURE_FLAGS,
  GAME_VISIBILITY,
  getVisibleGameIds,
  isGameVisible,
} from '../src/config/featureFlags.js';
import { MASTER_GAMES_CATALOG } from '../src/config/masterGames.js';
import { GAMES_CATALOG } from '../src/config/games.js';
import { onRequestGet as lobbyHandler } from '../functions/api/games/lobby.js';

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

// 1. Visibility flags & catalog checks
assert.equal(FEATURE_FLAGS.showLeaderboard, false);
assert.deepEqual(getVisibleGameIds().sort(), ['brain_battle', 'tiny_kingdom']);
assert.equal(isGameVisible('brain_battle'), true);
assert.equal(isGameVisible('tiny_kingdom'), true);
assert.equal(isGameVisible('territory_wars'), false);
assert.equal(isGameVisible('pizza_empire'), false);
assert.equal(isGameVisible('maze_escape'), false);

// Visible Home & Games catalogs show only 2 games: Brain Battle & Zombie Survival
assert.equal(GAMES_CATALOG.length, 2);
assert.deepEqual(
  GAMES_CATALOG.map((g) => ({ id: g.id, title: g.title, subtitle: g.subtitle })),
  [
    {
      id: 'brain_battle',
      title: 'Brain Battle',
      subtitle: 'Fast 10-question quiz with streaks and daily challenge.',
    },
    {
      id: 'tiny_kingdom',
      title: 'Zombie Survival',
      subtitle: 'Survive from Zombies',
    },
  ]
);

// Internal master catalog preserves all 5 games & internal IDs while flagging visibility
assert.equal(MASTER_GAMES_CATALOG.length, 5);
const visibleMaster = MASTER_GAMES_CATALOG.filter((g) => g.visible);
assert.equal(visibleMaster.length, 2);
assert.equal(visibleMaster[1].id, 'tiny_kingdom');
assert.equal(visibleMaster[1].title, 'Zombie Survival');
assert.equal(visibleMaster[1].description, 'Survive from Zombies');

// 2. HOT game query in lobby.js considers ONLY visible games
const sessions = [
  { game_id: 'territory_wars', started_at: 999999 },
  { game_id: 'territory_wars', started_at: 999998 },
  { game_id: 'territory_wars', started_at: 999997 },
  { game_id: 'tiny_kingdom', started_at: 5000 },
  { game_id: 'tiny_kingdom', started_at: 6000 },
  { game_id: 'brain_battle', started_at: 8000 },
];
const mockDb = {
  prepare(sql) {
    return {
      args: [],
      bind(...args) { this.args = args; return this; },
      async first() {
        if (sql.includes('COUNT(*) AS play_count')) {
          const allowed = new Set(this.args);
          assert(!allowed.has('territory_wars'), 'Hidden games must not be queried for HOT badge');
          const counts = {};
          for (const s of sessions) {
            if (!allowed.has(s.game_id)) continue;
            if (!counts[s.game_id]) counts[s.game_id] = { game_id: s.game_id, play_count: 0, last_played_at: 0 };
            counts[s.game_id].play_count += 1;
            counts[s.game_id].last_played_at = Math.max(counts[s.game_id].last_played_at, s.started_at);
          }
          const sorted = Object.values(counts).sort((a, b) => (b.play_count - a.play_count) || (b.last_played_at - a.last_played_at));
          return sorted[0] || null;
        }
        if (sql.includes('FROM users WHERE')) {
          return { telegram_id: '111', unique_id: '1234567890', referral_code: 'REF123', username: 't', first_name: 'T', balance: 0, bonus_balance: 0, music_enabled: 1, effects_enabled: 1, vibration_enabled: 1, sound_enabled: 1, notifications_enabled: 1 };
        }
        return { cnt: 0 };
      },
      async all() { return { results: [] }; },
    };
  },
};

const initData = await signInitData({ id: 111, username: 't', first_name: 'T' });
const lobbyRes = await lobbyHandler({
  env: { DB: mockDb, TELEGRAM_BOT_TOKEN: BOT_TOKEN },
  request: new Request('https://example.test/api/games/lobby', {
    headers: { 'X-Telegram-Init-Data': initData },
  }),
});
const lobbyJson = await lobbyRes.json();
assert.equal(lobbyJson.ok, true);
assert.equal(lobbyJson.hotGame.gameId, 'tiny_kingdom');
assert.equal(lobbyJson.hotGame.playCount, 2);

// 3. Demo mode HOT badge considers only visible games
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};
globalThis.window = { location: { hash: '' } };
const { fetchLobbyState, startGameSession } = await import('../src/services/gamePlatformClient.js');
await startGameSession({ gameId: 'pizza_empire' });
await startGameSession({ gameId: 'pizza_empire' });
const demoLobby1 = await fetchLobbyState();
assert.equal(demoLobby1.hotGame, null, 'Hidden games must not win Demo HOT badge');
await startGameSession({ gameId: 'brain_battle' });
const demoLobby2 = await fetchLobbyState();
assert.equal(demoLobby2.hotGame.gameId, 'brain_battle');

assert.equal(typeof GAME_VISIBILITY.territory_wars, 'boolean');
console.log('ALL TEMPORARY VISIBILITY & RENAME CHECKS PASSED');
