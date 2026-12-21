import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Home,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { getGameById } from '../config/games.js';
import { useTelegramBackButton } from '../hooks/useTelegramBackButton.js';
import { CrownArt, DiamondArt } from '../components/art/GameArt.jsx';
import { Button, Card, Modal, Skeleton } from '../components/ui/index.js';
import './GameScreen.css';

const PUZZLE_COLORS = [
  '#1E9BF0',
  '#F5B82E',
  '#B8E661',
  '#FF785A',
  '#2EB872',
];

// Deterministic visual shell pattern matching casual block puzzle look
const DEMO_PUZZLE_CELLS = {
  2: 0, 3: 0, 10: 0, 11: 0,
  17: 2, 18: 2, 19: 2, 25: 2,
  28: 1, 29: 1, 36: 1, 37: 1,
  40: 3, 41: 3, 42: 3, 43: 3,
  49: 4, 50: 4, 51: 0, 52: 0,
  53: 1, 54: 1, 57: 4, 58: 4,
};

const SNAKE_DEMO_CELLS = new Set([44, 45, 46, 36, 26, 27]);

export default function GameScreen() {
  const { gameId } = useParams();
  const nav = useNavigate();
  const { state, setState, isBrowserDemo } = useRewards();
  const game = getGameById(gameId) || getGameById('block-puzzle');

  const [paused, setPaused] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [gameOverOpen, setGameOverOpen] = useState(false);
  const [loadingBoard, setLoadingBoard] = useState(true);

  const soundEnabled = Boolean(state.settings?.sound ?? true);
  const score = isBrowserDemo ? 1200 : 0;
  const bestScore = isBrowserDemo ? game.demoBestScore : 0;

  useEffect(() => {
    const t = setTimeout(() => setLoadingBoard(false), 260);
    return () => clearTimeout(t);
  }, [game.id]);

  const requestExit = useCallback(() => {
    setExitOpen(true);
  }, []);

  useTelegramBackButton(true, requestExit);

  const toggleSound = () => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        sound: !prev.settings?.sound,
      },
    }));
  };

  return (
    <div className="gs-screen">
      {/* Top Bar */}
      <header className="gs-topbar">
        <button
          type="button"
          className="gs-icon-btn"
          aria-label="Exit game"
          onClick={requestExit}
        >
          <ArrowLeft size={21} strokeWidth={2.5} />
        </button>

        <h1 className="gs-title">{game.title}</h1>

        <button
          type="button"
          className="gs-icon-btn"
          aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
          onClick={toggleSound}
        >
          {soundEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
        </button>
      </header>

      {/* Crown & Score */}
      <div className="gs-score-hero">
        <CrownArt size={32} />
        <div className="gs-score-main">{score.toLocaleString()}</div>
        <div className="gs-score-best">Best: {bestScore.toLocaleString()}</div>
      </div>

      {/* Game Board Shell */}
      <div className="gs-board-frame" aria-label={`${game.title} board`}>
        {game.id === 'block-puzzle' && (
          <div className="gs-puzzle-grid">
            {Array.from({ length: 64 }, (_, idx) => {
              const colorIdx = DEMO_PUZZLE_CELLS[idx];
              const filled = colorIdx !== undefined;
              return (
                <div
                  key={idx}
                  className={`gs-puzzle-cell ${filled ? 'gs-puzzle-cell--filled' : ''}`.trim()}
                  style={filled ? { background: PUZZLE_COLORS[colorIdx] } : undefined}
                />
              );
            })}
          </div>
        )}

        {game.id === 'fruit-merge' && (
          <div className="gs-fruit-bowl">
            <div className="gs-fruit-orb-row">
              <div className="gs-fruit-orb" style={{ width: 52, height: 52, background: '#F5B82E' }} />
              <div className="gs-fruit-orb" style={{ width: 76, height: 76, background: '#EB4F55' }} />
              <div className="gs-fruit-orb" style={{ width: 44, height: 44, background: '#B8E661' }} />
            </div>
            <span className="rp-caption" style={{ color: 'rgba(255,253,245,0.82)' }}>
              Drop &amp; merge fruits (Playable engine in Phase 5)
            </span>
          </div>
        )}

        {game.id === 'snake' && (
          <div className="gs-snake-board">
            {Array.from({ length: 100 }, (_, idx) => {
              const isHead = idx === 27;
              const isBody = SNAKE_DEMO_CELLS.has(idx);
              const isDiamond = idx === 63;
              return (
                <div
                  key={idx}
                  className={`gs-snake-cell ${
                    isHead
                      ? 'gs-snake-cell--head'
                      : isBody
                      ? 'gs-snake-cell--body'
                      : isDiamond
                      ? 'gs-snake-cell--diamond'
                      : ''
                  }`.trim()}
                />
              );
            })}
          </div>
        )}

        {loadingBoard && (
          <div className="gs-loading-overlay" aria-label="Loading game">
            <Skeleton width="72%" height={20} />
            <Skeleton width="54%" height={14} />
          </div>
        )}
      </div>

      {/* Timer & Score Strip */}
      <div className="gs-stats-row">
        <div className="gs-stat-box">
          <div className="gs-stat-label">
            <Clock size={14} />
            <span>Timer</span>
          </div>
          <div className="gs-stat-val">{isBrowserDemo ? '00:45' : '00:00'}</div>
        </div>
        <div className="gs-stat-box">
          <div className="gs-stat-label">
            <span>Score</span>
          </div>
          <div className="gs-stat-val">{score.toLocaleString()}</div>
        </div>
      </div>

      {/* Wide Lime Pause Button */}
      <div className="gs-pause-wrap">
        <Button variant="lime" size="lg" fullWidth onClick={() => setPaused(true)}>
          <Pause size={18} strokeWidth={2.8} />
          <span>Pause</span>
        </Button>
        <p className="gs-shell-note">
          Visual game shell preview • Playable engines &amp; scoring connect in Phase 5
        </p>
      </div>

      {/* Pause Sheet */}
      <Modal
        open={paused}
        onClose={() => setPaused(false)}
        title="Game Paused"
        sheet
      >
        <div className="col" style={{ gap: 10 }}>
          <Button variant="primary" fullWidth onClick={() => setPaused(false)}>
            <Play size={17} />
            <span>Resume Game</span>
          </Button>
          <Button
            variant="soft"
            fullWidth
            onClick={() => {
              setPaused(false);
              setGameOverOpen(true);
            }}
          >
            <span>Preview Game Over Summary</span>
          </Button>
          <Button variant="soft" fullWidth onClick={toggleSound}>
            {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            <span>Sound: {soundEnabled ? 'On' : 'Off'}</span>
          </Button>
          <Button
            variant="danger"
            fullWidth
            onClick={() => {
              setPaused(false);
              setExitOpen(true);
            }}
          >
            <span>Exit Game</span>
          </Button>
        </div>
      </Modal>

      {/* Exit Confirmation */}
      <Modal
        open={exitOpen}
        onClose={() => setExitOpen(false)}
        title="Leave Game?"
      >
        <p className="rp-body" style={{ color: 'var(--rp-text-muted)', marginBottom: 16 }}>
          Exiting now will end your current round without submitting a final score.
        </p>
        <div className="grid-2">
          <Button variant="soft" onClick={() => setExitOpen(false)}>
            Stay
          </Button>
          <Button variant="danger" onClick={() => nav('/games')}>
            Exit
          </Button>
        </div>
      </Modal>

      {/* Game Over Card */}
      <Modal
        open={gameOverOpen}
        onClose={() => setGameOverOpen(false)}
        title="Round Complete"
      >
        <div className="gs-gameover-card">
          <CrownArt size={44} />
          <div>
            <div className="rp-caption">Final Score</div>
            <div className="rp-title tabular" style={{ fontSize: 32 }}>
              {score.toLocaleString()}
            </div>
            <div className="rp-caption" style={{ marginTop: 2 }}>
              Best: {bestScore.toLocaleString()}
            </div>
          </div>

          <Card variant="soft" style={{ width: '100%', padding: 12 }}>
            <div className="rp-caption" style={{ marginBottom: 6 }}>
              Server-Confirmed Reward Preview
            </div>
            <div className="gs-reward-pill tabular">
              <DiamondArt size={18} />
              <span>+{isBrowserDemo ? '3' : '0'} Diamonds (2–5 per valid game)</span>
            </div>
          </Card>

          <div className="grid-2" style={{ width: '100%', marginTop: 4 }}>
            <Button
              variant="soft"
              onClick={() => {
                setGameOverOpen(false);
                setLoadingBoard(true);
                setTimeout(() => setLoadingBoard(false), 260);
              }}
            >
              <RotateCcw size={16} />
              <span>Play Again</span>
            </Button>
            <Button variant="primary" onClick={() => nav('/')}>
              <Home size={16} />
              <span>Home</span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
