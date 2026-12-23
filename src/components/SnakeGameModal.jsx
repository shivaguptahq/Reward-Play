import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  Camera,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { diamondIconImg as diamondImg } from '../config/assets.js';
import { SNAKE_CONFIG } from '../config/tasks.js';
import { useHandTracking } from '../hooks/useHandTracking.js';
import {
  showRewardedAd as showMonetagRewardedAd,
  showRewardedPopup as showMonetagRewardedPopup,
} from '../services/monetag.js';
import { createSessionId } from '../utils/snakeProgression.js';
import './SnakeGameModal.css';

function formatSnakeAmount(val) {
  const num = Number(val || 0);
  if (!Number.isFinite(num) || num <= 0) return '0';
  return Number.isInteger(num) ? String(num) : Number(num.toFixed(1)).toString();
}

const DIR_VECTORS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const OPPOSITES = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

const MIN_SWIPE_PX = 26;

function createInitialSnake() {
  const mid = Math.floor(SNAKE_CONFIG.gridSize / 2);
  return [
    { x: mid, y: mid },
    { x: mid - 1, y: mid },
    { x: mid - 2, y: mid },
  ];
}

function pickEmptyCell(snake) {
  const occupied = new Set(snake.map((seg) => `${seg.x},${seg.y}`));
  const empty = [];
  for (let y = 0; y < SNAKE_CONFIG.gridSize; y++) {
    for (let x = 0; x < SNAKE_CONFIG.gridSize; x++) {
      if (!occupied.has(`${x},${y}`)) {
        empty.push({ x, y });
      }
    }
  }
  if (empty.length === 0) return null;
  const idx = Math.floor(Math.random() * empty.length);
  return empty[idx];
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fill();
}

function getCameraStatusLabel(cameraStatus, handDetected) {
  switch (cameraStatus) {
    case 'requesting':
      return 'Requesting Camera...';
    case 'loading_model':
      return 'Loading Hand Tracker...';
    case 'active':
      return handDetected ? 'Hand Tracked' : 'Show Hand';
    case 'denied':
      return 'Permission Denied';
    case 'unavailable':
      return 'Camera Unavailable';
    case 'error':
      return 'Camera Error';
    default:
      return 'Camera Ready';
  }
}

