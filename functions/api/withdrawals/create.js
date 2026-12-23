import { errorJson, json, readJsonBody } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import {
  MAX_WITHDRAW,
  MIN_WITHDRAW,
  computeWithdrawalRupees,
  fromUnits,
  toUnits,
} from '../../_lib/units.js';
import {
  EMAIL_REGEX,
  UPI_REGEX,
  serializeWithdrawalForUser,
  validateBankDetailsInput,
} from '../../_lib/withdrawals.js';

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

  if (!['upi', 'paypal', 'bank'].includes(method)) {
    return errorJson('INVALID_METHOD', 'Unsupported withdrawal method.', 400);
  }
  if (!Number.isInteger(diamonds) || diamonds < MIN_WITHDRAW || diamonds > MAX_WITHDRAW) {
    return errorJson(
      'INVALID_AMOUNT',
      `Withdrawal must be an integer between ${MIN_WITHDRAW} and ${MAX_WITHDRAW} Diamonds.`,
      400
    );
  }

  let storedDestination = destination;
  if (method === 'upi') {
    if (!UPI_REGEX.test(destination)) {
      return errorJson('INVALID_DESTINATION', 'Invalid UPI ID format.', 400);
    }
  } else if (method === 'paypal') {
    if (!EMAIL_REGEX.test(destination)) {
      return errorJson('INVALID_DESTINATION', 'Invalid PayPal email address.', 400);
    }
  } else if (method === 'bank') {
    const bankCheck = validateBankDetailsInput(body.bankDetails);
    if (!bankCheck.ok) {
      return errorJson(bankCheck.error, bankCheck.message, 400);
    }
    storedDestination = bankCheck.storedDestination;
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
  const rupees = computeWithdrawalRupees(diamonds);
  const idempotencyKey =
    typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
      ? `wd:${tgUser.telegramId}:${body.idempotencyKey.trim().slice(0, 64)}`
      : null;

  const recordId = `wd_${now}_${crypto.randomUUID().slice(0, 8)}`;
  const methodLabel =
    method === 'upi' ? 'UPI' : method === 'paypal' ? 'PayPal' : 'Bank Transfer';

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
          storedDestination,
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
    record: serializeWithdrawalForUser({
      id: recordId,
      method,
      destination: storedDestination,
      amount_units: amountUnits,
      diamonds,
      rupees,
      status: 'pending',
      admin_note: null,
      created_at: now,
      reviewed_at: null,
    }),
    balance: fromUnits(userRow?.balance || 0),
    balanceUnits: Number(userRow?.balance || 0),
  });
}
