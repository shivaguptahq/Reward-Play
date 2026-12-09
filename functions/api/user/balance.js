import { json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { fromUnits } from '../../_lib/units.js';

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const row = auth.userRow;
  return json({
    ok: true,
    balance: fromUnits(row.balance),
    balanceUnits: Number(row.balance || 0),
    coins: fromUnits(row.coins),
    coinsUnits: Number(row.coins || 0),
    adsWatched: Number(row.ads_watched || 0),
    serverTime: Date.now(),
  });
}
