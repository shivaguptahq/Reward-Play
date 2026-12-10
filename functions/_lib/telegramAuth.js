import { errorJson } from './response.js';
import { fromUnits } from './units.js';
import { ensureUserReferralCode, generateReferralCode } from './referral.js';

const DEFAULT_MAX_AUTH_AGE_SEC = 86400; // 24 hours
const MAX_FUTURE_SKEW_SEC = 300; // 5 minutes clock skew tolerance

const encoder = new TextEncoder();

function hexToBytes(hex) {
  if (typeof hex !== 'string' || !/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function timingSafeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return timingSafeEqual(encoder.encode(a), encoder.encode(b));
}

async function hmacSha256(keyBytes, message) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
  return new Uint8Array(sig);
}

export async function verifyHmacSha256Hex(secret, message, signatureHex) {
  if (typeof secret !== 'string' || !secret.trim() || typeof signatureHex !== 'string') {
    return false;
  }
  const receivedBytes = hexToBytes(signatureHex.trim());
  if (!receivedBytes || receivedBytes.length !== 32) {
    return false;
  }
  const expectedBytes = await hmacSha256(encoder.encode(secret.trim()), message);
  return timingSafeEqual(expectedBytes, receivedBytes);
}

/**
 * Verifies official Telegram WebApp initData signature using Web Crypto HMAC-SHA256:
 * secret_key = HMAC-SHA256("WebAppData", bot_token)
 * computed_hash = HMAC-SHA256(secret_key, sorted key=value joined by "\n")
 */
export async function verifyTelegramInitData(
  initDataRaw,
  botToken,
  { maxAgeSeconds = DEFAULT_MAX_AUTH_AGE_SEC, nowSeconds = Math.floor(Date.now() / 1000) } = {}
) {
  if (typeof initDataRaw !== 'string' || initDataRaw.trim().length === 0) {
    return { ok: false, error: 'AUTH_MISSING', message: 'Missing Telegram initData.' };
  }
  if (typeof botToken !== 'string' || botToken.trim().length === 0) {
    return { ok: false, error: 'SERVER_CONFIG_ERROR', message: 'Telegram bot token is not configured.' };
  }

  const params = new URLSearchParams(initDataRaw);
  const receivedHash = params.get('hash');
  if (!receivedHash || receivedHash.length !== 64) {
    return { ok: false, error: 'AUTH_INVALID', message: 'Invalid Telegram signature format.' };
  }

  const authDateRaw = params.get('auth_date');
  const authDate = authDateRaw ? Number(authDateRaw) : NaN;
  if (!Number.isInteger(authDate) || authDate <= 0) {
    return { ok: false, error: 'AUTH_INVALID', message: 'Invalid Telegram auth_date.' };
  }
  if (nowSeconds - authDate > maxAgeSeconds) {
    return { ok: false, error: 'AUTH_EXPIRED', message: 'Telegram session has expired. Please reopen the Mini App.' };
  }
  if (authDate - nowSeconds > MAX_FUTURE_SKEW_SEC) {
    return { ok: false, error: 'AUTH_INVALID', message: 'Invalid future Telegram auth_date.' };
  }

  const checkPairs = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    checkPairs.push([key, value]);
  }
  checkPairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = checkPairs.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = await hmacSha256(encoder.encode('WebAppData'), botToken.trim());
  const expectedHashBytes = await hmacSha256(secretKey, dataCheckString);
  const receivedHashBytes = hexToBytes(receivedHash);

  if (!timingSafeEqual(expectedHashBytes, receivedHashBytes)) {
    return { ok: false, error: 'AUTH_INVALID', message: 'Telegram signature verification failed.' };
  }

  const userJson = params.get('user');
  if (!userJson) {
    return { ok: false, error: 'AUTH_INVALID', message: 'Telegram user payload missing.' };
  }

  let tgUser;
  try {
    tgUser = JSON.parse(userJson);
  } catch {
    return { ok: false, error: 'AUTH_INVALID', message: 'Malformed Telegram user payload.' };
  }

  if (!tgUser || (typeof tgUser.id !== 'number' && typeof tgUser.id !== 'string')) {
    return { ok: false, error: 'AUTH_INVALID', message: 'Invalid Telegram user ID.' };
  }

  const telegramId = String(tgUser.id).trim();
  if (!/^\d{1,24}$/.test(telegramId)) {
    return { ok: false, error: 'AUTH_INVALID', message: 'Invalid Telegram numeric ID.' };
  }

  return {
    ok: true,
    user: {
      telegramId,
      username: typeof tgUser.username === 'string' ? tgUser.username.slice(0, 64) : '',
      firstName: typeof tgUser.first_name === 'string' ? tgUser.first_name.slice(0, 64) : 'Miner',
      lastName: typeof tgUser.last_name === 'string' ? tgUser.last_name.slice(0, 64) : '',
      authDate,
    },
  };
}

export function getAdminAllowlist(env) {
  const raw = env && typeof env.ADMIN_TELEGRAM_IDS === 'string' ? env.ADMIN_TELEGRAM_IDS : '';
  const ids = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^\d{1,24}$/.test(s));
  return new Set(ids);
}

export function isAdminTelegramId(telegramId, env) {
  if (!telegramId) return false;
  return getAdminAllowlist(env).has(String(telegramId));
}

