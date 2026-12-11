import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { apiLookupWalletRecipient } from '../services/api.js';
import { browserLookupDemoRecipient } from '../services/browserService.js';
import diamondImg from '../images/diamond-logo-2-Photoroom.png';
import './WalletTransfer.css';

const UNIT_SCALE = 1_000_000;
const MIN_TRANSFER_UNITS = 1 * UNIT_SCALE;
const UNIQUE_ID_REGEX = /^\d{6,20}$/;

function parseExactUnitsClient(rawStr) {
  if (typeof rawStr !== 'string') return null;
  const trimmed = rawStr.trim();
  if (!/^\d+(?:\.\d{1,6})?$/.test(trimmed)) return null;
  const [wholeStr, fracStr = ''] = trimmed.split('.');
  if (wholeStr.length > 10) return null;
  const units = Number(wholeStr) * UNIT_SCALE + Number(fracStr.padEnd(6, '0'));
  if (!Number.isSafeInteger(units) || units <= 0) return null;
  return units;
}

function formatDiamonds(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '0';
  return Number(num.toFixed(6)).toString();
}

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `tr_${Date.now()}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `tr_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export default function SendDiamonds() {
  const nav = useNavigate();
  const { balance, user, authStatus, isBrowserDemo, transferDiamonds } = useRewards();

  const [recipientIdInput, setRecipientIdInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [touched, setTouched] = useState({ recipient: false, amount: false });
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const [lookupState, setLookupState] = useState({
    status: 'idle', // 'idle' | 'loading' | 'valid' | 'error'
    recipient: null,
    error: '',
    checkedId: '',
  });

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [verifyingBeforeModal, setVerifyingBeforeModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completedTransfer, setCompletedTransfer] = useState(null);

  const activeIdempotencyKeyRef = useRef('');
  const isSubmittingRef = useRef(false);
  const lookupSeqRef = useRef(0);

  const trimmedRecipientId = recipientIdInput.trim();
  const senderUniqueId = typeof user?.uniqueId === 'string' ? user.uniqueId.trim() : '';
  const availableUnits = Number.isInteger(user?.balanceUnits)
    ? user.balanceUnits
    : Math.max(0, Math.round(Number(balance || 0) * UNIT_SCALE));

  // Client validation for Recipient ID format & self-transfer
  let recipientFormatError = '';
  if (!trimmedRecipientId) {
    recipientFormatError = 'Enter recipient Unique ID';
  } else if (!UNIQUE_ID_REGEX.test(trimmedRecipientId)) {
    recipientFormatError = 'Unique ID must be 6 to 20 digits';
  } else if (senderUniqueId && trimmedRecipientId === senderUniqueId) {
    recipientFormatError = 'You cannot send diamonds to your own wallet';
  }

  // Client validation for Transfer Amount (exact integer micro-diamond units)
  const parsedAmountUnits = parseExactUnitsClient(amountInput);
  let amountError = '';
  if (!amountInput.trim()) {
    amountError = 'Enter transfer amount';
  } else if (parsedAmountUnits === null) {
    amountError = 'Enter a valid numeric amount (up to 6 decimals)';
  } else if (parsedAmountUnits < MIN_TRANSFER_UNITS) {
    amountError = 'Minimum transfer amount is 1 Diamond';
  } else if (parsedAmountUnits > availableUnits) {
    amountError = 'Transfer amount exceeds available balance';
  }

  const canTransferSession = authStatus === 'authenticated' || isBrowserDemo;

  // Debounced server lookup (Telegram) or local format validation (Browser Demo)
  useEffect(() => {
    if (!canTransferSession || recipientFormatError) {
      return undefined;
    }

    if (isBrowserDemo) {
      const demoTimer = setTimeout(() => {
        const res = browserLookupDemoRecipient(trimmedRecipientId);
        setLookupState(
          res && res.ok
            ? {
                status: 'valid',
                recipient: res.recipient,
                error: '',
                checkedId: trimmedRecipientId,
              }
            : {
                status: 'error',
                recipient: null,
                error: res?.message || 'Invalid recipient wallet ID.',
                checkedId: trimmedRecipientId,
              }
        );
      }, 0);
      return () => clearTimeout(demoTimer);
    }

    const seq = ++lookupSeqRef.current;
    const timer = setTimeout(async () => {
      setLookupState((prev) => ({
        status: 'loading',
        recipient: prev.checkedId === trimmedRecipientId ? prev.recipient : null,
        error: '',
        checkedId: trimmedRecipientId,
      }));
      try {
        const res = await apiLookupWalletRecipient(trimmedRecipientId);
        if (lookupSeqRef.current !== seq) return;
        setLookupState({
          status: 'valid',
          recipient: res.recipient,
          error: '',
          checkedId: trimmedRecipientId,
        });
      } catch (err) {
        if (lookupSeqRef.current !== seq) return;
        setLookupState({
          status: 'error',
          recipient: null,
          error: err?.message || 'Recipient wallet ID does not exist.',
          checkedId: trimmedRecipientId,
        });
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [canTransferSession, isBrowserDemo, recipientFormatError, trimmedRecipientId]);

  useEffect(() => {
    if (!confirmOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        setConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen, submitting]);

  const handleRecipientChange = (e) => {
    const cleaned = e.target.value.replace(/[^\d]/g, '').slice(0, 20);
    setRecipientIdInput(cleaned);
    setConfirmError('');
    activeIdempotencyKeyRef.current = '';
    setLookupState({ status: 'idle', recipient: null, error: '', checkedId: '' });
  };

  const handleAmountKeyDown = (e) => {
    if (['e', 'E', '+', '-', ','].includes(e.key)) {
      e.preventDefault();
    }
  };

  const handleAmountChange = (e) => {
    const raw = e.target.value;
    if (raw === '') {
      setAmountInput('');
      setConfirmError('');
      activeIdempotencyKeyRef.current = '';
      return;
    }
    if (/^\d*(?:\.\d{0,6})?$/.test(raw)) {
      setAmountInput(raw);
      setConfirmError('');
      activeIdempotencyKeyRef.current = '';
    }
  };

  const handleMax = () => {
    if (availableUnits <= 0) return;
    setAmountInput(formatDiamonds(availableUnits / UNIT_SCALE));
    setTouched((prev) => ({ ...prev, amount: true }));
    setConfirmError('');
    activeIdempotencyKeyRef.current = '';
  };

  const handlePrepareSend = async (e) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setConfirmError('');

    if (!canTransferSession) {
      setConfirmError('Open this app inside Telegram to transfer diamonds.');
      return;
    }
    if (recipientFormatError || amountError) return;

    let recipient = lookupState.status === 'valid' && lookupState.checkedId === trimmedRecipientId
      ? lookupState.recipient
      : null;

    if (!recipient) {
      if (isBrowserDemo) {
        const demoLookup = browserLookupDemoRecipient(trimmedRecipientId);
        if (!demoLookup || !demoLookup.ok) {
          setLookupState({
            status: 'error',
            recipient: null,
            error: demoLookup?.message || 'Invalid recipient wallet ID.',
            checkedId: trimmedRecipientId,
          });
          return;
        }
        recipient = demoLookup.recipient;
        setLookupState({
          status: 'valid',
          recipient,
          error: '',
          checkedId: trimmedRecipientId,
        });
      } else {
        setVerifyingBeforeModal(true);
        try {
          setLookupState({ status: 'loading', recipient: null, error: '', checkedId: trimmedRecipientId });
          const res = await apiLookupWalletRecipient(trimmedRecipientId);
          recipient = res.recipient;
          setLookupState({
            status: 'valid',
            recipient,
            error: '',
            checkedId: trimmedRecipientId,
          });
        } catch (err) {
          setLookupState({
            status: 'error',
            recipient: null,
            error: err?.message || 'Recipient wallet ID does not exist.',
            checkedId: trimmedRecipientId,
          });
          return;
        } finally {
          setVerifyingBeforeModal(false);
        }
      }
    }

    if (!activeIdempotencyKeyRef.current) {
      activeIdempotencyKeyRef.current = createIdempotencyKey();
    }
    setConfirmOpen(true);
  };

  const handleConfirmTransfer = async () => {
    if (isSubmittingRef.current || submitting) return;
    isSubmittingRef.current = true;
    setSubmitting(true);
    setConfirmError('');

    try {
      const idempotencyKey = activeIdempotencyKeyRef.current || createIdempotencyKey();
      activeIdempotencyKeyRef.current = idempotencyKey;

      const res = await transferDiamonds({
        recipientUniqueId: trimmedRecipientId,
        amount: amountInput.trim(),
        idempotencyKey,
      });

      if (res && res.success) {
        setCompletedTransfer(res.transfer);
        setConfirmOpen(false);
        activeIdempotencyKeyRef.current = '';
      } else {
        setConfirmError(res?.message || 'Transfer could not be completed. Please try again.');
      }
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setCompletedTransfer(null);
    setRecipientIdInput('');
    setAmountInput('');
    setTouched({ recipient: false, amount: false });
    setSubmitAttempted(false);
    setConfirmError('');
    activeIdempotencyKeyRef.current = '';
  };

  const showRecipientError =
    (touched.recipient || submitAttempted) && (Boolean(recipientFormatError) || lookupState.status === 'error');
  const displayRecipientError = recipientFormatError || lookupState.error;
  const showAmountError = (touched.amount || submitAttempted) && Boolean(amountError);

  const canOpenConfirm =
    canTransferSession &&
    !recipientFormatError &&
    !amountError &&
    lookupState.status !== 'error' &&
    !verifyingBeforeModal &&
    !submitting;

  return (
    <div className="transfer-page">
      <header className="transfer-header">
        <button
          type="button"
          className="transfer-back-btn"
          onClick={() => nav('/wallet')}
          aria-label="Back to Wallet"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="transfer-title">Send Diamonds</h1>
        <div className="transfer-header-spacer" aria-hidden="true" />
      </header>

      {completedTransfer ? (
        <section className="transfer-success-card" role="status" aria-live="polite">
          <div className="transfer-success-icon" aria-hidden="true">
            <CheckCircle2 size={28} />
          </div>
          <h2 className="transfer-success-title">Diamonds Sent</h2>
          <div className="transfer-success-amount">
            -{formatDiamonds(completedTransfer.amount)} Diamonds
          </div>

          <div className="transfer-summary-rows">
            <div className="transfer-summary-row">
              <span>Recipient</span>
              <strong>{completedTransfer.recipient?.nickname}</strong>
            </div>
            <div className="transfer-summary-row">
              <span>Recipient ID</span>
              <strong>{completedTransfer.recipient?.maskedUniqueId}</strong>
            </div>
            <div className="transfer-summary-row">
              <span>Transaction ID</span>
              <strong>{completedTransfer.transferId}</strong>
            </div>
            <div className="transfer-summary-row">
              <span>New Balance</span>
              <strong>{formatDiamonds(completedTransfer.balance)} Diamonds</strong>
            </div>
          </div>

          <div className="transfer-modal-actions" style={{ width: '100%' }}>
            <button type="button" className="transfer-cancel-btn" onClick={handleReset}>
              Send Again
            </button>
            <button type="button" className="btn btn-primary" onClick={() => nav('/wallet')}>
              Back to Wallet
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="transfer-balance-card" aria-label="Available Balance">
            <div className="transfer-balance-label">Available Balance</div>
            <div className="transfer-balance-row">
              <img src={diamondImg} alt="Diamond" className="transfer-balance-diamond" />
              <span className="transfer-balance-value">{formatDiamonds(balance)}</span>
              <span className="transfer-balance-unit">Diamonds</span>
            </div>
          </section>

          <form className="transfer-form" onSubmit={handlePrepareSend} noValidate>
            {isBrowserDemo && (
              <div className="transfer-helper-text" role="note" style={{ marginBottom: 4 }}>
                Browser Demo: Transfers update your local browser balance only and are not real financial transfers.
              </div>
            )}
            <div className="transfer-field">
              <label className="transfer-label" htmlFor="send-recipient-id">
                Recipient Wallet Address
              </label>
              <input
                id="send-recipient-id"
                type="text"
                inputMode="numeric"
                className="transfer-input"
                placeholder="Enter recipient's Unique ID"
                value={recipientIdInput}
                onChange={handleRecipientChange}
                onBlur={() => setTouched((prev) => ({ ...prev, recipient: true }))}
                autoComplete="off"
                disabled={submitting}
              />

              {lookupState.status === 'loading' && !recipientFormatError && (
                <div className="transfer-helper-text">Verifying recipient wallet...</div>
              )}

              {showRecipientError && displayRecipientError && (
                <div className="transfer-error-text" role="alert">
                  {displayRecipientError}
                </div>
              )}

              {lookupState.status === 'valid' && lookupState.recipient && !recipientFormatError && (
                <div className="transfer-recipient-card" role="status">
                  <div>
                    <div className="transfer-recipient-name">{lookupState.recipient.nickname}</div>
                    <div className="transfer-recipient-id">
                      ID: {lookupState.recipient.maskedUniqueId}
                    </div>
                  </div>
                  <span className="transfer-recipient-badge">Verified</span>
                </div>
              )}
            </div>

            <div className="transfer-field">
              <div className="transfer-label-row">
                <label className="transfer-label" htmlFor="send-amount-input">
                  Transfer Amount
                </label>
                <span className="transfer-available-hint">
                  Available Balance: {formatDiamonds(balance)} Diamonds
                </span>
              </div>

              <div className="transfer-amount-box">
                <input
                  id="send-amount-input"
                  type="text"
                  inputMode="decimal"
                  className="transfer-amount-input"
                  placeholder="Min 1 Diamond"
                  value={amountInput}
                  onKeyDown={handleAmountKeyDown}
                  onChange={handleAmountChange}
                  onBlur={() => setTouched((prev) => ({ ...prev, amount: true }))}
                  disabled={submitting}
                />
                <button
                  type="button"
                  className="transfer-max-btn"
                  onClick={handleMax}
                  disabled={availableUnits <= 0 || submitting}
                >
                  MAX
                </button>
              </div>

              {showAmountError && amountError && (
                <div className="transfer-error-text" role="alert">
                  {amountError}
                </div>
              )}
            </div>

            {confirmError && !confirmOpen && (
              <div className="transfer-error-banner" role="alert">
                {confirmError}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary transfer-submit-btn"
              disabled={!canOpenConfirm}
            >
              {verifyingBeforeModal ? 'Verifying Recipient...' : 'SEND DIAMONDS'}
            </button>
          </form>
        </>
      )}

      {confirmOpen && lookupState.recipient && (
        <div
          className="transfer-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="transfer-confirm-title"
          onClick={() => {
            if (!submitting) setConfirmOpen(false);
          }}
        >
          <div className="transfer-modal-card" onClick={(e) => e.stopPropagation()}>
            <h2 id="transfer-confirm-title" className="transfer-modal-title">
              Confirm Transfer
            </h2>

            <div className="transfer-summary-rows">
              <div className="transfer-summary-row">
                <span>Recipient Nickname</span>
                <strong>{lookupState.recipient.nickname}</strong>
              </div>
              <div className="transfer-summary-row">
                <span>Recipient Unique ID</span>
                <strong>{lookupState.recipient.maskedUniqueId}</strong>
              </div>
              <div className="transfer-summary-row">
                <span>Transfer Amount</span>
                <strong>{formatDiamonds(parsedAmountUnits / UNIT_SCALE)} Diamonds</strong>
              </div>
              <div className="transfer-summary-row">
                <span>Transfer Fee</span>
                <strong>0 Diamonds</strong>
              </div>
              <div className="transfer-summary-divider" />
              <div className="transfer-summary-row">
                <span>Total Deduction</span>
                <strong>{formatDiamonds(parsedAmountUnits / UNIT_SCALE)} Diamonds</strong>
              </div>
            </div>

            {confirmError && (
              <div className="transfer-error-banner" role="alert">
                {confirmError}
              </div>
            )}

            <div className="transfer-modal-actions">
              <button
                type="button"
                className="transfer-cancel-btn"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={handleConfirmTransfer}
              >
                {submitting ? 'Transferring...' : 'Confirm Transfer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
