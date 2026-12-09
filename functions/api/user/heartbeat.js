import { json } from '../../_lib/response.js';
import { authenticateRequest } from '../../_lib/telegramAuth.js';

const HEARTBEAT_MIN_INTERVAL_MS = 45_000;

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser, userRow } = auth;
  const now = Date.now();
  const prevActive = Number(userRow.last_active_at || 0);

  if (now - prevActive < HEARTBEAT_MIN_INTERVAL_MS) {
    return json({ ok: true, throttled: true, lastActiveAt: prevActive });
  }

  await db
    .prepare('UPDATE users SET last_active_at = ? WHERE telegram_id = ?')
    .bind(now, tgUser.telegramId)
    .run();

  return json({ ok: true, throttled: false, lastActiveAt: now });
}
