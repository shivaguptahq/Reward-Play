import { getTelegramInitData } from './auth.js';

export const APP_MODES = {
  TELEGRAM: 'TELEGRAM',
  BROWSER: 'BROWSER',
};

let serverRejectedTelegramAuth = false;

function hasStructurallyValidInitData(rawInitData) {
  if (typeof rawInitData !== 'string' || !rawInitData.trim()) {
    return false;
  }
  try {
    const params = new URLSearchParams(rawInitData.trim());
    const hash = params.get('hash');
    const authDate = params.get('auth_date');
    const user = params.get('user');
    return Boolean(
      hash &&
        hash.trim().length > 0 &&
        authDate &&
        /^\d+$/.test(authDate.trim()) &&
        user &&
        user.trim().length > 2
    );
  } catch {
    return false;
  }
}

/**
 * Reliably detects whether the app is running inside a genuine Telegram Mini App
 * session with signed initData vs a normal web browser.
 *
 * Security invariants:
 * - Never trusts `?telegram=true` or similar query flags.
 * - Never trusts LocalStorage keys to escalate into Telegram Mode.
 * - Normal browsers loading `telegram-web-app.js` still have `window.Telegram.WebApp`
 *   with an empty `initData`, so they strictly resolve to `BROWSER`.
 */
export function detectEnvironment() {
  if (typeof window === 'undefined') {
    return {
      mode: APP_MODES.BROWSER,
      hasTelegramWebApp: false,
      initData: '',
    };
  }

  const tgWebApp =
    window.Telegram && typeof window.Telegram.WebApp === 'object'
      ? window.Telegram.WebApp
      : null;

  const initData = getTelegramInitData();
  const hasRealHashInitData = Boolean(
    window.location &&
      typeof window.location.hash === 'string' &&
      window.location.hash.includes('tgWebAppData=')
  );

  // Require either window.Telegram.WebApp with non-empty signed initData,
  // or Telegram's official #tgWebAppData fragment with structural initData fields.
  const isTelegram =
    hasStructurallyValidInitData(initData) && (Boolean(tgWebApp) || hasRealHashInitData);

  return {
    mode: isTelegram ? APP_MODES.TELEGRAM : APP_MODES.BROWSER,
    hasTelegramWebApp: Boolean(tgWebApp),
    initData: isTelegram ? initData : '',
  };
}

export function getActiveAppMode() {
  return detectEnvironment().mode;
}

export function isBrowserMode() {
  return getActiveAppMode() === APP_MODES.BROWSER;
}

export function isTelegramMode() {
  return getActiveAppMode() === APP_MODES.TELEGRAM;
}

export function markTelegramAuthRejected(rejected) {
  serverRejectedTelegramAuth = Boolean(rejected);
}

export function isTelegramAuthRejected() {
  return serverRejectedTelegramAuth;
}
