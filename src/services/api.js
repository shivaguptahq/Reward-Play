import { getTelegramInitData } from './auth.js';
import { isBrowserMode } from './environment.js';

const inFlightGets = new Map();

export class ApiError extends Error {
  constructor(message, { status = 500, code = 'API_ERROR', data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export async function apiRequest(path, { method = 'GET', body = null, dedupe = false, signal } = {}) {
  // Central API isolation guard: Browser Demo Mode must never contact production D1 APIs
  if (isBrowserMode()) {
    throw new ApiError(
      `Blocked API call (${path}) in Browser Demo Mode.`,
      {
        status: 403,
        code: 'BROWSER_MODE_API_BLOCKED',
      }
    );
  }

  const dedupeKey = dedupe && method === 'GET' ? path : null;
  if (dedupeKey && inFlightGets.has(dedupeKey)) {
    return inFlightGets.get(dedupeKey);
  }

  const run = async () => {
    const initData = getTelegramInitData();
    const headers = {};
    if (initData) {
      headers['X-Telegram-Init-Data'] = initData;
    }
    if (body !== null) {
      headers['Content-Type'] = 'application/json';
    }

    let response;
    try {
      response = await fetch(path, {
        method,
        headers,
        credentials: 'same-origin',
        signal,
        body: body !== null ? JSON.stringify(body) : undefined,
      });
    } catch (fetchErr) {
      if (fetchErr?.name === 'AbortError') {
        throw new ApiError('Search cancelled.', {
          status: 0,
          code: 'ABORTED',
        });
      }
      throw new ApiError('Network error while contacting backend server.', {
        status: 0,
        code: 'NETWORK_ERROR',
      });
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok || (data && data.ok === false)) {
      throw new ApiError(
        (data && data.message) || `Request failed (${response.status})`,
        {
          status: response.status,
          code: (data && data.error) || 'REQUEST_FAILED',
          data,
        }
      );
    }

    return data;
  };

  if (!dedupeKey) {
    return run();
  }

  const promise = run().finally(() => {
    inFlightGets.delete(dedupeKey);
  });
  inFlightGets.set(dedupeKey, promise);
  return promise;
}

// Health & User endpoints
export const apiHealth = () => apiRequest('/api/health', { dedupe: true });
export const apiBootstrapUser = (initData, startParam = '') =>
  apiRequest('/api/user', {
    method: 'POST',
    body: startParam ? { initData, startParam } : { initData },
  });
export const apiGetMe = () => apiRequest('/api/user/me', { dedupe: true });
export const apiGetBalance = () => apiRequest('/api/user/balance', { dedupe: true });
export const apiGetTransactions = (page = 1, limit = 20) =>
  apiRequest(`/api/user/transactions?page=${page}&limit=${limit}`);
export const apiHeartbeat = () =>
  apiRequest('/api/user/heartbeat', { method: 'POST', body: {} });

// Mining endpoints
export const apiMiningStatus = () => apiRequest('/api/mining/status', { dedupe: true });
export const apiMiningStart = () => apiRequest('/api/mining/start', { method: 'POST', body: {} });
export const apiMiningClaim = () => apiRequest('/api/mining/claim', { method: 'POST', body: {} });
export const apiMiningUpgrade = () => apiRequest('/api/mining/upgrade', { method: 'POST', body: {} });

// Check-in & Spin endpoints
export const apiCheckInClaim = (clientDate) =>
  apiRequest('/api/checkin/claim', { method: 'POST', body: { clientDate } });
export const apiSpinClaim = (idempotencyKey, expectedSpinType = null) =>
  apiRequest('/api/spin/claim', {
    method: 'POST',
    body: expectedSpinType ? { idempotencyKey, expectedSpinType } : { idempotencyKey },
  });

// Tasks, Ads & Snake endpoints
export const apiTasksStatus = (clientDate) =>
  apiRequest(`/api/tasks/status?clientDate=${encodeURIComponent(clientDate || '')}`, {
    dedupe: true,
  });
export const apiTasksLinkStart = (taskId, sessionId, clientDate) =>
  apiRequest('/api/tasks/link/start', {
    method: 'POST',
    body: { taskId, sessionId, clientDate },
  });
export const apiTasksLinkVerify = (taskId, sessionId, awayObserved, clientDate) =>
  apiRequest('/api/tasks/link/verify', {
    method: 'POST',
    body: { taskId, sessionId, awayObserved, clientDate },
  });
export const apiTasksBonusClaim = (clientDate) =>
  apiRequest('/api/tasks/bonus/claim', { method: 'POST', body: { clientDate } });
export const apiAdStart = (clientDate) =>
  apiRequest('/api/ads/start', { method: 'POST', body: { clientDate } });
export const apiAdReward = (nonce, postbackSignature = '', clientDate = '') =>
  apiRequest('/api/ads/reward', {
    method: 'POST',
    body: { nonce, postbackSignature, clientDate },
  });
export const apiAdsgramTaskStatus = () =>
  apiRequest('/api/ads/task/start', { method: 'GET', dedupe: true });
export const apiAdsgramTaskStart = () =>
  apiRequest('/api/ads/task/start', { method: 'POST', body: {} });
export const apiAdsgramTaskReward = (nonce, postbackSignature = '') =>
  apiRequest('/api/ads/task/reward', {
    method: 'POST',
    body: { nonce, postbackSignature },
  });
export const apiSnakeStart = (sessionId) =>
  apiRequest('/api/games/snake/start', { method: 'POST', body: { sessionId } });
export const apiSnakeCollect = (sessionId, eventIndex, clientDate) =>
  apiRequest('/api/games/snake/collect', {
    method: 'POST',
    body: { sessionId, eventIndex, clientDate },
  });
export const apiSnakeClaim = (sessionId, mode) =>
  apiRequest('/api/games/snake/claim', {
    method: 'POST',
    body: { sessionId, mode },
  });

// Withdrawals endpoints
export const apiWithdrawalsList = () => apiRequest('/api/withdrawals', { dedupe: true });
export const apiWithdrawalCreate = ({
  method,
  destination,
  bankDetails,
  diamonds,
  idempotencyKey,
}) =>
  apiRequest('/api/withdrawals/create', {
    method: 'POST',
    body: {
      method,
      destination,
      ...(bankDetails ? { bankDetails } : {}),
      diamonds,
      idempotencyKey,
    },
  });

// Wallet-to-Wallet transfer endpoints
export const apiSearchWalletRecipients = (query, { signal } = {}) =>
  apiRequest(`/api/wallet/search?q=${encodeURIComponent(query)}`, { signal });
export const apiLookupWalletRecipient = (uniqueId) =>
  apiRequest(`/api/wallet/recipient?uniqueId=${encodeURIComponent(uniqueId)}`);
export const apiGetWalletTransferStatus = (requestId) =>
  apiRequest(`/api/wallet/transfer?requestId=${encodeURIComponent(requestId)}`);
export const apiWalletTransfer = ({ recipientUniqueId, amount, requestId, idempotencyKey }) => {
  const stableId = requestId || idempotencyKey;
  return apiRequest('/api/wallet/transfer', {
    method: 'POST',
    body: {
      recipientUniqueId,
      amount,
      requestId: stableId,
      idempotencyKey: stableId,
    },
  });
};

// Referral endpoints
export const apiReferralOverview = () => apiRequest('/api/referral/overview', { dedupe: true });
export const apiReferralApply = (referralCode) =>
  apiRequest('/api/referral/apply', {
    method: 'POST',
    body: { referralCode },
  });

// Protected Admin endpoints
export const apiAdminStats = () => apiRequest('/api/admin/stats');
export const apiAdminUsers = (q = '', page = 1, limit = 20) =>
  apiRequest(`/api/admin/users?q=${encodeURIComponent(q)}&page=${page}&limit=${limit}`);
export const apiAdminUserDetails = (telegramId) =>
  apiRequest(`/api/admin/user-details?telegramId=${encodeURIComponent(telegramId)}`);
export const apiAdminAdjustBalance = ({ telegramId, field, delta, reason }) =>
  apiRequest('/api/admin/adjust-balance', {
    method: 'POST',
    body: { telegramId, field, delta, reason },
  });
export const apiAdminWithdrawalsList = (status = '', page = 1, limit = 25) =>
  apiRequest(
    `/api/admin/withdrawals?status=${encodeURIComponent(status)}&page=${page}&limit=${limit}`
  );
export const apiAdminWithdrawalsUpdate = ({ withdrawalId, status, note }) =>
  apiRequest('/api/admin/withdrawals', {
    method: 'POST',
    body: { withdrawalId, status, note },
  });
