import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, Clock, Landmark } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import {
  MAX_WITHDRAW,
  MIN_WITHDRAW,
  PROCESSING_TEXT,
  formatRupeesTruncated,
} from '../constants/withdraw.js';
import { useTelegramBackButton } from '../hooks/useTelegramBackButton.js';
import { DiamondArt } from './art/GameArt.jsx';
import { Button } from './ui/index.js';
import upiLogo from '../images/upi.jpg';
import paypalLogo from '../images/paypal.jpg';
import './WithdrawPage.css';

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}(?:\.[a-zA-Z0-9]{2,})?$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const METHODS = [
  { id: 'upi', title: 'UPI', logo: upiLogo },
  { id: 'paypal', title: 'PayPal', logo: paypalLogo },
  { id: 'bank', title: 'Bank Transfer', logo: null },
];

function createWithdrawIdemKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `wd_${Date.now()}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `wd_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function maskUpiOrEmail(val) {
  const clean = typeof val === 'string' ? val.trim() : '';
  const at = clean.indexOf('@');
  if (at <= 0) return '••••';
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  return `${local.slice(0, Math.min(2, local.length))}•••@${domain}`;
}

function maskBankSummary(holderName, accountNumber, ifsc) {
  const cleanAcc = String(accountNumber || '').replace(/\D+/g, '');
  const last4 = cleanAcc.length >= 4 ? cleanAcc.slice(-4) : cleanAcc;
  const cleanIfsc = String(ifsc || '').trim().toUpperCase();
  const cleanHolder = String(holderName || '').trim();
  const maskedHolder =
    cleanHolder.length > 2 ? `${cleanHolder.slice(0, 2)}•••` : cleanHolder || 'Bank';
  return `${maskedHolder} · A/C ••••${last4}${cleanIfsc ? ` · ${cleanIfsc}` : ''}`;
}

