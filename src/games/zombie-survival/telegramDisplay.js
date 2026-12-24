// Orientation, fullscreen, and Telegram WebApp viewport management with safe fallbacks.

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
  try {
    if (tg && typeof tg.disableVerticalSwipes === 'function') {
      tg.disableVerticalSwipes();
    }
  } catch {
    // ignore unsupported
  }

  try {
    if (tg && typeof tg.requestFullscreen === 'function') {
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
      if (tg && typeof tg.lockOrientation === 'function') {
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
  try {
    if (tg && typeof tg.unlockOrientation === 'function') {
      tg.unlockOrientation();
    }
  } catch {
    // ignore
  }

  try {
    if (tg && typeof tg.exitFullscreen === 'function') {
      tg.exitFullscreen();
    }
  } catch {
    // ignore
  }

  try {
    if (tg && typeof tg.enableVerticalSwipes === 'function') {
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
