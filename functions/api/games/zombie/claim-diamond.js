import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { creditUserBalance } from '../../../_lib/ledger.js';
import { checkRateLimit } from '../../../_lib/rateLimit.js';
import { toUnits } from '../../../_lib/units.js';
import { errorJson, json, readJsonBody } from '../../../_lib/response.js';

// Authoritative server allowlist of the 4 valid diamond IDs per level (Levels 1-15).
// The server decides the reward amount (always 1 Diamond = 1,000,000 micro-units) and never trusts browser counts or time.
const DIAMOND_ALLOWLIST = {
  1: ['v3_dia_1', 'v3_dia_2', 'v3_dia_3', 'v3_dia_hidden'],
  2: ['l2_dia_1', 'l2_dia_2', 'l2_dia_3', 'l2_dia_hidden'],
  3: ['l3_dia_1', 'l3_dia_2', 'l3_dia_3', 'l3_dia_hidden'],
  4: ['l4_dia_1', 'l4_dia_2', 'l4_dia_3', 'l4_dia_hidden'],
  5: ['l5_dia_1', 'l5_dia_2', 'l5_dia_3', 'l5_dia_hidden'],
  6: ['l6_dia_1', 'l6_dia_2', 'l6_dia_3', 'l6_dia_hidden'],
  7: ['l7_dia_1', 'l7_dia_2', 'l7_dia_3', 'l7_dia_hidden'],
  8: ['l8_dia_1', 'l8_dia_2', 'l8_dia_3', 'l8_dia_hidden'],
  9: ['l9_dia_1', 'l9_dia_2', 'l9_dia_3', 'l9_dia_hidden'],
  10: ['l10_dia_1', 'l10_dia_2', 'l10_dia_3', 'l10_dia_hidden'],
  11: ['l11_dia_1', 'l11_dia_2', 'l11_dia_3', 'l11_dia_hidden'],
  12: ['l12_dia_1', 'l12_dia_2', 'l12_dia_3', 'l12_dia_hidden'],
  13: ['l13_dia_1', 'l13_dia_2', 'l13_dia_3', 'l13_dia_hidden'],
  14: ['l14_dia_1', 'l14_dia_2', 'l14_dia_3', 'l14_dia_hidden'],
  15: ['l15_dia_1', 'l15_dia_2', 'l15_dia_3', 'l15_dia_hidden'],
};

// Realistic minimum seconds from session start (server clock) based on diamond X positions / 185 px/s hero speed.
// Slot indices correspond to DIAMOND_ALLOWLIST[level]: [dia_1, dia_2, dia_3, dia_hidden].
const MIN_ELAPSED_SEC_BY_SLOT = [6, 11, 18, 12];
const REWARD_UNITS = toUnits(1); // Fixed server-side: 1 Diamond per unique pickup
const MAX_SESSION_AGE_MS = 10 * 60 * 1000; // 10 minutes
const DEFAULT_DAILY_DIAMOND_CAP = 12; // Configurable via env.ZOMBIE_DAILY_DIAMOND_CAP (3 full levels/day)
const RATE_LIMIT_MAX = 12; // max 12 claim attempts per minute per user
const RATE_LIMIT_WINDOW_MS = 60 * 1000;

