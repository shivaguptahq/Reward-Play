import { errorJson, json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { maskUniqueId } from '../../_lib/units.js';

const UNIQUE_ID_REGEX = /^\d{6,20}$/;

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `wallet_lookup:${tgUser.telegramId}`, 30, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many wallet lookups. Please wait a moment.');
  }

  const url = new URL(context.request.url);
  const uniqueId = (url.searchParams.get('uniqueId') || '').trim();

  if (!UNIQUE_ID_REGEX.test(uniqueId)) {
    return errorJson('INVALID_RECIPIENT', 'Enter a valid recipient Unique ID.', 400);
  }

  const recipient = await db
    .prepare('SELECT telegram_id, unique_id, first_name FROM users WHERE unique_id = ? LIMIT 1')
    .bind(uniqueId)
    .first();

  if (!recipient) {
    return errorJson('RECIPIENT_NOT_FOUND', 'Recipient wallet ID does not exist.', 404);
  }

  if (String(recipient.telegram_id) === String(tgUser.telegramId)) {
    return errorJson('SELF_TRANSFER', 'You cannot send diamonds to your own wallet.', 400);
  }

  const nickname =
    typeof recipient.first_name === 'string' && recipient.first_name.trim().length > 0
      ? recipient.first_name.trim().slice(0, 40)
      : 'Miner';

  return json({
    ok: true,
    recipient: {
      nickname,
      maskedUniqueId: maskUniqueId(recipient.unique_id),
    },
  });
}
