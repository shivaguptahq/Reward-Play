import { errorJson, json, readJsonBody } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import {
  MAX_TRANSFER_UNITS,
  MIN_TRANSFER_DIAMONDS,
  MIN_TRANSFER_UNITS,
  fromUnits,
  maskUniqueId,
  parseExactDiamondUnits,
} from '../../_lib/units.js';

const UNIQUE_ID_REGEX = /^\d{6,20}$/;
const IDEMPOTENCY_REGEX = /^[a-zA-Z0-9_.:-]{4,80}$/;

function parseStoredIdempotency(row) {
  if (!row || typeof row.response_json !== 'string') return null;
  try {
    return JSON.parse(row.response_json);
  } catch {
    return null;
  }
}

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const { db, tgUser } = auth;
  const now = Date.now();

  const rl = await checkRateLimit(db, `wallet_transfer:${tgUser.telegramId}`, 15, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many transfer attempts. Please wait a moment.');
  }

  const recipientUniqueId =
    typeof body.recipientUniqueId === 'string' ? body.recipientUniqueId.trim() : '';
  if (!UNIQUE_ID_REGEX.test(recipientUniqueId)) {
    return errorJson('INVALID_RECIPIENT', 'Enter a valid recipient Unique ID.', 400);
  }

  const headerIdem = context.request.headers.get('X-Idempotency-Key') || '';
  const rawIdem =
    typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
      ? body.idempotencyKey.trim()
      : headerIdem.trim();

  if (!IDEMPOTENCY_REGEX.test(rawIdem)) {
    return errorJson('MISSING_IDEMPOTENCY_KEY', 'Valid transfer idempotencyKey is required.', 400);
  }

  const amountUnits = parseExactDiamondUnits(body.amount);
  if (amountUnits === null) {
    return errorJson('INVALID_AMOUNT', 'Enter a valid transfer amount (up to 6 decimals).', 400);
  }
  if (amountUnits < MIN_TRANSFER_UNITS) {
    return errorJson(
      'BELOW_MINIMUM',
      `Minimum transfer amount is ${MIN_TRANSFER_DIAMONDS} Diamond.`,
      400
    );
  }
  if (amountUnits > MAX_TRANSFER_UNITS) {
    return errorJson('ABOVE_MAXIMUM', 'Transfer amount exceeds maximum allowed limit.', 400);
  }

  const storageIdemKey = `wallet_transfer:${tgUser.telegramId}:${rawIdem}`;
  const requestSignature = `${recipientUniqueId}:${amountUnits}`;

  const existingIdemRow = await db
    .prepare('SELECT response_json FROM idempotency_keys WHERE key = ? AND telegram_id = ? LIMIT 1')
    .bind(storageIdemKey, tgUser.telegramId)
    .first();

  if (existingIdemRow) {
    const parsed = parseStoredIdempotency(existingIdemRow);
    if (!parsed || parsed.requestSignature !== requestSignature) {
      return errorJson(
        'IDEMPOTENCY_CONFLICT',
        'Idempotency key was already used with a different transfer request.',
        409
      );
    }
    const freshSender = await db
      .prepare('SELECT balance FROM users WHERE telegram_id = ? LIMIT 1')
      .bind(tgUser.telegramId)
      .first();
    return json({
      ...parsed.payload,
      balance: fromUnits(freshSender?.balance ?? 0),
      balanceUnits: Number(freshSender?.balance ?? 0),
      idempotentReplay: true,
    });
  }

  const [senderRow, recipientRow] = await Promise.all([
    db
      .prepare('SELECT telegram_id, unique_id, first_name, balance FROM users WHERE telegram_id = ? LIMIT 1')
      .bind(tgUser.telegramId)
      .first(),
    db
      .prepare('SELECT telegram_id, unique_id, first_name FROM users WHERE unique_id = ? LIMIT 1')
      .bind(recipientUniqueId)
      .first(),
  ]);

  if (!senderRow) {
    return errorJson('SENDER_NOT_FOUND', 'Sender wallet not found.', 404);
  }
  if (!recipientRow) {
    return errorJson('RECIPIENT_NOT_FOUND', 'Recipient wallet ID does not exist.', 404);
  }
  if (String(recipientRow.telegram_id) === String(senderRow.telegram_id)) {
    return errorJson('SELF_TRANSFER', 'You cannot send diamonds to your own wallet.', 400);
  }
  if (Number(senderRow.balance || 0) < amountUnits) {
    return errorJson('INSUFFICIENT_BALANCE', 'Insufficient available balance.', 400);
  }

  const transferId = `TR${now.toString(36).toUpperCase()}${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const senderNickname =
    typeof senderRow.first_name === 'string' && senderRow.first_name.trim()
      ? senderRow.first_name.trim().slice(0, 40)
      : 'Miner';
  const recipientNickname =
    typeof recipientRow.first_name === 'string' && recipientRow.first_name.trim()
      ? recipientRow.first_name.trim().slice(0, 40)
      : 'Miner';
  const maskedRecipientId = maskUniqueId(recipientRow.unique_id);

  const responsePayload = {
    ok: true,
    transferId,
    amount: fromUnits(amountUnits),
    amountUnits,
    fee: 0,
    feeUnits: 0,
    totalDeducted: fromUnits(amountUnits),
    recipient: {
      nickname: recipientNickname,
      maskedUniqueId: maskedRecipientId,
    },
    createdAt: now,
  };

  const senderTxIdemKey = `transfer_out:${tgUser.telegramId}:${rawIdem}`;
  const recipientTxIdemKey = `transfer_in:${recipientRow.telegram_id}:${tgUser.telegramId}:${rawIdem}`;

  try {
    // Single atomic D1 batch: SQLite executes all 5 statements in one transaction.
    // Statement 1 & 2 insert into NOT NULL telegram_id via conditional joins/checks and UNIQUE idempotency keys,
    // guaranteeing that insufficient balance, missing recipient, self-transfer, or duplicate key aborts the entire batch.
    await db.batch([
      db
        .prepare(
          `INSERT INTO transactions (
            telegram_id, type, amount, description, source, session_key, idempotency_key
          ) VALUES (
            (
              SELECT s.telegram_id
              FROM users s
              JOIN users r ON r.unique_id = ?
              WHERE s.telegram_id = ?
                AND r.telegram_id != s.telegram_id
                AND s.balance >= ?
            ),
            'spend', ?, ?, 'transfer_out', ?, ?
          )`
        )
        .bind(
          recipientUniqueId,
          tgUser.telegramId,
          amountUnits,
          amountUnits,
          `Sent to ${recipientNickname}`,
          transferId,
          senderTxIdemKey
        ),
      db
        .prepare(
          `INSERT INTO transactions (
            telegram_id, type, amount, description, source, session_key, idempotency_key
          ) VALUES (
            (SELECT telegram_id FROM users WHERE unique_id = ? AND telegram_id != ?),
            'earn', ?, ?, 'transfer_in', ?, ?
          )`
        )
        .bind(
          recipientUniqueId,
          tgUser.telegramId,
          amountUnits,
          `Received from ${senderNickname}`,
          transferId,
          recipientTxIdemKey
        ),
      db
        .prepare(
          `UPDATE users
           SET balance = balance - ?, updated_at = CURRENT_TIMESTAMP
           WHERE telegram_id = ? AND balance >= ?`
        )
        .bind(amountUnits, tgUser.telegramId, amountUnits),
      db
        .prepare(
          `UPDATE users
           SET balance = balance + ?, updated_at = CURRENT_TIMESTAMP
           WHERE unique_id = ? AND telegram_id != ?`
        )
        .bind(amountUnits, recipientUniqueId, tgUser.telegramId),
      db
        .prepare(
          `INSERT INTO idempotency_keys (key, telegram_id, endpoint, response_json, created_at)
           VALUES (?, ?, '/api/wallet/transfer', ?, ?)`
        )
        .bind(
          storageIdemKey,
          tgUser.telegramId,
          JSON.stringify({ requestSignature, payload: responsePayload }),
          now
        ),
    ]);
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE')) {
      const replayRow = await db
        .prepare('SELECT response_json FROM idempotency_keys WHERE key = ? AND telegram_id = ? LIMIT 1')
        .bind(storageIdemKey, tgUser.telegramId)
        .first();
      const parsed = parseStoredIdempotency(replayRow);
      if (parsed && parsed.requestSignature === requestSignature) {
        const freshSender = await db
          .prepare('SELECT balance FROM users WHERE telegram_id = ? LIMIT 1')
          .bind(tgUser.telegramId)
          .first();
        return json({
          ...parsed.payload,
          balance: fromUnits(freshSender?.balance ?? 0),
          balanceUnits: Number(freshSender?.balance ?? 0),
          idempotentReplay: true,
        });
      }
      if (parsed) {
        return errorJson(
          'IDEMPOTENCY_CONFLICT',
          'Idempotency key was already used with a different transfer request.',
          409
        );
      }
      return errorJson('DUPLICATE_TRANSFER', 'Duplicate transfer request blocked.', 409);
    }
    if (msg.includes('NOT NULL')) {
      const checkRecip = await db
        .prepare('SELECT telegram_id FROM users WHERE unique_id = ? LIMIT 1')
        .bind(recipientUniqueId)
        .first();
      if (!checkRecip) {
        return errorJson('RECIPIENT_NOT_FOUND', 'Recipient wallet ID does not exist.', 404);
      }
      if (String(checkRecip.telegram_id) === String(tgUser.telegramId)) {
        return errorJson('SELF_TRANSFER', 'You cannot send diamonds to your own wallet.', 400);
      }
      return errorJson('INSUFFICIENT_BALANCE', 'Insufficient available balance.', 400);
    }
    return errorJson('TRANSFER_FAILED', 'Unable to complete transfer right now. Please try again.', 500);
  }

  const updatedSender = await db
    .prepare('SELECT balance FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(tgUser.telegramId)
    .first();

  return json({
    ...responsePayload,
    balance: fromUnits(updatedSender?.balance ?? 0),
    balanceUnits: Number(updatedSender?.balance ?? 0),
  });
}
