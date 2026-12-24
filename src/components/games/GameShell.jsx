import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, HelpCircle, Pause, Settings, Wrench } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { audioManager } from '../../services/audioManager.js';
import { useTelegramBackButton } from '../../hooks/useTelegramBackButton.js';
import { GamePauseModal } from './GamePauseModal.jsx';
import { GameSettingsSheet } from './GameSettingsSheet.jsx';
import { GameTutorialModal } from './GameTutorialModal.jsx';
import { BalancePill } from '../ui/index.js';
import { useRewards } from '../../context/RewardContext.jsx';
import './games.css';

export function GameShell({
  gameId,
  title,
  subtitle = '',
  inMatch = false,
  isRewardedRound = true,
  paused = false,
  onPauseChange,
  onRestart,
  onExit,
  tutorialSteps = [],
  controlMode,
  onChangeControlMode,
  devPanel = null,
  children,
}) {
  const nav = useNavigate();
  const { balance } = useRewards();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(() => {
    try {
      return !localStorage.getItem(`rp_tut_seen_${gameId}`);
    } catch {
      return false;
    }
  });
  const [devOpen, setDevOpen] = useState(false);

  const handleExit = useCallback(() => {
    audioManager.stopMusic();
    audioManager.releaseGamePack(gameId);
    if (onExit) onExit();
    else nav('/games');
  }, [gameId, nav, onExit]);

  const handleBackTap = useCallback(() => {
    audioManager.unlockFromGesture();
    if (inMatch && onPauseChange) {
      audioManager.play('popupOpen');
      onPauseChange(true);
    } else {
      audioManager.play('back');
      audioManager.stopMusic();
      audioManager.releaseGamePack(gameId);
      if (
        typeof window !== 'undefined' &&
        window.history.state &&
        typeof window.history.state.idx === 'number' &&
        window.history.state.idx > 0
      ) {
        nav(-1);
      } else {
        nav('/games', { replace: true });
      }
    }
  }, [gameId, inMatch, nav, onPauseChange]);

  useTelegramBackButton(true, handleBackTap);

  // Stop music cleanly when leaving shell
  useEffect(() => {
    audioManager.registerGamePack(gameId);
    return () => {
      audioManager.stopMusic();
      audioManager.releaseGamePack(gameId);
    };
  }, [gameId]);

  const closeTutorial = () => {
    try {
      localStorage.setItem(`rp_tut_seen_${gameId}`, '1');
    } catch {
      // ignore
    }
    setTutorialOpen(false);
  };

  return (
    <div className="gsh-root" onPointerDown={() => audioManager.unlockFromGesture()}>
      <header className="gsh-topbar">
        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className="gsh-icon-btn"
            aria-label={inMatch ? 'Pause game' : 'Back to Games Lobby'}
            onClick={handleBackTap}
          >
            {inMatch ? <Pause size={20} /> : <ArrowLeft size={20} />}
          </button>
          {tutorialSteps.length > 0 && !inMatch && (
            <button
              type="button"
              className="gsh-icon-btn"
              aria-label="How to Play"
              onClick={() => {
                audioManager.play('popupOpen');
                setTutorialOpen(true);
              }}
            >
              <HelpCircle size={20} />
            </button>
          )}
        </div>

        <div className="gsh-title-group">
          <h1 className="gsh-title">{title}</h1>
          {subtitle && <span className="gsh-sub">{subtitle}</span>}
        </div>

        <div className="row" style={{ gap: 6 }}>
          {!inMatch && (
            <BalancePill
              balance={balance}
              decimals={2}
              onAction={() => nav('/wallet')}
              actionLabel="Wallet"
            />
          )}
          <button
            type="button"
            className="gsh-icon-btn"
            aria-label="Game Settings"
            onClick={() => {
              audioManager.play('popupOpen');
              setSettingsOpen(true);
            }}
          >
            <Settings size={20} />
          </button>
          {import.meta.env.DEV && devPanel && (
            <button
              type="button"
              className="gsh-icon-btn"
              aria-label="Developer Balance Panel"
              onClick={() => setDevOpen((v) => !v)}
            >
              <Wrench size={18} />
            </button>
          )}
        </div>
      </header>

      {import.meta.env.DEV && devOpen && devPanel && (
        <div
          style={{
            background: '#FEF3C7',
            border: '1.5px solid #F59E0B',
            borderRadius: 14,
            padding: 12,
            fontSize: 12,
          }}
        >
          {devPanel}
        </div>
      )}

      <div className="gsh-stage">{children}</div>

      <GamePauseModal
        open={Boolean(inMatch && paused)}
        isRewardedRound={isRewardedRound}
        onResume={() => onPauseChange && onPauseChange(false)}
        onRestart={() => {
          if (onPauseChange) onPauseChange(false);
          if (onRestart) onRestart();
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onExit={handleExit}
      />

      <GameSettingsSheet
        open={settingsOpen}
        onClose={() => {
          audioManager.play('popupClose');
          setSettingsOpen(false);
        }}
        controlMode={controlMode}
        onChangeControlMode={onChangeControlMode}
      />

      {tutorialSteps.length > 0 && (
        <GameTutorialModal
          open={tutorialOpen}
          gameId={gameId}
          title={title}
          steps={tutorialSteps}
          onStart={closeTutorial}
          onSkip={closeTutorial}
        />
      )}
    </div>
  );
}
