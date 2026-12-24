// Orientation, fullscreen, and Telegram WebApp viewport management with safe fallbacks.

export function readSafeViewportMetrics() {
  if (typeof window === 'undefined') {
    return { left: 0, top: 0, width: 720, height: 360, safeTop: 0, safeRight: 0, safeBottom: 0, safeLeft: 0 };
  }
  const vv = window.visualViewport;
  const tg = getTelegramWebApp();
  const docEl = document.documentElement;

  const rawW = vv?.width || window.innerWidth || docEl?.clientWidth || 720;
  const vvH = vv?.height || window.innerHeight || docEl?.clientHeight || 360;
  const tgH = typeof tg?.viewportHeight === 'number' && tg.viewportHeight > 200 ? tg.viewportHeight : vvH;
  const rawH = Math.min(vvH, tgH);

  const safe = tg?.safeAreaInset || {};
  const csafe = tg?.contentSafeAreaInset || {};

  return {
    left: Math.max(0, Math.round(vv?.offsetLeft || 0)),
    top: Math.max(0, Math.round(vv?.offsetTop || 0)),
    width: Math.max(240, Math.round(rawW)),
    height: Math.max(200, Math.round(rawH)),
    safeTop: Math.max(0, Math.round(Math.max(safe.top || 0, csafe.top || 0))),
    safeRight: Math.max(0, Math.round(Math.max(safe.right || 0, csafe.right || 0))),
    safeBottom: Math.max(0, Math.round(Math.max(safe.bottom || 0, csafe.bottom || 0))),
    safeLeft: Math.max(0, Math.round(Math.max(safe.left || 0, csafe.left || 0))),
  };
}

export function isViewportLandscape() {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth > window.innerHeight) return true;
  const oType = window.screen?.orientation?.type;
  if (typeof oType === 'string' && oType.startsWith('landscape') && window.innerWidth >= window.innerHeight) {
    return true;
  }
  return false;
}

function getTelegramWebApp() {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp || null;
}

export async function enterLandscapeFullscreen() {
  const tg = getTelegramWebApp();
  const supports77 = !tg?.isVersionAtLeast || tg.isVersionAtLeast('7.7');
  const supports80 = !tg?.isVersionAtLeast || tg.isVersionAtLeast('8.0');

  try {
    if (tg && supports77 && typeof tg.disableVerticalSwipes === 'function') {
      tg.disableVerticalSwipes();
    }
  } catch {
    // ignore unsupported
  }

  try {
    if (tg && supports80 && typeof tg.requestFullscreen === 'function') {
      tg.requestFullscreen();
    } else if (tg && typeof tg.expand === 'function') {
      tg.expand();
    }
  } catch {
    // ignore unsupported
  }

  // Only lock orientation when already in landscape per spec
  if (isViewportLandscape()) {
    try {
      if (tg && supports80 && typeof tg.lockOrientation === 'function') {
        tg.lockOrientation();
      }
    } catch {
      // ignore unsupported
    }

    try {
      if (
        typeof window !== 'undefined' &&
        document.documentElement?.requestFullscreen &&
        !document.fullscreenElement
      ) {
        // Optional browser fullscreen fallback if gesture-triggered
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }

    try {
      if (window.screen?.orientation?.lock) {
        window.screen.orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // ignore unsupported
    }
  }
}

export function restorePortraitAndViewport() {
  const tg = getTelegramWebApp();
  const supports77 = !tg?.isVersionAtLeast || tg.isVersionAtLeast('7.7');
  const supports80 = !tg?.isVersionAtLeast || tg.isVersionAtLeast('8.0');

  try {
    if (tg && supports80 && typeof tg.unlockOrientation === 'function') {
      tg.unlockOrientation();
    }
  } catch {
    // ignore
  }

  try {
    if (tg && supports80 && typeof tg.exitFullscreen === 'function') {
      tg.exitFullscreen();
    }
  } catch {
    // ignore
  }

  try {
    if (tg && supports77 && typeof tg.enableVerticalSwipes === 'function') {
      tg.enableVerticalSwipes();
    }
  } catch {
    // ignore
  }

  try {
    if (typeof window !== 'undefined' && window.screen?.orientation?.unlock) {
      window.screen.orientation.unlock();
    }
  } catch {
    // ignore
  }

  try {
    if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  } catch {
    // ignore
  }
}
