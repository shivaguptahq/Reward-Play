import assert from 'node:assert/strict';
import {
  ADSGRAM_BLOCK_ID,
  ADSGRAM_INTERSTITIAL_BLOCK_ID,
  ADSGRAM_REWARDED_BLOCK_ID,
  ADSGRAM_TASK_BLOCK_ID,
  resetAdsgramStateForTests,
  showInterstitialAd,
  showRewardedAd,
} from '../src/ads/showRewardedAd.js';
import { TASKS_CONFIG } from '../src/config/tasks.js';
import { TASKS_META } from '../functions/_lib/units.js';

// 1. Exact block IDs & reward/limit config
assert.equal(ADSGRAM_REWARDED_BLOCK_ID, '67529');
assert.equal(ADSGRAM_BLOCK_ID, '67529');
assert.equal(ADSGRAM_INTERSTITIAL_BLOCK_ID, 'int-67558');
assert.equal(ADSGRAM_TASK_BLOCK_ID, 'task-67559');

const watchAdCfg = TASKS_CONFIG.find((t) => t.id === 'watch_ads');
assert.equal(watchAdCfg.maxPerDay, 500);
assert.equal(watchAdCfg.rewardPerAd, 1);

assert.equal(TASKS_META.watch_ads.maxPerDay, 500);
assert.equal(TASKS_META.watch_ads.rewardPerAd, 1);
assert.equal(TASKS_META.adsgram_task.rewardPerTask, 1);
assert.equal(TASKS_META.adsgram_task.cooldownMs, 30 * 60 * 1000);

// 2. SDK unavailable -> never completes
delete globalThis.window;
resetAdsgramStateForTests();
const resUnavailable = await showRewardedAd();
assert.equal(resUnavailable.completed, false);
assert.equal(resUnavailable.unavailable, true);

// 3. SDK returns done: false (skipped/closed) -> never completes
const seenBlocks = [];
globalThis.window = {
  Adsgram: {
    init({ blockId }) {
      seenBlocks.push(blockId);
      return {
        async show() {
          return { done: false, error: false };
        },
      };
    },
  },
};
resetAdsgramStateForTests();
const resSkipped = await showRewardedAd();
assert.equal(resSkipped.completed, false);
assert.equal(resSkipped.aborted, true);
assert.equal(seenBlocks.at(-1), '67529');

// 4. SDK returns error: true -> never completes
globalThis.window.Adsgram.init = ({ blockId }) => {
  seenBlocks.push(blockId);
  return { async show() { return { done: true, error: true }; } };
};
resetAdsgramStateForTests();
const resErr = await showInterstitialAd();
assert.equal(resErr.completed, false);
assert.equal(seenBlocks.at(-1), 'int-67558');

// 5. SDK throws -> never completes
globalThis.window.Adsgram.init = () => ({
  async show() { throw new Error('ad failed'); },
});
resetAdsgramStateForTests();
const resThrow = await showRewardedAd();
assert.equal(resThrow.completed, false);
assert.equal(resThrow.failed, true);

// 6. SDK succeeds (done: true && !error) -> completes with blockId & signature
globalThis.window.Adsgram.init = ({ blockId }) => {
  seenBlocks.push(blockId);
  return { async show() { return { done: true, error: false, signature: 'sig_abc' }; } };
};
resetAdsgramStateForTests();
const resOk = await showRewardedAd();
assert.equal(resOk.completed, true);
assert.equal(resOk.blockId, '67529');
assert.equal(resOk.postbackSignature, 'sig_abc');

const resIntOk = await showInterstitialAd();
assert.equal(resIntOk.completed, true);
assert.equal(resIntOk.blockId, 'int-67558');

console.log('ALL ADSGRAM TESTS PASSED (67529, int-67558, task-67559, 500/day, 30m cooldown, strict skip/error blocking).');
