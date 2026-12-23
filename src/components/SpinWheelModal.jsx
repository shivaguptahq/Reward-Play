import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { diamondIconImg as diamondImg } from '../config/assets.js';
import {
  PAID_SPIN_COST,
  SPIN_SEGMENTS,
  useSpinWheel,
} from '../hooks/useSpinWheel.js';
import './SpinWheelModal.css';

const SEGMENT_FILLS = ['#1F7A45', '#0F4D2E', '#2A8F53', '#165F38'];

function describeSegmentPath(cx, cy, r, startDeg, endDeg) {
  const startRad = ((startDeg - 90) * Math.PI) / 180;
  const endRad = ((endDeg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
}

export default function SpinWheelModal({ open, onClose }) {
  const wheelRef = useRef(null);
  const {
    balance,
    isAdLoading,
    isSpinning,
    activeSpinType,
    isFreeAvailable,
    countdownText,
    rotation,
    spinResult,
    errorMsg,
    triggerSpin,
    finishSpinAnimation,
    resetResult,
  } = useSpinWheel(open);

  const spinBusy = isSpinning || isAdLoading;

  useEffect(() => {
    if (!open) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !spinBusy) {
        resetResult();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, spinBusy, onClose, resetResult]);

  if (!open) return null;

  const sliceAngle = 360 / SPIN_SEGMENTS.length;
  const showFreeUi = isFreeAvailable || (isSpinning && activeSpinType === 'free');
  const paidDisabled = !showFreeUi && !spinBusy && balance < PAID_SPIN_COST;

  return createPortal(
    <div
      className="spin-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Spin the Wheel"
      onClick={(e) => {
        if (e.target === e.currentTarget && !spinBusy) {
          resetResult();
          onClose();
        }
      }}
    >
      <div className="spin-modal">
        <div className="spin-wheel-stage">
          <svg
            className="spin-pointer"
            width="32"
            height="28"
            viewBox="0 0 32 28"
            aria-hidden="true"
          >
            <path
              d="M16 26L2.5 2.5H29.5L16 26Z"
              fill="#F5B82E"
              stroke="#FFFDF5"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </svg>

          <div className="spin-outer-ring">
            <div
              ref={wheelRef}
              className="spin-rotator"
              style={{ transform: `rotate(${rotation}deg)` }}
              onTransitionEnd={(e) => {
                if (e.target === wheelRef.current && e.propertyName === 'transform') {
                  finishSpinAnimation();
                }
              }}
            >
              <svg className="spin-svg" viewBox="0 0 300 300" aria-hidden="true">
                {SPIN_SEGMENTS.map((_, idx) => {
                  const startDeg = idx * sliceAngle - sliceAngle / 2;
                  const endDeg = idx * sliceAngle + sliceAngle / 2;
                  return (
                    <path
                      key={idx}
                      d={describeSegmentPath(150, 150, 150, startDeg, endDeg)}
                      fill={SEGMENT_FILLS[idx % SEGMENT_FILLS.length]}
                      stroke="#FAF7EA"
                      strokeWidth="3"
                    />
                  );
                })}
              </svg>

              <div className="spin-segment-layer">
                {SPIN_SEGMENTS.map((seg, idx) => (
                  <div
                    key={idx}
                    className="spin-segment-item"
                    style={{ transform: `translateY(-50%) rotate(${idx * sliceAngle - 90}deg)` }}
                  >
                    <img src={diamondImg} alt="" className="spin-segment-diamond" />
                    <span className="spin-segment-amount">{seg.amount}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="spin-center-hub">
              {showFreeUi ? (
                <span className="spin-hub-title">SPIN</span>
              ) : (
                <>
                  <span className="spin-hub-sub">Next Spin</span>
                  <span className="spin-hub-timer">{countdownText}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {spinResult !== null && (
          <div className="spin-result-banner" role="status">
            <img src={diamondImg} alt="" className="spin-result-diamond" />
            <span className="spin-result-text">
              +{spinResult} • You won {spinResult} Diamonds
            </span>
          </div>
        )}

        <div className="spin-status-text">
          {showFreeUi
            ? isAdLoading
              ? 'Opening advertisement to unlock your free spin...'
              : 'Watch a short ad to unlock your free spin.'
            : 'You have one Free Spin a day. There are no more Free Spins today.'}
        </div>

        <button
          type="button"
          className="btn btn-primary spin-action-btn"
          disabled={spinBusy || paidDisabled}
          onClick={triggerSpin}
        >
          {showFreeUi ? (
            isAdLoading ? (
              <>
                <Loader2 size={18} className="rp-spin" />
                <span>Loading Ad...</span>
              </>
            ) : (
              'Free Spin'
            )
          ) : (
            <>
              <span>Spin again for</span>
              <img src={diamondImg} alt="" className="spin-btn-diamond" />
              <span>{PAID_SPIN_COST}</span>
            </>
          )}
        </button>

        {(paidDisabled || errorMsg) && (
          <div className="spin-error-text">{errorMsg || 'Not enough diamonds'}</div>
        )}
      </div>
    </div>,
    document.body
  );
}
