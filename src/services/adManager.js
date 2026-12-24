import {
  isAdsgramBusy,
  isAdsgramSupported,
  showInterstitialAd,
  showRewardedAd,
} from '../ads/showRewardedAd.js';
import { audioManager } from './audioManager.js';
import { isBrowserMode } from './environment.js';
import { apiRequest } from './api.js';

export const FRIENDLY_AD_UNAVAILABLE = 'Ad not available, please try again';

let activePlacement = null;

function logAdEventSafe({ gameId, sessionId, placement, format, status, reason = '' }) {
  if (isBrowserMode()) return;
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
    return Boolean(activePlacement) || isAdsgramBusy();
  }

  isAvailable() {
    return isAdsgramSupported();
  }

  async watchRewardedAd({
    gameId,
    sessionId = null,
    placement,
    format = 'rewarded',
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
      const adPromise =
        format === 'interstitial' || format === 'popup'
          ? showInterstitialAd()
          : showRewardedAd();

      logAdEventSafe({
        gameId,
        sessionId,
        placement,
        format,
        status: 'offered',
      });

      const sdkRes = await adPromise;
      if (!sdkRes.completed) {
        logAdEventSafe({
          gameId,
          sessionId,
          placement,
          format,
          status: 'failed',
          reason: sdkRes.aborted ? 'AD_ABORTED' : 'AD_FAILED',
        });
        return {
          ok: false,
          error: sdkRes.aborted ? 'AD_ABORTED' : 'AD_FAILED',
          message: sdkRes.error || FRIENDLY_AD_UNAVAILABLE,
        };
      }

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
    } catch {
      logAdEventSafe({
        gameId,
        sessionId,
        placement,
        format,
        status: 'failed',
        reason: 'AD_FAILED',
      });
      return {
        ok: false,
        error: 'AD_FAILED',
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