export default function SnakeGameModal({
  open,
  onClose,
  snakeTask,
  onStartSession,
  onEatDiamond,
  onClaimSession,
  onSessionComplete,
}) {
  const gameAreaRef = useRef(null);
  const canvasRef = useRef(null);
  const diamondImageRef = useRef(null);

  const [controlMode, setControlMode] = useState(null);
  const [gameStatus, setGameStatus] = useState('ready');
  const [boardSize, setBoardSize] = useState(250);
  const [collectedTenths, setCollectedTenths] = useState(0);
  const [claimState, setClaimState] = useState({
    status: 'idle', // 'idle' | 'ad_loading' | 'submitting' | 'claimed'
    mode: null,
    payout: 0,
    error: '',
  });

  const sessionKeyRef = useRef(null);
  const gameRef = useRef(null);
  const rafRef = useRef(null);
  const claimingLockRef = useRef(false);
  const closeTimerRef = useRef(null);

  const pointerStartRef = useRef(null);
  const lastTouchEmitMsRef = useRef(0);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const drawBoard = useCallback(() => {
    const canvas = canvasRef.current;
    const game = gameRef.current;
    if (!canvas || !game) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssSize = canvas.clientWidth || boardSize;
    const targetPx = Math.round(cssSize * dpr);
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const grid = SNAKE_CONFIG.gridSize;
    const cell = cssSize / grid;

    ctx.fillStyle = '#09321D';
    ctx.fillRect(0, 0, cssSize, cssSize);

    ctx.strokeStyle = 'rgba(184, 230, 97, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < grid; i++) {
      const p = i * cell;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, cssSize);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(cssSize, p);
      ctx.stroke();
    }

    if (game.food) {
      const img = diamondImageRef.current;
      const fx = game.food.x * cell;
      const fy = game.food.y * cell;
      const pad = cell * 0.06;
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, fx + pad, fy + pad, cell - pad * 2, cell - pad * 2);
      }
    }

    for (let i = game.snake.length - 1; i >= 0; i--) {
      const seg = game.snake[i];
      const inset = i === 0 ? cell * 0.06 : cell * 0.1;
      const sx = seg.x * cell + inset;
      const sy = seg.y * cell + inset;
      const sw = cell - inset * 2;
      ctx.fillStyle = i === 0 ? '#B8E661' : '#359B5E';
      drawRoundedRect(ctx, sx, sy, sw, sw, sw * 0.35);
    }

    // Small temporary floating reward notification per collected diamond
    const nowPerf = performance.now();
    const popDurationMs = 560;
    game.pops = (game.pops || []).filter((p) => nowPerf - p.createdAt < popDurationMs);
    for (const pop of game.pops) {
      const t = Math.min(1, Math.max(0, (nowPerf - pop.createdAt) / popDurationMs));
      const easeOut = 1 - Math.pow(1 - t, 2);
      const px = Math.min(cssSize - 20, Math.max(20, (pop.x + 0.5) * cell));
      const baseY = Math.max(20, (pop.y + 0.35) * cell);
      const py = Math.max(12, baseY - easeOut * Math.min(24, cell * 1.15));

      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.font = '800 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(9, 50, 29, 0.92)';
      ctx.strokeText(pop.label, px, py);
      ctx.fillStyle = '#B8E661';
      ctx.fillText(pop.label, px, py);
      ctx.restore();
    }

    ctx.restore();
  }, [boardSize]);

  const queueDirection = useCallback((nextDir) => {
    const game = gameRef.current;
    if (!game || !DIR_VECTORS[nextDir]) return;
    const lastPlanned =
      game.queue.length > 0 ? game.queue[game.queue.length - 1] : game.dir;
    if (nextDir === lastPlanned || OPPOSITES[nextDir] === lastPlanned) return;
    if (game.queue.length < 2) {
      game.queue.push(nextDir);
    }
  }, []);

  const getCurrentDirection = useCallback(() => {
    const game = gameRef.current;
    if (!game) return 'RIGHT';
    return game.queue.length > 0 ? game.queue[game.queue.length - 1] : game.dir;
  }, []);

  const handleControlDirection = useCallback(
    (dir) => {
      if (gameStatus === 'ready') {
        queueDirection(dir);
        setGameStatus('playing');
      } else if (gameStatus === 'playing') {
        queueDirection(dir);
      }
    },
    [gameStatus, queueDirection]
  );

  // Camera tracking ONLY active when user selects Hand Gesture mode
  const {
    videoRef,
    overlayCanvasRef,
    cameraStatus,
    handDetected,
    lastGestureDir,
    errorMessage,
    startCamera,
    stopCamera,
  } = useHandTracking({
    enabled: open && controlMode === 'hand',
    onDirection: handleControlDirection,
    getCurrentDirection,
  });

  const handleSelectMode = useCallback(
    async (mode) => {
      setControlMode(mode);
      setGameStatus('ready');
      if (mode === 'hand') {
        await startCamera();
      } else {
        stopCamera();
      }
      drawBoard();
    },
    [drawBoard, startCamera, stopCamera]
  );

  // Switching mode mid-session pauses and resumes the SAME active session without resetting it
  const handleSwitchMode = useCallback(() => {
    stopCamera();
    setGameStatus((prev) => (prev === 'playing' ? 'paused' : prev));
    setControlMode(null);
  }, [stopCamera]);

  const finishAndClose = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    stopCamera();
    if (onSessionComplete && sessionKeyRef.current) {
      onSessionComplete(snakeTask, sessionKeyRef.current, 'ended');
    }
    sessionKeyRef.current = null;
    gameRef.current = null;
    pointerStartRef.current = null;
    setCollectedTenths(0);
    setGameStatus('ready');
    setControlMode(null);
    setClaimState({ status: 'idle', mode: null, payout: 0, error: '' });
    onClose();
  }, [onClose, onSessionComplete, snakeTask, stopCamera]);

  const handleClose = useCallback(async () => {
    if (claimingLockRef.current) return;
    if (
      gameStatus === 'gameover' &&
      collectedTenths > 0 &&
      claimState.status !== 'claimed' &&
      sessionKeyRef.current &&
      onClaimSession
    ) {
      claimingLockRef.current = true;
      setClaimState((prev) => ({ ...prev, status: 'submitting', mode: 'normal', error: '' }));
      try {
        await onClaimSession(snakeTask, sessionKeyRef.current, 'normal');
      } catch {
        // Ignore close-time settle errors; Tasks auto-settlement covers recovery
      } finally {
        claimingLockRef.current = false;
      }
    }
    finishAndClose();
  }, [claimState.status, collectedTenths, finishAndClose, gameStatus, onClaimSession, snakeTask]);

  const handleDoubleClaim = useCallback(async () => {
    if (
      claimingLockRef.current ||
      claimState.status === 'claimed' ||
      collectedTenths <= 0 ||
      !sessionKeyRef.current ||
      !onClaimSession
    ) {
      return;
    }

    claimingLockRef.current = true;
    setClaimState({ status: 'ad_loading', mode: 'x2', payout: 0, error: '' });

    try {
      await showMonetagRewardedAd();
      setClaimState({ status: 'submitting', mode: 'x2', payout: 0, error: '' });

      const res = await onClaimSession(snakeTask, sessionKeyRef.current, 'x2');
      if (res && res.ok) {
        const finalPayout = Number(res.payout ?? (collectedTenths * 2) / 10);
        setClaimState({
          status: 'claimed',
          mode: 'x2',
          payout: finalPayout,
          error: '',
        });
        closeTimerRef.current = setTimeout(() => {
          finishAndClose();
        }, 900);
      } else {
        setClaimState({
          status: 'idle',
          mode: null,
          payout: 0,
          error: res?.message || 'Unable to claim ×2 reward. Retry or tap Continue.',
        });
      }
    } catch (err) {
      setClaimState({
        status: 'idle',
        mode: null,
        payout: 0,
        error: err?.message || 'Ad is not available right now. Retry ×2 or tap Continue.',
      });
    } finally {
      claimingLockRef.current = false;
    }
  }, [claimState.status, collectedTenths, finishAndClose, onClaimSession, snakeTask]);

  const handleContinue = useCallback(async () => {
    if (claimingLockRef.current) return;

    // Invoke Rewarded Popup ('pop') directly on user tap before any await
    let popupPromise;
    try {
      popupPromise = showMonetagRewardedPopup();
    } catch (err) {
      popupPromise = Promise.reject(err);
    }
    const safePopup = Promise.resolve(popupPromise).catch(() => null);

    claimingLockRef.current = true;
    setClaimState({ status: 'submitting', mode: 'normal', payout: 0, error: '' });

    try {
      const claimPromise =
        collectedTenths > 0 &&
        claimState.status !== 'claimed' &&
        sessionKeyRef.current &&
        onClaimSession
          ? onClaimSession(snakeTask, sessionKeyRef.current, 'normal').catch(() => null)
          : Promise.resolve(null);

      await Promise.all([safePopup, claimPromise]);
    } finally {
      claimingLockRef.current = false;
    }
    finishAndClose();
  }, [claimState.status, collectedTenths, finishAndClose, onClaimSession, snakeTask]);

  useEffect(() => {
    const img = new Image();
    img.src = diamondImg;
    img.onload = () => drawBoard();
    diamondImageRef.current = img;
  }, [drawBoard]);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !controlMode) return undefined;
    const area = gameAreaRef.current;
    if (!area) return undefined;

    const updateSize = () => {
      const rect = area.getBoundingClientRect();
      const maxSquare = Math.floor(Math.min(rect.width - 20, rect.height - 6));
      if (maxSquare > 120) {
        setBoardSize(maxSquare);
      }
    };

    updateSize();
    let observer = null;
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(updateSize);
      observer.observe(area);
    }
    window.addEventListener('resize', updateSize);
    window.addEventListener('orientationchange', updateSize);

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', updateSize);
    };
  }, [open, controlMode]);

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && gameStatus === 'playing') {
        setGameStatus('paused');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [open, handleClose, gameStatus]);

  useEffect(() => {
    const area = gameAreaRef.current;
    if (!open || !area || !controlMode) return undefined;

    const preventTouch = (e) => {
      e.preventDefault();
    };
    area.addEventListener('touchmove', preventTouch, { passive: false });
    return () => {
      area.removeEventListener('touchmove', preventTouch);
    };
  }, [open, controlMode]);

  // Initialize a fresh session starting from 0.1 whenever modal opens
  useEffect(() => {
    if (!open) return;
    if (!sessionKeyRef.current) {
      const freshId = createSessionId();
      sessionKeyRef.current = freshId;
      if (onStartSession) {
        onStartSession(snakeTask, freshId);
      }
    }
    if (!gameRef.current) {
      const startSnake = createInitialSnake();
      gameRef.current = {
        snake: startSnake,
        dir: 'RIGHT',
        queue: [],
        food: pickEmptyCell(startSnake),
        pops: [],
        sessionCount: 0,
        earnedTenths: 0,
      };
    }
    drawBoard();
  }, [open, drawBoard, onStartSession, snakeTask]);

  useEffect(() => {
    if (!open || !controlMode || gameStatus !== 'playing') {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return undefined;
    }

    let lastTime = performance.now();
    let accumulator = 0;

    const stepGame = () => {
      const game = gameRef.current;
      if (!game) return false;

      if (game.queue.length > 0) {
        game.dir = game.queue.shift();
      }

      const vec = DIR_VECTORS[game.dir];
      const head = game.snake[0];
      const nextHead = { x: head.x + vec.x, y: head.y + vec.y };

      if (
        nextHead.x < 0 ||
        nextHead.x >= SNAKE_CONFIG.gridSize ||
        nextHead.y < 0 ||
        nextHead.y >= SNAKE_CONFIG.gridSize
      ) {
        setGameStatus('gameover');
        if (onSessionComplete && sessionKeyRef.current) {
          onSessionComplete(snakeTask, sessionKeyRef.current, 'gameover');
        }
        return false;
      }

      const ateFood =
        game.food && nextHead.x === game.food.x && nextHead.y === game.food.y;

      const bodyToCheck = ateFood ? game.snake : game.snake.slice(0, -1);
      for (let i = 0; i < bodyToCheck.length; i++) {
        if (bodyToCheck[i].x === nextHead.x && bodyToCheck[i].y === nextHead.y) {
          setGameStatus('gameover');
          if (onSessionComplete && sessionKeyRef.current) {
            onSessionComplete(snakeTask, sessionKeyRef.current, 'gameover');
          }
          return false;
        }
      }

      game.snake.unshift(nextHead);
      if (!ateFood) {
        game.snake.pop();
      } else {
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(10);
          }
        } catch {
          // Ignore vibrate errors cleanly
        }

        const result = onEatDiamond(snakeTask, sessionKeyRef.current);
        if (result.credited) {
          const earnedTenths = result.rewardTenths || 1;
          game.sessionCount += 1;
          game.earnedTenths = (game.earnedTenths || 0) + earnedTenths;
          setCollectedTenths(game.earnedTenths);
          game.pops.push({
            x: nextHead.x,
            y: nextHead.y,
            label: `+${(earnedTenths / 10).toFixed(1)}`,
            createdAt: performance.now(),
          });
        }
        game.food = pickEmptyCell(game.snake);
      }

      return true;
    };

    const tick = (nowTime) => {
      const dt = Math.min(nowTime - lastTime, 100);
      lastTime = nowTime;
      accumulator += dt;

      const game = gameRef.current;
      const stepsTier = game
        ? Math.floor(game.sessionCount / SNAKE_CONFIG.speedStepDiamonds)
        : 0;
      const currentCps = Math.min(
        SNAKE_CONFIG.maxSpeedCps,
        SNAKE_CONFIG.startSpeedCps + stepsTier * SNAKE_CONFIG.speedIncrementCps
      );
      const stepMs = 1000 / currentCps;

      let alive = true;
      while (accumulator >= stepMs && alive) {
        accumulator -= stepMs;
        alive = stepGame();
      }

      drawBoard();
      if (alive) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [open, controlMode, gameStatus, drawBoard, onEatDiamond, onSessionComplete, snakeTask]);

  if (!open) return null;

  const handleSwipeStart = (clientX, clientY) => {
    if (controlMode !== 'touch') return;
    pointerStartRef.current = { x: clientX, y: clientY };
  };

  const handleSwipeMove = (clientX, clientY) => {
    if (controlMode !== 'touch' || !pointerStartRef.current) return;
    const dx = clientX - pointerStartRef.current.x;
    const dy = clientY - pointerStartRef.current.y;

    if (Math.abs(dx) < MIN_SWIPE_PX && Math.abs(dy) < MIN_SWIPE_PX) {
      return;
    }

    const nowMs = performance.now();
    if (nowMs - lastTouchEmitMsRef.current < 90) {
      return;
    }

    const dir =
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? 'RIGHT'
          : 'LEFT'
        : dy > 0
        ? 'DOWN'
        : 'UP';

    pointerStartRef.current = { x: clientX, y: clientY };
    lastTouchEmitMsRef.current = nowMs;
    handleControlDirection(dir);
  };

  const handleSwipeEnd = () => {
    pointerStartRef.current = null;
  };

  const isCameraBlocked =
    cameraStatus === 'denied' ||
    cameraStatus === 'unavailable' ||
    cameraStatus === 'error';

  const statusLabel = getCameraStatusLabel(cameraStatus, handDetected);

  return createPortal(
    <div
      className="snake-fullscreen"
      role="dialog"
      aria-modal="true"
      aria-label="Snake Game"
    >
      <header className="snake-header">
        <h2 className="snake-title">Snake</h2>

        <div className="snake-header-right">
          {controlMode && (
            <button
              type="button"
              className="snake-switch-btn"
              onClick={handleSwitchMode}
              title="Switch control mode"
            >
              <ArrowLeftRight size={13} />
              <span>{controlMode === 'hand' ? 'Hand' : 'Touch'}</span>
            </button>
          )}

          {controlMode === 'hand' && (
            <div
              className={`snake-cam-status-pill ${
                cameraStatus === 'active'
                  ? handDetected
                    ? 'snake-cam-status-pill--live'
                    : 'snake-cam-status-pill--active'
                  : isCameraBlocked
                  ? 'snake-cam-status-pill--error'
                  : ''
              }`.trim()}
            >
              <span className="snake-cam-dot" />
              <span>{statusLabel}</span>
            </div>
          )}

          <button
            type="button"
            className="snake-close-btn"
            onClick={handleClose}
            aria-label="Close Snake"
          >
            <X size={20} />
          </button>
        </div>
      </header>

      {controlMode === null ? (
        <div className="snake-mode-selector">
          <div className="snake-mode-intro">
            <h3 className="snake-mode-heading">Choose Control Mode</h3>
          </div>

          <div className="snake-mode-grid">
            <button
              type="button"
              className="snake-mode-card"
              onClick={() => handleSelectMode('hand')}
            >
              <span className="snake-mode-badge">NEW</span>
              <div className="snake-mode-icon-wrap">
                <Camera size={24} color="var(--rp-green-deep)" />
              </div>
              <div className="snake-mode-card-title">Hand Gesture</div>
              <div className="snake-mode-card-desc">
                Control the Snake Game using your hand movements through your camera.
              </div>
            </button>

            <button
              type="button"
              className="snake-mode-card"
              onClick={() => handleSelectMode('touch')}
            >
              <div className="snake-mode-icon-wrap">
                <Smartphone size={24} color="var(--rp-green-deep)" />
              </div>
              <div className="snake-mode-card-title">Screen Touch</div>
              <div className="snake-mode-card-desc">
                Control the Snake Game by touching and swiping directly on the screen.
              </div>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            ref={gameAreaRef}
            className="snake-game-area"
            onPointerDown={(e) => handleSwipeStart(e.clientX, e.clientY)}
            onPointerMove={(e) => handleSwipeMove(e.clientX, e.clientY)}
            onPointerUp={handleSwipeEnd}
            onPointerCancel={handleSwipeEnd}
          >
            <div
              className="snake-board-wrap"
              style={{ width: boardSize, height: boardSize }}
            >
              <canvas ref={canvasRef} className="snake-canvas" />

              {gameStatus === 'ready' && (
                <div className="snake-state-overlay snake-state-overlay--static">
                  {controlMode === 'touch' ? (
                    <>
                      <div className="snake-state-title">Swipe to Start</div>
                      <div className="snake-state-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => setGameStatus('playing')}
                        >
                          Start Game
                        </button>
                      </div>
                    </>
                  ) : cameraStatus === 'active' ? (
                    <>
                      <div className="snake-state-title">Move Your Hand to Steer</div>
                      <div className="snake-state-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => setGameStatus('playing')}
                        >
                          Start Game
                        </button>
                      </div>
                    </>
                  ) : isCameraBlocked ? (
                    <>
                      <div className="snake-state-title">Camera Access Required</div>
                      <div className="snake-state-sub">{errorMessage}</div>
                      <div className="snake-state-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={startCamera}
                        >
                          <RefreshCw size={16} />
                          <span>Retry Camera Access</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="snake-state-title">Hand-Controlled Snake</div>
                      <div className="snake-state-sub">
                        Preparing your front camera. Video stays on-device and is never
                        uploaded or saved.
                      </div>
                      <div className="snake-state-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={
                            cameraStatus === 'requesting' || cameraStatus === 'loading_model'
                          }
                          onClick={startCamera}
                        >
                          <Camera size={16} />
                          <span>
                            {cameraStatus === 'requesting'
                              ? 'Allow Camera...'
                              : cameraStatus === 'loading_model'
                              ? 'Loading Hand Tracker...'
                              : 'Enable Hand Camera'}
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {gameStatus === 'paused' && (
                <div
                  className="snake-state-overlay"
                  onClick={() => setGameStatus('playing')}
                >
                  <div className="snake-state-title">Paused, tap to resume</div>
                </div>
              )}

              {gameStatus === 'gameover' && (() => {
                const collectedText = formatSnakeAmount(collectedTenths / 10);
                const busy =
                  claimState.status === 'ad_loading' || claimState.status === 'submitting';
                const claimed = claimState.status === 'claimed';

                return (
                  <div className="snake-state-overlay snake-state-overlay--static">
                    <div className="snake-state-title">Game Over</div>

                    <div className="snake-gameover-summary">
                      <div className="snake-gameover-label">
                        Diamonds Collected: {collectedText}
                      </div>
                      <div className="snake-gameover-amount">
                        <img src={diamondImg} alt="" className="snake-gameover-diamond" />
                        <span>{collectedText}</span>
                      </div>
                    </div>

                    {claimed ? (
                      <div className="snake-claim-success" role="status">
                        +{formatSnakeAmount(claimState.payout)} Diamonds Claimed!
                      </div>
                    ) : (
                      <div className="snake-claim-stack">
                        {collectedTenths > 0 && (
                          <button
                            type="button"
                            className="btn btn-primary snake-x2-btn"
                            disabled={busy}
                            onClick={handleDoubleClaim}
                            aria-label={`Watch video to double ${collectedText} diamonds`}
                          >
                            {busy && claimState.mode === 'x2' ? (
                              <>
                                <Loader2 size={17} className="rp-spin" />
                                <span>
                                  {claimState.status === 'ad_loading'
                                    ? 'Loading Ad...'
                                    : 'Crediting ×2...'}
                                </span>
                              </>
                            ) : (
                              <>
                                <img src={diamondImg} alt="" className="snake-x2-diamond" />
                                <span className="tabular">{collectedText}</span>
                                <Play size={16} fill="currentColor" aria-hidden="true" />
                                <span>×2</span>
                              </>
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          className="btn btn-secondary snake-continue-btn"
                          disabled={busy}
                          onClick={handleContinue}
                        >
                          {busy && claimState.mode === 'normal' ? (
                            <>
                              <Loader2 size={16} className="rp-spin" />
                              <span>Continuing...</span>
                            </>
                          ) : (
                            'Continue'
                          )}
                        </button>

                        {claimState.error && (
                          <div className="snake-claim-error" role="alert">
                            {claimState.error}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {controlMode === 'hand' && (
            <section className="snake-camera-panel" aria-label="Hand Tracking Camera">
              <div className="snake-camera-preview-box">
                <video
                  ref={videoRef}
                  className="snake-camera-video"
                  playsInline
                  muted
                  autoPlay
                />
                <canvas ref={overlayCanvasRef} className="snake-camera-overlay" />

                {cameraStatus !== 'active' && (
                  <div className="snake-camera-placeholder">
                    <Camera size={22} color="#B8E661" />
                    <span>
                      {cameraStatus === 'requesting'
                        ? 'Requesting permission...'
                        : cameraStatus === 'loading_model'
                        ? 'Preparing hand detector...'
                        : isCameraBlocked
                        ? 'Camera blocked'
                        : 'Front camera preview'}
                    </span>
                  </div>
                )}
              </div>

              <div className="snake-camera-meta">
                <div className="snake-camera-meta-title">Hand Gesture Control</div>
                <div className="snake-camera-meta-desc">
                  {cameraStatus === 'active'
                    ? handDetected
                      ? `Hand locked${lastGestureDir ? ` · Last move: ${lastGestureDir}` : ''}. Move smoothly up, down, left, or right.`
                      : 'Hold your hand in front of the camera so landmarks lock cleanly.'
                    : isCameraBlocked
                    ? errorMessage
                    : 'Camera runs locally on your device. Frames are never recorded or stored.'}
                </div>

                <div className="snake-camera-meta-footer">
                  <span className="snake-privacy-badge">
                    <ShieldCheck size={13} />
                    <span>On-device only</span>
                  </span>

                  {isCameraBlocked ? (
                    <button
                      type="button"
                      className="snake-cam-action-btn"
                      onClick={startCamera}
                    >
                      Retry Camera Access
                    </button>
                  ) : cameraStatus === 'idle' ? (
                    <button
                      type="button"
                      className="snake-cam-action-btn"
                      onClick={startCamera}
                    >
                      Start Camera
                    </button>
                  ) : null}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>,
    document.body
  );
}
