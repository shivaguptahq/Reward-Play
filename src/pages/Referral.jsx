import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Share2 } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { apiReferralOverview } from '../services/api.js';
import { browserGetReferralOverview } from '../services/browserService.js';
import { copyTextWithFallback } from '../utils/clipboard.js';
import { diamondIconImg as diamondImg, referCharacterImg } from '../config/assets.js';
import { DiamondIcon } from '../components/art/DiamondIcon.jsx';
import './Referral.css';

function formatReferralDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatEarned(val) {
  const num = Number(val || 0);
  if (!Number.isFinite(num) || num <= 0) return '0';
  return Number.isInteger(num) ? String(num) : Number(num.toFixed(2)).toString();
}

export default function Referral() {
  const nav = useNavigate();
  const { user, authStatus, isBrowserDemo } = useRewards();
  const canUseReferral = authStatus === 'authenticated' || isBrowserDemo;

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [codeCopied, setCodeCopied] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef(null);
  const copyTimerRef = useRef(null);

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

  const loadOverview = useCallback(async () => {
    if (isBrowserDemo) {
      setOverview(browserGetReferralOverview());
      setLoadError('');
      setLoading(false);
      return;
    }
    if (authStatus !== 'authenticated') return;
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiReferralOverview();
      if (res && res.ok) {
        setOverview(res);
      }
    } catch (err) {
      setLoadError(err?.message || 'Unable to load referral details.');
    } finally {
      setLoading(false);
    }
  }, [authStatus, isBrowserDemo]);

  useEffect(() => {
    if (!canUseReferral) return undefined;
    const id = setTimeout(() => {
      loadOverview();
    }, 0);
    return () => clearTimeout(id);
  }, [canUseReferral, loadOverview]);

  const referralCode = overview?.referralCode || user?.referralCode || '';
  const referralLink = overview?.referralLink || '';
  const stats = overview?.stats || {
    totalReferrals: 0,
    successfulReferrals: 0,
    diamondsEarned: 0,
  };
  const referrals = Array.isArray(overview?.referrals) ? overview.referrals : [];
  const rewardAmount = Number(overview?.rewardPerReferral || 10);

  const handleBack = () => {
    if (window.history.length > 1) {
      nav(-1);
    } else {
      nav('/');
    }
  };

  const handleCopyCode = async () => {
    if (!referralCode) return;
    const ok = await copyTextWithFallback(referralCode);
    if (ok) {
      setCodeCopied(true);
      showToast('Referral code copied!');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCodeCopied(false), 1800);
    } else {
      showToast('Unable to copy code. Select the code and copy manually.');
    }
  };

  const handleCopyLink = async () => {
    if (!referralLink) return;
    const ok = await copyTextWithFallback(referralLink);
    if (ok) {
      showToast('Referral link copied!');
    } else {
      showToast('Unable to copy link. Select the link and copy manually.');
    }
  };

  const handleShareLink = async () => {
    if (!referralLink) return;
    const shareText = `Join me on Reward Play and start earning Diamonds!`;
    const telegramShareUrl = `https://t.me/share/url?url=${encodeURIComponent(
      referralLink
    )}&text=${encodeURIComponent(shareText)}`;

    try {
      const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
      if (tg && typeof tg.openTelegramLink === 'function') {
        tg.openTelegramLink(telegramShareUrl);
        return;
      }
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Reward Play Referral',
          text: shareText,
          url: referralLink,
        });
        return;
      }
    } catch {
      // Fall back to copying link below when native share cancels or errors
    }

    const copied = await copyTextWithFallback(referralLink);
    showToast(
      copied
        ? 'Referral link copied! Share it with your friends.'
        : 'Unable to share link automatically.'
    );
  };

  return (
    <div className="referral-page">
      {toastMsg && (
        <div className="referral-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}

      {/* Header */}
      <header className="referral-header">
        <button
          type="button"
          className="referral-back-btn"
          onClick={handleBack}
          aria-label="Go back"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="referral-header-center">
          <h1 className="referral-title">Refer &amp; Earn</h1>
          <div className="referral-subtitle">Invite friends and earn diamonds</div>
        </div>
        <div className="referral-header-spacer" aria-hidden="true" />
      </header>

      {/* Section 1: Top Hero Card */}
      <section className="referral-hero-card" aria-label="Referral Reward">
        <div className="referral-hero-art-wrap">
          <img
            src={referCharacterImg}
            alt="Refer and earn characters"
            className="referral-hero-character"
            decoding="async"
          />
        </div>
        <div className="referral-hero-copy">
          <h2 className="referral-hero-heading">Invite Friends &amp; Earn Diamonds</h2>
          <p className="referral-hero-desc">
            <span className="referral-hero-reward-inline tabular">
              {rewardAmount} <DiamondIcon size={16} />
            </span>{' '}
            for every successful registered referral
          </p>
        </div>
      </section>

      {!canUseReferral && (
        <div className="referral-feedback-err" role="alert">
          Open this Mini App inside Telegram to access your referral code and link.
        </div>
      )}

      {isBrowserDemo && (
        <div className="referral-section-desc" role="note" style={{ textAlign: 'center' }}>
          Browser Demo: referral codes and links are simulated locally and do not create database records.
        </div>
      )}

      {loadError && (
        <div className="referral-card">
          <div className="referral-feedback-err" role="alert">
            {loadError}
          </div>
          <button type="button" className="btn btn-primary" onClick={loadOverview}>
            Retry
          </button>
        </div>
      )}

      {/* Section 2: One Referral Box (Link & Code together) */}
      <section className="referral-card" aria-label="Your Referral Link and Code">
        <div className="referral-block">
          <h2 className="referral-section-title">Your Referral Link</h2>
          {loading && !overview ? (
            <div className="referral-skeleton" />
          ) : (
            <>
              <div
                className="referral-link-box"
                title={referralLink || ''}
                aria-label="Referral Link"
              >
                {referralLink || 'Bot link unavailable until bot username resolves'}
              </div>
              <div className="referral-link-actions">
                <button
                  type="button"
                  className="referral-secondary-btn"
                  onClick={handleCopyLink}
                  disabled={!referralLink}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
                  <span>Copy Link</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary referral-share-btn"
                  onClick={handleShareLink}
                  disabled={!referralLink}
                >
                  <Share2 size={16} />
                  <span>Share Link</span>
                </button>
              </div>
            </>
          )}
        </div>

        <div className="referral-divider" role="separator" />

        <div className="referral-block">
          <h2 className="referral-section-title">Your Referral Code</h2>
          {loading && !referralCode ? (
            <div className="referral-skeleton" />
          ) : (
            <div className="referral-code-box">
              <span className="referral-code-value" aria-label="Referral Code">
                {referralCode || 'Unavailable'}
              </span>
              <button
                type="button"
                className={`referral-copy-icon-btn ${
                  codeCopied ? 'referral-copy-icon-btn--copied' : ''
                }`.trim()}
                onClick={handleCopyCode}
                disabled={!referralCode}
                aria-label="Copy Referral Code"
                title="Copy Referral Code"
              >
                {codeCopied ? (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M20 6L9 17L4 12"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
          )}
        </div>
      </section>

      {/* Section 3: One Stats Box (3 equal columns with thin dividers) */}
      <section className="referral-stats-card" aria-label="Referral Statistics">
        <div className="referral-stat-col">
          <div className="referral-stat-val">{stats.totalReferrals}</div>
          <div className="referral-stat-label">Total Referrals</div>
        </div>
        <div className="referral-stat-col">
          <div className="referral-stat-val">{stats.successfulReferrals}</div>
          <div className="referral-stat-label">Successful Referrals</div>
        </div>
        <div className="referral-stat-col">
          <div className="referral-stat-val referral-stat-val--accent">
            {formatEarned(stats.diamondsEarned)}
          </div>
          <div className="referral-stat-label referral-stat-label--diamond">
            <span>Diamonds Earned</span>
            <DiamondIcon size={13} />
          </div>
        </div>
      </section>

      {/* Section 5: Referred Users List */}
      <section className="referral-card" aria-label="Referred Users">
        <h2 className="referral-section-title">Referred Users</h2>
        {loading && !overview ? (
          <div className="referral-skeleton" />
        ) : referrals.length === 0 ? (
          <div className="referral-empty-state">
            No referrals yet. Share your referral link and start earning diamonds!
          </div>
        ) : (
          <div className="referral-list">
            {referrals.map((r) => (
              <div key={r.id} className="referral-list-row">
                <div>
                  <div className="referral-list-name">{r.nickname}</div>
                  <div className="referral-list-date">{formatReferralDate(r.registeredAt)}</div>
                </div>
                <div className="referral-list-right">
                  <div className="referral-list-reward">
                    <span>+{formatEarned(r.rewardEarned)}</span>
                    <img src={diamondImg} alt="" className="referral-reward-pill-icon" />
                  </div>
                  <span className="referral-status-badge">{r.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
