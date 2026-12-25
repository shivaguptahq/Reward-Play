import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { creditUserBalance } from '../../../_lib/ledger.js';
import { toUnits } from '../../../_lib/units.js';
import { errorJson, json, readJsonBody } from '../../../_lib/response.js';

// Authoritative server allowlist of the 4 valid diamond IDs per level (Levels 1-15).
// The server decides the reward amount (always 1 Diamond = 1,000,000 micro-units) and never trusts browser counts.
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

const REWARD_UNITS = toUnits(1); // Fixed server-side: 1 Diamond per unique pickup
const MIN_ELAPSED_SEC_BY_SLOT = [4, 8, 12, 6]; // Rejects instant bot claims after session start

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) {
    return auth.response;
  }
  const db = auth.db;
  const telegramId = auth.tgUser.telegramId;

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
    return errorJson('INVALID_DIAMOND', 'Unknown diamond ID for this level.', 400);
  }
  if (!sessionId) {
    return errorJson('MISSING_SESSION', 'Valid game session required.', 400);
  }
  // Verify session exists, belongs to authenticated user, and matches game/level
  const sessionRow = await db
    .prepare(
      `SELECT id, game_id, level, started_at
       FROM game_sessions
       WHERE id = ? AND telegram_id = ?`
    )
    .bind(sessionId, telegramId)
    .first();

  if (!sessionRow || sessionRow.game_id !== 'tiny_kingdom' || Number(sessionRow.level) !== levelNum) {
    return errorJson('INVALID_SESSION', 'Game session does not match user or level.', 403);
  }

  // Reject impossible completion / pickup times
  const startedMs = Date.parse(sessionRow.started_at || '');
  if (Number.isFinite(startedMs)) {
    const elapsedSec = (Date.now() - startedMs) / 1000;
    if (elapsedSec < MIN_ELAPSED_SEC_BY_SLOT[slotIdx]) {
      return errorJson('TOO_FAST', 'Pickup occurred faster than physically possible.', 400);
    }
  }

  // Check if already claimed (fast path)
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

  const idempotencyKey = `zdc:${telegramId}:${levelNum}:${diamondId}`;
  const creditRes = await creditUserBalance(db, {
    telegramId,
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
    // Handle concurrent duplicate INSERT cleanly via UNIQUE/PRIMARY KEY constraint
    if (creditRes.error === 'DUPLICATE' || String(creditRes.message || '').includes('UNIQUE')) {
      return json({ ok: true, alreadyClaimed: true, credited: 0 });
    }
    return errorJson(creditRes.error || 'CREDIT_FAILED', 'Unable to credit diamond right now.', 500);
  }

  return json({
    ok: true,
    alreadyClaimed: false,
    credited: 1,
    balance: creditRes.balance,
    balanceUnits: creditRes.balanceUnits,
  });
}