async function logSuspicious(db, { telegramId, sessionId, levelNum, diamondId, reason, elapsedSec = null }) {
  console.warn('[zombie-claim-audit]', JSON.stringify({ telegramId, sessionId, levelNum, diamondId, reason, elapsedSec }));
  try {
    await db
      .prepare(
        `INSERT INTO zombie_claim_audit (telegram_id, session_id, level_num, diamond_id, reason, elapsed_sec, created_at_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(String(telegramId), sessionId || null, levelNum || null, diamondId || null, reason, elapsedSec, Date.now())
      .run();
  } catch {
    // Best-effort audit log; must never crash if migration 0007 has not been run yet
  }
}

function getDailyCap(env) {
  const n = Number(env?.ZOMBIE_DAILY_DIAMOND_CAP);
  return Number.isInteger(n) && n >= 1 && n <= 60 ? n : DEFAULT_DAILY_DIAMOND_CAP;
}

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const db = auth.db;
  const env = auth.env;
  const telegramId = String(auth.tgUser.telegramId);
  const nowMs = Date.now();

  // Rate limit per authenticated user
  const rl = await checkRateLimit(db, `zombie_claim:${telegramId}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS, nowMs, {
    failClosed: false,
  });
  if (!rl.allowed) {
    return errorJson('RATE_LIMITED', 'Too many diamond claim requests. Please wait a moment.', 429);
  }

  let body;
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_JSON', 'Invalid request payload.', 400);
  }

  const levelNum = Number(body.levelNum);
  const diamondId = typeof body.diamondId === 'string' ? body.diamondId.trim() : '';
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';

  if (!Number.isInteger(levelNum) || levelNum < 1 || levelNum > 15) {
    return errorJson('INVALID_LEVEL', 'Level must be between 1 and 15.', 400);
  }
  const allowedIds = DIAMOND_ALLOWLIST[levelNum] || [];
  const slotIdx = allowedIds.indexOf(diamondId);
  if (slotIdx < 0) {
    await logSuspicious(db, { telegramId, sessionId, levelNum, diamondId, reason: 'INVALID_DIAMOND_ID' });
    return errorJson('INVALID_DIAMOND', 'Unknown diamond ID for this level.', 400);
  }
  if (!sessionId) {
    return errorJson('MISSING_SESSION', 'Valid game session required.', 400);
  }

  // 1. Verify active session exists, belongs to this user, and matches game_id + level
  // Exact column names from 0004_redesign_additive.sql + 0005_master_games_platform.sql:
  //   session_id (TEXT PK), telegram_id (TEXT), game_id (TEXT), level (INTEGER), status (TEXT), started_at (INTEGER ms)
  const sessionRow = await db
    .prepare(
      `SELECT session_id, telegram_id, game_id, level, status, started_at
       FROM game_sessions
       WHERE session_id = ?`
    )
    .bind(sessionId)
    .first();

  if (!sessionRow) {
    await logSuspicious(db, { telegramId, sessionId, levelNum, diamondId, reason: 'FAKE_SESSION' });
    return errorJson('INVALID_SESSION', 'Game session not found.', 403);
  }
  if (String(sessionRow.telegram_id) !== telegramId) {
    await logSuspicious(db, { telegramId, sessionId, levelNum, diamondId, reason: 'OTHER_USERS_SESSION' });
    return errorJson('FORBIDDEN_SESSION', 'Game session belongs to another user.', 403);
  }
  if (sessionRow.game_id !== 'tiny_kingdom' || Number(sessionRow.level) !== levelNum) {
    await logSuspicious(db, { telegramId, sessionId, levelNum, diamondId, reason: 'SESSION_LEVEL_MISMATCH' });
    return errorJson('INVALID_SESSION', 'Game session does not match this game or level.', 403);
  }
  if (sessionRow.status !== 'active') {
    await logSuspicious(db, { telegramId, sessionId, levelNum, diamondId, reason: 'SESSION_NOT_ACTIVE' });
    return errorJson('SESSION_CLOSED', 'Game session is no longer active.', 403);
  }

  // 2. Session expiry (server clock only!)
  const startedMs = Number(sessionRow.started_at);
  if (!Number.isFinite(startedMs) || startedMs <= 0) {
    return errorJson('INVALID_SESSION', 'Game session timestamp invalid.', 403);
  }
  const ageMs = nowMs - startedMs;
  if (ageMs > MAX_SESSION_AGE_MS) {
    await logSuspicious(db, {
      telegramId,
      sessionId,
      levelNum,
      diamondId,
      reason: 'SESSION_EXPIRED',
      elapsedSec: Math.round(ageMs / 1000),
    });
    return errorJson('SESSION_EXPIRED', 'Game session expired. Start a new run.', 403);
  }

  // 3. Minimum elapsed time check for this specific diamond position
  const elapsedSec = ageMs / 1000;
  const minSec = MIN_ELAPSED_SEC_BY_SLOT[slotIdx];
  if (elapsedSec < minSec) {
    await logSuspicious(db, {
      telegramId,
      sessionId,
      levelNum,
      diamondId,
      reason: 'TOO_EARLY',
      elapsedSec: Math.round(elapsedSec * 10) / 10,
    });
    return errorJson('TOO_FAST', 'Pickup occurred faster than physically possible.', 400);
  }

  // 4. Server-side locked-level check (Level 1 always unlocked; Level N requires prior claim, completed session, or unlocked game_progress)
  if (levelNum > 1) {
    const prevProgress = await db
      .prepare(
        `SELECT 1 AS ok FROM zombie_diamond_claims
         WHERE telegram_id = ? AND level_num >= ?
         LIMIT 1`
      )
      .bind(telegramId, levelNum - 1)
      .first();
    const prevSession = !prevProgress
      ? await db
          .prepare(
            `SELECT 1 AS ok FROM game_sessions
             WHERE telegram_id = ? AND game_id = 'tiny_kingdom' AND level >= ? AND status = 'completed'
             LIMIT 1`
          )
          .bind(telegramId, levelNum - 1)
          .first()
      : prevProgress;
    const savedProgress = !prevProgress && !prevSession
      ? await db
          .prepare(
            `SELECT 1 AS ok FROM game_progress
             WHERE telegram_id = ? AND game_id = 'tiny_kingdom' AND unlocked_level >= ?
             LIMIT 1`
          )
          .bind(telegramId, levelNum)
          .first()
      : prevProgress || prevSession;
    if (!prevProgress && !prevSession && !savedProgress) {
      await logSuspicious(db, { telegramId, sessionId, levelNum, diamondId, reason: 'LOCKED_LEVEL' });
      return errorJson('LEVEL_LOCKED', `Complete Level ${levelNum - 1} first.`, 403);
    }
  }

  // 5. Fast-path duplicate check (one-time credit per diamond per user)
  const existing = await db
    .prepare(
      `SELECT 1 AS found FROM zombie_diamond_claims
       WHERE telegram_id = ? AND level_num = ? AND diamond_id = ?`
    )
    .bind(telegramId, levelNum, diamondId)
    .first();

  if (existing) {
    return json({ ok: true, alreadyClaimed: true, credited: 0 });
  }

  // 6. Configurable daily cap per user (UTC day)
  const dailyCap = getDailyCap(env);
  const dayStartIso = `${new Date(nowMs).toISOString().slice(0, 10)} 00:00:00`;
  const todayRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM zombie_diamond_claims
       WHERE telegram_id = ? AND created_at >= ?`
    )
    .bind(telegramId, dayStartIso)
    .first();
  if (Number(todayRow?.cnt || 0) >= dailyCap) {
    return errorJson('DAILY_CAP_REACHED', `Daily Zombie Survival limit (${dailyCap} diamonds) reached.`, 429);
  }

  // 7. Atomic D1 batch credit (PRIMARY KEY + idempotencyKey guarantee single credit under parallel requests!)
  const idempotencyKey = `zdc:${telegramId}:${levelNum}:${diamondId}`;
  const creditRes = await creditUserBalance(db, {
    telegramId: auth.tgUser.telegramId,
    amountUnits: REWARD_UNITS,
    source: 'zombie_survival',
    description: `Zombie Survival L${levelNum} Diamond`,
    idempotencyKey,
    sessionKey: sessionId,
    bypassDailyLimit: true,
    extraStatements: [
      db
        .prepare(
          `INSERT INTO zombie_diamond_claims (telegram_id, level_num, diamond_id, session_id, credited_units)
           VALUES (?, ?, ?, ?, ?)`
        )
        .bind(telegramId, levelNum, diamondId, sessionId, REWARD_UNITS),
    ],
  });

  if (!creditRes.ok) {
    const msg = String(creditRes.message || creditRes.error || '');
    if (creditRes.error === 'DUPLICATE' || msg.includes('UNIQUE') || msg.includes('PRIMARY KEY')) {
      return json({ ok: true, alreadyClaimed: true, credited: 0 });
    }
    return errorJson(creditRes.error || 'CREDIT_FAILED', 'Unable to credit diamond right now.', 500);
  }

  return json({
    ok: true,
    alreadyClaimed: false,
    credited: 1,
    dailyRemaining: Math.max(0, dailyCap - Number(todayRow?.cnt || 0) - 1),
    balance: creditRes.balance,
    balanceUnits: creditRes.balanceUnits,
  });
}
