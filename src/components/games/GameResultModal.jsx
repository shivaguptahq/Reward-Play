import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Play, RotateCcw, Star, Trophy, Video } from 'lucide-react';
import { Button, Modal } from '../ui/index.js';
import { DiamondArt } from '../art/GameArt.jsx';
import { AnimatedNumber } from '../ui/AnimatedNumber.jsx';
import { audioManager } from '../../services/audioManager.js';
import { formatDiamonds } from '../../config/masterGames.js';

export function GameResultModal({
  open,
  won = true,
  title,
  stars = 0,
  score = 0,
  bestScore = 0,
  isNewRecord = false,
  breakdown = [],
  nextGoalText = '',
  lossReason = '',
  lossTip = '',
  progressPct = null,
  verifying = false,
  verifyError = '',
  onRetryVerify,
  diamondsGranted = 0,
  canDoubleWithAd = false,
  adDoubling = false,
  alreadyDoubled = false,
  onDoubleWithAd,
  canReviveWithAd = false,
  adReviving = false,
  onReviveWithAd,
  primaryLabel = 'Continue',
  onPrimary,
  onSecondary,
  secondaryLabel = 'Play Again',
}) {
  const [revealedStars, setRevealedStars] = useState(0);

  useEffect(() => {
    if (!open) {
      setRevealedStars(0);
      return undefined;
    }
    const timers = [];
    for (let i = 1; i <= Math.min(3, stars); i++) {
      timers.push(
        setTimeout(() => {
          setRevealedStars(i);
          audioManager.play('starEarned', { starIndex: i - 1 });
        }, i * 240)
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [open, stars]);

  const heading = title || (won ? 'Victory!' : 'Round Complete');

  return (
    <Modal open={open} onClose={onPrimary} title={heading}>
      <div className="col" style={{ gap: 12 }}>
        {/* Star Strip (Victory / Score rating) */}
        <div className="gsh-stars-row" aria-label={`Earned ${stars} out of 3 stars`}>
          {[1, 2, 3].map((idx) => {
            const active = idx <= revealedStars;
            return (
              <motion.div
                key={idx}
                className="gsh-star-slot"
                animate={active ? { scale: [0.7, 1.25, 1] } : { scale: 1 }}
                transition={{ duration: 0.28 }}
              >
                <Star
                  size={26}
                  fill={active ? '#F5B82E' : 'none'}
                  color={active ? '#D97706' : '#94A3B8'}
                  strokeWidth={2.2}
                />
              </motion.div>
            );
          })}
        </div>

        {/* New Record Badge */}
        {isNewRecord && (
          <div
            className="row"
            style={{
              justifyContent: 'center',
              gap: 6,
              background: '#FEF3C7',
              color: '#92400E',
              borderRadius: 999,
              padding: '5px 12px',
              fontSize: 12,
              fontWeight: 900,
              alignSelf: 'center',
            }}
          >
            <Trophy size={15} />
            <span>New Personal Record!</span>
          </div>
        )}

        {/* Defeat helpful explanation */}
        {!won && (lossReason || lossTip) && (
          <div
            style={{
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              borderRadius: 14,
              padding: '10px 12px',
              fontSize: 13,
              color: '#7F1D1D',
            }}
          >
            {lossReason && <div style={{ fontWeight: 800 }}>{lossReason}</div>}
            {progressPct !== null && (
              <div style={{ marginTop: 2, fontWeight: 700 }}>Progress reached: {progressPct}%</div>
            )}
            {lossTip && <div style={{ marginTop: 4, opacity: 0.9 }}>Tip: {lossTip}</div>}
          </div>
        )}

        {/* Authoritative Score & Breakdown */}
        <div className="gsh-breakdown">
          <div className="gsh-breakdown-row">
            <span className="muted" style={{ fontWeight: 700 }}>Final Score</span>
            <span className="tabular" style={{ fontWeight: 900, fontSize: 16 }}>
              <AnimatedNumber value={score} decimals={0} />
            </span>
          </div>
          {bestScore > 0 && (
            <div className="gsh-breakdown-row">
              <span className="muted" style={{ fontWeight: 700 }}>Best Previous</span>
              <span className="tabular" style={{ fontWeight: 800 }}>{bestScore.toLocaleString()}</span>
            </div>
          )}
          {breakdown.map((item, idx) => (
            <div key={idx} className="gsh-breakdown-row">
              <span className="muted">{item.label}</span>
              <span className="tabular" style={{ fontWeight: 800 }}>{item.value}</span>
            </div>
          ))}
        </div>

        {/* Next Goal Prompt */}
        {nextGoalText && (
          <div
            style={{
              textAlign: 'center',
              fontSize: 12,
              fontWeight: 800,
              color: 'var(--rp-green-deep)',
            }}
          >
            {nextGoalText}
          </div>
        )}

        {/* Server-Verified Diamond Reward Banner */}
        <div className="gsh-reward-banner" aria-live="polite">
          <div className="row" style={{ gap: 8 }}>
            <DiamondArt size={24} />
            <div>
              <div style={{ fontSize: 12, opacity: 0.85, fontWeight: 700 }}>
                {verifying
                  ? 'Verifying reward...'
                  : verifyError
                  ? 'Verification Issue'
                  : alreadyDoubled
                  ? 'x2 Boosted Reward!'
                  : 'Diamonds Earned'}
              </div>
              <div className="tabular" style={{ fontSize: 18, fontWeight: 900 }}>
                {verifying
                  ? '...'
                  : verifyError
                  ? '0'
                  : `+${formatDiamonds(diamondsGranted)}`}
              </div>
            </div>
          </div>

          {verifyError && onRetryVerify && (
            <Button size="sm" variant="lime" onClick={onRetryVerify}>
              Retry
            </Button>
          )}
          {!verifying && !verifyError && diamondsGranted > 0 && (
            <span className="row" style={{ gap: 4, fontSize: 12, fontWeight: 800, color: '#B8E661' }}>
              <Check size={16} /> Added to Wallet
            </span>
          )}
        </div>

        {verifyError && (
          <p className="muted" style={{ fontSize: 12, textAlign: 'center', margin: 0 }}>
            {verifyError}
          </p>
        )}

        {/* Action Buttons: Plain Continue always present & equally usable */}
        <div className="gsh-btn-row">
          {canReviveWithAd && !won && (
            <Button
              variant="gold"
              block
              disabled={adReviving}
              onClick={onReviveWithAd}
            >
              <Video size={18} />
              <span>{adReviving ? 'Loading Ad...' : 'Watch Ad to Revive'}</span>
            </Button>
          )}

          {canDoubleWithAd && !alreadyDoubled && !verifying && !verifyError && diamondsGranted > 0 && (
            <Button
              variant="gold"
              block
              disabled={adDoubling}
              onClick={onDoubleWithAd}
            >
              <Video size={18} />
              <span>
                {adDoubling
                  ? 'Loading Ad...'
                  : `Double Diamonds (+${formatDiamonds(diamondsGranted)} extra)`}
              </span>
            </Button>
          )}

          <Button variant="primary" block onClick={onPrimary}>
            <Play size={18} />
            <span>{primaryLabel}</span>
          </Button>

          {onSecondary && (
            <Button variant="soft" block onClick={onSecondary}>
              <RotateCcw size={18} />
              <span>{secondaryLabel}</span>
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
