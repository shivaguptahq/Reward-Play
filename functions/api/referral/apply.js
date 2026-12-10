import { errorJson, json, readJsonBody } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';
import { checkRateLimit, getClientIp, rateLimitErrorResponse } from '../../_lib/rateLimit.js';
import { applyAndQualifyReferral } from '../../_lib/referral.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const { db, tgUser, userRow } = auth;
  const now = Date.now();
  const clientIp = getClientIp(context.request);

  const [userRl, ipRl] = await Promise.all([
    checkRateLimit(db, `ref_apply:${tgUser.telegramId}`, 10, 60_000, now, { failClosed: true }),
    checkRateLimit(db, `ref_apply_ip:${clientIp}`, 30, 60_000, now, { failClosed: true }),
  ]);
  if (!userRl.allowed) {
    return rateLimitErrorResponse(userRl, 'Too many referral code attempts. Please wait a minute.');
  }
  if (!ipRl.allowed) {
    return rateLimitErrorResponse(ipRl, 'Too many referral code attempts. Please wait a minute.');
  }

  const rawCode =
    typeof body.referralCode === 'string'
      ? body.referralCode
      : typeof body.code === 'string'
      ? body.code
      : '';

  const outcome = await applyAndQualifyReferral(db, {
    referredUserRow: userRow,
    rawReferralCode: rawCode,
    now,
  });

  if (!outcome.ok) {
    return errorJson(outcome.error, outcome.message, outcome.status || 400);
  }

  return json({
    ok: true,
    referralCode: outcome.referralCode,
    inviterNickname: outcome.inviterNickname,
    rewardGrantedToInviter: outcome.rewardDiamonds,
    hasReferrer: true,
  });
}
