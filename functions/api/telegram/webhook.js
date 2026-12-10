import { errorJson, json, readJsonBody } from '../../_lib/response.js';
import { isAdminTelegramId, timingSafeEqualStrings } from '../../_lib/telegramAuth.js';
import { checkRateLimit } from '../../_lib/rateLimit.js';
import { normalizeReferralCode } from '../../_lib/referral.js';

const DEFAULT_ADMIN_PANEL_URL = 'https://reward-play.pages.dev/admin';
const DEFAULT_MINI_APP_URL = 'https://reward-play.pages.dev/';

const ADMIN_WELCOME_TEXT = [
  '🛡️ Admin Dashboard',
  '',
  'Welcome, Admin!',
  '',
  'Your administrator access has been verified successfully.',
  '',
  'Click the button below to open your Reward-Play Admin Dashboard.',
].join('\n');

const ACCESS_DENIED_TEXT =
  '⛔ Access Denied. You are not authorized to access the Admin Dashboard.';

function extractBotCommand(text) {
  if (typeof text !== 'string') return '';
  const trimmed = text.trim();
  if (!trimmed.startsWith('/')) return '';
  const firstToken = trimmed.split(/\s+/)[0] || '';
  return firstToken.split('@')[0].toLowerCase();
}

async function sendTelegramMessage(botToken, payload, fetchFn = globalThis.fetch) {
  const response = await fetchFn(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  return {
    ok: response.ok && (!data || data.ok !== false),
    status: response.status,
    description: data && typeof data.description === 'string' ? data.description : '',
  };
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const botToken =
    env && typeof env.TELEGRAM_BOT_TOKEN === 'string' ? env.TELEGRAM_BOT_TOKEN.trim() : '';
  if (!botToken) {
    return errorJson('AUTH_NOT_CONFIGURED', 'Telegram bot token is not configured.', 503);
  }

  const webhookSecret =
    env && typeof env.TELEGRAM_WEBHOOK_SECRET === 'string'
      ? env.TELEGRAM_WEBHOOK_SECRET.trim()
      : '';
  if (!webhookSecret) {
    return errorJson(
      'WEBHOOK_NOT_CONFIGURED',
      'Telegram webhook secret token is not configured.',
      503
    );
  }

  const headerSecret = (request.headers.get('X-Telegram-Bot-Api-Secret-Token') || '').trim();
  if (!headerSecret || !timingSafeEqualStrings(headerSecret, webhookSecret)) {
    return errorJson('UNAUTHORIZED', 'Invalid webhook secret token.', 401);
  }

  let update;
  try {
    update = await readJsonBody(request, 65536);
  } catch {
    return errorJson('INVALID_BODY', 'Malformed Telegram update payload.', 400);
  }

  const message = update.message || update.edited_message || null;
  if (!message || !message.from || message.from.is_bot) {
    return json({ ok: true, ignored: true });
  }

  const senderId = String(message.from.id ?? '').trim();
  const chatId = message.chat?.id;
  if (!/^\d{1,24}$/.test(senderId) || (typeof chatId !== 'number' && typeof chatId !== 'string')) {
    return json({ ok: true, ignored: true });
  }

  const command = extractBotCommand(message.text);
  const fetchFn = typeof context.fetchImpl === 'function' ? context.fetchImpl : globalThis.fetch;

  // Handle /start and /start ref_<CODE> referral deep links in private chats
  if (command === '/start') {
    if (message.chat?.type !== 'private') {
      return json({ ok: true, ignored: true });
    }
    const parts = typeof message.text === 'string' ? message.text.trim().split(/\s+/) : [];
    const rawArg = parts[1] || '';
    const refCode = /^ref_/i.test(rawArg) ? normalizeReferralCode(rawArg) : '';
    const appBaseUrl =
      env && typeof env.MINI_APP_URL === 'string' && env.MINI_APP_URL.trim()
        ? env.MINI_APP_URL.trim().replace(/\/$/, '')
        : DEFAULT_MINI_APP_URL.replace(/\/$/, '');
    const launchUrl = refCode ? `${appBaseUrl}/?startapp=ref_${refCode}` : `${appBaseUrl}/`;

    const startReply = await sendTelegramMessage(
      botToken,
      {
        chat_id: chatId,
        text: '💎 Welcome to Reward Play!\n\nTap the button below to open the Mini App and start earning Diamonds.',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '🚀 Open Reward Play',
                web_app: { url: launchUrl },
              },
            ],
          ],
        },
      },
      fetchFn
    );
    if (!startReply.ok) {
      return errorJson('TELEGRAM_API_ERROR', 'Unable to deliver start message.', 502);
    }
    return json({ ok: true, command: '/start', hasReferral: Boolean(refCode) });
  }

  if (command !== '/admin') {
    return json({ ok: true, ignored: true });
  }

  if (env.DB) {
    const rl = await checkRateLimit(env.DB, `tg_admin_cmd:${senderId}`, 20, 60_000, Date.now(), {
      failClosed: false,
    });
    if (!rl.allowed) {
      return json({ ok: true, rateLimited: true });
    }
  }

  const isAdmin = isAdminTelegramId(senderId, env);

  if (!isAdmin) {
    const deniedResult = await sendTelegramMessage(
      botToken,
      {
        chat_id: chatId,
        text: ACCESS_DENIED_TEXT,
      },
      fetchFn
    );
    if (!deniedResult.ok) {
      return errorJson('TELEGRAM_API_ERROR', 'Unable to deliver bot reply.', 502);
    }
    return json({ ok: true, command: '/admin', authorized: false });
  }

  const isPrivateChat = message.chat?.type === 'private';
  if (!isPrivateChat) {
    const privatePrompt = await sendTelegramMessage(
      botToken,
      {
        chat_id: chatId,
        text: '🛡️ Please send /admin in a private chat with this bot to open the Admin Dashboard.',
      },
      fetchFn
    );
    if (!privatePrompt.ok) {
      return errorJson('TELEGRAM_API_ERROR', 'Unable to deliver bot reply.', 502);
    }
    return json({ ok: true, command: '/admin', authorized: true, privateRequired: true });
  }

  const adminPanelUrl =
    env && typeof env.ADMIN_PANEL_URL === 'string' && env.ADMIN_PANEL_URL.trim()
      ? env.ADMIN_PANEL_URL.trim()
      : DEFAULT_ADMIN_PANEL_URL;

  const adminReply = await sendTelegramMessage(
    botToken,
    {
      chat_id: chatId,
      text: ADMIN_WELCOME_TEXT,
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: '🚀 Open Admin Panel',
              web_app: { url: adminPanelUrl },
            },
          ],
        ],
      },
    },
    fetchFn
  );

  if (!adminReply.ok) {
    return errorJson('TELEGRAM_API_ERROR', 'Unable to deliver Admin Dashboard message.', 502);
  }

  return json({ ok: true, command: '/admin', authorized: true });
}
