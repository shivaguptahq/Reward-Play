import { json } from '../../_lib/response.js';
import { authenticateRequest, serializeUser } from '../../_lib/telegramAuth.js';

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  return json({
    ok: true,
    user: serializeUser(auth.userRow, auth.isAdmin),
    serverTime: Date.now(),
  });
}
