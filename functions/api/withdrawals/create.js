import { errorJson, json, readJsonBody } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import {
  DIAMONDS_PER_UNIT,
  MAX_WITHDRAW,
  MIN_WITHDRAW,
  RUPEES_PER_UNIT,
  fromUnits,
  toUnits,
} from '../../_lib/units.js';

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const method = typeof body.method === 'string' ? body.method.trim().toLowerCase() : '';
  const destination =
    typeof body.destination === 'string' ? body.destination.trim().slice(0, 120) : '';
  const diamonds = Number(body.diamonds);

  if (!['upi', 'paypal', 'playstore'].includes(method)) {
    return errorJson('INVALID_METHOD', 'Unsupported withdrawal method.', 400);
  }
  if (!Number.isInteger(diamonds) || diamonds < MIN_WITHDRAW || diamonds > MAX_WITHDRAW) {
    return errorJson(
      'INVALID_AMOUNT',
      `Withdrawal must be an integer between ${MIN_WITHDRAW} and ${MAX_WITHDRAW} Diamonds.`,
      400
    );
  }
  if (method === 'upi' && !UPI_REGEX.test(destination)) {
    return errorJson('INVALID_DESTINATION', 'Invalid UPI ID format.', 400);
  }
  if (method === 'paypal' && !EMAIL_REGEX.test(destination)) {
    return errorJson('INVALID_DESTINATION', 'Invalid PayPal email address.', 400);
  }

  const { db, tgUser } = auth;
  const now = Date.now();

  const rl = await checkRateLimit(db, `withdraw:${tgUser.telegramId}`, 5, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many withdrawal attempts. Please wait a minute.');
  }

  const amountUnits = toUnits(diamonds);
  const rupees = Number(((diamonds / DIAMONDS_PER_UNIT) * RUPEES_PER_UNIT).toFixed(2));
  const idempotencyKey =
    typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
      ? `wd:${tgUser.telegramId}:${body.idempotencyKey.trim().slice(0, 64)}`
      : null;

  const recordId = `wd_${now}_${crypto.randomUUID().slice(0, 8)}`;
  const methodLabel =
    method === 'upi' ? 'UPI' : method === 'paypal' ? 'PayPal' : 'Play Store';

  // Single atomic batch: if idempotency_key is duplicated (UNIQUE) OR balance < amountUnits
  // (scalar subquery returns NULL -> NOT NULL fails), SQLite/D1 rolls back the entire batch.
  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO transactions (telegram_id, type, amount, description, source, session_key, idempotency_key)
           VALUES (
             (SELECT telegram_id FROM users WHERE telegram_id = ? AND balance >= ?),
             'spend', ?, ?, 'withdraw', ?, ?
           )`
        )
        .bind(
          tgUser.telegramId,
          amountUnits,
          amountUnits,
          `${methodLabel} Withdrawal (Pending)`,
          recordId,
          idempotencyKey
        ),
      db
        .prepare(
          `INSERT INTO withdrawals (id, telegram_id, method, destination, amount_units, diamonds, rupees, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
        )
        .bind(
          recordId,
          tgUser.telegramId,
          method,
          method === 'playstore' ? '' : destination,
          amountUnits,
          diamonds,
          rupees,
          now
        ),
      db
        .prepare(
          `UPDATE users
           SET balance = balance - ?, updated_at = CURRENT_TIMESTAMP
           WHERE telegram_id = ? AND balance >= ?`
        )
        .bind(amountUnits, tgUser.telegramId, amountUnits),
    ]);
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') && idempotencyKey) {
      return errorJson('DUPLICATE_WITHDRAWAL', 'Duplicate withdrawal submission prevented.', 409);
    }
    if (msg.includes('NOT NULL')) {
      return errorJson('INSUFFICIENT_BALANCE', 'Insufficient balance', 400);
    }
    throw err;
  }

  const userRow = await db
    .prepare('SELECT balance FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(tgUser.telegramId)
    .first();

  return json({
    ok: true,
    record: {
      id: recordId,
      method,
      destination: method === 'playstore' ? '' : destination,
      diamonds,
      rupees,
      status: 'pending',
      createdAt: now,
    },
    balance: fromUnits(userRow?.balance || 0),
    balanceUnits: Number(userRow?.balance || 0),
  });
}
