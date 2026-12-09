import { json } from '../../_lib/response.js';
import { requireAdminRequest, serializeUser } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { fromUnits } from '../../_lib/units.js';

const ACTIVE_WINDOW_MS = 2 * 60 * 1000;
const RECENT_WINDOW_MS = 15 * 60 * 1000;

export async function onRequestGet(context) {
  const auth = await requireAdminRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `admin_read:${tgUser.telegramId}`, 60, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) return rateLimitErrorResponse(rl);
  const activeCutoff = now - ACTIVE_WINDOW_MS;
  const recentCutoff = now - RECENT_WINDOW_MS;

  const [
    userAgg,
    txAgg,
    miningAgg,
    wdPendingAgg,
    liveRes,
    dailyRegRes,
    dailyTxRes,
    dailyAdsRes,
  ] = await Promise.all([
    db
      .prepare(
        `SELECT
           COUNT(*) AS total_users,
           SUM(CASE WHEN date(created_at) = date('now') THEN 1 ELSE 0 END) AS new_today,
           SUM(CASE WHEN created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS new_week,
           COALESCE(SUM(balance), 0) AS total_balance_units,
           COALESCE(SUM(coins), 0) AS total_coins_units,
           COALESCE(SUM(ads_watched), 0) AS total_ads_watched,
           SUM(CASE WHEN last_active_at >= ? THEN 1 ELSE 0 END) AS active_now,
           SUM(CASE WHEN last_active_at >= ? THEN 1 ELSE 0 END) AS active_recent
         FROM users`
      )
      .bind(activeCutoff, recentCutoff)
      .first(),
    db.prepare('SELECT COUNT(*) AS total_transactions FROM transactions').first(),
    db.prepare("SELECT COUNT(*) AS total_mining_claims FROM mining_sessions WHERE status = 'claimed'").first(),
    db
      .prepare(
        `SELECT COUNT(*) AS pending_count, COALESCE(SUM(diamonds), 0) AS pending_diamonds
         FROM withdrawals WHERE status = 'pending'`
      )
      .first(),
    db
      .prepare(
        `SELECT id, telegram_id, unique_id, username, first_name, balance, coins, ads_watched, last_active_at, created_at, updated_at
         FROM users
         WHERE last_active_at IS NOT NULL
         ORDER BY last_active_at DESC LIMIT 25`
      )
      .all(),
    db
      .prepare(
        `SELECT date(created_at) AS day, COUNT(*) AS count
         FROM users
         WHERE created_at >= datetime('now', '-7 days')
         GROUP BY date(created_at)
         ORDER BY day ASC`
      )
      .all(),
    db
      .prepare(
        `SELECT
           date(created_at) AS day,
           COUNT(*) AS tx_count,
           COALESCE(SUM(CASE WHEN type = 'earn' THEN amount ELSE 0 END), 0) AS reward_units
         FROM transactions
         WHERE created_at >= datetime('now', '-7 days')
         GROUP BY date(created_at)
         ORDER BY day ASC`
      )
      .all(),
    db
      .prepare(
        `SELECT claim_date AS day, COUNT(*) AS ads_count
         FROM ad_sessions
         WHERE status = 'completed'
         GROUP BY claim_date
         ORDER BY claim_date DESC LIMIT 7`
      )
      .all(),
  ]);

  return json({
    ok: true,
    overview: {
      totalUsers: Number(userAgg?.total_users || 0),
      newUsersToday: Number(userAgg?.new_today || 0),
      newUsersWeek: Number(userAgg?.new_week || 0),
      totalBalance: fromUnits(userAgg?.total_balance_units || 0),
      totalCoins: fromUnits(userAgg?.total_coins_units || 0),
      totalAdsWatched: Number(userAgg?.total_ads_watched || 0),
      totalMiningClaims: Number(miningAgg?.total_mining_claims || 0),
      totalTransactions: Number(txAgg?.total_transactions || 0),
      pendingWithdrawals: Number(wdPendingAgg?.pending_count || 0),
      pendingWithdrawDiamonds: Number(wdPendingAgg?.pending_diamonds || 0),
    },
    liveUsers: {
      presenceMethod: 'Estimated via 45s-throttled heartbeat timeout (2m active / 15m recent)',
      activeNowCount: Number(userAgg?.active_now || 0),
      recentlyActiveCount: Number(userAgg?.active_recent || 0),
      recentUsers: (Array.isArray(liveRes?.results) ? liveRes.results : []).map((u) =>
        serializeUser(u, false)
      ),
    },
    analytics: {
      dailyRegistrations: Array.isArray(dailyRegRes?.results) ? dailyRegRes.results : [],
      dailyTransactions: (Array.isArray(dailyTxRes?.results) ? dailyTxRes.results : []).map((r) => ({
        day: r.day,
        txCount: Number(r.tx_count || 0),
        rewards: fromUnits(r.reward_units || 0),
      })),
      dailyAds: Array.isArray(dailyAdsRes?.results) ? dailyAdsRes.results.reverse() : [],
    },
    serverTime: now,
  });
}
