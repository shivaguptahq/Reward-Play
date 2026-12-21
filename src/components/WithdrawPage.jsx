import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, Landmark } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { apiWithdrawalsList } from '../services/api.js';
import {
  DIAMONDS_PER_UNIT,
  MAX_WITHDRAW,
  MIN_WITHDRAW,
  PROCESSING_TEXT,
  RUPEES_PER_UNIT,
} from '../constants/withdraw.js';
import { ChestArt, DiamondArt } from './art/GameArt.jsx';
import { Button, Card, EmptyState, Modal } from './ui/index.js';
import upiLogo from '../images/upi.jpg';
import paypalLogo from '../images/paypal.jpg';
import './WithdrawPage.css';

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

function computeRupees(diamonds) {
  if (!Number.isFinite(diamonds) || diamonds <= 0) return 0;
  return Number(((diamonds / DIAMONDS_PER_UNIT) * RUPEES_PER_UNIT).toFixed(2));
}

function maskDestination(method, val) {
  if (method === 'bank') {
    const clean = String(val || '').replace(/\s+/g, '');
    return clean.length > 4 ? `•••• ${clean.slice(-4)}` : '••••';
  }
  return val;
}

export default function WithdrawPage({ initialMethod = 'upi', method: propMethod }) {
  const nav = useNavigate();
  const { balance, authStatus, isBrowserDemo, submitWithdrawal } = useRewards();
  const isSubmittingRef = useRef(false);

  const [selectedMethod, setSelectedMethod] = useState(
    propMethod === 'paypal' || initialMethod === 'paypal' ? 'paypal' : 'upi'
  );
  const [destination, setDestination] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [touched, setTouched] = useState({ dest: false, amount: false, bank: false });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [withdrawals, setWithdrawals] = useState([]);

  const loadWithdrawals = useCallback(async () => {
    if (isBrowserDemo || authStatus !== 'authenticated') return;
    try {
      const res = await apiWithdrawalsList();
      if (res && res.ok && Array.isArray(res.withdrawals)) {
        setWithdrawals(res.withdrawals);
      }
    } catch {
      // Non-blocking history fetch
    }
  }, [authStatus, isBrowserDemo]);

  useEffect(() => {
    if (isBrowserDemo || authStatus !== 'authenticated') return undefined;
    let active = true;
    apiWithdrawalsList()
      .then((res) => {
        if (active && res && res.ok && Array.isArray(res.withdrawals)) {
          setWithdrawals(res.withdrawals);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authStatus, isBrowserDemo]);

  const parsedAmount = amountInput.trim() ? Number(amountInput.trim()) : NaN;
  const validIntAmount = Number.isInteger(parsedAmount) ? parsedAmount : 0;
  const rupeePreview = computeRupees(validIntAmount);
  const availRupees = computeRupees(balance).toFixed(2);

  let destError = '';
  if (selectedMethod === 'upi') {
    if (!destination.trim()) destError = 'Enter your UPI ID';
    else if (!UPI_REGEX.test(destination.trim())) destError = 'Invalid UPI ID format (e.g. name@upi)';
  } else if (selectedMethod === 'paypal') {
    if (!destination.trim()) destError = 'Enter your PayPal email';
    else if (!EMAIL_REGEX.test(destination.trim())) destError = 'Enter a valid email address';
  } else if (selectedMethod === 'bank') {
    if (!bankName.trim()) destError = 'Enter account holder name';
    else if (!/^\d{9,18}$/.test(bankAccount.trim())) destError = 'Enter 9–18 digit account number';
    else if (!IFSC_REGEX.test(bankIfsc.trim().toUpperCase())) destError = 'Enter valid 11-character IFSC code';
  }

  let amountError = '';
  if (!amountInput.trim() || !Number.isInteger(parsedAmount) || parsedAmount < MIN_WITHDRAW) {
    amountError = `Minimum withdrawal is ${MIN_WITHDRAW.toLocaleString()} Diamonds`;
  } else if (parsedAmount > MAX_WITHDRAW) {
    amountError = `Maximum withdrawal is ${MAX_WITHDRAW.toLocaleString()} Diamonds`;
  } else if (parsedAmount > balance) {
    amountError = 'Insufficient withdrawable balance';
  }

  const bankDisabled = selectedMethod === 'bank';
  const blockReason = isBrowserDemo
    ? 'Withdrawals are disabled in Browser Demo Mode (Telegram Mode required).'
    : bankDisabled
    ? 'Bank Transfer stays disabled until server-side masked bank payout support is enabled in Phase 4.'
    : '';

  const canReview = !blockReason && !destError && !amountError;

  const handleOpenConfirm = (e) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setSubmitError('');
    if (!canReview) return;
    setConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    if (isSubmittingRef.current || submitting || !canReview) return;
    isSubmittingRef.current = true;
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await submitWithdrawal({
        method: selectedMethod,
        destination: destination.trim(),
        diamonds: parsedAmount,
        rupees: rupeePreview,
      });
      if (res && res.success) {
        setConfirmOpen(false);
        setSubmittedRecord(res.record);
        loadWithdrawals();
      } else {
        setConfirmOpen(false);
        setSubmitError(res?.message || 'Unable to submit withdrawal request.');
      }
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="wd-page page-enter">
      <header className="wd-header">
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Back to Wallet"
          onClick={() => nav('/wallet')}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="rp-heading" style={{ fontSize: 20 }}>Withdraw</h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      {submittedRecord ? (
        <Card className="col" style={{ alignItems: 'center', textAlign: 'center', gap: 12, padding: 24 }}>
          <CheckCircle2 size={44} color="var(--rp-green)" />
          <h2 className="rp-heading">Request Submitted</h2>
          <div className="rp-title tabular" style={{ color: 'var(--rp-green)' }}>
            {submittedRecord.diamonds.toLocaleString()} Diamonds (≈ ₹{submittedRecord.rupees})
          </div>
          <p className="muted">{PROCESSING_TEXT}</p>
          <Button fullWidth variant="primary" onClick={() => setSubmittedRecord(null)}>
            View Status &amp; Requests
          </Button>
        </Card>
      ) : (
        <>
          {/* Soft Green Chest Landscape */}
          <section className="wd-landscape" aria-label="Available withdrawable diamonds">
            <svg className="wd-landscape-hills" viewBox="0 0 400 70" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 45C90 12 165 56 260 28C325 10 365 26 400 36V70H0V45Z" fill="#C7DE94" />
            </svg>
            <ChestArt width={144} height={104} style={{ position: 'relative', zIndex: 1 }} />
            <div className="wd-balance-big">
              {Math.floor(balance).toLocaleString()} Diamonds
            </div>
            <div className="wd-rupee-sub">≈ ₹{availRupees} INR</div>
          </section>

          {/* Choose Method Radio Cards */}
          <section aria-label="Choose payout method">
            <h2 className="rp-heading" style={{ fontSize: 16, marginBottom: 10 }}>
              Choose Method
            </h2>
            <div className="wd-methods">
              {[
                {
                  id: 'upi',
                  title: 'UPI',
                  sub: 'Admin-reviewed payout · 24–72 hours',
                  logo: upiLogo,
                },
                {
                  id: 'paypal',
                  title: 'PayPal',
                  sub: 'Admin-reviewed payout · 24–72 hours',
                  logo: paypalLogo,
                },
                {
                  id: 'bank',
                  title: 'Bank Transfer',
                  sub: 'Account Name, Number & IFSC (Disabled until Phase 4 server update)',
                  logo: null,
                },
              ].map((m) => {
                const selected = selectedMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`wd-method-card ${
                      selected ? 'wd-method-card--selected' : ''
                    } ${m.id === 'bank' ? 'wd-method-card--disabled' : ''}`.trim()}
                    onClick={() => {
                      setSelectedMethod(m.id);
                      setSubmitError('');
                    }}
                  >
                    {m.logo ? (
                      <img src={m.logo} alt="" className="wd-method-logo" />
                    ) : (
                      <div className="wd-method-logo" aria-hidden="true">
                        <Landmark size={22} color="var(--rp-green-deep)" />
                      </div>
                    )}
                    <div className="wd-method-meta">
                      <div className="wd-method-title">{m.title}</div>
                      <div className="wd-method-sub">{m.sub}</div>
                    </div>
                    <span className={`wd-radio ${selected ? 'wd-radio--checked' : ''}`.trim()}>
                      {selected && <Check size={14} strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Payout Form */}
          <form className="col" style={{ gap: 14 }} onSubmit={handleOpenConfirm} noValidate>
            {selectedMethod === 'upi' && (
              <div className="wd-field">
                <label className="wd-label" htmlFor="wd-upi-input">UPI ID</label>
                <input
                  id="wd-upi-input"
                  className="wd-input"
                  placeholder="yourname@upi"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, dest: true }))}
                />
                {(touched.dest || submitAttempted) && destError && (
                  <div className="wd-error-text">{destError}</div>
                )}
              </div>
            )}

            {selectedMethod === 'paypal' && (
              <div className="wd-field">
                <label className="wd-label" htmlFor="wd-paypal-input">PayPal Email</label>
                <input
                  id="wd-paypal-input"
                  type="email"
                  className="wd-input"
                  placeholder="name@example.com"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, dest: true }))}
                />
                {(touched.dest || submitAttempted) && destError && (
                  <div className="wd-error-text">{destError}</div>
                )}
              </div>
            )}

            {selectedMethod === 'bank' && (
              <Card variant="soft" className="col" style={{ gap: 10 }}>
                <div className="wd-field">
                  <label className="wd-label" htmlFor="wd-bank-name">Account Holder Name</label>
                  <input
                    id="wd-bank-name"
                    className="wd-input"
                    placeholder="Full name as on bank passbook"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                  />
                </div>
                <div className="wd-field">
                  <label className="wd-label" htmlFor="wd-bank-acc">Account Number</label>
                  <input
                    id="wd-bank-acc"
                    className="wd-input"
                    inputMode="numeric"
                    placeholder="9 to 18 digits"
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value.replace(/\D+/g, ''))}
                  />
                </div>
                <div className="wd-field">
                  <label className="wd-label" htmlFor="wd-bank-ifsc">IFSC Code</label>
                  <input
                    id="wd-bank-ifsc"
                    className="wd-input"
                    placeholder="e.g. HDFC0001234"
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                  />
                </div>
                {destError && <div className="wd-error-text">{destError}</div>}
              </Card>
            )}

            <div className="wd-field">
              <label className="wd-label" htmlFor="wd-amount-input">
                Amount (Diamonds)
              </label>
              <div className="wd-input-row">
                <DiamondArt size={20} />
                <input
                  id="wd-amount-input"
                  className="wd-input tabular"
                  inputMode="numeric"
                  placeholder={`Min ${MIN_WITHDRAW.toLocaleString()}`}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value.replace(/\D+/g, ''))}
                  onBlur={() => setTouched((t) => ({ ...t, amount: true }))}
                />
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() =>
                    setAmountInput(
                      String(Math.max(0, Math.min(Math.floor(balance), MAX_WITHDRAW)))
                    )
                  }
                >
                  MAX
                </Button>
              </div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="rp-caption tabular">
                  Estimated Payout: ≈ ₹{rupeePreview.toFixed(2)} INR
                </span>
                <span className="rp-caption">1,000 Diamonds = ₹100</span>
              </div>
              {(touched.amount || submitAttempted) && amountError && (
                <div className="wd-error-text">{amountError}</div>
              )}
            </div>

            {blockReason && (
              <div className="wd-error-text" role="status">
                {blockReason}
              </div>
            )}
            {submitError && (
              <div className="wd-error-text" role="alert">
                {submitError}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={!canReview || submitting}
            >
              <span>Withdraw Now →</span>
            </Button>
          </form>

          {/* Status Tracking */}
          <section aria-label="Withdrawal Requests Status">
            <h2 className="rp-heading" style={{ fontSize: 16, marginBottom: 10 }}>
              Request Status
            </h2>
            {withdrawals.length === 0 ? (
              <EmptyState
                title="No withdrawal requests yet"
                message={`Requests require at least ${MIN_WITHDRAW.toLocaleString()} withdrawable diamonds and admin approval.`}
              />
            ) : (
              <div className="col" style={{ gap: 10 }}>
                {withdrawals.map((w) => (
                  <Card key={w.id} style={{ padding: 14 }}>
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ fontWeight: 900, textTransform: 'uppercase', fontSize: 13 }}>
                          {w.method} · {maskDestination(w.method, w.destination)}
                        </div>
                        <div className="rp-caption tabular">
                          {Number(w.diamonds).toLocaleString()} Diamonds (₹{w.rupees})
                        </div>
                      </div>
                      <span className={`wd-status-badge wd-status--${w.status}`}>
                        {w.status}
                      </span>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Confirmation Sheet */}
      <Modal
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Confirm Withdrawal"
        sheet
        busy={submitting}
      >
        <div className="col" style={{ gap: 12 }}>
          <Card variant="soft" className="col" style={{ gap: 6 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="rp-caption">Method</span>
              <strong style={{ textTransform: 'uppercase' }}>{selectedMethod}</strong>
            </div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="rp-caption">Destination</span>
              <strong>{destination.trim()}</strong>
            </div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="rp-caption">Diamonds</span>
              <strong className="tabular">{validIntAmount.toLocaleString()}</strong>
            </div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="rp-caption">INR Value</span>
              <strong className="tabular" style={{ color: 'var(--rp-green)' }}>
                ₹{rupeePreview.toFixed(2)}
              </strong>
            </div>
          </Card>
          <p className="rp-caption">{PROCESSING_TEXT}</p>
          <div className="grid-2">
            <Button variant="soft" disabled={submitting} onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={submitting} onClick={handleConfirmSubmit}>
              Confirm Withdraw
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
