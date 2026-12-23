import { errorJson, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';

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
  const musicEnabled =
    body.musicEnabled !== undefined ? (body.musicEnabled ? 1 : 0) : userRow.music_enabled !== 0 ? 1 : 0;
  const effectsEnabled =
    body.effectsEnabled !== undefined ? (body.effectsEnabled ? 1 : 0) : userRow.effects_enabled !== 0 ? 1 : 0;
  const vibrationEnabled =
    body.vibrationEnabled !== undefined
      ? body.vibrationEnabled
        ? 1
        : 0
      : userRow.vibration_enabled !== 0
      ? 1
      : 0;
  const notificationsEnabled =
    body.notificationsEnabled !== undefined
      ? body.notificationsEnabled
        ? 1
        : 0
      : userRow.notifications_enabled !== 0
      ? 1
      : 0;
  const soundEnabled = effectsEnabled || musicEnabled ? 1 : 0;
  const language = body.language === 'hi' ? 'hi' : body.language === 'en' ? 'en' : userRow.language || 'en';

  await db
    .prepare(
      `UPDATE users
       SET music_enabled = ?, effects_enabled = ?, vibration_enabled = ?, sound_enabled = ?, notifications_enabled = ?, language = ?, updated_at = CURRENT_TIMESTAMP
       WHERE telegram_id = ?`
    )
    .bind(
      musicEnabled,
      effectsEnabled,
      vibrationEnabled,
      soundEnabled,
      notificationsEnabled,
      language,
      tgUser.telegramId
    )
    .run();

  return json({
    ok: true,
    preferences: {
      musicEnabled: Boolean(musicEnabled),
      effectsEnabled: Boolean(effectsEnabled),
      vibrationEnabled: Boolean(vibrationEnabled),
      soundEnabled: Boolean(soundEnabled),
      notificationsEnabled: Boolean(notificationsEnabled),
      language,
    },
  });
}
