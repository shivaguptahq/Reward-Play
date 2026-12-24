// Official AdsGram SDK integration for Reward Play.
// Rewarded: blockId "67529" | Interstitial: blockId "int-67558" | Task: blockId "task-67559".
// Never fabricates ad completions or uses fake timers.

export const ADSGRAM_REWARDED_BLOCK_ID = '67529';
export const ADSGRAM_BLOCK_ID = ADSGRAM_REWARDED_BLOCK_ID;
export const ADSGRAM_INTERSTITIAL_BLOCK_ID = 'int-67558';
export const ADSGRAM_TASK_BLOCK_ID = 'task-67559';

let activeAdPromise = null;

export function getAdsgramBlockId() {
  return ADSGRAM_REWARDED_BLOCK_ID;
}

export function isAdsgramSupported() {
  return Boolean(
    typeof window !== 'undefined' &&
      window.Adsgram &&
      typeof window.Adsgram.init === 'function'
  );
}

export function isAdsgramBusy() {
  return activeAdPromise !== null;
}

async function runAdsgramBlock(blockId, formatLabel) {
  if (activeAdPromise) {
    return { completed: false, busy: true, error: 'An advertisement is already running.' };
  }

  const resolvedBlockId = String(blockId || '').trim();
  const adsgramSdk =
    typeof window !== 'undefined' && window.Adsgram && typeof window.Adsgram.init === 'function'
      ? window.Adsgram
      : null;

  if (!adsgramSdk || !resolvedBlockId) {
    return {
      completed: false,
      unavailable: true,
      error: 'Ads are currently unavailable. Please try again later.',
    };
  }

  const runPromise = (async () => {
    try {
      const controller = adsgramSdk.init({ blockId: resolvedBlockId });
      if (!controller || typeof controller.show !== 'function') {
        return {
          completed: false,
          unavailable: true,
          error: 'Ads failed to initialize. Please try again later.',
        };
      }

      const result = await controller.show();
      if (result && result.done === true && !result.error) {
        return {
          completed: true,
          format: formatLabel,
          blockId: resolvedBlockId,
          postbackSignature: typeof result.signature === 'string' ? result.signature : '',
          completedAt: Date.now(),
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

export function showRewardedAd({ blockId = ADSGRAM_REWARDED_BLOCK_ID } = {}) {
  return runAdsgramBlock(blockId, 'rewarded');
}

export function showInterstitialAd({ blockId = ADSGRAM_INTERSTITIAL_BLOCK_ID } = {}) {
  return runAdsgramBlock(blockId, 'interstitial');
}

export async function requireRewardedAd({ blockId = ADSGRAM_REWARDED_BLOCK_ID } = {}) {
  const res = await showRewardedAd({ blockId });
  if (!res.completed) {
    const err = new Error(res.error || 'Ad was not completed.');
    err.code = res.busy ? 'AD_BUSY' : res.unavailable ? 'AD_UNAVAILABLE' : 'AD_NOT_COMPLETED';
    throw err;
  }
  return res;
}

export async function requireInterstitialAd({ blockId = ADSGRAM_INTERSTITIAL_BLOCK_ID } = {}) {
  const res = await showInterstitialAd({ blockId });
  if (!res.completed) {
    const err = new Error(res.error || 'Ad was not completed.');
    err.code = res.busy ? 'AD_BUSY' : res.unavailable ? 'AD_UNAVAILABLE' : 'AD_NOT_COMPLETED';
    throw err;
  }
  return res;
}

export function resetAdsgramStateForTests() {
  activeAdPromise = null;
}
