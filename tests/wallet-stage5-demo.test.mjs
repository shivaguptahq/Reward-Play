import assert from 'node:assert/strict';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};
globalThis.window = { location: { origin: 'https://example.test', hash: '' } };

const { loadBrowserState, saveBrowserState } = await import('../src/services/browserStorage.js');
const {
  browserSearchDemoRecipients,
  browserTransferDiamonds,
  browserGetDemoTransferStatus,
} = await import('../src/services/browserService.js');

// Seed demo balance = 25.50 Diamonds
const initSt = loadBrowserState();
saveBrowserState({ ...initSt, balanceUnits: 25_500_000 });

// 1. Search < 3 digits rejected, 3+ digits returns exact-first <= 10, excludes self
assert.equal(browserSearchDemoRecipients('10').ok, false);
const s1 = browserSearchDemoRecipients('100');
assert.equal(s1.ok, true);
assert(s1.results.length >= 3 && s1.results.length <= 10);
assert(s1.results.every((r) => r.uniqueId !== initSt.uniqueId));
assert.deepEqual(Object.keys(s1.results[0]).sort(), ['avatarId', 'name', 'uniqueId']);

// 2. Whole-number transfer from 25.50 sends 20 leaving 5.50, TR+10 ID, recoverable by requestId
const trRes = browserTransferDiamonds({
  recipientUniqueId: '1002003001',
  amount: 20,
  idempotencyKey: 'req_demo_recovery_1',
});
assert.equal(trRes.ok, true);
assert.match(trRes.transactionId, /^TR[A-Z0-9]{10}$/);
assert.equal(trRes.balance, 5.5);

// 3. Recovery lookup by requestId returns completed receipt
const stRes = browserGetDemoTransferStatus('req_demo_recovery_1');
assert.equal(stRes.ok, true);
assert.equal(stRes.status, 'completed');
assert.equal(stRes.transactionId, trRes.transactionId);

// 4. Unknown requestId returns 404 TRANSFER_NOT_FOUND
const missRes = browserGetDemoTransferStatus('req_unknown_999');
assert.equal(missRes.ok, false);
assert.equal(missRes.status, 404);

console.log('ALL STAGE 5 DEMO FLOW CHECKS PASSED');
