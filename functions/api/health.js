import { json } from '../_lib/response.js';

export async function onRequestGet(context) {
  const { env } = context;

  if (!env || !env.DB) {
    return json(
      {
        ok: false,
        status: 'degraded',
        database: 'unconfigured',
        message: 'D1 binding DB is not attached.',
      },
      503
    );
  }

  try {
    const ping = await env.DB.prepare('SELECT 1 AS ok').first();
    const usersTable = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='users' LIMIT 1"
    ).first();

    return json({
      ok: Boolean(ping && ping.ok === 1),
      status: 'healthy',
      database: usersTable ? 'connected' : 'missing_schema',
      authConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
      adVerificationConfigured: Boolean(env.AD_POSTBACK_SECRET && String(env.AD_POSTBACK_SECRET).trim()),
      timestamp: Date.now(),
    });
  } catch {
    return json(
      {
        ok: false,
        status: 'unhealthy',
        database: 'error',
      },
      503
    );
  }
}
