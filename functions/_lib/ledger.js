import { DAILY_LIMIT_UNITS, fromUnits } from './units.js';
import { getUtcDayString } from './response.js';

/**
 * Reads user's daily reward earned today for daily-capped sources (e.g., generic 'game' if any).
 * Note: 'checkin', 'spin', 'snake', 'task', 'ad', 'mining' follow the existing app rules.
 */
export async function getDailyCappedEarnedUnits(db, telegramId, todayStr = getUtcDayString()) {
  const startIso = `${todayStr} 00:00:00`;
  const row = await db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE telegram_id = ? AND type = 'earn'
         AND source NOT IN ('checkin', 'spin', 'snake', 'task', 'ad', 'mining', 'admin')
         AND created_at >= ?`
    )
    .bind(telegramId, startIso)
    .first();
  return Number(row?.total || 0);
}

/**
 * Builds the atomic D1 statements for crediting balance and recording the transaction.
 */
export function buildCreditStatements(
  db,
  {
    telegramId,
    amountUnits,
    source = 'system',
    description = 'Reward',
    idempotencyKey = null,
    sessionKey = null,
  }
) {
  return [
    db
      .prepare(
        `INSERT INTO transactions (telegram_id, type, amount, description, source, session_key, idempotency_key)
         VALUES (?, 'earn', ?, ?, ?, ?, ?)`
      )
      .bind(telegramId, amountUnits, description, source, sessionKey, idempotencyKey),
    db
      .prepare(
        `UPDATE users
         SET balance = balance + ?, updated_at = CURRENT_TIMESTAMP
         WHERE telegram_id = ?`
      )
      .bind(amountUnits, telegramId),
  ];
}

/**
 * Atomically credits user balance and inserts a ledger transaction using D1 batch + idempotency_key.
 */
export async function creditUserBalance(
  db,
  {
    telegramId,
    amountUnits,
    source = 'system',
    description = 'Reward',
    idempotencyKey = null,
    sessionKey = null,
    bypassDailyLimit = true,
    extraStatements = [],
  }
) {
  if (!Number.isInteger(amountUnits) || amountUnits <= 0) {
    return { ok: false, error: 'INVALID_AMOUNT' };
  }

  let finalUnits = amountUnits;
  if (!bypassDailyLimit) {
    const already = await getDailyCappedEarnedUnits(db, telegramId);
    const remaining = Math.max(0, DAILY_LIMIT_UNITS - already);
    if (remaining <= 0) {
      return { ok: false, error: 'DAILY_LIMIT_REACHED' };
    }
    finalUnits = Math.min(amountUnits, remaining);
  }

  const statements = [
    ...extraStatements,
    ...buildCreditStatements(db, {
      telegramId,
      amountUnits: finalUnits,
      source,
      description,
      idempotencyKey,
      sessionKey,
    }),
  ];

  try {
    await db.batch(statements);
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE')) {
      return { ok: false, error: 'DUPLICATE_CLAIM' };
    }
    throw err;
  }

  const updated = await db
    .prepare('SELECT balance, coins FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(telegramId)
    .first();

  return {
    ok: true,
    creditedUnits: finalUnits,
    credited: fromUnits(finalUnits),
    balanceUnits: Number(updated?.balance || 0),
    balance: fromUnits(updated?.balance || 0),
    coinsUnits: Number(updated?.coins || 0),
    coins: fromUnits(updated?.coins || 0),
  };
}

/**
 * Atomically debits user balance and inserts the spend ledger row in a SINGLE D1 batch.
 * Uses NOT NULL violation on transactions.telegram_id when balance < amountUnits so SQLite/D1
 * rolls back the entire transaction automatically on insufficient funds or duplicate idempotency_key.
 */
export async function debitUserBalance(
  db,
  {
    telegramId,
    amountUnits,
    source = 'spend',
    description = 'Spend',
    idempotencyKey = null,
    sessionKey = null,
    extraStatements = [],
  }
) {
  if (!Number.isInteger(amountUnits) || amountUnits <= 0) {
    return { ok: false, error: 'INVALID_AMOUNT' };
  }

  const statements = [
    db
      .prepare(
        `INSERT INTO transactions (telegram_id, type, amount, description, source, session_key, idempotency_key)
         VALUES (
           (SELECT telegram_id FROM users WHERE telegram_id = ? AND balance >= ?),
           'spend', ?, ?, ?, ?, ?
         )`
      )
      .bind(telegramId, amountUnits, amountUnits, description, source, sessionKey, idempotencyKey),
    db
      .prepare(
        `UPDATE users
         SET balance = balance - ?, updated_at = CURRENT_TIMESTAMP
         WHERE telegram_id = ? AND balance >= ?`
      )
      .bind(amountUnits, telegramId, amountUnits),
    ...extraStatements,
  ];

  try {
    await db.batch(statements);
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('NOT NULL')) {
      return { ok: false, error: 'INSUFFICIENT_BALANCE' };
    }
    if (msg.includes('UNIQUE') && idempotencyKey) {
      return { ok: false, error: 'DUPLICATE_DEBIT' };
    }
    throw err;
  }

  const updated = await db
    .prepare('SELECT balance, coins FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(telegramId)
    .first();

  return {
    ok: true,
    debitedUnits: amountUnits,
    debited: fromUnits(amountUnits),
    balanceUnits: Number(updated?.balance || 0),
    balance: fromUnits(updated?.balance || 0),
    coinsUnits: Number(updated?.coins || 0),
    coins: fromUnits(updated?.coins || 0),
  };
}

export function serializeTransaction(row) {
  return {
    id: row.id,
    telegramId: row.telegram_id,
    type: row.type,
    amount: fromUnits(row.amount),
    amountUnits: Number(row.amount || 0),
    desc: row.description || '',
    source: row.source || 'system',
    sessionKey: row.session_key || null,
    date: row.created_at,
  };
}
