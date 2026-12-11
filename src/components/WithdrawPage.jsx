import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import diamondImg from '../images/diamond-logo-2-Photoroom.png';
import {
  DIAMONDS_PER_UNIT,
  RUPEES_PER_UNIT,
  MIN_WITHDRAW,
  MAX_WITHDRAW,
  PROCESSING_TEXT,
} from '../constants/withdraw.js';
import './WithdrawPage.css';

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function computeRupees(diamonds) {
  if (!Number.isFinite(diamonds) || diamonds <= 0) return 0;
  const raw = (diamonds / DIAMONDS_PER_UNIT) * RUPEES_PER_UNIT;
  return Number(raw.toFixed(2));
}

export default function WithdrawPage({
  method,
  title,
  destinationLabel = '',
  destinationPlaceholder = '',
  submitLabel = 'Withdraw',
  topLogo = null,
  topLogoAlt = '',
}) {
  const nav = useNavigate();
  const { balance, isBrowserDemo, submitWithdrawal } = useRewards();
  const isSubmittingRef = useRef(false);

  const [destination, setDestination] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [touched, setTouched] = useState({ destination: false, amount: false });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState(null);

  const needsDestination = method === 'upi' || method === 'paypal';
  const trimmedDestination = destination.trim();
  const trimmedAmount = amountInput.trim();
  const parsedAmount = trimmedAmount.length > 0 ? Number(trimmedAmount) : NaN;
  const validIntegerAmount = Number.isInteger(parsedAmount) ? parsedAmount : 0;

  let destinationError = '';
  if (needsDestination) {
    if (!trimmedDestination) {
      destinationError = method === 'upi' ? 'Enter your UPI ID' : 'Enter your PayPal email';
    } else if (method === 'upi' && !UPI_REGEX.test(trimmedDestination)) {
      destinationError = 'Invalid UPI ID format (e.g. example@upi)';
    } else if (method === 'paypal' && !EMAIL_REGEX.test(trimmedDestination)) {
      destinationError = 'Enter a valid email address';
    }
  }

  let amountError = '';
  if (!trimmedAmount || !Number.isInteger(parsedAmount) || parsedAmount < MIN_WITHDRAW) {
    amountError = `Minimum withdrawal is ${MIN_WITHDRAW} Diamonds`;
  } else if (parsedAmount > MAX_WITHDRAW) {
    amountError = 'Maximum withdrawal is 1,00,000 Diamonds';
  } else if (parsedAmount > balance) {
    amountError = 'Insufficient balance';
  }

  const isFormValid = !destinationError && !amountError;
  const showDestinationError = needsDestination && (touched.destination || submitAttempted) && !!destinationError;
  const showAmountError = (touched.amount || submitAttempted) && !!amountError;
  const rupeesPreview = computeRupees(validIntegerAmount);

  const handleAmountKeyDown = (e) => {
    if (['e', 'E', '+', '-', '.', ','].includes(e.key)) {
      e.preventDefault();
    }
  };

  const handleAmountChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D+/g, '');
    setAmountInput(digitsOnly);
    setSubmitError('');
  };

  const handleMax = () => {
    const maxAllowed = Math.min(Math.floor(balance), MAX_WITHDRAW);
    setAmountInput(String(Math.max(0, maxAllowed)));
    setTouched((prev) => ({ ...prev, amount: true }));
    setSubmitError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setSubmitError('');

    if (isBrowserDemo) {
      setSubmitError('Withdrawals are available only in Telegram Mode.');
      return;
    }

    if (!isFormValid || isSubmittingRef.current || submitting) {
      return;
    }

    isSubmittingRef.current = true;
    setSubmitting(true);

    try {
      const res = await submitWithdrawal({
        method,
        destination: needsDestination ? trimmedDestination : '',
        diamonds: parsedAmount,
        rupees: computeRupees(parsedAmount),
      });

      if (res && res.success) {
        setSubmittedRecord(res.record);
      } else if (res?.reason === 'insufficient') {
        setSubmitError('Insufficient balance');
      } else if (res?.message) {
        setSubmitError(res.message);
      } else {
        setSubmitError('Unable to submit withdrawal request.');
      }
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="withdraw-page">
      <header className="withdraw-header">
        <button
          type="button"
          className="withdraw-back-btn"
          onClick={() => nav('/wallet')}
          aria-label="Back to Wallet"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="withdraw-title">{title}</h1>
        <div className="withdraw-header-spacer" aria-hidden="true" />
      </header>

      {submittedRecord ? (
        <div className="withdraw-success-card" role="status">
          <div className="withdraw-success-icon" aria-hidden="true">
            <CheckCircle2 size={28} />
          </div>
          <h2 className="withdraw-success-title">Request submitted</h2>
          <div className="withdraw-success-amount">
            {submittedRecord.diamonds} Diamonds (≈ ₹{submittedRecord.rupees})
          </div>
          <p className="withdraw-success-text">
            {method === 'playstore'
              ? 'Your Play Store redeem code request is submitted. The code will be delivered within 24 to 72 hours.'
              : PROCESSING_TEXT}
          </p>
          <button
            type="button"
            className="btn btn-primary withdraw-submit-btn"
            onClick={() => nav('/wallet')}
          >
            Back to Wallet
          </button>
        </div>
      ) : (
        <>
          <section className="withdraw-balance-card" aria-label="Available Balance">
            {topLogo && (
              <div className="withdraw-method-badge">
                <img src={topLogo} alt={topLogoAlt} className="withdraw-method-logo" />
              </div>
            )}
            <div className="withdraw-balance-label">Available Balance</div>
            <div className="withdraw-balance-row">
              <img src={diamondImg} alt="diamond" className="withdraw-balance-diamond" />
              <span className="withdraw-balance-value">{balance.toFixed(2)}</span>
            </div>
          </section>

          {isBrowserDemo && (
            <div className="withdraw-demo-notice" role="alert">
              Withdrawals are available only in Telegram Mode.
            </div>
          )}

          <form className="withdraw-form" onSubmit={handleSubmit} noValidate>
            {needsDestination && (
              <div className="withdraw-field">
                <label className="withdraw-label" htmlFor={`withdraw-${method}-dest`}>
                  {destinationLabel}
                </label>
                <input
                  id={`withdraw-${method}-dest`}
                  type={method === 'paypal' ? 'email' : 'text'}
                  className="withdraw-input"
                  placeholder={destinationPlaceholder}
                  value={destination}
                  onChange={(e) => {
                    setDestination(e.target.value);
                    setSubmitError('');
                  }}
                  onBlur={() => setTouched((prev) => ({ ...prev, destination: true }))}
                  autoComplete={method === 'paypal' ? 'email' : 'off'}
                />
                {showDestinationError && <div className="withdraw-error">{destinationError}</div>}
              </div>
            )}

            <div className="withdraw-field">
              <label className="withdraw-label" htmlFor={`withdraw-${method}-amount`}>
                Amount (Diamonds)
              </label>
              <div className="withdraw-input-box">
                <input
                  id={`withdraw-${method}-amount`}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  className="withdraw-amount-input"
                  placeholder="Enter diamonds"
                  value={amountInput}
                  onKeyDown={handleAmountKeyDown}
                  onChange={handleAmountChange}
                  onBlur={() => setTouched((prev) => ({ ...prev, amount: true }))}
                />
                <button type="button" className="withdraw-max-btn" onClick={handleMax}>
                  MAX
                </button>
              </div>
              <div className="withdraw-live-rupees">≈ ₹{rupeesPreview}</div>
              {showAmountError && <div className="withdraw-error">{amountError}</div>}
            </div>

            <div className="withdraw-notes">
              <div className="withdraw-note-tiny">
                {DIAMONDS_PER_UNIT} Diamonds ≈ ₹{RUPEES_PER_UNIT}
              </div>
              <div className="withdraw-note-muted">
                Minimum withdrawal: {MIN_WITHDRAW} Diamonds
              </div>
              <div className="withdraw-note-muted">
                Maximum withdrawal: 1,00,000 Diamonds
              </div>
              <div className="withdraw-note-muted">{PROCESSING_TEXT}</div>
            </div>

            {submitError && <div className="withdraw-error">{submitError}</div>}

            <button
              type="submit"
              className="btn btn-primary withdraw-submit-btn"
              disabled={isBrowserDemo || !isFormValid || submitting}
            >
              {submitLabel}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
