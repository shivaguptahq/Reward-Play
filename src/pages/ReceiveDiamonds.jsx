import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import diamondImg from '../images/diamond-logo-2-Photoroom.png';
import './WalletTransfer.css';

async function copyTextWithFallback(text) {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback to hidden textarea selection below
    }
  }

  if (typeof document === 'undefined') return false;
  let textarea = null;
  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

export default function ReceiveDiamonds() {
  const nav = useNavigate();
  const { user, authStatus } = useRewards();

  const [copied, setCopied] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef(null);
  const copyTimerRef = useRef(null);

  const uniqueId = typeof user?.uniqueId === 'string' ? user.uniqueId.trim() : '';
  const hasValidWalletId = authStatus === 'authenticated' && uniqueId.length > 0;

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg, durationMs = 2400) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMsg('');
    }, durationMs);
  }, []);

  const handleCopy = async () => {
    if (!hasValidWalletId) return;
    const ok = await copyTextWithFallback(uniqueId);
    if (ok) {
      setCopied(true);
      showToast('Wallet ID copied successfully!');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
    } else {
      showToast('Unable to access clipboard. Tap the ID to select and copy.');
    }
  };

  return (
    <div className="transfer-page">
      {toastMsg && (
        <div className="transfer-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}

      <header className="transfer-header">
        <button
          type="button"
          className="transfer-back-btn"
          onClick={() => nav('/wallet')}
          aria-label="Back to Wallet"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="transfer-title">Receive Diamonds</h1>
        <div className="transfer-header-spacer" aria-hidden="true" />
      </header>

      <section className="receive-card" aria-label="My Wallet Unique ID">
        <div className="receive-diamond-wrap">
          <img src={diamondImg} alt="Diamond" className="receive-diamond-img" />
        </div>

        <div className="receive-label">My Wallet Unique ID</div>

        <div className="receive-id-box">
          <span className="receive-id-value" aria-label="Wallet Unique ID">
            {hasValidWalletId ? uniqueId : 'Sign in inside Telegram'}
          </span>

          <button
            type="button"
            className={`receive-copy-btn ${copied ? 'receive-copy-btn--copied' : ''}`.trim()}
            onClick={handleCopy}
            disabled={!hasValidWalletId}
            aria-label="Copy Wallet Unique ID"
            title="Copy Unique ID"
          >
            {copied ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M20 6L9 17L4 12"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect
                  x="9"
                  y="9"
                  width="13"
                  height="13"
                  rx="2.5"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path
                  d="M5 15H4C2.89543 15 2 14.1046 2 13V4C2 2.89543 2.89543 2 4 2H13C14.1046 2 15 2.89543 15 4V5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        </div>
      </section>

      <p className="receive-instruction">
        Share this Unique ID to receive funds from another wallet.
      </p>
    </div>
  );
}
