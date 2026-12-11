export const MONETAG_ZONE_ID = '12452964';
export const MONETAG_SDK_FN = 'show_12452964';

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

async function runLockedAd(executor) {
  if (activeAdPromise) {
    throw new MonetagError(
      'AD_BUSY',
      'An advertisement is already in progress. Please wait.'
    );
  }

  const runPromise = (async () => {
    return await executor();
  })();

  activeAdPromise = runPromise;
  try {
    return await runPromise;
  } finally {
    if (activeAdPromise === runPromise) {
      activeAdPromise = null;
    }
  }
}

/**
 * Triggers a Monetag Rewarded Interstitial (`show_12452964()`).
 * Rejects on missing SDK, duplicate concurrent request, sync throw, or ad failure.
 * Never grants or simulates a reward locally.
 */
export async function showRewardedAd() {
  return runLockedAd(async () => {
    const fn = getMonetagSdkFn();
    if (!fn) {
      throw new MonetagError(
        'AD_NOT_AVAILABLE',
        'Advertisement is currently unavailable. Please try again.'
      );
    }

    try {
      await Promise.resolve(fn());
      return {
        ok: true,
        format: 'rewarded_interstitial',
        completedAt: Date.now(),
      };
    } catch (err) {
      throw new MonetagError(
        'AD_FAILED',
        'Advertisement could not be completed. Please try again.',
        err
      );
    }
  });
}

/**
 * Triggers Monetag In-App Interstitial for non-multiplied flows (e.g. Snake Normal Claim).
 * Respects SDK frequency capping and does not trap the user if the interstitial is unavailable or capped.
 */
export async function showInAppInterstitial(overrides = {}) {
  return runLockedAd(async () => {
    const fn = getMonetagSdkFn();
    if (!fn) {
      return {
        ok: false,
        skipped: true,
        reason: 'AD_NOT_AVAILABLE',
      };
    }

    const config = {
      type: 'inApp',
      inAppSettings: {
        ...IN_APP_INTERSTITIAL_CONFIG.inAppSettings,
        ...(overrides && typeof overrides === 'object' ? overrides : {}),
      },
    };

    try {
      await Promise.resolve(fn(config));
      return {
        ok: true,
        format: 'in_app_interstitial',
        completedAt: Date.now(),
      };
    } catch (err) {
      return {
        ok: false,
        skipped: true,
        reason: 'AD_CAPPED_OR_FAILED',
        error: err,
      };
    }
  });
}

/**
 * Triggers Monetag Rewarded Popup (`show_12452964('pop')`).
 * Strictly rejects on failure or unavailability without granting rewards.
 */
export async function showRewardedPopup() {
  return runLockedAd(async () => {
    const fn = getMonetagSdkFn();
    if (!fn) {
      throw new MonetagError(
        'AD_NOT_AVAILABLE',
        'Advertisement popup is currently unavailable. Please try again.'
      );
    }

    try {
      await Promise.resolve(fn('pop'));
      return {
        ok: true,
        format: 'rewarded_popup',
        completedAt: Date.now(),
      };
    } catch (err) {
      throw new MonetagError(
        'AD_FAILED',
        'Advertisement popup was closed before completion. Please try again.',
        err
      );
    }
  });
}

export function resetMonetagStateForTests() {
  activeAdPromise = null;
}
