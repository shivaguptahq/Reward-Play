export function initTelegramWebApp() {
  if (typeof window === 'undefined') return null;
  try {
    const tg = window.Telegram && window.Telegram.WebApp;
    if (tg) {
      if (typeof tg.ready === 'function') tg.ready();
      if (typeof tg.expand === 'function') tg.expand();
      return tg;
    }
  } catch {
    // Ignore non-Telegram browser errors cleanly
  }
  return null;
}

export function getTelegramInitData() {
  if (typeof window === 'undefined') return '';
  try {
    const tg = window.Telegram && window.Telegram.WebApp;
    if (tg && typeof tg.initData === 'string' && tg.initData.trim().length > 0) {
      return tg.initData.trim();
    }
    // Fallback if Telegram passed tgWebAppData inside URL hash
    if (window.location && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const raw = hashParams.get('tgWebAppData');
      if (raw && raw.trim().length > 0) {
        return raw.trim();
      }
    }
  } catch {
    return '';
  }
  return '';
}

export function hasTelegramSession() {
  return getTelegramInitData().length > 0;
}

export function getTelegramStartParam() {
  if (typeof window === 'undefined') return '';
  try {
    const tg = window.Telegram && window.Telegram.WebApp;
    const unsafeParam = tg?.initDataUnsafe?.start_param;
    if (typeof unsafeParam === 'string' && unsafeParam.trim().length > 0) {
      return unsafeParam.trim().slice(0, 64);
    }

    const rawInitData = getTelegramInitData();
    if (rawInitData) {
      const initParams = new URLSearchParams(rawInitData);
      const signedParam = initParams.get('start_param');
      if (signedParam && signedParam.trim().length > 0) {
        return signedParam.trim().slice(0, 64);
      }
    }

    if (window.location && window.location.search) {
      const searchParams = new URLSearchParams(window.location.search);
      const urlParam =
        searchParams.get('startapp') || searchParams.get('tgWebAppStartParam') || '';
      if (urlParam.trim().length > 0) {
        return urlParam.trim().slice(0, 64);
      }
    }

    if (window.location && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const hashParam =
        hashParams.get('tgWebAppStartParam') || hashParams.get('startapp') || '';
      if (hashParam.trim().length > 0) {
        return hashParam.trim().slice(0, 64);
      }
    }
  } catch {
    return '';
  }
  return '';
}
