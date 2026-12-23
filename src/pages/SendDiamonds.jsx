import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, UserCheck } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { apiLookupWalletRecipient } from '../services/api.js';
import { formatRupeesTruncated } from '../constants/withdraw.js';
import { browserLookupDemoRecipient } from '../services/browserService.js';
import { DiamondArt } from '../components/art/GameArt.jsx';
import { Button, Card, Modal } from '../components/ui/index.js';
import './WalletTransfer.css';

const UNIT_SCALE = 1_000_000;
const MIN_TRANSFER_DIAMONDS = 1;
const MAX_TRANSFER_DIAMONDS = 1_000_000;
const UNIQUE_ID_REGEX = /^\d{6,20}$/;

function formatAvailableBalance(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (Number.isInteger(num)) return num.toLocaleString('en-US');
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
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
  const maxWholeAvailable = Math.floor(availableUnits / UNIT_SCALE);

  // Recipient validation
  let recipientFormatError = '';
  if (!trimmedRecipientId) {
    recipientFormatError = 'Enter receiver Unique ID';
  } else if (!/^\d+$/.test(trimmedRecipientId)) {
    recipientFormatError = 'Unique ID must contain digits only';
  } else if (!UNIQUE_ID_REGEX.test(trimmedRecipientId)) {
    recipientFormatError = 'Unique ID must be 6 to 20 digits';
  } else if (senderUniqueId && trimmedRecipientId === senderUniqueId) {
    recipientFormatError = 'You cannot send diamonds to your own ID';
  }

  // Whole-number amount validation
  const trimmedAmount = amountInput.trim();
  let parsedWholeAmount = null;
  let amountError = '';
  if (!trimmedAmount) {
    amountError = 'Enter diamond amount';
  } else if (trimmedAmount.startsWith('-')) {
    amountError = 'Amount cannot be negative';
  } else if (trimmedAmount.includes('.')) {
    amountError = 'Enter whole numbers only (no decimals)';
  } else if (!/^\d+$/.test(trimmedAmount)) {
    amountError = 'Enter a valid whole number';
  } else {
    const val = Number(trimmedAmount);
    if (!Number.isSafeInteger(val) || val <= 0) {
      amountError = 'Amount must be at least 1 diamond';
    } else if (val < MIN_TRANSFER_DIAMONDS) {
      amountError = `Minimum transfer is ${MIN_TRANSFER_DIAMONDS} diamond`;
    } else if (val > MAX_TRANSFER_DIAMONDS) {
      amountError = `Maximum transfer is ${MAX_TRANSFER_DIAMONDS.toLocaleString('en-US')} diamonds`;
    } else if (val * UNIT_SCALE > availableUnits) {
      amountError = 'Amount is greater than your available balance';
    } else {
      parsedWholeAmount = val;
    }
  }

  const canTransferSession = authStatus === 'authenticated' || isBrowserDemo;

  // Debounced server lookup (Telegram) or local format validation (Browser Demo)
  useEffect(() => {
    if (!canTransferSession || recipientFormatError) {
      return undefined;
    }

    if (isBrowserDemo) {
      const timer = setTimeout(() => {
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
                error: res?.message || 'Recipient ID not found.',
                checkedId: trimmedRecipientId,
              }
        );
      }, 0);
  return () => clearTimeout(timer);
    }

    const seq = ++lookupSeqRef.current;
    const timer = setTimeout(async () => {
      setLookupState((prev) => ({
        ...prev,
        status: 'loading',
        error: '',
        checkedId: trimmedRecipientId,
      }));
      try {
        const res = await apiLookupWalletRecipient(trimmedRecipientId);
        if (lookupSeqRef.current !== seq) return;
        if (res && res.ok && res.recipient) {
          setLookupState({
            status: 'valid',
            recipient: res.recipient,
            error: '',
            checkedId: trimmedRecipientId,
          });
        } else {
          setLookupState({
            status: 'error',
            recipient: null,
            error: 'Recipient ID not found.',
            checkedId: trimmedRecipientId,
          });
        }
      } catch (err) {
        if (lookupSeqRef.current !== seq) return;
        setLookupState({
          status: 'error',
          recipient: null,
          error: err?.message || 'Unable to verify recipient ID.',
          checkedId: trimmedRecipientId,
        });
      }
    }, 350);

  return () => clearTimeout(timer);
  }, [canTransferSession, isBrowserDemo, recipientFormatError, trimmedRecipientId]);

  const showRecipientError =
    (touched.recipient || submitAttempted) &&
    (recipientFormatError ||
      (lookupState.checkedId === trimmedRecipientId && lookupState.status === 'error'
        ? lookupState.error
        : ''));

  const showAmountError = (touched.amount || submitAttempted) && amountError;

  const handleContinue = async (e) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setConfirmError('');

    if (!canTransferSession) {
      setConfirmError('Open this app inside Telegram to transfer diamonds.');
      return;
    }
    if (recipientFormatError || amountError || parsedWholeAmount === null) {
      return;
    }

    let verifiedRecipient =
      lookupState.checkedId === trimmedRecipientId && lookupState.status === 'valid'
        ? lookupState.recipient
        : null;

    if (!verifiedRecipient) {
      if (isBrowserDemo) {
        const demoRes = browserLookupDemoRecipient(trimmedRecipientId);
        if (!demoRes || !demoRes.ok) {
          setLookupState({
            status: 'error',
            recipient: null,
            error: demoRes?.message || 'Recipient ID not found.',
            checkedId: trimmedRecipientId,
          });
          return;
        }
        verifiedRecipient = demoRes.recipient;
        setLookupState({
          status: 'valid',
          recipient: verifiedRecipient,
          error: '',
          checkedId: trimmedRecipientId,
        });
      } else {
        setVerifyingBeforeModal(true);
        try {
          const res = await apiLookupWalletRecipient(trimmedRecipientId);
          if (!res || !res.ok || !res.recipient) {
            setLookupState({
              status: 'error',
              recipient: null,
              error: 'Recipient ID not found.',
              checkedId: trimmedRecipientId,
            });
            return;
          }
          verifiedRecipient = res.recipient;
          setLookupState({
            status: 'valid',
            recipient: verifiedRecipient,
            error: '',
            checkedId: trimmedRecipientId,
          });
        } catch (err) {
          setLookupState({
            status: 'error',
            recipient: null,
            error: err?.message || 'Unable to verify recipient ID. Please try again.',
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

  const handleConfirmSend = async () => {
    if (isSubmittingRef.current || submitting || parsedWholeAmount === null) return;
    isSubmittingRef.current = true;
    setSubmitting(true);
    setConfirmError('');

    const idemKey = activeIdempotencyKeyRef.current || createIdempotencyKey();
    activeIdempotencyKeyRef.current = idemKey;

    try {
      const res = await transferDiamonds({
        recipientUniqueId: trimmedRecipientId,
        amount: parsedWholeAmount,
        idempotencyKey: idemKey,
      });

      if (res && res.success) {
        activeIdempotencyKeyRef.current = '';
        setConfirmOpen(false);
        setCompletedTransfer({
          recipientName:
            res.transfer?.recipient?.nickname || lookupState.recipient?.nickname || 'Player',
          recipientId: trimmedRecipientId,
          amount: parsedWholeAmount,
          newBalance: res.transfer?.balance ?? balance,
        });
        setRecipientIdInput('');
        setAmountInput('');
        setTouched({ recipient: false, amount: false });
        setSubmitAttempted(false);
        setLookupState({ status: 'idle', recipient: null, error: '', checkedId: '' });
      } else {
        setConfirmError(res?.message || 'Network or server error. Please try again.');
      }
    } catch (err) {
      setConfirmError(err?.message || 'Network or server error. Please try again.');
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSendAnother = () => {
    setCompletedTransfer(null);
    setConfirmError('');
    activeIdempotencyKeyRef.current = '';
  };

  const liveRupeeValue =
    trimmedAmount.length > 0 && parsedWholeAmount !== null
      ? formatRupeesTruncated(parsedWholeAmount)
      : '';

  return (
    <div className="transfer-page page-enter">
      <header className="transfer-header">
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Back to Wallet"
          onClick={() => nav('/wallet')}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="rp-heading" style={{ fontSize: 20 }}>
          Send Diamonds
        </h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      {completedTransfer ? (
        <Card className="transfer-success-card">
          <CheckCircle2 size={46} color="var(--rp-green)" />
          <h2 className="rp-heading">Diamonds Sent!</h2>
          <div className="transfer-success-amount tabular">
            <DiamondArt size={24} />
            <span>{completedTransfer.amount.toLocaleString('en-US')}</span>
          </div>
          <p className="transfer-success-sub">
            Sent to <strong>{completedTransfer.recipientName}</strong> (ID:{' '}
            <span className="tabular">{completedTransfer.recipientId}</span>)
          </p>
          <div className="transfer-success-bal tabular">
            Available Balance: {formatAvailableBalance(completedTransfer.newBalance)} Diamonds
          </div>
          <div className="transfer-success-actions">
            <Button variant="soft" fullWidth onClick={handleSendAnother}>
              Send Again
            </Button>
            <Button variant="primary" fullWidth onClick={() => nav('/wallet')}>
              Back to Wallet
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="transfer-balance-top" aria-label="Diamond Balance">
            <DiamondArt size={28} />
            <strong className="transfer-balance-num tabular">
              {formatAvailableBalance(balance)}
            </strong>
          </div>

          {!canTransferSession && (
            <div className="transfer-alert" role="alert">
              Open this Mini App inside Telegram to send diamonds.
            </div>
          )}

          {isBrowserDemo && (
            <div className="transfer-demo-note" role="note">
              Browser Demo: transfers update local browser storage only.
            </div>
          )}

          <Card>
            <form className="transfer-form" onSubmit={handleContinue} noValidate>
              <div className="transfer-field">
                <label className="transfer-label" htmlFor="send-recipient-id">
                  Receiver&apos;s Unique ID
                </label>
                <input
                  id="send-recipient-id"
                  className={`transfer-input tabular ${showRecipientError ? 'transfer-input--error' : ''}`.trim()}
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter 10-digit ID"
                  value={recipientIdInput}
                  onChange={(e) => {
                    activeIdempotencyKeyRef.current = '';
                    setConfirmError('');
                    setRecipientIdInput(e.target.value);
                  }}
                  onBlur={() => setTouched((t) => ({ ...t, recipient: true }))}
                  autoComplete="off"
                />
                {!recipientFormatError &&
                  lookupState.checkedId === trimmedRecipientId &&
                  lookupState.status === 'loading' && (
                    <div className="transfer-hint">Checking recipient ID...</div>
                  )}
                {!recipientFormatError &&
                  lookupState.checkedId === trimmedRecipientId &&
                  lookupState.status === 'valid' &&
                  lookupState.recipient && (
                    <div className="transfer-recipient-chip">
                      <UserCheck size={15} />
                      <span>
                        Receiver: <strong>{lookupState.recipient.nickname}</strong>
                      </span>
                    </div>
                  )}
                {showRecipientError && (
                  <div className="transfer-error" role="alert">
                    {showRecipientError}
                  </div>
                )}
              </div>

              <div className="transfer-field">
                <label className="transfer-label" htmlFor="send-amount">
                  Amount
                </label>
                <div className={`transfer-input-box ${showAmountError ? 'transfer-input-box--error' : ''}`.trim()}>
                  <input
                    id="send-amount"
                    className="transfer-input-inner tabular"
                    type="text"
                    inputMode="numeric"
                    placeholder="Enter whole number"
                    value={amountInput}
                    onChange={(e) => {
                      activeIdempotencyKeyRef.current = '';
                      setConfirmError('');
                      setAmountInput(e.target.value);
                    }}
                    onBlur={() => setTouched((t) => ({ ...t, amount: true }))}
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    className="transfer-max-text-btn"
                    onClick={() => {
                      activeIdempotencyKeyRef.current = '';
                      setConfirmError('');
                      setAmountInput(
                        String(Math.min(maxWholeAvailable, MAX_TRANSFER_DIAMONDS))
                      );
                      setTouched((t) => ({ ...t, amount: true }));
                    }}
                  >
                    MAX
                  </button>
                </div>
                {liveRupeeValue && (
                  <div className="transfer-rupee-live tabular">₹{liveRupeeValue}</div>
                )}
                {showAmountError && (
                  <div className="transfer-error" role="alert">
                    {showAmountError}
                  </div>
                )}
              </div>

              {confirmError && !confirmOpen && (
                <div className="transfer-error" role="alert">
                  {confirmError}
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={verifyingBeforeModal}
                disabled={!canTransferSession || verifyingBeforeModal || submitting}
              >
                Continue
              </Button>
            </form>
          </Card>
        </>
      )}

      {/* Confirmation Step */}
      <Modal
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Confirm Transfer"
        sheet
        busy={submitting}
      >
        <div className="transfer-confirm-body">
          <p className="transfer-confirm-question">
            Are you sure you want to send{' '}
            <strong className="tabular">
              {parsedWholeAmount !== null ? parsedWholeAmount.toLocaleString('en-US') : 0}
            </strong>{' '}
            diamonds to <strong className="tabular">{trimmedRecipientId}</strong>?
          </p>

          {lookupState.recipient?.nickname && (
            <div className="transfer-confirm-sub">
              Receiver: <strong>{lookupState.recipient.nickname}</strong>
            </div>
          )}

          {confirmError && (
            <div className="transfer-error" role="alert">
              {confirmError}
            </div>
          )}

          <div className="transfer-confirm-actions">
            <Button
              variant="soft"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              disabled={submitting}
              onClick={handleConfirmSend}
            >
              Yes, Send
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
