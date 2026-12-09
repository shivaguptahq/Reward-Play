import { errorJson, json, readJsonBody } from '../../_lib/response.js';
import { requireAdminRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { fromUnits } from '../../_lib/units.js';

export async function onRequestGet(context) {
  const auth = await requireAdminRequest(context);
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit(auth.db, `admin_read:${auth.tgUser.telegramId}`, 60, 60_000, Date.now(), {
    failClosed: true,
  });
  if (!rl.allowed) return rateLimitErrorResponse(rl);

  const url = new URL(context.request.url);
  const statusFilter = (url.searchParams.get('status') || '').trim().toLowerCase();
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '25', 10) || 25));
  const offset = (page - 1) * limit;

  const { db } = auth;
  const hasFilter = ['pending', 'approved', 'rejected', 'paid'].includes(statusFilter);

  const [rowsRes, countRow] = await Promise.all([
    hasFilter
      ? db
          .prepare(
            `SELECT w.*, u.username, u.first_name, u.unique_id
             FROM withdrawals w
             LEFT JOIN users u ON u.telegram_id = w.telegram_id
             WHERE w.status = ?
             ORDER BY w.created_at DESC LIMIT ? OFFSET ?`
          )
          .bind(statusFilter, limit, offset)
          .all()
      : db
          .prepare(
            `SELECT w.*, u.username, u.first_name, u.unique_id
             FROM withdrawals w
             LEFT JOIN users u ON u.telegram_id = w.telegram_id
             ORDER BY w.created_at DESC LIMIT ? OFFSET ?`
          )
          .bind(limit, offset)
          .all(),
    hasFilter
      ? db.prepare('SELECT COUNT(*) AS total FROM withdrawals WHERE status = ?').bind(statusFilter).first()
      : db.prepare('SELECT COUNT(*) AS total FROM withdrawals').first(),
  ]);

  const total = Number(countRow?.total || 0);
  const withdrawals = (Array.isArray(rowsRes?.results) ? rowsRes.results : []).map((w) => ({
    id: w.id,
    telegramId: w.telegram_id,
    uniqueId: w.unique_id || '',
    username: w.username || '',
    firstName: w.first_name || '',
    method: w.method,
    destination: w.destination,
    diamonds: Number(w.diamonds),
    amount: fromUnits(w.amount_units),
    rupees: Number(w.rupees),
    status: w.status,
    adminNote: w.admin_note || '',
    reviewedBy: w.reviewed_by || null,
    reviewedAt: w.reviewed_at || null,
    createdAt: w.created_at,
  }));

  return json({
    ok: true,
    withdrawals,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function onRequestPost(context) {
  const auth = await requireAdminRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const withdrawalId = typeof body.withdrawalId === 'string' ? body.withdrawalId.trim() : '';
  const nextStatus = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : '';

  if (!withdrawalId) {
    return errorJson('MISSING_ID', 'withdrawalId is required.', 400);
  }
  if (!['approved', 'rejected', 'paid'].includes(nextStatus)) {
    return errorJson('INVALID_STATUS', 'Status must be approved, rejected, or paid.', 400);
  }
  if (nextStatus === 'rejected' && note.length < 3) {
    return errorJson('REASON_REQUIRED', 'A rejection reason (minimum 3 chars) is required.', 400);
  }

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `admin_write:${tgUser.telegramId}`, 30, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) return rateLimitErrorResponse(rl);

  const existing = await db
    .prepare('SELECT * FROM withdrawals WHERE id = ? LIMIT 1')
    .bind(withdrawalId)
    .first();

  if (!existing) {
    return errorJson('NOT_FOUND', 'Withdrawal request not found.', 404);
  }

  if (existing.status === 'rejected' || existing.status === 'paid') {
    return errorJson(
      'ALREADY_FINALIZED',
      `Cannot transition withdrawal from '${existing.status}' to '${nextStatus}'.`,
      400
    );
  }

  // Atomic conditional status update so two admins cannot both reject & double-refund
  const updateRes = await db
    .prepare(
      `UPDATE withdrawals
       SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = ?
       WHERE id = ? AND status IN ('pending', 'approved')`
    )
    .bind(nextStatus, note, tgUser.telegramId, now, withdrawalId)
    .run();

  if (Number(updateRes?.meta?.changes || 0) !== 1) {
    return errorJson('CONCURRENT_UPDATE', 'Withdrawal was already updated.', 409);
  }

  const batch = [
    db
      .prepare(
        `INSERT INTO admin_logs (
          admin_telegram_id, target_telegram_id, action, delta_balance_units, reason, metadata, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        tgUser.telegramId,
        existing.telegram_id,
        `withdrawal_${nextStatus}`,
        nextStatus === 'rejected' ? Number(existing.amount_units) : 0,
        note || `Withdrawal marked ${nextStatus}`,
        JSON.stringify({ withdrawalId, method: existing.method, diamonds: existing.diamonds }),
        now
      ),
  ];

  // Refund reserved balance ONLY when transitioning to 'rejected'
  if (nextStatus === 'rejected') {
    batch.push(
      db
        .prepare(
          `UPDATE users
           SET balance = balance + ?, updated_at = CURRENT_TIMESTAMP
           WHERE telegram_id = ?`
        )
        .bind(existing.amount_units, existing.telegram_id),
      db
        .prepare(
          `INSERT INTO transactions (telegram_id, type, amount, description, source, idempotency_key)
           VALUES (?, 'earn', ?, ?, 'withdraw_refund', ?)`
        )
        .bind(
          existing.telegram_id,
          existing.amount_units,
          `Withdrawal Refunded (${existing.method.toUpperCase()}): ${note}`,
          `wd_refund:${withdrawalId}`
        )
    );
  }

  try {
    await db.batch(batch);
  } catch (err) {
    // Revert withdrawal status if batch commit fails unexpectedly so admin can retry cleanly
    await db
      .prepare(
        `UPDATE withdrawals
         SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = ?
         WHERE id = ? AND status = ?`
      )
      .bind(
        existing.status,
        existing.admin_note || null,
        existing.reviewed_by || null,
        existing.reviewed_at || null,
        withdrawalId,
        nextStatus
      )
      .run()
      .catch(() => {});
    throw err;
  }

  return json({
    ok: true,
    withdrawalId,
    status: nextStatus,
    refunded: nextStatus === 'rejected',
  });
}
