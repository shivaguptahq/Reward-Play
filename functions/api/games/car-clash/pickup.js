import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { creditUserBalance } from '../../../_lib/ledger.js';
import { checkRateLimit } from '../../../_lib/rateLimit.js';
import { errorJson, getServerDayString, json, readJsonBody } from '../../../_lib/response.js';
import { toUnits } from '../../../_lib/units.js';

const PICKUP_UNITS = toUnits(0.1); // Fixed server-side: 0.1 Diamond per pickup (1 tenth)
const DEFAULT_DAILY_TENTHS_CAP = 20; // Configurable via env.CAR_CLASH_DAILY_TENTHS_CAP (2.0 diamonds/day)
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_SESSION_AGE_MS = 30 * 60 * 1000;

function getDailyTenthsCap(env) {
  const n = Number(env?.CAR_CLASH_DAILY_TENTHS_CAP);
  return Number.isInteger(n) && n >= 1 && n <= 200 ? n : DEFAULT_DAILY_TENTHS_CAP;
}

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, env, tgUser } = auth;
  const telegramId = String(tgUser.telegramId);
  const nowMs = Date.now();

  const rl = await checkRateLimit(db, `car_clash_pickup:${telegramId}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS, nowMs, {
    failClosed: false,
  });
  if (!rl.allowed) {
    return errorJson('RATE_LIMITED', 'Too many pickup requests. Slow down.', 429);
  }

  let body;
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim().slice(0, 80) : '';
  const pickupId = typeof body?.pickupId === 'string' ? body.pickupId.trim().slice(0, 64) : '';
  if (!sessionId || !pickupId) {
    return errorJson('MISSING_FIELDS', 'sessionId and pickupId are required.', 400);
  }

  // Validate active session belongs to this user and game_id = 'car_clash'
  const sessionRow = await db
    .prepare(
      `SELECT session_id, telegram_id, game_id, status, started_at
       FROM game_sessions
       WHERE session_id = ?`
    )
    .bind(sessionId)
    .first();

  if (!sessionRow) {
    return errorJson('INVALID_SESSION', 'Game session not found.', 403);
  }
  if (String(sessionRow.telegram_id) !== telegramId) {
    return errorJson('SESSION_MISMATCH', 'Game session belongs to another user.', 403);
  }
  if (sessionRow.game_id !== 'car_clash') {
    return errorJson('SESSION_GAME_MISMATCH', 'Session is not for Car Clash.', 403);
  }
  if (sessionRow.status !== 'active') {
    return errorJson('SESSION_CLOSED', 'Game session is no longer active.', 403);
  }
  const startedMs = Number(sessionRow.started_at);
  if (!Number.isFinite(startedMs) || startedMs <= 0 || nowMs - startedMs > MAX_SESSION_AGE_MS) {
    return errorJson('SESSION_EXPIRED', 'Game session expired. Start a new run.', 403);
  }

  // Check daily cap in whole tenths via transactions table (no new migration required!)
  const dailyTenthsCap = getDailyTenthsCap(env);
  const dayUtc = getServerDayString(new Date(nowMs));
  const dayStartIso = `${dayUtc} 00:00:00`;
  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM transactions
       WHERE telegram_id = ? AND source = 'car_clash' AND created_at >= ?`
    )
    .bind(telegramId, dayStartIso)
    .first();
  if (Number(countRow?.cnt || 0) >= dailyTenthsCap) {
    return errorJson('DAILY_CAP_REACHED', `Daily Car Clash limit (${(dailyTenthsCap / 10).toFixed(1)} diamonds) reached.`, 429);
  }

  // Atomic ledger credit; idempotencyKey prevents double credit on retries
  const idempotencyKey = `cc:${telegramId}:${sessionId}:${pickupId}`;
  const creditRes = await creditUserBalance(db, {
    telegramId: tgUser.telegramId,
    amountUnits: PICKUP_UNITS,
    source: 'car_clash',
    description: 'Car Clash Diamond Pickup',
    idempotencyKey,
  });

  if (!creditRes.ok) {
    const msg = String(creditRes.message || creditRes.error || '');
    if (
      creditRes.error === 'DUPLICATE_CLAIM' ||
      creditRes.error === 'DUPLICATE' ||
      msg.includes('UNIQUE') ||
      msg.includes('PRIMARY KEY')
    ) {
      return json({ ok: true, alreadyClaimed: true, creditedTenths: 0 });
    }
    return errorJson(creditRes.error || 'CREDIT_FAILED', 'Unable to credit pickup right now.', 500);
  }

  return json({
    ok: true,
    alreadyClaimed: false,
    creditedTenths: 1,
    dailyTenthsRemaining: Math.max(0, dailyTenthsCap - Number(countRow?.cnt || 0) - 1),
    balance: creditRes.balance,
    balanceUnits: creditRes.balanceUnits,
  });
}