export function serializeUser(row, isAdmin = false) {
  if (!row) return null;
  return {
    id: row.id,
    telegramId: row.telegram_id,
    uniqueId: row.unique_id,
    referralCode: row.referral_code || '',
    hasReferrer: Boolean(row.referred_by_user_id),
    username: row.username || '',
    firstName: row.first_name || 'Miner',
    balance: fromUnits(row.balance),
    balanceUnits: Number(row.balance || 0),
    coins: fromUnits(row.coins),
    coinsUnits: Number(row.coins || 0),
    adsWatched: Number(row.ads_watched || 0),
    miningLevel: Number(row.mining_level || 1),
    xp: Number(row.xp || 0),
    level: Number(row.level || 1),
    isAdmin: Boolean(isAdmin),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastActiveAt: row.last_active_at || null,
  };
}

export function generateRandom10DigitId() {
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  // Uniformly map 64 bits mod 9_000_000_000 into [1000000000, 9999999999]
  const combined = BigInt(buf[0]) * 4294967296n + BigInt(buf[1]);
  const idNum = 1000000000n + (combined % 9000000000n);
  return idNum.toString();
}

export async function findOrCreateUser(db, tgUser) {
  const existing = await db
    .prepare('SELECT * FROM users WHERE telegram_id = ? LIMIT 1')
    .bind(tgUser.telegramId)
    .first();

  if (existing) {
    let current = existing;
    // Keep profile metadata fresh without modifying balance, coins, or unique_id
    if (
      current.username !== tgUser.username ||
      current.first_name !== tgUser.firstName
    ) {
      await db
        .prepare(
          'UPDATE users SET username = ?, first_name = ?, updated_at = CURRENT_TIMESTAMP WHERE telegram_id = ?'
        )
        .bind(tgUser.username, tgUser.firstName, tgUser.telegramId)
        .run();
      current = await db
        .prepare('SELECT * FROM users WHERE telegram_id = ? LIMIT 1')
        .bind(tgUser.telegramId)
        .first();
    }
    if (current && !current.referral_code) {
      current = await ensureUserReferralCode(db, current);
    }
    return current;
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const candidateUniqueId = generateRandom10DigitId();
    const candidateReferralCode = generateReferralCode();
    const conflict = await db
      .prepare('SELECT 1 FROM users WHERE unique_id = ? OR referral_code = ? LIMIT 1')
      .bind(candidateUniqueId, candidateReferralCode)
      .first();
    if (conflict) continue;

    try {
      await db
        .prepare(
          `INSERT OR IGNORE INTO users (
            telegram_id, unique_id, referral_code, username, first_name, balance, coins, ads_watched, last_active_at
          ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?)`
        )
        .bind(
          tgUser.telegramId,
          candidateUniqueId,
          candidateReferralCode,
          tgUser.username,
          tgUser.firstName,
          Date.now()
        )
        .run();

      const created = await db
        .prepare('SELECT * FROM users WHERE telegram_id = ? LIMIT 1')
        .bind(tgUser.telegramId)
        .first();
      if (created) {
        return created.referral_code ? created : ensureUserReferralCode(db, created);
      }
    } catch {
      // Retry on concurrent unique_id or referral_code collision
    }
  }

  throw new Error('USER_CREATION_FAILED');
}

export async function authenticateRequest(context, { initDataOverride = null } = {}) {
  const { request, env } = context;

  if (!env || !env.DB) {
    return {
      ok: false,
      response: errorJson(
        'DATABASE_UNCONFIGURED',
        'Cloudflare D1 binding DB is not configured.',
        503
      ),
    };
  }

  if (!env.TELEGRAM_BOT_TOKEN) {
    return {
      ok: false,
      response: errorJson(
        'AUTH_NOT_CONFIGURED',
        'TELEGRAM_BOT_TOKEN secret is not configured.',
        503
      ),
    };
  }

  const headerInitData = request.headers.get('X-Telegram-Init-Data') || '';
  const initData = initDataOverride || headerInitData;
  const maxAge =
    env.AUTH_MAX_AGE_SECONDS && Number(env.AUTH_MAX_AGE_SECONDS) > 0
      ? Number(env.AUTH_MAX_AGE_SECONDS)
      : DEFAULT_MAX_AUTH_AGE_SEC;

  const verified = await verifyTelegramInitData(initData, env.TELEGRAM_BOT_TOKEN, {
    maxAgeSeconds: maxAge,
  });

  if (!verified.ok) {
    return {
      ok: false,
      response: errorJson(verified.error, verified.message, 401),
    };
  }

  try {
    const userRow = await findOrCreateUser(env.DB, verified.user);
    const isAdmin = isAdminTelegramId(verified.user.telegramId, env);
    return {
      ok: true,
      db: env.DB,
      env,
      tgUser: verified.user,
      userRow,
      isAdmin,
    };
  } catch {
    return {
      ok: false,
      response: errorJson(
        'INTERNAL_ERROR',
        'Unable to verify or load user account.',
        500
      ),
    };
  }
}

export async function requireAdminRequest(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth;

  if (!auth.isAdmin) {
    return {
      ok: false,
      response: errorJson(
        'FORBIDDEN',
        'You are not authorized to access administrator resources.',
        403
      ),
    };
  }

  return auth;
}