export default function WithdrawPage({ initialMethod = '', method: propMethod }) {
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const { balance, isBrowserDemo, submitWithdrawal } = useRewards();

  const initialPreset = propMethod || initialMethod || '';
  const [selectedMethod, setSelectedMethod] = useState(
    ['upi', 'paypal', 'bank'].includes(initialPreset) ? initialPreset : ''
  );
  const [amountInput, setAmountInput] = useState('');
  const [amountTouched, setAmountTouched] = useState(false);

  const [upiId, setUpiId] = useState('');
  const [paypalEmail, setPaypalEmail] = useState('');
  const [holderName, setHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [detailTouched, setDetailTouched] = useState({});
  const [detailsAttempted, setDetailsAttempted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState(null);

  const isSubmittingRef = useRef(false);
  const idemKeyRef = useRef('');

  const floorBalance = Math.floor(Math.max(0, Number(balance || 0)));
  const maxAllowedForUser = Math.min(floorBalance, MAX_WITHDRAW);

  // Step 2: Amount validation (exact existing rules & error messages)
  const trimmedAmount = amountInput.trim();
  const isDigitsOnly = /^\d+$/.test(trimmedAmount);
  const enteredWholeAmount = isDigitsOnly ? Number(trimmedAmount) : 0;
  let parsedWholeAmount = 0;
  let amountError = '';
  let amountValid = false;

  if (floorBalance < MIN_WITHDRAW) {
    amountError = `Minimum withdrawal is ${MIN_WITHDRAW} diamonds`;
  } else if (!trimmedAmount) {
    if (amountTouched) {
      amountError = `Minimum withdrawal is ${MIN_WITHDRAW} diamonds`;
    }
  } else if (trimmedAmount.includes('.')) {
    amountError = 'Enter whole numbers only';
  } else if (!isDigitsOnly) {
    amountError = 'Enter whole numbers only';
  } else {
    parsedWholeAmount = enteredWholeAmount;
    if (!Number.isSafeInteger(enteredWholeAmount) || enteredWholeAmount < MIN_WITHDRAW) {
      amountError = `Minimum withdrawal is ${MIN_WITHDRAW} diamonds`;
    } else if (enteredWholeAmount > MAX_WITHDRAW) {
      amountError = `Maximum withdrawal is ${MAX_WITHDRAW.toLocaleString('en-US')} diamonds`;
    } else if (enteredWholeAmount > floorBalance) {
      amountError = 'Not enough diamonds';
    } else {
      amountValid = true;
    }
  }

  const showLiveRupee = trimmedAmount.length > 0 && isDigitsOnly && Number.isFinite(enteredWholeAmount);
  const liveRupeeStr = formatRupeesTruncated(showLiveRupee ? enteredWholeAmount : 0);

  // Step 3: Payment details validation per method
  const fieldErrors = {};
  if (selectedMethod === 'upi') {
    const clean = upiId.trim();
    if (!clean) fieldErrors.upiId = 'Enter your UPI ID';
    else if (!UPI_REGEX.test(clean)) fieldErrors.upiId = 'Invalid UPI ID format (e.g. name@bank)';
  } else if (selectedMethod === 'paypal') {
    const clean = paypalEmail.trim();
    if (!clean) fieldErrors.paypalEmail = 'Enter your PayPal email address';
    else if (!EMAIL_REGEX.test(clean)) fieldErrors.paypalEmail = 'Enter a valid email address';
  } else if (selectedMethod === 'bank') {
    const cleanHolder = holderName.trim().replace(/\s+/g, ' ');
    const cleanAcc = accountNumber.trim();
    const cleanConfirm = confirmAccountNumber.trim();
    const cleanIfsc = ifscCode.trim().toUpperCase();

    if (!cleanHolder) fieldErrors.holderName = 'Enter account holder name';
    else if (cleanHolder.length < 2) fieldErrors.holderName = 'Name is too short';

    if (!cleanAcc) fieldErrors.accountNumber = 'Enter account number';
    else if (!/^\d+$/.test(cleanAcc)) fieldErrors.accountNumber = 'Account number must contain digits only';
    else if (cleanAcc.length < 6 || cleanAcc.length > 20) {
      fieldErrors.accountNumber = 'Account number must be 6 to 20 digits';
    }

    if (!cleanConfirm) fieldErrors.confirmAccountNumber = 'Confirm your account number';
    else if (!/^\d+$/.test(cleanConfirm)) {
      fieldErrors.confirmAccountNumber = 'Account number must contain digits only';
    } else if (cleanConfirm !== cleanAcc) {
      fieldErrors.confirmAccountNumber = 'Account numbers do not match';
    }

    if (!cleanIfsc) fieldErrors.ifscCode = 'Enter IFSC code';
    else if (!IFSC_REGEX.test(cleanIfsc)) {
      fieldErrors.ifscCode = 'Enter valid IFSC (4 letters, 0, then 6 letters or digits)';
    }
  }

  const detailsValid = Object.keys(fieldErrors).length === 0;

  // Derive active step from URL query (?step=1..4|success) so hardware/browser Back navigates steps naturally
  const rawStep = searchParams.get('step');
  let step = 1;
  if (rawStep === 'success' && submittedRecord) {
    step = 'success';
  } else if (rawStep === '4' && selectedMethod && amountValid && detailsValid) {
    step = 4;
  } else if (rawStep === '3' && selectedMethod && amountValid) {
    step = 3;
  } else if (rawStep === '2' && selectedMethod) {
    step = 2;
  } else if (rawStep === '3' && selectedMethod) {
    step = 2;
  } else if (rawStep === '4' && selectedMethod && amountValid) {
    step = 3;
  }

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [step]);

  const handleBack = useCallback(() => {
    if (submitting) return;
    setSubmitError('');
    if (step === 2 || step === 3 || step === 4) {
      nav(-1);
    } else {
      nav('/wallet');
    }
  }, [nav, step, submitting]);

  useTelegramBackButton(true, handleBack);

  const getMethodTitle = () =>
    METHODS.find((m) => m.id === selectedMethod)?.title || selectedMethod.toUpperCase();

  const getMaskedReviewDetails = () => {
    if (selectedMethod === 'upi') return maskUpiOrEmail(upiId);
    if (selectedMethod === 'paypal') return maskUpiOrEmail(paypalEmail);
    if (selectedMethod === 'bank') return maskBankSummary(holderName, accountNumber, ifscCode);
    return '';
  };

  const handleStep1Continue = () => {
    if (!selectedMethod) return;
    nav('/withdraw?step=2');
  };

  const handleStep2Continue = (e) => {
    e.preventDefault();
    setAmountTouched(true);
    if (!amountValid) return;
    nav('/withdraw?step=3');
  };

  const handleStep3Continue = (e) => {
    e.preventDefault();
    setDetailsAttempted(true);
    if (!detailsValid) return;
    setSubmitError('');
    if (!idemKeyRef.current) {
      idemKeyRef.current = createWithdrawIdemKey();
    }
    nav('/withdraw?step=4');
  };

  const handleConfirmSubmit = async () => {
    if (isSubmittingRef.current || submitting || !amountValid || !detailsValid) return;

    if (isBrowserDemo) {
      setSubmitError('Withdrawals are available only in Telegram Mode.');
      return;
    }

    isSubmittingRef.current = true;
    setSubmitting(true);
    setSubmitError('');

    const key = idemKeyRef.current || createWithdrawIdemKey();
    idemKeyRef.current = key;

    try {
      const payload = {
        method: selectedMethod,
        destination:
          selectedMethod === 'upi'
            ? upiId.trim()
            : selectedMethod === 'paypal'
            ? paypalEmail.trim()
            : '',
        bankDetails:
          selectedMethod === 'bank'
            ? {
                holderName: holderName.trim().replace(/\s+/g, ' '),
                accountNumber: accountNumber.trim(),
                confirmAccountNumber: confirmAccountNumber.trim(),
                ifsc: ifscCode.trim().toUpperCase(),
              }
            : null,
        diamonds: parsedWholeAmount,
        idempotencyKey: key,
      };

      const res = await submitWithdrawal(payload);
      if (res && res.success) {
        idemKeyRef.current = '';
        setSubmittedRecord(res.record);
        nav('/withdraw?step=success', { replace: true });
      } else {
        setSubmitError(res?.message || 'Unable to submit withdrawal request.');
      }
    } catch (err) {
      setSubmitError(err?.message || 'Network or server error. Please try again.');
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  const titleByStep =
    step === 1
      ? 'Withdraw'
      : step === 2
      ? 'Withdraw Amount'
      : step === 3
      ? `${getMethodTitle()} Details`
      : step === 4
      ? 'Review & Submit'
      : 'Withdrawal Pending';

  return (
    <div className="wd-page page-enter">
      <header className="wd-header">
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Back"
          disabled={submitting}
          onClick={handleBack}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="wd-header-title">{titleByStep}</h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      {/* Step 1: Payment Method */}
      {step === 1 && (
        <div className="wd-step-body">
          <div className="wd-methods" role="radiogroup" aria-label="Payment Method">
            {METHODS.map((m) => {
              const isSelected = selectedMethod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`wd-method-row ${isSelected ? 'wd-method-row--selected' : ''}`.trim()}
                  onClick={() => setSelectedMethod(m.id)}
                >
                  {m.logo ? (
                    <img src={m.logo} alt="" className="wd-method-logo" />
                  ) : (
                    <div className="wd-method-logo" aria-hidden="true">
                      <Landmark size={22} color="var(--rp-green-deep)" />
                    </div>
                  )}
                  <span className="wd-method-title">{m.title}</span>
                  <span className={`wd-radio ${isSelected ? 'wd-radio--checked' : ''}`.trim()}>
                    {isSelected && <Check size={14} strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={!selectedMethod}
            onClick={handleStep1Continue}
          >
            Continue
          </Button>
        </div>
      )}

      {/* Step 2: Amount */}
      {step === 2 && (
        <form className="wd-step-body" onSubmit={handleStep2Continue} noValidate>
          <div className="wd-top-balance" aria-label="Available Diamonds">
            <DiamondArt size={30} />
            <span className="wd-top-balance-val tabular">
              {floorBalance.toLocaleString('en-US')}
            </span>
          </div>

          <div className="wd-field">
            <label className="wd-label" htmlFor="wd-amount-input">
              Diamonds to Withdraw
            </label>
            <div className={`wd-input-box ${amountError ? 'wd-input-box--error' : ''}`.trim()}>
              <input
                id="wd-amount-input"
                type="text"
                inputMode="numeric"
                className="wd-input-inner tabular"
                placeholder={`Min ${MIN_WITHDRAW.toLocaleString('en-US')}`}
                value={amountInput}
                onChange={(e) => {
                  idemKeyRef.current = '';
                  setAmountTouched(true);
                  setAmountInput(e.target.value);
                }}
                onBlur={() => setAmountTouched(true)}
                autoComplete="off"
              />
              <button
                type="button"
                className="wd-max-text-btn"
                onClick={() => {
                  idemKeyRef.current = '';
                  setAmountTouched(true);
                  setAmountInput(String(maxAllowedForUser));
                }}
              >
                MAX
              </button>
            </div>

            {showLiveRupee && (
              <div className="wd-live-rupee tabular">₹{liveRupeeStr}</div>
            )}

            <div
              className={
                amountError === `Minimum withdrawal is ${MIN_WITHDRAW} diamonds`
                  ? 'wd-error-text'
                  : 'wd-min-rule'
              }
              role={
                amountError === `Minimum withdrawal is ${MIN_WITHDRAW} diamonds`
                  ? 'alert'
                  : undefined
              }
            >
              Minimum withdrawal is {MIN_WITHDRAW} diamonds
            </div>

            {amountError && amountError !== `Minimum withdrawal is ${MIN_WITHDRAW} diamonds` && (
              <div className="wd-error-text" role="alert">
                {amountError}
              </div>
            )}
          </div>

          <Button type="submit" variant="primary" size="lg" fullWidth disabled={!amountValid}>
            Continue
          </Button>
        </form>
      )}

      {/* Step 3: Payment Details */}
      {step === 3 && (
        <form className="wd-step-body" onSubmit={handleStep3Continue} noValidate>
          {selectedMethod === 'upi' && (
            <div className="wd-field">
              <label className="wd-label" htmlFor="wd-upi-input">
                UPI ID
              </label>
              <input
                id="wd-upi-input"
                type="text"
                className={`wd-input-plain ${
                  (detailTouched.upiId || detailsAttempted) && fieldErrors.upiId
                    ? 'wd-input-plain--error'
                    : ''
                }`.trim()}
                placeholder="name@bank"
                value={upiId}
                onChange={(e) => {
                  idemKeyRef.current = '';
                  setUpiId(e.target.value);
                }}
                onBlur={() => setDetailTouched((t) => ({ ...t, upiId: true }))}
                autoComplete="off"
              />
              {(detailTouched.upiId || detailsAttempted) && fieldErrors.upiId && (
                <div className="wd-error-text" role="alert">
                  {fieldErrors.upiId}
                </div>
              )}
            </div>
          )}

          {selectedMethod === 'paypal' && (
            <div className="wd-field">
              <label className="wd-label" htmlFor="wd-paypal-input">
                PayPal Email Address
              </label>
              <input
                id="wd-paypal-input"
                type="email"
                inputMode="email"
                className={`wd-input-plain ${
                  (detailTouched.paypalEmail || detailsAttempted) && fieldErrors.paypalEmail
                    ? 'wd-input-plain--error'
                    : ''
                }`.trim()}
                placeholder="name@example.com"
                value={paypalEmail}
                onChange={(e) => {
                  idemKeyRef.current = '';
                  setPaypalEmail(e.target.value);
                }}
                onBlur={() => setDetailTouched((t) => ({ ...t, paypalEmail: true }))}
                autoComplete="email"
              />
              {(detailTouched.paypalEmail || detailsAttempted) && fieldErrors.paypalEmail && (
                <div className="wd-error-text" role="alert">
                  {fieldErrors.paypalEmail}
                </div>
              )}
            </div>
          )}

          {selectedMethod === 'bank' && (
            <div className="wd-bank-fields">
              <div className="wd-field">
                <label className="wd-label" htmlFor="wd-bank-holder">
                  Account Holder Name
                </label>
                <input
                  id="wd-bank-holder"
                  type="text"
                  className={`wd-input-plain ${
                    (detailTouched.holderName || detailsAttempted) && fieldErrors.holderName
                      ? 'wd-input-plain--error'
                      : ''
                  }`.trim()}
                  placeholder="Full name as on bank account"
                  value={holderName}
                  onChange={(e) => {
                    idemKeyRef.current = '';
                    setHolderName(e.target.value);
                  }}
                  onBlur={() => setDetailTouched((t) => ({ ...t, holderName: true }))}
                  autoComplete="name"
                />
                {(detailTouched.holderName || detailsAttempted) && fieldErrors.holderName && (
                  <div className="wd-error-text" role="alert">
                    {fieldErrors.holderName}
                  </div>
                )}
              </div>

              <div className="wd-field">
                <label className="wd-label" htmlFor="wd-bank-acc">
                  Account Number
                </label>
                <input
                  id="wd-bank-acc"
                  type="text"
                  inputMode="numeric"
                  className={`wd-input-plain tabular ${
                    (detailTouched.accountNumber || detailsAttempted) && fieldErrors.accountNumber
                      ? 'wd-input-plain--error'
                      : ''
                  }`.trim()}
                  placeholder="Digits only"
                  value={accountNumber}
                  onChange={(e) => {
                    idemKeyRef.current = '';
                    setAccountNumber(e.target.value.replace(/\D+/g, ''));
                  }}
                  onBlur={() => setDetailTouched((t) => ({ ...t, accountNumber: true }))}
                  autoComplete="off"
                />
                {(detailTouched.accountNumber || detailsAttempted) && fieldErrors.accountNumber && (
                  <div className="wd-error-text" role="alert">
                    {fieldErrors.accountNumber}
                  </div>
                )}
              </div>

              <div className="wd-field">
                <label className="wd-label" htmlFor="wd-bank-acc-confirm">
                  Confirm Account Number
                </label>
                <input
                  id="wd-bank-acc-confirm"
                  type="text"
                  inputMode="numeric"
                  className={`wd-input-plain tabular ${
                    (detailTouched.confirmAccountNumber || detailsAttempted) &&
                    fieldErrors.confirmAccountNumber
                      ? 'wd-input-plain--error'
                      : ''
                  }`.trim()}
                  placeholder="Re-enter account number"
                  value={confirmAccountNumber}
                  onChange={(e) => {
                    idemKeyRef.current = '';
                    setConfirmAccountNumber(e.target.value.replace(/\D+/g, ''));
                  }}
                  onBlur={() => setDetailTouched((t) => ({ ...t, confirmAccountNumber: true }))}
                  autoComplete="off"
                />
                {(detailTouched.confirmAccountNumber || detailsAttempted) &&
                  fieldErrors.confirmAccountNumber && (
                    <div className="wd-error-text" role="alert">
                      {fieldErrors.confirmAccountNumber}
                    </div>
                  )}
              </div>

              <div className="wd-field">
                <label className="wd-label" htmlFor="wd-bank-ifsc">
                  IFSC Code
                </label>
                <input
                  id="wd-bank-ifsc"
                  type="text"
                  maxLength={11}
                  className={`wd-input-plain tabular ${
                    (detailTouched.ifscCode || detailsAttempted) && fieldErrors.ifscCode
                      ? 'wd-input-plain--error'
                      : ''
                  }`.trim()}
                  placeholder="e.g. HDFC0001234"
                  value={ifscCode}
                  onChange={(e) => {
                    idemKeyRef.current = '';
                    setIfscCode(e.target.value.toUpperCase());
                  }}
                  onBlur={() => setDetailTouched((t) => ({ ...t, ifscCode: true }))}
                  autoComplete="off"
                />
                {(detailTouched.ifscCode || detailsAttempted) && fieldErrors.ifscCode && (
                  <div className="wd-error-text" role="alert">
                    {fieldErrors.ifscCode}
                  </div>
                )}
              </div>
            </div>
          )}

          <Button type="submit" variant="primary" size="lg" fullWidth>
            Continue
          </Button>
        </form>
      )}

      {/* Step 4: Review and Submit */}
      {step === 4 && (
        <div className="wd-step-body">
          <div className="wd-review-list">
            <div className="wd-review-row">
              <span className="rp-caption">Method</span>
              <strong>{getMethodTitle()}</strong>
            </div>
            <div className="wd-review-row">
              <span className="rp-caption">Details</span>
              <strong className="wd-review-dest tabular">{getMaskedReviewDetails()}</strong>
            </div>
            <div className="wd-review-row">
              <span className="rp-caption">Diamonds</span>
              <strong className="wd-review-amt tabular">
                <DiamondArt size={16} />
                <span>{parsedWholeAmount.toLocaleString('en-US')}</span>
              </strong>
            </div>
            <div className="wd-review-row">
              <span className="rp-caption">Estimated payout</span>
              <strong className="wd-review-inr tabular">₹{liveRupeeStr}</strong>
            </div>
          </div>

          <p className="rp-caption" style={{ textAlign: 'center' }}>
            {PROCESSING_TEXT}
          </p>

          {isBrowserDemo && (
            <div className="wd-error-text" role="status" style={{ textAlign: 'center' }}>
              Withdrawals are disabled in Browser Demo Mode (Telegram Mode required).
            </div>
          )}
          {submitError && !isBrowserDemo && (
            <div className="wd-error-text" role="alert" style={{ textAlign: 'center' }}>
              {submitError}
            </div>
          )}

          <Button
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={submitting || isBrowserDemo}
            onClick={handleConfirmSubmit}
          >
            Confirm Withdrawal
          </Button>
        </div>
      )}

      {/* Success / Pending Screen */}
      {step === 'success' && (
        <div className="wd-step-body wd-success-body">
          <CheckCircle2 size={48} color="var(--rp-green)" />
          <div className="wd-pending-pill">
            <Clock size={14} />
            <span>Pending</span>
          </div>
          <div className="wd-success-amt tabular">
            <DiamondArt size={24} />
            <span>
              {Number(submittedRecord?.diamonds || parsedWholeAmount).toLocaleString('en-US')}
            </span>
          </div>
          <div className="wd-success-payout tabular">
            Estimated payout: ₹{Number(submittedRecord?.rupees ?? Number(liveRupeeStr)).toFixed(2)}
          </div>
          <p className="rp-caption" style={{ textAlign: 'center' }}>
            Your withdrawal request is marked <strong>Pending</strong> for admin review.{' '}
            {PROCESSING_TEXT}.
          </p>
          <Button variant="primary" size="lg" fullWidth onClick={() => nav('/wallet')}>
            Back to Wallet
          </Button>
        </div>
      )}
    </div>
  );
}
