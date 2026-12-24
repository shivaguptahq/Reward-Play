import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import {
  apiGetWalletTransferStatus,
  apiSearchWalletRecipients,
} from '../services/api.js';
import {
  browserGetDemoTransferStatus,
  browserSearchDemoRecipients,
} from '../services/browserService.js';
import { formatRupeesTruncated } from '../constants/withdraw.js';
import { useTelegramBackButton } from '../hooks/useTelegramBackButton.js';
import { DiamondArt } from '../components/art/GameArt.jsx';
import { Button, Modal } from '../components/ui/index.js';
import './WalletTransfer.css';

const UNIT_SCALE = 1_000_000;
const MIN_TRANSFER_DIAMONDS = 1;
const MAX_TRANSFER_DIAMONDS = 1_000_000;
const PENDING_STORAGE_KEY = 'rp_send_pending_request_v1';
const PENDING_TTL_MS = 24 * 60 * 60 * 1000;

const AVATAR_BG_BY_ID = {
  leaf_1: '#0F4D2E',
  leaf_2: '#1F7A45',
  leaf_3: '#1D6B52',
  leaf_4: '#2C6E31',
  crown_1: '#854D0E',
  gem_1: '#0E7490',
};

function formatAvailableBalance(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (Number.isInteger(num)) return num.toLocaleString('en-US');
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
}

function createRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `req_${Date.now()}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function readPendingTransfer(isDemo) {
  try {
    const raw = localStorage.getItem(PENDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.requestId !== 'string') return null;
    if (Boolean(parsed.isDemo) !== Boolean(isDemo)) return null;
    if (Date.now() - Number(parsed.savedAt || 0) > PENDING_TTL_MS) {
      localStorage.removeItem(PENDING_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function savePendingTransfer(entry) {
  try {
    localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // ignore storage errors
  }
}

function buildPendingTransferEntry(requestId, recipient, amount, isDemo) {
  return {
    requestId,
    recipient: {
      uniqueId: recipient.uniqueId,
      name: recipient.name,
      avatarId: recipient.avatarId || 'leaf_1',
    },
    amount,
    savedAt: Date.now(),
    isDemo: Boolean(isDemo),
  };
}

function clearPendingTransfer() {
  try {
    localStorage.removeItem(PENDING_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function ReceiverAvatar({ name, avatarId, size = 38 }) {
  const cleanName = typeof name === 'string' && name.trim() ? name.trim() : 'Player';
  const initial = cleanName.charAt(0).toUpperCase();
  const bg = AVATAR_BG_BY_ID[avatarId] || '#0F4D2E';
  return (
    <span
      className="transfer-avatar"
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
        fontSize: Math.max(14, Math.round(size * 0.42)),
      }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

const VALIDATION_ERROR_CODES = new Set([
  'INVALID_RECIPIENT',
  'RECIPIENT_NOT_FOUND',
  'SELF_TRANSFER',
  'INSUFFICIENT_BALANCE',
  'INVALID_AMOUNT',
  'BELOW_MINIMUM',
  'ABOVE_MAXIMUM',
  'MISSING_IDEMPOTENCY_KEY',
  'IDEMPOTENCY_CONFLICT',
  'DUPLICATE_TRANSFER',
  'unauthenticated',
  'busy',
]);

export default function SendDiamonds() {
  const nav = useNavigate();
  const { balance, user, authStatus, isBrowserDemo, transferDiamonds, syncServerBalance } =
    useRewards();

  // 'receiver' | 'amount' | 'checking' | 'receipt'
  const [screen, setScreen] = useState('receiver');

  // Screen 1: Receiver search
  const [queryInput, setQueryInput] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState(null);
  const [searchState, setSearchState] = useState({
    status: 'idle', // 'idle' | 'loading' | 'results' | 'empty' | 'error'
    results: [],
    error: '',
    retryNonce: 0,
  });

  // Screen 2: Amount & confirmation
  const [amountInput, setAmountInput] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Recovery & Receipt state
  const [pendingRecord, setPendingRecord] = useState(null);
  const [recoveryInfo, setRecoveryInfo] = useState({
    checking: false,
    notCompleted: false,
    error: '',
  });
  const [receipt, setReceipt] = useState(null);
  const [copiedTx, setCopiedTx] = useState(false);

  const requestIdRef = useRef('');
  const submittingRef = useRef(false);
  const searchSeqRef = useRef(0);
  const searchAbortRef = useRef(null);
  const copyTimerRef = useRef(null);

  const canTransferSession = authStatus === 'authenticated' || isBrowserDemo;
  const senderUniqueId = typeof user?.uniqueId === 'string' ? user.uniqueId.trim() : '';
  const availableUnits = Number.isInteger(user?.balanceUnits)
    ? user.balanceUnits
    : Math.max(0, Math.round(Number(balance || 0) * UNIT_SCALE));
  const maxWholeAvailable = Math.floor(availableUnits / UNIT_SCALE);

  const finishWithConfirmedReceipt = useCallback(
    async (serverRes, fallbackRecipient, fallbackAmount) => {
      clearPendingTransfer();
      requestIdRef.current = '';
      setPendingRecord(null);
      setConfirmOpen(false);
      setConfirmError('');

      const txId = serverRes.transactionId || serverRes.transferId || '';
      const confirmedBalance =
        serverRes.balance !== undefined && serverRes.balance !== null ? serverRes.balance : balance;

      if (serverRes.balance !== undefined && serverRes.balance !== null) {
        await syncServerBalance(serverRes.balance, {
          balanceUnits: serverRes.balanceUnits,
          refreshHistory: true,
        }).catch(() => {});
      }

      setReceipt({
        amount: Number(serverRes.amount ?? fallbackAmount ?? 0),
        recipientName:
          serverRes.recipient?.name ||
          serverRes.recipient?.nickname ||
          fallbackRecipient?.name ||
          'Player',
        recipientId: serverRes.recipient?.uniqueId || fallbackRecipient?.uniqueId || '',
        recipientAvatarId:
          serverRes.recipient?.avatarId || fallbackRecipient?.avatarId || 'leaf_1',
        transactionId: txId,
        createdAt: Number(serverRes.createdAt || Date.now()),
        newBalance: confirmedBalance,
      });
      setScreen('receipt');
    },
    [balance, syncServerBalance]
  );

  const checkPendingStatus = useCallback(
    async (pendingEntry) => {
      if (!pendingEntry?.requestId) return;
      setPendingRecord(pendingEntry);
      requestIdRef.current = pendingEntry.requestId;
      setScreen('checking');
      setRecoveryInfo({ checking: true, notCompleted: false, error: '' });

      try {
        const res = isBrowserDemo
          ? browserGetDemoTransferStatus(pendingEntry.requestId)
          : await apiGetWalletTransferStatus(pendingEntry.requestId);

        if (res && res.ok && (res.transactionId || res.transferId)) {
          await finishWithConfirmedReceipt(res, pendingEntry.recipient, pendingEntry.amount);
          return;
        }
        setRecoveryInfo({
          checking: false,
          notCompleted: true,
          error: 'This transfer was not completed.',
        });
      } catch (err) {
        if (err?.code === 'TRANSFER_NOT_FOUND' || err?.status === 404) {
          setRecoveryInfo({
            checking: false,
            notCompleted: true,
            error: 'Your previous transfer did not go through.',
          });
        } else {
          setRecoveryInfo({
            checking: false,
            notCompleted: false,
            error: 'Could not verify transfer status. Check your connection and try again.',
          });
        }
      }
    },
    [finishWithConfirmedReceipt, isBrowserDemo]
  );

  // On mount / session ready: check for any unfinished pending transfer before allowing a new send
  useEffect(() => {
    if (!canTransferSession) return;
    const saved = readPendingTransfer(isBrowserDemo);
    if (saved) {
      checkPendingStatus(saved);
    }
  }, [canTransferSession, checkPendingStatus, isBrowserDemo]);

  useEffect(() => {
    return () => {
      if (searchAbortRef.current) searchAbortRef.current.abort();
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Debounced live prefix search (starts at 3 digits, ignores stale/late responses)
  const cleanDigits = queryInput.trim();
  const isSelfTyped = Boolean(senderUniqueId && cleanDigits === senderUniqueId);

  useEffect(() => {
    if (screen !== 'receiver' || !canTransferSession) return undefined;

    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
      searchAbortRef.current = null;
    }

    if (cleanDigits.length < 3 || isSelfTyped) {
      return undefined;
    }

    const seq = ++searchSeqRef.current;

    if (isBrowserDemo) {
      const timer = setTimeout(() => {
        if (searchSeqRef.current !== seq) return;
        const res = browserSearchDemoRecipients(cleanDigits);
        if (searchSeqRef.current !== seq) return;
        const list = Array.isArray(res?.results) ? res.results : [];
        setSearchState((prev) => ({
          ...prev,
          status: list.length > 0 ? 'results' : 'empty',
          results: list,
          error: '',
        }));
      }, 220);
      return () => clearTimeout(timer);
    }

    const timer = setTimeout(async () => {
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setSearchState((prev) => ({
        ...prev,
        status: 'loading',
        error: '',
      }));

      try {
        const res = await apiSearchWalletRecipients(cleanDigits, {
          signal: controller.signal,
        });
        if (searchSeqRef.current !== seq) return;
        const list = Array.isArray(res?.results) ? res.results : [];
        setSearchState((prev) => ({
          ...prev,
          status: list.length > 0 ? 'results' : 'empty',
          results: list,
          error: '',
        }));
      } catch (err) {
        if (err?.code === 'ABORTED' || searchSeqRef.current !== seq) return;
        setSearchState((prev) => ({
          ...prev,
          status: 'error',
          results: [],
          error: 'Could not search. Check your connection.',
        }));
      }
    }, 300);

    return () => {
      clearTimeout(timer);
    };
  }, [
    canTransferSession,
    cleanDigits,
    isBrowserDemo,
    isSelfTyped,
    screen,
    searchState.retryNonce,
  ]);

  const handleQueryChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D+/g, '').slice(0, 20);
    setQueryInput(digitsOnly);
    if (selectedRecipient && digitsOnly !== selectedRecipient.uniqueId) {
      setSelectedRecipient(null);
    }
    if (digitsOnly.length < 3) {
      setSearchState((prev) => ({
        ...prev,
        status: 'idle',
        results: [],
        error: '',
      }));
    }
  };

  const handleSelectRecipient = (candidate) => {
    if (!candidate?.uniqueId) return;
    setSelectedRecipient(candidate);
    setQueryInput(candidate.uniqueId);
    setSearchState((prev) => ({
      ...prev,
      status: 'results',
      results: prev.results.length > 0 ? prev.results : [candidate],
      error: '',
    }));
  };

  // Screen 2 whole-number validation
  let parsedAmount = null;
  let amountError = '';
  if (amountInput.length > 0) {
    if (!/^\d+$/.test(amountInput)) {
      amountError = 'Enter whole numbers only';
    } else {
      const n = Number(amountInput);
      if (!Number.isSafeInteger(n) || n < MIN_TRANSFER_DIAMONDS) {
        amountError = 'Enter at least 1 diamond';
      } else if (n > MAX_TRANSFER_DIAMONDS) {
        amountError = 'Maximum transfer is 1,000,000 diamonds';
      } else if (n > maxWholeAvailable) {
        amountError = 'Not enough diamonds';
      } else {
        parsedAmount = n;
      }
    }
  }

  const canPayNow =
    Boolean(selectedRecipient) &&
    canTransferSession &&
    parsedAmount !== null &&
    parsedAmount >= MIN_TRANSFER_DIAMONDS &&
    parsedAmount <= MAX_TRANSFER_DIAMONDS &&
    parsedAmount <= maxWholeAvailable;

  const handleAmountChange = (e) => {
    const raw = e.target.value.replace(/\D+/g, '').replace(/^0+(?=\d)/, '').slice(0, 10);
    setConfirmError('');
    requestIdRef.current = '';
    setAmountInput(raw);
  };

  const handleOpenConfirm = () => {
    if (!canPayNow || submittingRef.current) return;
    setConfirmError('');
    if (!requestIdRef.current) {
      requestIdRef.current = createRequestId();
    }
    setConfirmOpen(true);
  };

  const executeTransfer = async (reqIdToUse, recipientToUse, amountToUse) => {
    if (submittingRef.current || !recipientToUse?.uniqueId || !amountToUse) return;
    submittingRef.current = true;
    setSubmitting(true);
    setConfirmError('');

    const stableReqId = reqIdToUse || requestIdRef.current || createRequestId();
    requestIdRef.current = stableReqId;

    const pendingEntry = buildPendingTransferEntry(
      stableReqId,
      recipientToUse,
      amountToUse,
      isBrowserDemo
    );
    savePendingTransfer(pendingEntry);

    try {
      const res = await transferDiamonds({
        recipientUniqueId: recipientToUse.uniqueId,
        amount: amountToUse,
        idempotencyKey: stableReqId,
      });

      if (res && res.success && (res.transfer?.transactionId || res.transfer?.transferId)) {
        await finishWithConfirmedReceipt(res.transfer, pendingEntry.recipient, amountToUse);
        return;
      }

      if (res && VALIDATION_ERROR_CODES.has(res.reason)) {
        clearPendingTransfer();
        if (res.reason !== 'busy') {
          requestIdRef.current = '';
        }
        setConfirmError(res.message || 'Unable to complete transfer.');
        return;
      }

      // Network or ambiguous error after Confirm: check status using saved requestId
      setConfirmOpen(false);
      await checkPendingStatus(pendingEntry);
    } catch {
      setConfirmOpen(false);
      await checkPendingStatus(pendingEntry);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleConfirmSend = () => {
    executeTransfer(requestIdRef.current, selectedRecipient, parsedAmount);
  };

  const handleRetryPending = () => {
    if (!pendingRecord) return;
    executeTransfer(pendingRecord.requestId, pendingRecord.recipient, pendingRecord.amount);
  };

  const handleCancelPending = () => {
    clearPendingTransfer();
    requestIdRef.current = '';
    setPendingRecord(null);
    setRecoveryInfo({ checking: false, notCompleted: false, error: '' });
    setScreen('receiver');
  };

  const handleCopyTransactionId = async () => {
    if (!receipt?.transactionId) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(receipt.transactionId);
      }
      setCopiedTx(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedTx(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleBack = useCallback(() => {
    if (submittingRef.current || submitting) return;
    if (confirmOpen) {
      setConfirmOpen(false);
      return;
    }
    if (screen === 'amount') {
      setConfirmError('');
      setScreen('receiver');
      return;
    }
    // From receiver, checking, or receipt: navigate cleanly back to Wallet without resending
    nav('/wallet');
  }, [confirmOpen, nav, screen, submitting]);

  useTelegramBackButton(true, handleBack);

  const keepInputVisible = (e) => {
    const el = e.currentTarget;
    setTimeout(() => {
      try {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch {
        // ignore
      }
    }, 180);
  };

  const liveRupeeValue =
    amountInput.length > 0 && parsedAmount !== null ? formatRupeesTruncated(parsedAmount) : '';

  return (
    <div className="transfer-page page-enter">
      {/* Header */}
      <header className="transfer-header">
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Back"
          disabled={submitting}
          onClick={handleBack}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="rp-heading" style={{ fontSize: 20 }}>
          {screen === 'receipt' ? 'Transfer Receipt' : 'Send Diamonds'}
        </h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      {/* SCREEN 1: Choose Receiver */}
      {screen === 'receiver' && (
        <div className="transfer-screen">
          <div className="transfer-balance-top" aria-label="My Diamond Balance">
            <DiamondArt size={24} />
            <strong className="transfer-balance-num tabular">
              {authStatus === 'loading' && !isBrowserDemo
                ? 'Loading...'
                : formatAvailableBalance(balance)}
            </strong>
          </div>

          {!canTransferSession && authStatus !== 'loading' && (
            <div className="transfer-alert" role="alert">
              Open this Mini App inside Telegram to send diamonds.
            </div>
          )}

          <div className="transfer-field">
            <label className="transfer-label" htmlFor="send-receiver-search">
              Receiver&apos;s Unique ID
            </label>
            <div className="transfer-search-box">
              <Search size={18} className="transfer-search-icon" aria-hidden="true" />
              <input
                id="send-receiver-search"
                className="transfer-input-inner tabular"
                type="text"
                inputMode="numeric"
                placeholder="Enter Unique ID"
                value={queryInput}
                onChange={handleQueryChange}
                onFocus={keepInputVisible}
                autoComplete="off"
              />
            </div>
          </div>

          <div className="transfer-results-area" aria-live="polite">
            {isSelfTyped ? (
              <div className="transfer-state-msg transfer-state-msg--error">
                You cannot send diamonds to yourself
              </div>
            ) : cleanDigits.length < 3 ? (
              <div className="transfer-state-msg">Enter at least 3 digits</div>
            ) : searchState.status === 'loading' ? (
              <div className="transfer-state-loading">
                <span className="transfer-spinner" aria-hidden="true" />
                <span>Searching users...</span>
              </div>
            ) : searchState.status === 'error' ? (
              <div className="transfer-error-retry">
                <div className="transfer-state-msg transfer-state-msg--error">
                  {searchState.error}
                </div>
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  onClick={() =>
                    setSearchState((prev) => ({
                      ...prev,
                      retryNonce: prev.retryNonce + 1,
                    }))
                  }
                >
                  <RefreshCw size={14} />
                  <span>Retry</span>
                </Button>
              </div>
            ) : searchState.status === 'empty' ? (
              <div className="transfer-state-msg">No user found with this ID</div>
            ) : (
              <ul className="transfer-results-list" aria-label="Matching users">
                {searchState.results.map((item) => {
                  const isSelected = selectedRecipient?.uniqueId === item.uniqueId;
                  return (
                    <li key={item.uniqueId}>
                      <button
                        type="button"
                        className={`transfer-user-row ${isSelected ? 'transfer-user-row--selected' : ''}`.trim()}
                        onClick={() => handleSelectRecipient(item)}
                      >
                        <ReceiverAvatar name={item.name} avatarId={item.avatarId} size={40} />
                        <div className="transfer-user-meta">
                          <span className="transfer-user-name">{item.name}</span>
                          <span className="transfer-user-id tabular">ID {item.uniqueId}</span>
                        </div>
                        {isSelected && (
                          <span className="transfer-user-check" aria-label="Selected">
                            <Check size={16} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="transfer-action-footer">
            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              disabled={!selectedRecipient || !canTransferSession}
              onClick={() => setScreen('amount')}
            >
              Continue
            </Button>
          </div>
        </div>
      )}

      {/* SCREEN 2: Enter Amount */}
      {screen === 'amount' && selectedRecipient && (
        <div className="transfer-screen">
          <div className="transfer-chosen-pill" aria-label="Selected receiver">
            <ReceiverAvatar
              name={selectedRecipient.name}
              avatarId={selectedRecipient.avatarId}
              size={28}
            />
            <span className="transfer-chosen-text">
              To <strong>{selectedRecipient.name}</strong> ·{' '}
              <span className="tabular">{selectedRecipient.uniqueId}</span>
            </span>
          </div>

          <div className="transfer-amount-hero">
            <DiamondArt size={48} />

            <div className="transfer-amount-input-wrap">
              <input
                id="send-amount-input"
                aria-label="Diamond amount"
                className={`transfer-amount-input tabular ${amountError ? 'transfer-amount-input--error' : ''}`.trim()}
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={amountInput}
                onChange={handleAmountChange}
                onFocus={keepInputVisible}
                autoComplete="off"
              />
              {maxWholeAvailable >= 1 && (
                <button
                  type="button"
                  className="transfer-max-text-btn"
                  onClick={() => {
                    setConfirmError('');
                    requestIdRef.current = '';
                    setAmountInput(String(Math.min(maxWholeAvailable, MAX_TRANSFER_DIAMONDS)));
                  }}
                >
                  MAX
                </button>
              )}
            </div>

            <div className="transfer-amount-meta">
              <span className="transfer-available-hint tabular">
                Available: {formatAvailableBalance(balance)} diamonds
              </span>
              {liveRupeeValue && (
                <span className="transfer-rupee-live tabular">≈ ₹{liveRupeeValue}</span>
              )}
            </div>

            {amountError && (
              <div className="transfer-error" role="alert">
                {amountError}
              </div>
            )}
          </div>

          <div className="transfer-action-footer">
            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              disabled={!canPayNow}
              onClick={handleOpenConfirm}
            >
              Pay Now
            </Button>
          </div>
        </div>
      )}

      {/* RECOVERY SCREEN: Status check / Retry on connection drop */}
      {screen === 'checking' && pendingRecord && (
        <div className="transfer-screen transfer-screen--centered">
          <div className="transfer-recovery-block">
            {recoveryInfo.checking ? (
              <>
                <span className="transfer-spinner transfer-spinner--lg" aria-hidden="true" />
                <h2 className="rp-heading">Checking Transfer Status...</h2>
                <p className="transfer-state-msg">
                  Verifying your previous transfer of{' '}
                  <strong className="tabular">{pendingRecord.amount}</strong> diamonds to{' '}
                  <strong>{pendingRecord.recipient?.name}</strong> before allowing another send.
                </p>
              </>
            ) : (
              <>
                <ShieldAlert size={44} color="var(--rp-gold, #D97706)" />
                <h2 className="rp-heading">
                  {recoveryInfo.notCompleted ? 'Transfer Not Completed' : 'Connection Interrupted'}
                </h2>
                <p className="transfer-state-msg" role="alert">
                  {recoveryInfo.error}
                </p>
                <div className="transfer-recovery-summary tabular">
                  Amount: {pendingRecord.amount} · To {pendingRecord.recipient?.name} (ID{' '}
                  {pendingRecord.recipient?.uniqueId})
                </div>
                <div className="transfer-recovery-actions">
                  {recoveryInfo.notCompleted ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={submitting}
                      disabled={submitting}
                      onClick={handleRetryPending}
                    >
                      Retry Transfer
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="primary"
                      size="lg"
                      fullWidth
                      onClick={() => checkPendingStatus(pendingRecord)}
                    >
                      Check Status Again
                    </Button>
                  )}
                  {recoveryInfo.notCompleted && (
                    <Button
                      type="button"
                      variant="soft"
                      size="lg"
                      fullWidth
                      disabled={submitting}
                      onClick={handleCancelPending}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SCREEN 3: Full-Screen Receipt */}
      {screen === 'receipt' && receipt && (
        <div className="transfer-screen transfer-screen--receipt">
          <div className="transfer-receipt-top">
            <CheckCircle2 size={54} color="var(--rp-green)" />
            <h2 className="rp-heading" style={{ fontSize: 22 }}>
              Diamonds Sent
            </h2>
            <div className="transfer-receipt-amount tabular">
              <span>{receipt.amount.toLocaleString('en-US')}</span>
              <span className="transfer-receipt-unit">Diamonds</span>
            </div>
          </div>

          <div className="transfer-receipt-details">
            <div className="transfer-receipt-row">
              <span className="transfer-receipt-label">Receiver</span>
              <span className="transfer-receipt-val">
                <strong>{receipt.recipientName}</strong> (ID{' '}
                <span className="tabular">{receipt.recipientId}</span>)
              </span>
            </div>
            <div className="transfer-receipt-row">
              <span className="transfer-receipt-label">Date &amp; Time</span>
              <span className="transfer-receipt-val tabular">
                {new Date(receipt.createdAt).toLocaleString()}
              </span>
            </div>
            <div className="transfer-receipt-row">
              <span className="transfer-receipt-label">Transaction ID</span>
              <button
                type="button"
                className="transfer-tx-copy-btn tabular"
                onClick={handleCopyTransactionId}
                aria-label="Copy transaction ID"
              >
                <span>{receipt.transactionId}</span>
                {copiedTx ? (
                  <Check size={15} color="var(--rp-green)" />
                ) : (
                  <Copy size={15} />
                )}
              </button>
            </div>
            <div className="transfer-receipt-row">
              <span className="transfer-receipt-label">Updated Balance</span>
              <span className="transfer-receipt-val tabular">
                {formatAvailableBalance(receipt.newBalance)} Diamonds
              </span>
            </div>
          </div>

          <div className="transfer-action-footer">
            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => nav('/wallet')}
            >
              Done
            </Button>
          </div>
        </div>
      )}

      {/* Confirmation Popup */}
      <Modal
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Confirm Transfer"
        sheet
        busy={submitting}
      >
        <div className="transfer-confirm-body">
          <p className="transfer-confirm-question">
            You are about to send{' '}
            <strong className="tabular">
              {parsedAmount !== null ? parsedAmount.toLocaleString('en-US') : 0}
            </strong>{' '}
            {parsedAmount === 1 ? 'diamond' : 'diamonds'} to{' '}
            <strong>{selectedRecipient?.name || 'Player'}</strong> (ID{' '}
            <span className="tabular">{selectedRecipient?.uniqueId || ''}</span>).
          </p>

          {confirmError && (
            <div className="transfer-error" role="alert">
              {confirmError}
            </div>
          )}

          <div className="transfer-confirm-actions">
            <Button
              type="button"
              variant="soft"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={submitting}
              disabled={submitting}
              onClick={handleConfirmSend}
            >
              {submitting ? 'Sending...' : 'Confirm'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
