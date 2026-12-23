import { useState } from 'react';
import { Home, Play, RotateCcw, Settings } from 'lucide-react';
import { Button, Modal } from '../ui/index.js';
import { audioManager } from '../../services/audioManager.js';

export function GamePauseModal({
  open,
  isRewardedRound = true,
  onResume,
  onRestart,
  onOpenSettings,
  onExit,
}) {
  const [confirmExit, setConfirmExit] = useState(false);

  const handleClose = () => {
    setConfirmExit(false);
    audioManager.play('popupClose');
    onResume();
  };

  return (
    <Modal open={open} onClose={handleClose} title={confirmExit ? 'Leave This Round?' : 'Game Paused'}>
      {confirmExit ? (
        <div className="col" style={{ gap: 12 }}>
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.45 }}>
            {isRewardedRound
              ? 'If you exit now, this round will end and will not count toward rewards or records.'
              : 'Exit back to the menu? Current progress in this round will be lost.'}
          </p>
          <div className="gsh-btn-row">
            <Button
              variant="danger"
              block
              onClick={() => {
                setConfirmExit(false);
                audioManager.play('back');
                onExit();
              }}
            >
              Yes, Exit Round
            </Button>
            <Button variant="soft" block onClick={() => setConfirmExit(false)}>
              Stay &amp; Continue
            </Button>
          </div>
        </div>
      ) : (
        <div className="gsh-btn-row">
          <Button variant="primary" block onClick={handleClose}>
            <Play size={18} />
            <span>Resume</span>
          </Button>
          <Button
            variant="soft"
            block
            onClick={() => {
              audioManager.play('tap');
              onRestart();
            }}
          >
            <RotateCcw size={18} />
            <span>Restart</span>
          </Button>
          <Button
            variant="soft"
            block
            onClick={() => {
              audioManager.play('tap');
              onOpenSettings();
            }}
          >
            <Settings size={18} />
            <span>Settings</span>
          </Button>
          <Button
            variant="soft"
            block
            onClick={() => {
              audioManager.play('tap');
              if (isRewardedRound) setConfirmExit(true);
              else onExit();
            }}
          >
            <Home size={18} />
            <span>Exit</span>
          </Button>
        </div>
      )}
    </Modal>
  );
}
