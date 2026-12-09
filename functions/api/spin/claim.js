import { errorJson, json, readJsonBody } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { buildCreditStatements } from '../../_lib/ledger.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import {
  FREE_SPIN_COOLDOWN_MS,
  PAID_SPIN_COST_UNITS,
  SPIN_SEGMENTS,
  fromUnits,
  toUnits,
} from '../../_lib/units.js';

function pickWeightedSegmentIndexServer() {
  const scale = 10;
  const totalScaled = SPIN_SEGMENTS.reduce(
    (sum, seg) => sum + Math.round(seg.weight * scale),
    0
  );
  const maxUnbiased = Math.floor(0x100000000 / totalScaled) * totalScaled;
  const buf = new Uint32Array(1);
  let rand;
  do {
    crypto.getRandomValues(buf);
    rand = buf[0];
  } while (rand >= maxUnbiased);

  let roll = rand % totalScaled;
  for (let i = 0; i < SPIN_SEGMENTS.length; i++) {
    roll -= Math.round(SPIN_SEGMENTS[i].weight * scale);
    if (roll < 0) return i;
  }
  return 0;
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

  const rl = await checkRateLimit(db, `spin:${tgUser.telegramId}`, 20, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many spin requests. Please wait a moment.');
  }

  const clientKey =
    typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim().length > 0
      ? body.idempotencyKey.trim().slice(0, 80)
      : `spin_${now}_${crypto.randomUUID().slice(0, 8)}`;

  const existingClaim = await db
    .prepare('SELECT 1 FROM spin_claims WHERE idempotency_key = ? AND telegram_id = ? LIMIT 1')
    .bind(clientKey, tgUser.telegramId)
    .first();

  if (existingClaim) {
    return errorJson('DUPLICATE_SPIN', 'This spin request was already processed.', 409);
  }

  await db
    .prepare(
      `INSERT OR IGNORE INTO spin_states (telegram_id, last_free_spin_at, total_spins, updated_at)
       VALUES (?, NULL, 0, ?)`
    )
    .bind(tgUser.telegramId, now)
    .run();

  const prevSpinState = await db
    .prepare('SELECT last_free_spin_at, total_spins FROM spin_states WHERE telegram_id = ? LIMIT 1')
    .bind(tgUser.telegramId)
    .first();
  const prevLastFreeSpinAt = prevSpinState?.last_free_spin_at
    ? Number(prevSpinState.last_free_spin_at)
    : null;

  // Atomically claim the free-spin slot in SQL so concurrent calls cannot both win a free spin
  // or overwrite total_spins with stale read values.
  const freeCutoff = now - FREE_SPIN_COOLDOWN_MS;
  const freeLock = await db
    .prepare(
      `UPDATE spin_states
       SET last_free_spin_at = ?, total_spins = total_spins + 1, updated_at = ?
       WHERE telegram_id = ?
         AND (last_free_spin_at IS NULL OR last_free_spin_at <= ?)`
    )
    .bind(now, now, tgUser.telegramId, freeCutoff)
    .run();

  const wonFreeSpin = Number(freeLock?.meta?.changes || 0) === 1;
  const expectedSpinType =
    body.expectedSpinType === 'free' || body.expectedSpinType === 'paid'
      ? body.expectedSpinType
      : null;

  if (expectedSpinType === 'free' && !wonFreeSpin) {
    return errorJson('FREE_SPIN_UNAVAILABLE', 'Free spin cooldown has not finished yet.', 409);
  }

  const spinType = wonFreeSpin ? 'free' : 'paid';
  const costUnits = wonFreeSpin ? 0 : PAID_SPIN_COST_UNITS;

  const winningIndex = pickWeightedSegmentIndexServer();
  const winningDiamonds = SPIN_SEGMENTS[winningIndex].amount;
  const prizeUnits = toUnits(winningDiamonds);

  try {
    if (wonFreeSpin) {
      await db.batch([
        db
          .prepare(
            `INSERT INTO spin_claims (telegram_id, idempotency_key, spin_type, cost_units, segment_index, prize_units, created_at)
             VALUES (?, ?, 'free', 0, ?, ?, ?)`
          )
          .bind(tgUser.telegramId, clientKey, winningIndex, prizeUnits, now),
        ...buildCreditStatements(db, {
          telegramId: tgUser.telegramId,
          amountUnits: prizeUnits,
          source: 'spin',
          description: 'Spin the Wheel',
          idempotencyKey: `spin_prize:${clientKey}`,
        }),
      ]);
    } else {
      await db.batch([
        // Scalar subquery returns NULL when balance < cost -> NOT NULL fails and aborts entire batch
        db
          .prepare(
            `INSERT INTO spin_claims (telegram_id, idempotency_key, spin_type, cost_units, segment_index, prize_units, created_at)
             VALUES (
               (SELECT telegram_id FROM users WHERE telegram_id = ? AND balance >= ?),
               ?, 'paid', ?, ?, ?, ?
             )`
          )
          .bind(
            tgUser.telegramId,
            costUnits,
            clientKey,
            costUnits,
            winningIndex,
            prizeUnits,
            now
          ),
        db
          .prepare(
            `INSERT INTO transactions (telegram_id, type, amount, description, source, idempotency_key)
             VALUES (?, 'spend', ?, 'Spin the Wheel (Paid Spin)', 'spin', ?)`
          )
          .bind(tgUser.telegramId, costUnits, `spin_cost:${clientKey}`),
        db
          .prepare(
            `INSERT INTO transactions (telegram_id, type, amount, description, source, idempotency_key)
             VALUES (?, 'earn', ?, 'Spin the Wheel', 'spin', ?)`
          )
          .bind(tgUser.telegramId, prizeUnits, `spin_prize:${clientKey}`),
        db
          .prepare(
            `UPDATE users
             SET balance = balance - ? + ?, updated_at = CURRENT_TIMESTAMP
             WHERE telegram_id = ? AND balance >= ?`
          )
          .bind(costUnits, prizeUnits, tgUser.telegramId, costUnits),
        db
          .prepare(
            `UPDATE spin_states
             SET total_spins = total_spins + 1, updated_at = ?
             WHERE telegram_id = ?`
          )
          .bind(now, tgUser.telegramId),
      ]);
    }
  } catch (err) {
    if (wonFreeSpin) {
      await db
        .prepare(
          `UPDATE spin_states
           SET last_free_spin_at = ?, total_spins = MAX(0, total_spins - 1), updated_at = ?
           WHERE telegram_id = ? AND last_free_spin_at = ?`
        )
        .bind(prevLastFreeSpinAt, Date.now(), tgUser.telegramId, now)
        .run()
        .catch(() => {});
    }

    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE')) {
      return errorJson('DUPLICATE_SPIN', 'This spin request was already processed.', 409);
    }
    if (!wonFreeSpin && msg.includes('NOT NULL')) {
      return errorJson('INSUFFICIENT_BALANCE', 'Not enough diamonds', 400);
    }
    throw err;
  }

  const [updatedUser, updatedSpin] = await Promise.all([
    db.prepare('SELECT balance FROM users WHERE telegram_id = ? LIMIT 1').bind(tgUser.telegramId).first(),
    db
      .prepare('SELECT last_free_spin_at, total_spins FROM spin_states WHERE telegram_id = ? LIMIT 1')
      .bind(tgUser.telegramId)
      .first(),
  ]);

  return json({
    ok: true,
    spinType,
    winningIndex,
    prize: winningDiamonds,
    balance: fromUnits(updatedUser?.balance || 0),
    balanceUnits: Number(updatedUser?.balance || 0),
    spin: {
      lastFreeSpinAt: updatedSpin?.last_free_spin_at ? Number(updatedSpin.last_free_spin_at) : null,
      totalSpins: Number(updatedSpin?.total_spins || 0),
      cooldownMs: FREE_SPIN_COOLDOWN_MS,
    },
    serverTime: now,
  });
}
