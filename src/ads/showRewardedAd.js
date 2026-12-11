// Official AdsGram Rewarded Ad integration for Tasks -> Watch Ad & Earn.
// Never fabricates ad completions or uses fake timers.

export const ADSGRAM_BLOCK_ID = '64921';

let activeAdPromise = null;

export function getAdsgramBlockId() {
  return ADSGRAM_BLOCK_ID;
}

export function isAdsgramSupported() {
  return Boolean(
    getAdsgramBlockId() &&
      typeof window !== 'undefined' &&
      window.Adsgram &&
      typeof window.Adsgram.init === 'function'
  );
}

export function isAdsgramBusy() {
  return activeAdPromise !== null;
}

/**
 * Triggers an AdsGram Rewarded Ad using blockId "64921".
 * Resolves with `{ completed: true, blockId, postbackSignature }` ONLY when the
 * AdsGram SDK explicitly reports completion (`result.done === true && !result.error`).
 * Returns `{ completed: false, ... }` when unavailable, failed to load, closed early, or busy.
 */
export async function showRewardedAd({ blockId = ADSGRAM_BLOCK_ID } = {}) {
  if (activeAdPromise) {
    return { completed: false, busy: true, error: 'An advertisement is already running.' };
  }

  const resolvedBlockId = String(blockId || ADSGRAM_BLOCK_ID).trim();
  const adsgramSdk =
    typeof window !== 'undefined' && window.Adsgram && typeof window.Adsgram.init === 'function'
      ? window.Adsgram
      : null;

  if (!adsgramSdk || !resolvedBlockId) {
    return {
      completed: false,
      unavailable: true,
      error: 'Rewarded ads are currently unavailable. Please try again later.',
    };
  }

  const runPromise = (async () => {
    try {
      const controller = adsgramSdk.init({ blockId: resolvedBlockId });
      if (!controller || typeof controller.show !== 'function') {
        return {
          completed: false,
          unavailable: true,
          error: 'Rewarded ads failed to initialize. Please try again later.',
        };
      }

      const result = await controller.show();
      if (result && result.done === true && !result.error) {
        return {
          completed: true,
          blockId: resolvedBlockId,
          postbackSignature: typeof result.signature === 'string' ? result.signature : '',
        };
      }

      return {
        completed: false,
        aborted: true,
        error: 'Ad was not completed. Watch the full ad to earn your reward.',
      };
    } catch {
      return {
        completed: false,
        failed: true,
        error: 'Ad failed to load or was closed before completion.',
      };
    }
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

export function resetAdsgramStateForTests() {
  activeAdPromise = null;
}
