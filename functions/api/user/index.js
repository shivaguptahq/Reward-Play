import { errorJson, json, readJsonBody } from '../../_lib/response.js';
import { authenticateRequest, serializeUser } from '../../_lib/telegramAuth.js';
import { serializeTransaction } from '../../_lib/ledger.js';
import { checkRateLimit, getClientIp, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { applyAndQualifyReferral } from '../../_lib/referral.js';
import { CHECKIN_REWARDS, FREE_SPIN_COOLDOWN_MS, fromUnits } from '../../_lib/units.js';

export async function onRequestPost(context) {
  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Malformed JSON body.', 400);
  }

  const initData =
    typeof body.initData === 'string' && body.initData.length > 0
      ? body.initData
      : context.request.headers.get('X-Telegram-Init-Data') || '';

  const auth = await authenticateRequest(context, { initDataOverride: initData });
  if (!auth.ok) return auth.response;

  const { db, userRow, tgUser, isAdmin } = auth;
  const now = Date.now();
  const clientIp = getClientIp(context.request);

  const [userRl, ipRl] = await Promise.all([
    checkRateLimit(db, `user_boot:${tgUser.telegramId}`, 30, 60_000, now, { failClosed: true }),
    checkRateLimit(db, `user_boot_ip:${clientIp}`, 60, 60_000, now, { failClosed: true }),
  ]);
  if (!userRl.allowed) return rateLimitErrorResponse(userRl);
  if (!ipRl.allowed) return rateLimitErrorResponse(ipRl);

  // Extract official Telegram start_param (from signed initData first, then client fallback)
  let effectiveUserRow = userRow;
  const initParams = new URLSearchParams(initData);
  const signedStartParam = initParams.get('start_param') || '';
  const startParam =
    signedStartParam || (typeof body.startParam === 'string' ? body.startParam.trim() : '');

  let referralStatus = null;
  if (startParam && !effectiveUserRow.referred_by_user_id) {
    const refRes = await applyAndQualifyReferral(db, {
      referredUserRow: effectiveUserRow,
      rawReferralCode: startParam,
      now,
    });
    referralStatus = refRes.ok ? 'applied' : refRes.error;
    if (refRes.ok) {
      effectiveUserRow =
        (await db
          .prepare('SELECT * FROM users WHERE telegram_id = ? LIMIT 1')
          .bind(tgUser.telegramId)
          .first()) || effectiveUserRow;
    }
  }

  // Fetch user's current check-in, spin, transactions summary, and withdrawals in parallel
  const [checkInRows, spinRow, txRows, wdRows] = await Promise.all([
    db
      .prepare('SELECT day_number, claim_date FROM checkin_claims WHERE telegram_id = ? ORDER BY day_number ASC')
      .bind(tgUser.telegramId)
      .all(),
    db
      .prepare('SELECT last_free_spin_at, total_spins FROM spin_states WHERE telegram_id = ? LIMIT 1')
      .bind(tgUser.telegramId)
      .first(),
    db
      .prepare('SELECT * FROM transactions WHERE telegram_id = ? ORDER BY id DESC LIMIT 50')
      .bind(tgUser.telegramId)
      .all(),
    db
      .prepare('SELECT * FROM withdrawals WHERE telegram_id = ? ORDER BY created_at DESC LIMIT 50')
      .bind(tgUser.telegramId)
      .all(),
  ]);

  const claims = Array.isArray(checkInRows?.results) ? checkInRows.results : [];
  const claimedDays = claims.map((r) => Number(r.day_number));
  const lastClaimDate = claims.length > 0 ? claims[claims.length - 1].claim_date : null;

  return json({
    ok: true,
    user: serializeUser(effectiveUserRow, isAdmin),
    ...(referralStatus ? { referralStatus } : {}),
    checkIn: {
      claimedDays,
      streak: claimedDays.length,
      lastDate: lastClaimDate,
      rewards: CHECKIN_REWARDS,
    },
    spin: {
      lastFreeSpinAt: spinRow?.last_free_spin_at ? Number(spinRow.last_free_spin_at) : null,
      totalSpins: Number(spinRow?.total_spins || 0),
      cooldownMs: FREE_SPIN_COOLDOWN_MS,
    },
    transactions: (Array.isArray(txRows?.results) ? txRows.results : []).map(serializeTransaction),
    withdrawals: (Array.isArray(wdRows?.results) ? wdRows.results : []).map((w) => ({
      id: w.id,
      method: w.method,
      destination: w.destination,
      diamonds: Number(w.diamonds),
      amount: fromUnits(w.amount_units),
      rupees: Number(w.rupees),
      status: w.status,
      createdAt: w.created_at,
      reviewedAt: w.reviewed_at || null,
    })),
    serverTime: Date.now(),
  });
}
