import {
  showRewardedAd,
  showRewardedPopup,
  isMonetagAvailable,
  isMonetagAdInFlight,
} from './monetag.js';
import { audioManager } from './audioManager.js';
import { isBrowserMode } from './environment.js';
import { apiRequest } from './api.js';

export const FRIENDLY_AD_UNAVAILABLE = 'Ad not available, please try again';

let activePlacement = null;

function logAdEventSafe({ gameId, sessionId, placement, format, status, reason = '' }) {
  if (isBrowserMode()) return;
  // Never await before popup; fire-and-forget audit trail when not critical
  apiRequest('/api/games/ad/event', {
    method: 'POST',
    body: {
      gameId,
      sessionId: sessionId || null,
      placement,
      format,
      status,
      reason,
    },
  }).catch(() => {});
}

class SharedAdManager {
  isBusy() {
    return Boolean(activePlacement) || isMonetagAdInFlight();
  }

  isAvailable() {
    return isMonetagAvailable();
  }

  /**
   * Triggers a user-initiated rewarded ad (`interstitial` or `popup`).
   * IMPORTANT: For `format === 'popup'`, `showRewardedPopup()` is invoked synchronously
   * before any async wait so popup blockers allow it cleanly.
   */
  async watchRewardedAd({
    gameId,
    sessionId = null,
    placement,
    format = 'interstitial',
    onPause = null,
    onResume = null,
  }) {
    if (this.isBusy()) {
      return {
        ok: false,
        error: 'AD_BUSY',
        message: 'An ad is already open. Please wait.',
      };
    }

    if (!this.isAvailable()) {
      logAdEventSafe({
        gameId,
        sessionId,
        placement,
        format,
        status: 'failed',
        reason: 'SDK_UNAVAILABLE',
      });
      return {
        ok: false,
        error: 'AD_UNAVAILABLE',
        message: FRIENDLY_AD_UNAVAILABLE,
      };
    }

    activePlacement = placement;
    audioManager.pauseForAd();
    if (typeof onPause === 'function') {
      try {
        onPause();
      } catch {
        // ignore pause hook errors
      }
    }

    try {
      // Trigger SDK directly on tap call stack!
      const adPromise =
        format === 'popup' ? showRewardedPopup() : showRewardedAd();

      // Record "offered" concurrently after SDK trigger
      logAdEventSafe({
        gameId,
        sessionId,
        placement,
        format,
        status: 'offered',
      });

      const sdkRes = await adPromise;
      logAdEventSafe({
        gameId,
        sessionId,
        placement,
        format,
        status: 'completed',
      });

      return {
        ok: true,
        format: sdkRes.format,
        completedAt: sdkRes.completedAt,
      };
    } catch (err) {
      logAdEventSafe({
        gameId,
        sessionId,
        placement,
        format,
        status: 'failed',
        reason: err?.code || 'AD_FAILED',
      });
      return {
        ok: false,
        error: err?.code || 'AD_FAILED',
        message: FRIENDLY_AD_UNAVAILABLE,
      };
    } finally {
      activePlacement = null;
      audioManager.resumeFromAd();
      if (typeof onResume === 'function') {
        try {
          onResume();
        } catch {
          // ignore resume hook errors
        }
      }
    }
  }
}

export const adManager = new SharedAdManager();
export default adManager;
