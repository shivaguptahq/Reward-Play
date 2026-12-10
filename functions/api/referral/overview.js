import { json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { buildReferralLink, resolveBotUsername } from '../../_lib/referral.js';
import { REFERRAL_REWARD_DIAMONDS, fromUnits } from '../../_lib/units.js';

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, env, tgUser, userRow } = auth;
  const now = Date.now();

  const rl = await checkRateLimit(db, `ref_overview:${tgUser.telegramId}`, 40, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many requests. Please wait a moment.');
  }

  const fetchFn = typeof context.fetchImpl === 'function' ? context.fetchImpl : globalThis.fetch;

  const [statsRow, listRes, botUsername] = await Promise.all([
    db
      .prepare(
        `SELECT
           COUNT(*) AS total_referrals,
           SUM(CASE WHEN status IN ('qualified', 'rewarded') THEN 1 ELSE 0 END) AS successful_referrals,
           COALESCE(SUM(CASE WHEN status = 'rewarded' THEN reward_units ELSE 0 END), 0) AS total_earned_units
         FROM referrals
         WHERE inviter_telegram_id = ?`
      )
      .bind(tgUser.telegramId)
      .first(),
    db
      .prepare(
        `SELECT r.id, r.status, r.reward_units, r.created_at, r.qualified_at, r.rewarded_at, u.first_name
         FROM referrals r
         LEFT JOIN users u ON u.id = r.referred_user_id
         WHERE r.inviter_telegram_id = ?
         ORDER BY r.created_at DESC LIMIT 50`
      )
      .bind(tgUser.telegramId)
      .all(),
    resolveBotUsername(env, fetchFn),
  ]);

  const referralCode = userRow.referral_code || '';
  const referralLink = buildReferralLink(botUsername, referralCode);

  const referrals = (Array.isArray(listRes?.results) ? listRes.results : []).map((row) => ({
    id: row.id,
    nickname:
      typeof row.first_name === 'string' && row.first_name.trim()
        ? row.first_name.trim().slice(0, 40)
        : 'Friend',
    status: row.status || 'pending',
    rewardEarned: fromUnits(row.reward_units || 0),
    registeredAt: Number(row.created_at || 0),
    qualifiedAt: row.qualified_at ? Number(row.qualified_at) : null,
    rewardedAt: row.rewarded_at ? Number(row.rewarded_at) : null,
  }));

  return json({
    ok: true,
    referralCode,
    botUsername,
    referralLink,
    rewardPerReferral: REFERRAL_REWARD_DIAMONDS,
    hasReferrer: Boolean(userRow.referred_by_user_id),
    stats: {
      totalReferrals: Number(statsRow?.total_referrals || 0),
      successfulReferrals: Number(statsRow?.successful_referrals || 0),
      diamondsEarned: fromUnits(statsRow?.total_earned_units || 0),
    },
    referrals,
  });
}
