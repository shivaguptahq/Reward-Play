import { buildCreditStatements } from './ledger.js';
import {
  REFERRAL_CODE_REGEX,
  REFERRAL_REWARD_DIAMONDS,
  REFERRAL_REWARD_UNITS,
} from './units.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_SUFFIX_LEN = 8;

let cachedBotUsername = '';

export function generateReferralCode() {
  const buf = new Uint8Array(CODE_SUFFIX_LEN);
  crypto.getRandomValues(buf);
  let suffix = '';
  for (let i = 0; i < CODE_SUFFIX_LEN; i++) {
    suffix += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
  }
  return `RP${suffix}`;
}

export function normalizeReferralCode(raw) {
  if (typeof raw !== 'string') return '';
  let cleaned = raw.trim();
  if (/^ref_/i.test(cleaned)) {
    cleaned = cleaned.slice(4);
  }
  cleaned = cleaned.trim().toUpperCase();
  return REFERRAL_CODE_REGEX.test(cleaned) ? cleaned : '';
}

export async function resolveBotUsername(env, fetchFn = globalThis.fetch) {
  const configured =
    env && typeof env.TELEGRAM_BOT_USERNAME === 'string' ? env.TELEGRAM_BOT_USERNAME.trim() : '';
  if (configured) {
    return configured.replace(/^@/, '');
  }
  if (cachedBotUsername) {
    return cachedBotUsername;
  }
  const botToken =
    env && typeof env.TELEGRAM_BOT_TOKEN === 'string' ? env.TELEGRAM_BOT_TOKEN.trim() : '';
  if (!botToken || typeof fetchFn !== 'function') {
    return '';
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetchFn(`https://api.telegram.org/bot${botToken}/getMe`, {
      method: 'GET',
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!res.ok) return '';
    const data = await res.json();
    const uname =
      data && data.ok && data.result && typeof data.result.username === 'string'
        ? data.result.username.trim().replace(/^@/, '')
        : '';
    if (uname) {
      cachedBotUsername = uname;
      return uname;
    }
  } catch {
    // Do not fail endpoints if Telegram getMe is unreachable (e.g. offline/test environment)
  }
  return '';
}

export function buildReferralLink(botUsername, referralCode) {
  if (!botUsername || !referralCode) return '';
  const safeBot = botUsername.replace(/^@/, '').trim();
  return `https://t.me/${safeBot}?start=ref_${referralCode}`;
}

export async function ensureUserReferralCode(db, userRow) {
  if (!userRow || userRow.referral_code) return userRow;

  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = generateReferralCode();
    try {
      const updateRes = await db
        .prepare(
          `UPDATE users
           SET referral_code = ?, updated_at = CURRENT_TIMESTAMP
           WHERE telegram_id = ? AND referral_code IS NULL`
        )
        .bind(candidate, userRow.telegram_id)
        .run();

      const fresh = await db
        .prepare('SELECT * FROM users WHERE telegram_id = ? LIMIT 1')
        .bind(userRow.telegram_id)
        .first();
      if (fresh && fresh.referral_code) {
        return fresh;
      }
      if (Number(updateRes?.meta?.changes || 0) === 1 && fresh) {
        return fresh;
      }
    } catch {
      // Retry on UNIQUE(referral_code) collision
    }
  }

  throw new Error('REFERRAL_CODE_ASSIGNMENT_FAILED');
}

/**
 * Atomically attributes a referral relationship and credits the inviter +10 Diamonds exactly once
 * inside a single D1 batch transaction enforced by database constraints.
 */
