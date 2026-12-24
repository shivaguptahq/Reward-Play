import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUp, Flag, Lock, Settings, Smartphone, Star } from 'lucide-react';
import { useTelegramBackButton } from '../../hooks/useTelegramBackButton.js';
import { startGameSession } from '../../services/gamePlatformClient.js';
import { LEVEL_CONFIGS, LOGICAL_HEIGHT, PHYSICS } from './constants.js';
import { loadZombieSave, updateZombieAudioSettings, writeZombieSave } from './storage.js';
import {
  enterLandscapeFullscreen,
  isViewportLandscape,
  restorePortraitAndViewport,
} from './telegramDisplay.js';
import {
  clearAllInputs,
  createZombieInputState,
  recomputeInputAxes,
  triggerKeyboardDown,
  triggerKeyboardUp,
} from './input.js';
import { zombieAudio } from './audio.js';
import './zombieSurvival.css';

const ROTATE_MIN_DURATION_MS = 3000;

export default function ZombieSurvivalGame() {
  const nav = useNavigate();

  // 'rotate' | 'levels' | 'playing' | 'countdown' | 'paused'
  const [phase, setPhase] = useState('rotate');
  const [isLandscape, setIsLandscape] = useState(() => isViewportLandscape());
  const [rotateMinDone, setRotateMinDone] = useState(false);
  const [midGamePortraitLock, setMidGamePortraitLock] = useState(false);
  const [countdownVal, setCountdownVal] = useState(3);

  const [saveData, setSaveData] = useState(() => loadZombieSave());
  const [currentLevelIdx, setCurrentLevelIdx] = useState(0);
  const [timeLeftSec, setTimeLeftSec] = useState(LEVEL_CONFIGS[0].timeSec);
  const [playerProgressPct, setPlayerProgressPct] = useState(0);
  const [zombieProgressPct, setZombieProgressPct] = useState(0);

  const [pauseSubView, setPauseSubView] = useState('menu'); // 'menu' | 'help' | 'confirm_exit'
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const [jumpActive, setJumpActive] = useState(false);

  const canvasRef = useRef(null);
  const inputRef = useRef(createZombieInputState());
  const phaseRef = useRef(phase);
  const pauseReturnPhaseRef = useRef('levels');
  const rafRef = useRef(0);
  const countdownTimerRef = useRef(0);
  const cleanupGuardRef = useRef(false);

  // Stage 1 responsive character state (Stage 2 expands this into full level physics + zombies)
  const heroTestRef = useRef({
    x: 120,
    y: 280,
    vx: 0,
    vy: 0,
    grounded: true,
    crouching: false,
    timeLeft: LEVEL_CONFIGS[0].timeSec,
    zombieX: 28,
  });

  phaseRef.current = phase;

  // Keep audio engine synced to saved toggles
  useEffect(() => {
    zombieAudio.setSettings({
      soundEffects: saveData.soundEffects,
      music: saveData.music,
      vibration: saveData.vibration,
    });
  }, [saveData.music, saveData.soundEffects, saveData.vibration]);

  // Minimum 3-second Rotate Screen timer on initial launch
  useEffect(() => {
    const id = setTimeout(() => {
      setRotateMinDone(true);
    }, ROTATE_MIN_DURATION_MS);
    return () => clearTimeout(id);
  }, []);

  // Orientation + Viewport watcher
  useEffect(() => {
    const syncOrientation = () => {
      setIsLandscape(isViewportLandscape());
    };
    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);
    return () => {
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
    };
  }, []);

  // Clean unmount restoration
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      zombieAudio.dispose();
      restorePortraitAndViewport();
    };
  }, []);

  // Handle initial Rotate -> Levels transition and mid-game Portrait -> Pause -> Landscape -> 3,2,1 Resume
  useEffect(() => {
    if (phase === 'rotate') {
      if (!midGamePortraitLock && rotateMinDone && isLandscape) {
        enterLandscapeFullscreen();
        setPhase('levels');
      } else if (midGamePortraitLock && isLandscape) {
        enterLandscapeFullscreen();
        setMidGamePortraitLock(false);
        setCountdownVal(3);
        setPhase('countdown');
      }
      return undefined;
    }

    if ((phase === 'playing' || phase === 'countdown') && !isLandscape) {
      clearAllInputs(inputRef.current);
      setJoyKnob({ x: 0, y: 0 });
      setJumpActive(false);
      zombieAudio.stopAll();
      setMidGamePortraitLock(true);
      setPhase('rotate');
    }
    return undefined;
  }, [isLandscape, midGamePortraitLock, phase, rotateMinDone]);

  // 3, 2, 1 resume countdown when returning from portrait
  useEffect(() => {
    if (phase !== 'countdown') return undefined;
    let current = 3;
    setCountdownVal(current);
    countdownTimerRef.current = setInterval(() => {
      current -= 1;
      if (current <= 0) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = 0;
        setPhase('playing');
        zombieAudio.startMusic();
      } else {
        setCountdownVal(current);
      }
    }, 1000);
    return () => {
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = 0;
      }
    };
  }, [phase]);

  // Auto-pause when tab/app goes to background
  useEffect(() => {
    const onHidden = () => {
      if (document.hidden && phaseRef.current === 'playing') {
        clearAllInputs(inputRef.current);
        setJoyKnob({ x: 0, y: 0 });
        setJumpActive(false);
        zombieAudio.stopAll();
        pauseReturnPhaseRef.current = 'playing';
        setPauseSubView('menu');
        setPhase('paused');
      }
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('blur', onHidden);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', onHidden);
    };
  }, []);

  const performExit = useCallback(() => {
    if (cleanupGuardRef.current) return;
    cleanupGuardRef.current = true;
    writeZombieSave(saveData);
    clearAllInputs(inputRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    zombieAudio.dispose();
    restorePortraitAndViewport();
    nav('/games', { replace: true });
  }, [nav, saveData]);

  const openPauseMenu = useCallback(() => {
    if (phaseRef.current === 'paused') return;
    clearAllInputs(inputRef.current);
    setJoyKnob({ x: 0, y: 0 });
    setJumpActive(false);
    zombieAudio.stopAll();
    pauseReturnPhaseRef.current =
      phaseRef.current === 'levels' ? 'levels' : 'playing';
    setPauseSubView('menu');
    setPhase('paused');
  }, []);

  // Hardware back & Telegram BackButton open Pause Menu (never quit instantly)
  const handleSystemBack = useCallback(() => {
    const cur = phaseRef.current;
    if (cur === 'playing' || cur === 'countdown' || cur === 'levels') {
      openPauseMenu();
      return;
    }
    if (cur === 'paused') {
      if (pauseSubView !== 'menu') {
        setPauseSubView('menu');
      }
      return;
    }
    // In Rotate screen after 3s allow clean exit
    if (cur === 'rotate' && rotateMinDone) {
      performExit();
    }
  }, [openPauseMenu, pauseSubView, performExit, rotateMinDone]);

  useTelegramBackButton(true, handleSystemBack);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.history.pushState({ zsPauseGuard: true }, '');
    const onPopState = () => {
      if (!cleanupGuardRef.current) {
        window.history.pushState({ zsPauseGuard: true }, '');
        handleSystemBack();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleSystemBack]);

  const startLevel = useCallback(
    (levelNumber) => {
      if (levelNumber > saveData.unlockedLevel) return;
      zombieAudio.playTap();
      enterLandscapeFullscreen();
      const idx = Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, levelNumber - 1));
      const cfg = LEVEL_CONFIGS[idx];
      setCurrentLevelIdx(idx);
      setTimeLeftSec(cfg.timeSec);
      setPlayerProgressPct(0);
      setZombieProgressPct(0);
      clearAllInputs(inputRef.current);
      setJoyKnob({ x: 0, y: 0 });
      setJumpActive(false);

      heroTestRef.current = {
        x: 120,
        y: 280,
        vx: 0,
        vy: 0,
        grounded: true,
        crouching: false,
        timeLeft: cfg.timeSec,
        zombieX: 28,
      };

      // Record play start cleanly for HOT badge (no rewards/diamonds)
      startGameSession({
        gameId: 'tiny_kingdom',
        level: cfg.level,
        mode: 'standard',
      }).catch(() => {});

      setPhase('playing');
      zombieAudio.startMusic();
    },
    [saveData.unlockedLevel]
  );

  // Desktop keyboard input during play
  useEffect(() => {
    const onKeyDown = (e) => {
      if (phaseRef.current === 'paused' && e.code === 'Escape') {
        setPhase(pauseReturnPhaseRef.current || 'playing');
        if (pauseReturnPhaseRef.current === 'playing') zombieAudio.startMusic();
        return;
      }
      if (phaseRef.current !== 'playing') return;
      const handled = triggerKeyboardDown(inputRef.current, e.code, openPauseMenu);
      if (handled) {
        e.preventDefault();
        setJumpActive(inputRef.current.jumpHeld);
      }
    };
    const onKeyUp = (e) => {
      triggerKeyboardUp(inputRef.current, e.code);
      setJumpActive(inputRef.current.jumpHeld);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [openPauseMenu]);

  // Stage 1 interactive test loop for Canvas + Joystick + Jump verification
  useEffect(() => {
    if (phase !== 'playing' && phase !== 'countdown' && phase !== 'paused') {
      return undefined;
    }

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let lastTs = performance.now();
    let hudTimer = 0;

    const frame = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(320, Math.round(rect.width));
      const ch = Math.max(200, Math.round(rect.height));
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }

      const scale = ch / LOGICAL_HEIGHT;
      const viewW = cw / scale;
      const cfg = LEVEL_CONFIGS[currentLevelIdx];
      const h = heroTestRef.current;
      const inp = inputRef.current;

      if (phaseRef.current === 'playing') {
        const speed = inp.crouch ? PHYSICS.crouchSpeed : PHYSICS.runSpeed;
        h.vx = inp.moveX * speed;
        h.crouching = inp.crouch && h.grounded;

        if (inp.jumpPressedBuffer && h.grounded) {
          h.vy = -PHYSICS.jumpSpeed;
          h.grounded = false;
          inp.jumpPressedBuffer = false;
          zombieAudio.playJump();
        }
        if (!inp.jumpHeld && h.vy < 0) {
          h.vy *= Math.pow(PHYSICS.jumpCutMultiplier, dt * 15);
        }

        h.vy = Math.min(PHYSICS.maxFallSpeed, h.vy + PHYSICS.gravity * dt);
        h.x = Math.max(20, Math.min(cfg.length - 40, h.x + h.vx * dt));
        h.y += h.vy * dt;

        const floorY = 296;
        if (h.y >= floorY) {
          if (!h.grounded && h.vy > 180) zombieAudio.playLand();
          h.y = floorY;
          h.vy = 0;
          h.grounded = true;
        }
        inp.jumpPressedBuffer = false;

        hudTimer += dt;
        if (hudTimer >= 0.1) {
          hudTimer = 0;
          setTimeLeftSec(Math.ceil(h.timeLeft));
          setPlayerProgressPct(Math.min(100, Math.max(0, (h.x / cfg.length) * 100)));
          setZombieProgressPct(Math.min(100, Math.max(0, (h.zombieX / cfg.length) * 100)));
        }
      }

      // Render Stage 1 horror-night scene preview
      ctx.save();
      ctx.scale(dpr * scale, dpr * scale);

      const skyGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
      skyGrad.addColorStop(0, '#0B0E24');
      skyGrad.addColorStop(0.65, '#1D163C');
      skyGrad.addColorStop(1, '#132130');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, viewW, LOGICAL_HEIGHT);

      // Moon
      ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
      ctx.beginPath();
      ctx.arc(viewW - 92, 68, 28, 0, Math.PI * 2);
      ctx.fill();

      const camX = Math.max(0, Math.min(cfg.length - viewW, h.x - viewW * 0.36));
      ctx.translate(-camX, 0);

      // Playable ground with crisp top edge
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, 296, cfg.length + 120, 80);
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 296, cfg.length + 120, 4);

      // Hero silhouette in orange jacket
      const heroH = h.crouching ? PHYSICS.playerCrouchH : PHYSICS.playerStandH;
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.roundRect(h.x - PHYSICS.playerStandW / 2, h.y - heroH, PHYSICS.playerStandW, heroH, 8);
      ctx.fill();
      ctx.fillStyle = '#FDBA74';
      ctx.beginPath();
      ctx.arc(h.x, h.y - heroH + 9, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      rafRef.current = requestAnimationFrame(frame);
    };

    rafRef.current = requestAnimationFrame(frame);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [currentLevelIdx, phase]);

  // Virtual Joystick pointer handlers
  const updateJoystickFromEvent = (e) => {
    const inp = inputRef.current;
    const maxRadius = 38;
    const rawDx = e.clientX - inp.joyOriginX;
    const rawDy = e.clientY - inp.joyOriginY;
    const dist = Math.hypot(rawDx, rawDy) || 1;
    const clamped = Math.min(maxRadius, dist);
    const nx = (rawDx / dist) * (clamped / maxRadius);
    const ny = (rawDy / dist) * (clamped / maxRadius);
    inp.joyDx = nx;
    inp.joyDy = ny;
    recomputeInputAxes(inp);
    setJoyKnob({ x: nx * 28, y: ny * 28 });
  };

  const onJoyPointerDown = (e) => {
    zombieAudio.unlock();
    const inp = inputRef.current;
    if (inp.joyPointerId !== null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    inp.joyPointerId = e.pointerId;
    inp.joyOriginX = rect.left + rect.width / 2;
    inp.joyOriginY = rect.top + rect.height / 2;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    updateJoystickFromEvent(e);
  };

  const onJoyPointerMove = (e) => {
    if (inputRef.current.joyPointerId !== e.pointerId) return;
    updateJoystickFromEvent(e);
  };

  const onJoyPointerUp = (e) => {
    const inp = inputRef.current;
    if (inp.joyPointerId !== e.pointerId) return;
    inp.joyPointerId = null;
    inp.joyDx = 0;
    inp.joyDy = 0;
    recomputeInputAxes(inp);
    setJoyKnob({ x: 0, y: 0 });
  };

  // Multi-touch Jump button handlers
  const onJumpPointerDown = (e) => {
    zombieAudio.unlock();
    const inp = inputRef.current;
    inp.jumpPointerIds.add(e.pointerId);
    inp.jumpPressedBuffer = true;
    recomputeInputAxes(inp);
    setJumpActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onJumpPointerUp = (e) => {
    const inp = inputRef.current;
    inp.jumpPointerIds.delete(e.pointerId);
    recomputeInputAxes(inp);
    setJumpActive(inp.jumpHeld);
  };

  const toggleSetting = (key) => {
    zombieAudio.playTap();
    setSaveData((prev) => updateZombieAudioSettings({ [key]: !prev[key] }));
  };

  const activeCfg = LEVEL_CONFIGS[currentLevelIdx];

  return (
    <div className="zs-root" onPointerDown={() => zombieAudio.unlock()}>
      {/* ROTATE SCREEN */}
      {phase === 'rotate' && (
        <div className="zs-rotate-screen" role="status" aria-live="polite">
          <div className="zs-phone-anim" aria-hidden="true">
            <Smartphone size={64} strokeWidth={2} />
          </div>
          <h1 className="zs-rotate-title">Rotate your screen</h1>
          <p className="zs-rotate-sub">
            {midGamePortraitLock
              ? 'Game paused. Turn your phone sideways to resume in landscape.'
              : 'Turn your device sideways to play Zombie Survival in full-screen landscape.'}
          </p>
          {(rotateMinDone || midGamePortraitLock) && (
            <button type="button" className="zs-exit-link" onClick={performExit}>
              Exit
            </button>
          )}
        </div>
      )}

      {/* LEVEL SELECT (10 Tiles) */}
      {phase === 'levels' && (
        <div className="zs-levels-screen">
          <header className="zs-topbar">
            <div>
              <h1 className="zs-brand-title">Zombie Survival</h1>
              <div className="zs-brand-sub">Survive from Zombies • Pick a Level</div>
            </div>
            <button
              type="button"
              className="zs-gear-btn"
              aria-label="Settings"
              onClick={openPauseMenu}
            >
              <Settings size={20} />
            </button>
          </header>

          <div className="zs-levels-grid" aria-label="Select Level">
            {LEVEL_CONFIGS.map((lvl) => {
              const unlocked = lvl.level <= saveData.unlockedLevel;
              const earnedStars = Number(saveData.starsByLevel?.[String(lvl.level)] || 0);
              return (
                <button
                  key={lvl.level}
                  type="button"
                  disabled={!unlocked}
                  className={`zs-level-tile ${unlocked ? 'zs-level-tile--open' : 'zs-level-tile--locked'}`}
                  onClick={() => startLevel(lvl.level)}
                >
                  <div className="zs-level-tile-head">
                    <span className="zs-level-num tabular">{lvl.level}</span>
                    {unlocked ? (
                      <div className="zs-level-stars" aria-label={`${earnedStars} of 3 stars`}>
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            size={12}
                            fill={s <= earnedStars ? '#FACC15' : 'transparent'}
                            color={s <= earnedStars ? '#FACC15' : '#64748B'}
                          />
                        ))}
                      </div>
                    ) : (
                      <Lock size={14} color="#94A3B8" />
                    )}
                  </div>
                  <div className="zs-level-name">{lvl.name}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* GAMEPLAY VIEWPORT + HUD + MULTI-TOUCH CONTROLS */}
      {(phase === 'playing' || phase === 'countdown' || phase === 'paused') && (
        <div className="zs-play-stage">
          <canvas ref={canvasRef} className="zs-canvas" />

          {/* HUD: Top-left Level+Time | Top-center Progress | Top-right Gear (NO back arrow) */}
          <div className="zs-hud">
            <div className="zs-hud-pill tabular">
              <span>Lv {activeCfg.level}</span>
              <span className={timeLeftSec <= 10 ? 'zs-hud-time--low' : ''}>{timeLeftSec}s</span>
            </div>

            <div className="zs-progress-bar" aria-label="Escape progress">
              <div
                className="zs-progress-fill"
                style={{ width: `${playerProgressPct}%` }}
              />
              <span
                className="zs-progress-marker zs-progress-marker--zombie"
                style={{ left: `${zombieProgressPct}%` }}
                title="Zombies"
              >
                Z
              </span>
              <span
                className="zs-progress-marker zs-progress-marker--player"
                style={{ left: `${playerProgressPct}%` }}
                title="You"
              >
                P
              </span>
              <span className="zs-progress-flag" title="Finish Gate">
                <Flag size={11} />
              </span>
            </div>

            <button
              type="button"
              className="zs-gear-btn"
              aria-label="Settings and Pause"
              onClick={openPauseMenu}
            >
              <Settings size={20} />
            </button>
          </div>

          {/* Multi-touch Controls */}
          <div className="zs-controls-layer">
            <div
              className="zs-joy-zone"
              role="application"
              aria-label="Move and crouch joystick"
              onPointerDown={onJoyPointerDown}
              onPointerMove={onJoyPointerMove}
              onPointerUp={onJoyPointerUp}
              onPointerCancel={onJoyPointerUp}
            >
              <div
                className="zs-joy-knob"
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>

            <button
              type="button"
              className={`zs-jump-btn ${jumpActive ? 'zs-jump-btn--active' : ''}`}
              aria-label="Jump"
              onPointerDown={onJumpPointerDown}
              onPointerUp={onJumpPointerUp}
              onPointerCancel={onJumpPointerUp}
            >
              <ArrowUp size={26} strokeWidth={3} />
              <span>Jump</span>
            </button>
          </div>
        </div>
      )}

      {/* 3, 2, 1 RESUME COUNTDOWN */}
      {phase === 'countdown' && (
        <div className="zs-overlay" role="status" aria-live="assertive">
          <div key={countdownVal} className="zs-countdown-num tabular">
            {countdownVal}
          </div>
        </div>
      )}

      {/* PAUSE / SETTINGS OVERLAY */}
      {phase === 'paused' && (
        <div className="zs-overlay" role="dialog" aria-modal="true" aria-label="Game Settings">
          {pauseSubView === 'menu' && (
            <div className="zs-panel">
              <h2 className="zs-panel-title">Paused</h2>
              <button
                type="button"
                className="zs-btn zs-btn--primary"
                onClick={() => {
                  zombieAudio.playTap();
                  const backTo = pauseReturnPhaseRef.current || 'levels';
                  setPhase(backTo);
                  if (backTo === 'playing') zombieAudio.startMusic();
                }}
              >
                Resume
              </button>

              {pauseReturnPhaseRef.current === 'playing' && (
                <button
                  type="button"
                  className="zs-btn zs-btn--secondary"
                  onClick={() => startLevel(activeCfg.level)}
                >
                  Restart Level
                </button>
              )}

              <div className="zs-toggle-row">
                <span>Sound Effects</span>
                <button
                  type="button"
                  className={`zs-toggle-pill ${saveData.soundEffects ? 'zs-toggle-pill--on' : 'zs-toggle-pill--off'}`}
                  onClick={() => toggleSetting('soundEffects')}
                >
                  {saveData.soundEffects ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="zs-toggle-row">
                <span>Music</span>
                <button
                  type="button"
                  className={`zs-toggle-pill ${saveData.music ? 'zs-toggle-pill--on' : 'zs-toggle-pill--off'}`}
                  onClick={() => toggleSetting('music')}
                >
                  {saveData.music ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="zs-toggle-row">
                <span>Vibration</span>
                <button
                  type="button"
                  className={`zs-toggle-pill ${saveData.vibration ? 'zs-toggle-pill--on' : 'zs-toggle-pill--off'}`}
                  onClick={() => toggleSetting('vibration')}
                >
                  {saveData.vibration ? 'ON' : 'OFF'}
                </button>
              </div>

              <button
                type="button"
                className="zs-btn zs-btn--secondary"
                onClick={() => {
                  zombieAudio.playTap();
                  setPauseSubView('help');
                }}
              >
                How to Play
              </button>

              <button
                type="button"
                className="zs-btn zs-btn--danger"
                onClick={() => {
                  zombieAudio.playTap();
                  setPauseSubView('confirm_exit');
                }}
              >
                Exit Game
              </button>
            </div>
          )}

          {pauseSubView === 'help' && (
            <div className="zs-panel">
              <h2 className="zs-panel-title">How to Play</h2>
              <ul className="zs-help-list">
                <li>Drag the left joystick left/right to run; pull down to crouch.</li>
                <li>Tap Jump for a quick hop, or hold Jump for a higher leap.</li>
                <li>On desktop: Arrow keys or A/D to move, Down/S to crouch, Space to jump, Esc to pause.</li>
                <li>Solve levers, crates, and switches while outrunning zombies before time runs out!</li>
              </ul>
              <button
                type="button"
                className="zs-btn zs-btn--primary"
                onClick={() => {
                  zombieAudio.playTap();
                  setPauseSubView('menu');
                }}
              >
                Back
              </button>
            </div>
          )}

          {pauseSubView === 'confirm_exit' && (
            <div className="zs-panel">
              <h2 className="zs-panel-title">Exit Game?</h2>
              <p className="zs-rotate-sub" style={{ maxWidth: 'none', textAlign: 'center' }}>
                Unlocked levels and settings will be saved before returning to Games.
              </p>
              <button
                type="button"
                className="zs-btn zs-btn--danger"
                onClick={performExit}
              >
                Confirm Exit
              </button>
              <button
                type="button"
                className="zs-btn zs-btn--secondary"
                onClick={() => {
                  zombieAudio.playTap();
                  setPauseSubView('menu');
                }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
