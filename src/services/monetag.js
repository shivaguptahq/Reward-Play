export const MONETAG_ZONE_ID = '12452964';
export const MONETAG_SDK_FN = 'show_12452964';

export const AD_NOT_AVAILABLE_MSG = 'Ad is not available right now. Please try again.';
export const AD_BUSY_MSG = 'An advertisement is already in progress. Please wait.';
export const AD_TIMEOUT_MSG = 'Ad is taking too long to start. Please try again.';
export const AD_FAILED_MSG = 'Advertisement could not be completed. Please try again.';

// High enough never to cut off an ad being watched (~30-45s), low enough to recover if SDK hangs
export const AD_SAFETY_TIMEOUT_MS = 65_000;

export const IN_APP_INTERSTITIAL_CONFIG = {
  type: 'inApp',
  inAppSettings: {
    frequency: 2,
    capping: 0.1,
    interval: 30,
    timeout: 5,
    everyPage: false,
  },
};

export class MonetagError extends Error {
  constructor(code, message, cause = null) {
    super(message);
    this.name = 'MonetagError';
    this.code = code;
    this.cause = cause;
  }
}

let activeAdPromise = null;
let inAppInitialized = false;

function getMonetagSdkFn() {
  if (typeof window === 'undefined') return null;
  const fn = window[MONETAG_SDK_FN];
  return typeof fn === 'function' ? fn : null;
}

export function isMonetagAvailable() {
  return Boolean(getMonetagSdkFn());
}

export function isMonetagAdInFlight() {
  return activeAdPromise !== null;
}

/**
 * Awaits `sdkPromise` with a safety timeout so stuck SDK promises release UI & lock.
 * Once timed out, `settled` prevents late resolutions from returning success.
 */
function raceWithSafetyTimeout(sdkPromise, timeoutMs = AD_SAFETY_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new MonetagError('AD_TIMEOUT', AD_TIMEOUT_MSG));
    }, timeoutMs);

    Promise.resolve(sdkPromise)
      .then((res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new MonetagError('AD_FAILED', AD_FAILED_MSG, err));
      });
  });
}

function startLockedAd(rawSdkPromisePromiseFactory, timeoutMs = AD_SAFETY_TIMEOUT_MS) {
  if (activeAdPromise) {
    return Promise.reject(new MonetagError('AD_BUSY', AD_BUSY_MSG));
  }

  let sdkCallPromise;
  try {
    sdkCallPromise = rawSdkPromisePromiseFactory();
  } catch (err) {
    return Promise.reject(
      err instanceof MonetagError
        ? err
        : new MonetagError('AD_FAILED', AD_FAILED_MSG, err)
    );
  }

  const runPromise = raceWithSafetyTimeout(sdkCallPromise, timeoutMs).finally(() => {
    if (activeAdPromise === runPromise) {
      activeAdPromise = null;
    }
  });

  activeAdPromise = runPromise;
  return runPromise;
}

/**
 * Triggers a Monetag Rewarded Interstitial (`show_12452964()`).
 */
export function showRewardedAd({ timeoutMs = AD_SAFETY_TIMEOUT_MS } = {}) {
  if (activeAdPromise) {
    return Promise.reject(new MonetagError('AD_BUSY', AD_BUSY_MSG));
  }

  const fn = getMonetagSdkFn();
  if (!fn) {
    return Promise.reject(new MonetagError('AD_NOT_AVAILABLE', AD_NOT_AVAILABLE_MSG));
  }

  return startLockedAd(() => fn(), timeoutMs).then(() => ({
    ok: true,
    format: 'rewarded_interstitial',
    completedAt: Date.now(),
  }));
}

/**
 * Triggers a Monetag Rewarded Popup (`show_12452964('pop')`).
 * Calls `fn('pop')` synchronously within the user tap call stack to avoid popup blockers.
 */
export function showRewardedPopup({ timeoutMs = AD_SAFETY_TIMEOUT_MS } = {}) {
  if (activeAdPromise) {
    return Promise.reject(new MonetagError('AD_BUSY', AD_BUSY_MSG));
  }

  const fn = getMonetagSdkFn();
  if (!fn) {
    return Promise.reject(new MonetagError('AD_NOT_AVAILABLE', AD_NOT_AVAILABLE_MSG));
  }

  return startLockedAd(() => fn('pop'), timeoutMs).then(() => ({
    ok: true,
    format: 'rewarded_popup',
    completedAt: Date.now(),
  }));
}

/**
 * Initialises Monetag Automatic In-App Interstitial at most once per app load.
 * Grants zero reward and waits briefly for async SDK script readiness if not yet attached.
 */
export function initInAppInterstitialOnce(overrides = {}) {
  if (inAppInitialized || typeof window === 'undefined') {
    return false;
  }

  const runInit = () => {
    if (inAppInitialized) return true;
    const fn = getMonetagSdkFn();
    if (!fn) return false;
    inAppInitialized = true;
    const config = {
      type: 'inApp',
      inAppSettings: {
        ...IN_APP_INTERSTITIAL_CONFIG.inAppSettings,
        ...(overrides && typeof overrides === 'object' ? overrides : {}),
      },
    };
    try {
      Promise.resolve(fn(config)).catch(() => {});
    } catch {
      // Ignore automatic in-app interstitial failure cleanly
    }
    return true;
  };

  if (runInit()) return true;

  // SDK script in index.html loads async; attach a single load listener cleanly
  const sdkScript = document.querySelector(`script[data-zone="${MONETAG_ZONE_ID}"]`);
  if (sdkScript) {
    const onLoad = () => {
      runInit();
      sdkScript.removeEventListener('load', onLoad);
    };
    sdkScript.addEventListener('load', onLoad);
  }
  return false;
}

export function resetMonetagStateForTests() {
  activeAdPromise = null;
  inAppInitialized = false;
}
