import { Button, Modal } from '../ui/index.js';
import { MasterGameArtwork } from '../art/MasterGameArt.jsx';
import { audioManager } from '../../services/audioManager.js';

export function GameTutorialModal({ open, gameId, title, steps = [], onStart, onSkip }) {
  return (
    <Modal open={open} onClose={onSkip || onStart} title={`How to Play ${title}`}>
      <div className="col" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: 'center' }}>
          <MasterGameArtwork gameId={gameId} size={74} />
        </div>

        <div className="col" style={{ gap: 8 }}>
          {steps.map((step, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                background: 'var(--rp-bg)',
                border: '1px solid var(--rp-border)',
                borderRadius: 14,
                padding: '10px 12px',
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: 'var(--rp-green)',
                  color: '#FFFDF5',
                  fontSize: 12,
                  fontWeight: 900,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {idx + 1}
              </span>
              <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>{step}</span>
            </div>
          ))}
        </div>

        <div className="gsh-btn-row">
          <Button
            variant="primary"
            block
            onClick={() => {
              audioManager.unlockFromGesture();
              audioManager.play('tap');
              onStart();
            }}
          >
            Got It — Let&apos;s Play!
          </Button>
          {onSkip && (
            <Button
              variant="soft"
              block
              onClick={() => {
                audioManager.play('popupClose');
                onSkip();
              }}
            >
              Skip Tutorial
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