export async function applyAndQualifyReferral(
  db,
  { referredUserRow, rawReferralCode, now = Date.now() }
) {
  const code = normalizeReferralCode(rawReferralCode);
  if (!code) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_REFERRAL_CODE',
      message: 'Enter a valid referral code (format: RPXXXXXXXX).',
    };
  }

  if (!referredUserRow || !referredUserRow.id || !referredUserRow.telegram_id) {
    return {
      ok: false,
      status: 401,
      error: 'AUTH_INVALID',
      message: 'Authenticated user account is required.',
    };
  }

  if (referredUserRow.referred_by_user_id != null) {
    return {
      ok: false,
      status: 409,
      error: 'ALREADY_REFERRED',
      message: 'You have already applied a referral code.',
    };
  }

  const inviter = await db
    .prepare(
      'SELECT id, telegram_id, first_name, referral_code, referred_by_user_id FROM users WHERE referral_code = ? LIMIT 1'
    )
    .bind(code)
    .first();

  if (!inviter) {
    return {
      ok: false,
      status: 404,
      error: 'REFERRAL_NOT_FOUND',
      message: 'Referral code does not exist.',
    };
  }

  if (
    Number(inviter.id) === Number(referredUserRow.id) ||
    String(inviter.telegram_id) === String(referredUserRow.telegram_id)
  ) {
    return {
      ok: false,
      status: 400,
      error: 'SELF_REFERRAL',
      message: 'You cannot apply your own referral code.',
    };
  }

  if (
    inviter.referred_by_user_id != null &&
    Number(inviter.referred_by_user_id) === Number(referredUserRow.id)
  ) {
    return {
      ok: false,
      status: 400,
      error: 'CIRCULAR_REFERRAL',
      message: 'Circular referral is not allowed.',
    };
  }

  const referredNickname =
    typeof referredUserRow.first_name === 'string' && referredUserRow.first_name.trim()
      ? referredUserRow.first_name.trim().slice(0, 40)
      : 'Friend';
  const txIdempotencyKey = `referral:${referredUserRow.telegram_id}`;

  try {
    // Atomic D1 batch:
    // 1. Insert referrals row using scalar subquery requiring users.referred_by_user_id IS NULL (NOT NULL + UNIQUE guards).
    // 2. Link users.referred_by_user_id on the referred user conditionally.
    // 3. Insert inviter earn transaction with UNIQUE idempotency_key.
    // 4. Increment inviter balance by 10 Diamonds (10,000,000 units).
    await db.batch([
      db
        .prepare(
          `INSERT INTO referrals (
            inviter_user_id, inviter_telegram_id,
            referred_user_id, referred_telegram_id,
            referral_code, status, reward_units,
            created_at, qualified_at, rewarded_at
          ) VALUES (
            (SELECT id FROM users WHERE id = ? AND referral_code = ? AND id != ?),
            ?,
            (SELECT id FROM users WHERE id = ? AND referred_by_user_id IS NULL),
            ?, ?, 'rewarded', ?, ?, ?, ?
          )`
        )
        .bind(
          inviter.id,
          code,
          referredUserRow.id,
          inviter.telegram_id,
          referredUserRow.id,
          referredUserRow.telegram_id,
          code,
          REFERRAL_REWARD_UNITS,
          now,
          now,
          now
        ),
      db
        .prepare(
          `UPDATE users
           SET referred_by_user_id = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ? AND referred_by_user_id IS NULL`
        )
        .bind(inviter.id, referredUserRow.id),
      ...buildCreditStatements(db, {
        telegramId: inviter.telegram_id,
        amountUnits: REFERRAL_REWARD_UNITS,
        source: 'referral',
        description: `Referral Reward (${referredNickname})`,
        idempotencyKey: txIdempotencyKey,
        sessionKey: `ref_${referredUserRow.id}`,
      }),
    ]);
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') || msg.includes('NOT NULL')) {
      return {
        ok: false,
        status: 409,
        error: 'ALREADY_REFERRED',
        message: 'You have already applied a referral code.',
      };
    }
    if (msg.includes('CHECK')) {
      return {
        ok: false,
        status: 400,
        error: 'SELF_REFERRAL',
        message: 'Self-referrals are not permitted.',
      };
    }
    return {
      ok: false,
      status: 500,
      error: 'REFERRAL_FAILED',
      message: 'Unable to apply referral right now. Please try again.',
    };
  }

  return {
    ok: true,
    referralCode: code,
    inviterNickname:
      typeof inviter.first_name === 'string' && inviter.first_name.trim()
        ? inviter.first_name.trim().slice(0, 40)
        : 'Friend',
    rewardDiamonds: REFERRAL_REWARD_DIAMONDS,
    rewardUnits: REFERRAL_REWARD_UNITS,
  };
}
