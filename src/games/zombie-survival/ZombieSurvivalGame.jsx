import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTelegramBackButton } from '../../hooks/useTelegramBackButton.js';
import { startGameSession } from '../../services/gamePlatformClient.js';
import { LEVEL_CONFIGS, LOGICAL_HEIGHT } from './constants.js';
import {
  loadZombieSave,
  markZombieTutorialSeen,
  recordZombieLevelComplete,
  updateZombieAudioSettings,
  writeZombieSave,
} from './storage.js';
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
import { createZombieSimulation, stepZombieSimulation } from './engine.js';
import { renderZombieScene } from './renderer.js';
import { getAssetUrl, preloadZombieAssets } from './sprites.js';
import './zombieSurvival.css';

const ROTATE_MIN_DURATION_MS = 3000;

function formatTimer(sec) {
  const s = Math.max(0, Math.ceil(sec || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export default function ZombieSurvivalGame() {
  const nav = useNavigate();

  // 'rotate' | 'loading' | 'title' | 'levels' | 'playing' | 'countdown' | 'paused' | 'won' | 'lost'
  const [phase, setPhase] = useState('rotate');
  const [isLandscape, setIsLandscape] = useState(() => isViewportLandscape());
  const [rotateMinDone, setRotateMinDone] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [assetsReady, setAssetsReady] = useState(false);
  const [midGamePortraitLock, setMidGamePortraitLock] = useState(false);
  const [countdownVal, setCountdownVal] = useState(3);

  const [saveData, setSaveData] = useState(() => loadZombieSave());
  const [currentLevelIdx, setCurrentLevelIdx] = useState(0);
  const [hudState, setHudState] = useState({
    timeLeftSec: LEVEL_CONFIGS[0].timeSec,
    playerPct: 0,
    zombiePct: 0,
    lanterns: 0,
    lanternsTotal: 10,
    speedLeft: 0,
    hasShield: false,
    hasKey: false,
    warningActive: true,
    tutorialStep: 'done',
  });
  const [outcomeInfo, setOutcomeInfo] = useState({
    stars: 0,
    loseReason: '',
    timeLeft: 0,
    lanterns: 0,
    lanternsTotal: 10,
    hasKey: false,
  });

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
  const simRef = useRef(createZombieSimulation(1));

  phaseRef.current = phase;

  useEffect(() => {
    zombieAudio.setSettings({
      soundEffects: saveData.soundEffects,
      music: saveData.music,
      vibration: saveData.vibration,
    });
  }, [saveData.music, saveData.soundEffects, saveData.vibration]);

  // Minimum 3-second Rotate Screen timer
  useEffect(() => {
    const id = setTimeout(() => {
      setRotateMinDone(true);
    }, ROTATE_MIN_DURATION_MS);
    return () => clearTimeout(id);
  }, []);

  // Preload CC0 sprite, tile, background, and UI assets
  useEffect(() => {
    let active = true;
    preloadZombieAssets((pct) => {
      if (active) setLoadProgress(Math.round(pct * 100));
    }).then(() => {
      if (active) {
        setLoadProgress(100);
        setAssetsReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Viewport orientation listener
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

  // Rotate -> Loading -> Title, and mid-game Portrait -> Pause -> Landscape -> 3,2,1 Resume
  useEffect(() => {
    if (phase === 'rotate') {
      if (!midGamePortraitLock && rotateMinDone && isLandscape) {
        enterLandscapeFullscreen();
        if (assetsReady) {
          setPhase('title');
        } else {
          setPhase('loading');
        }
      } else if (midGamePortraitLock && isLandscape) {
        enterLandscapeFullscreen();
        setMidGamePortraitLock(false);
        setCountdownVal(3);
        setPhase('countdown');
      }
      return undefined;
    }

    if (phase === 'loading' && assetsReady) {
      const id = setTimeout(() => setPhase('title'), 220);
      return () => clearTimeout(id);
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
  }, [assetsReady, isLandscape, midGamePortraitLock, phase, rotateMinDone]);

  // 3, 2, 1 resume countdown after returning from portrait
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

  // Auto-pause on background / tab switch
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
    zombieAudio.playTap();
    clearAllInputs(inputRef.current);
    setJoyKnob({ x: 0, y: 0 });
    setJumpActive(false);
    zombieAudio.stopAll();
    pauseReturnPhaseRef.current =
      phaseRef.current === 'levels' || phaseRef.current === 'title' ? phaseRef.current : 'playing';
    setPauseSubView('menu');
    setPhase('paused');
  }, []);

  // Hardware & Telegram BackButton open Pause Menu
  const handleSystemBack = useCallback(() => {
    const cur = phaseRef.current;
    if (cur === 'playing' || cur === 'countdown' || cur === 'levels' || cur === 'title') {
      openPauseMenu();
      return;
    }
    if (cur === 'paused') {
      if (pauseSubView !== 'menu') {
        setPauseSubView('menu');
      }
      return;
    }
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
      const showTutorial = cfg.level === 1 && !saveData.tutorialSeen;
      const sim = createZombieSimulation(cfg.level, { showTutorial });
      simRef.current = sim;

      setCurrentLevelIdx(idx);
      setHudState({
        timeLeftSec: cfg.timeSec,
        playerPct: 0,
        zombiePct: 0,
        lanterns: 0,
        lanternsTotal: sim.lanternsTotal,
        speedLeft: 0,
        hasShield: false,
        hasKey: false,
        warningActive: true,
        tutorialStep: sim.tutorialStep,
      });
      setOutcomeInfo({
        stars: 0,
        loseReason: '',
        timeLeft: cfg.timeSec,
        lanterns: 0,
        lanternsTotal: sim.lanternsTotal,
        hasKey: false,
      });
      clearAllInputs(inputRef.current);
      setJoyKnob({ x: 0, y: 0 });
      setJumpActive(false);

      startGameSession({
        gameId: 'tiny_kingdom',
        level: cfg.level,
        mode: 'standard',
      }).catch(() => {});

      setPhase('playing');
      zombieAudio.startMusic();
    },
    [saveData.tutorialSeen, saveData.unlockedLevel]
  );

  // Desktop keyboard input during play
  useEffect(() => {
    const onKeyDown = (e) => {
      if (phaseRef.current === 'paused' && e.code === 'Escape') {
        const backTo = pauseReturnPhaseRef.current || 'playing';
        setPhase(backTo);
        if (backTo === 'playing') zombieAudio.startMusic();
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

  // Main 2D simulation & render loop
  useEffect(() => {
    if (
      phase !== 'playing' &&
      phase !== 'countdown' &&
      phase !== 'paused' &&
      phase !== 'won' &&
      phase !== 'lost'
    ) {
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
      const sim = simRef.current;

      if (phaseRef.current === 'playing' && sim && sim.status === 'playing') {
        stepZombieSimulation(sim, inputRef.current, viewW, dt);

        while (sim.events.length > 0) {
          const ev = sim.events.shift();
          if (ev.type === 'jump') zombieAudio.playJump();
          else if (ev.type === 'land') zombieAudio.playLand();
          else if (ev.type === 'footstep') zombieAudio.playFootstep();
          else if (ev.type === 'pickup_lantern') zombieAudio.playPickupLantern();
          else if (ev.type === 'pickup_power' || ev.type === 'pickup_key') zombieAudio.playPickupPower();
          else if (ev.type === 'crumble') zombieAudio.playCrumble();
          else if (ev.type === 'lever') zombieAudio.playLever();
          else if (ev.type === 'gate') zombieAudio.playGate();
          else if (ev.type === 'shield_break') zombieAudio.playShieldBreak();
          else if (ev.type === 'groan') zombieAudio.playGroan(ev.proximity);
          else if (ev.type === 'heartbeat') zombieAudio.playHeartbeat(ev.proximity);
          else if (ev.type === 'tick') zombieAudio.playTick();
          else if (ev.type === 'caught') zombieAudio.playCaught();
          else if (ev.type === 'win') zombieAudio.playWin();
        }

        if (sim.tutorialStep === 'done' && !saveData.tutorialSeen) {
          setSaveData(markZombieTutorialSeen());
        }

        if (sim.status === 'won') {
          zombieAudio.stopMusic();
          clearAllInputs(inputRef.current);
          setJoyKnob({ x: 0, y: 0 });
          setJumpActive(false);
          const nextSave = recordZombieLevelComplete(
            sim.level.level,
            sim.stars,
            sim.timeLeftSec,
            sim.lanternsCollected
          );
          setSaveData(markZombieTutorialSeen());
          setSaveData(nextSave);
          setOutcomeInfo({
            stars: sim.stars,
            loseReason: '',
            timeLeft: sim.timeLeftSec,
            lanterns: sim.lanternsCollected,
            lanternsTotal: sim.lanternsTotal,
            hasKey: sim.hasKey,
          });
          setHudState((prev) => ({
            ...prev,
            timeLeftSec: Math.ceil(sim.timeLeftSec),
            playerPct: 100,
            lanterns: sim.lanternsCollected,
          }));
          setPhase('won');
        } else if (sim.status === 'lost') {
          zombieAudio.stopMusic();
          clearAllInputs(inputRef.current);
          setJoyKnob({ x: 0, y: 0 });
          setJumpActive(false);
          setOutcomeInfo({
            stars: 0,
            loseReason: sim.loseReason,
            timeLeft: sim.timeLeftSec,
            lanterns: sim.lanternsCollected,
            lanternsTotal: sim.lanternsTotal,
            hasKey: sim.hasKey,
          });
          setPhase('lost');
        } else {
          hudTimer += dt;
          if (hudTimer >= 0.08) {
            hudTimer = 0;
            const span = Math.max(1, sim.level.finishX - sim.level.spawn.x);
            const pPct = ((sim.player.x - sim.level.spawn.x) / span) * 100;
            let leadZ = -999;
            for (const z of sim.zombies) {
              if (z.x > leadZ) leadZ = z.x;
            }
            const zPct = ((leadZ - sim.level.spawn.x) / span) * 100;
            setHudState({
              timeLeftSec: Math.ceil(sim.timeLeftSec),
              playerPct: Math.min(100, Math.max(0, pPct)),
              zombiePct: Math.min(100, Math.max(0, zPct)),
              lanterns: sim.lanternsCollected,
              lanternsTotal: sim.lanternsTotal,
              speedLeft: sim.speedBoostLeftSec,
              hasShield: sim.hasShield,
              hasKey: sim.hasKey,
              warningActive: sim.warningLeftSec > 0,
              tutorialStep: sim.tutorialStep,
            });
          }
        }
      }

      ctx.save();
      ctx.scale(dpr * scale, dpr * scale);
      if (sim) {
        renderZombieScene(ctx, sim, viewW, now);
      }
      ctx.restore();
      rafRef.current = requestAnimationFrame(frame);
    };

    rafRef.current = requestAnimationFrame(frame);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [currentLevelIdx, phase, saveData.tutorialSeen]);

  // Virtual Joystick pointer handlers
  const updateJoystickFromEvent = (e) => {
    const inp = inputRef.current;
    const maxRadius = 36;
    const rawDx = e.clientX - inp.joyOriginX;
    const rawDy = e.clientY - inp.joyOriginY;
    const dist = Math.hypot(rawDx, rawDy) || 1;
    const clamped = Math.min(maxRadius, dist);
    const nx = (rawDx / dist) * (clamped / maxRadius);
    const ny = (rawDy / dist) * (clamped / maxRadius);
    inp.joyDx = nx;
    inp.joyDy = ny;
    recomputeInputAxes(inp);
    setJoyKnob({ x: nx * 24, y: ny * 24 });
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

  const tutorialHint =
    hudState.tutorialStep === 'move'
      ? 'Drag left stick right to run forward'
      : hudState.tutorialStep === 'jump'
      ? 'Tap or hold JUMP to leap across gaps'
      : hudState.tutorialStep === 'lever'
      ? 'Run past the glowing lever to open the exit gate'
      : '';

  return (
    <div className="zs-root" onPointerDown={() => zombieAudio.unlock()}>
      {/* ROTATE SCREEN */}
      {phase === 'rotate' && (
        <div className="zs-rotate-screen zs-fade-in" role="status" aria-live="polite">
          <div className="zs-phone-anim" aria-hidden="true">
            <img src={getAssetUrl('ui/phone.png')} alt="" className="zs-icon-xl zs-icon-orange" />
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

      {/* LOADING SCREEN */}
      {phase === 'loading' && (
        <div className="zs-loading-screen zs-fade-in" role="status" aria-live="polite">
          <img src={getAssetUrl('hero/idle.png')} alt="" className="zs-loading-hero" />
          <h2 className="zs-loading-title">Zombie Survival</h2>
          <div className="zs-loading-track">
            <div className="zs-loading-fill" style={{ width: `${loadProgress}%` }} />
          </div>
          <div className="zs-loading-pct tabular">Loading world... {loadProgress}%</div>
        </div>
      )}

      {/* TITLE SCREEN */}
      {phase === 'title' && (
        <div className="zs-title-screen zs-fade-in">
          <div className="zs-title-topbar">
            <span className="zs-edition-badge">Chapter 1: Graveyard Gate</span>
            <button
              type="button"
              className="zs-gear-btn"
              aria-label="Settings"
              onClick={openPauseMenu}
            >
              <img src={getAssetUrl('ui/gear.png')} alt="" className="zs-icon-md" />
            </button>
          </div>

          <div className="zs-title-center">
            <div className="zs-title-cast" aria-hidden="true">
              <img src={getAssetUrl('zombies/tall/walk0.png')} alt="" className="zs-cast-sprite zs-cast-z" />
              <img src={getAssetUrl('zombies/walker/walk2.png')} alt="" className="zs-cast-sprite zs-cast-z2" />
              <img src={getAssetUrl('hero/run0.png')} alt="" className="zs-cast-sprite zs-cast-hero" />
            </div>
            <h1 className="zs-title-logo">ZOMBIE SURVIVAL</h1>
            <p className="zs-title-tagline">Outrun the horde across treacherous graveyard ruins</p>
            <div className="zs-title-actions">
              <button
                type="button"
                className="zs-btn zs-btn--primary zs-title-play-btn"
                onClick={() => startLevel(1)}
              >
                Play Level 1
              </button>
              <button
                type="button"
                className="zs-btn zs-btn--secondary"
                onClick={() => {
                  zombieAudio.playTap();
                  setPhase('levels');
                }}
              >
                Select Level
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEVEL SELECT SCREEN */}
      {phase === 'levels' && (
        <div className="zs-levels-screen zs-fade-in">
          <header className="zs-topbar">
            <div>
              <h1 className="zs-brand-title">Select Level</h1>
              <div className="zs-brand-sub">Survive from Zombies • Gather Lanterns for Best Score</div>
            </div>
            <button
              type="button"
              className="zs-gear-btn"
              aria-label="Settings"
              onClick={openPauseMenu}
            >
              <img src={getAssetUrl('ui/gear.png')} alt="" className="zs-icon-md" />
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
                          <img
                            key={s}
                            src={getAssetUrl('ui/star.png')}
                            alt=""
                            className={`zs-icon-star-sm ${s <= earnedStars ? 'zs-icon-gold' : 'zs-icon-dim'}`}
                          />
                        ))}
                      </div>
                    ) : (
                      <img src={getAssetUrl('ui/locked.png')} alt="" className="zs-icon-sm zs-icon-dim" />
                    )}
                  </div>
                  <div className="zs-level-name">{lvl.name}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* GAMEPLAY VIEWPORT + COMPACT HUD + CONTROLS */}
      {(phase === 'playing' ||
        phase === 'countdown' ||
        phase === 'paused' ||
        phase === 'won' ||
        phase === 'lost') && (
        <div className="zs-play-stage">
          <canvas ref={canvasRef} className="zs-canvas" />

          {phase === 'playing' && hudState.warningActive && (
            <div className="zs-warning-banner zs-fade-in" role="status">
              Zombies approaching! Run!
            </div>
          )}

          {phase === 'playing' && !hudState.warningActive && tutorialHint && (
            <div className="zs-tutorial-toast zs-fade-in" role="status">
              {tutorialHint}
            </div>
          )}

          {/* HUD: Top-left Level+Time (+powerups) | Top-centre Progress | Top-right Lanterns + Settings Gear */}
          <div className="zs-hud">
            <div className="zs-hud-left">
              <div className="zs-hud-pill tabular">
                <span className="zs-hud-lv">LV {activeCfg.level}</span>
                <span className={hudState.timeLeftSec <= 10 ? 'zs-hud-time--low' : ''}>
                  {formatTimer(hudState.timeLeftSec)}
                </span>
              </div>

              {hudState.hasShield && (
                <div className="zs-power-chip zs-power-chip--shield" title="Shield active">
                  <img src={getAssetUrl('ui/shield.png')} alt="" className="zs-icon-xs" />
                </div>
              )}

              {hudState.speedLeft > 0 && (
                <div className="zs-power-chip zs-power-chip--speed tabular" title="Speed boost">
                  <img src={getAssetUrl('ui/flask_full.png')} alt="" className="zs-icon-xs" />
                  <span>{hudState.speedLeft.toFixed(1)}s</span>
                </div>
              )}

              {hudState.hasKey && (
                <div className="zs-power-chip zs-power-chip--key" title="Shortcut key collected">
                  <img src={getAssetUrl('tiles/key_yellow.png')} alt="" className="zs-icon-xs" />
                </div>
              )}
            </div>

            <div className="zs-progress-bar" aria-label="Escape progress">
              <div
                className="zs-progress-fill"
                style={{ width: `${hudState.playerPct}%` }}
              />
              <span
                className="zs-progress-marker zs-progress-marker--zombie"
                style={{ left: `${hudState.zombiePct}%` }}
                title="Zombies"
              >
                Z
              </span>
              <span
                className="zs-progress-marker zs-progress-marker--player"
                style={{ left: `${hudState.playerPct}%` }}
                title="You"
              >
                H
              </span>
              <span className="zs-progress-flag" title="Finish">
                <img src={getAssetUrl('tiles/flag_green_a.png')} alt="" className="zs-icon-flag" />
              </span>
            </div>

            <div className="zs-hud-right">
              <div className="zs-hud-pill zs-lantern-pill tabular" aria-label="Lanterns collected">
                <img src={getAssetUrl('tiles/torch_on_a.png')} alt="" className="zs-icon-lantern" />
                <span>
                  {hudState.lanterns}/{hudState.lanternsTotal}
                </span>
              </div>

              <button
                type="button"
                className="zs-gear-btn"
                aria-label="Settings and Pause"
                onClick={openPauseMenu}
              >
                <img src={getAssetUrl('ui/gear.png')} alt="" className="zs-icon-md" />
              </button>
            </div>
          </div>

          {/* Multi-touch Controls placed cleanly in bottom band below ground */}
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
              <img src={getAssetUrl('ui/arrowUp.png')} alt="" className="zs-icon-md" />
              <span>Jump</span>
            </button>
          </div>
        </div>
      )}

      {/* 3, 2, 1 RESUME COUNTDOWN */}
      {phase === 'countdown' && (
        <div className="zs-overlay zs-fade-in" role="status" aria-live="assertive">
          <div key={countdownVal} className="zs-countdown-num tabular">
            {countdownVal}
          </div>
        </div>
      )}

      {/* PAUSE / SETTINGS OVERLAY */}
      {phase === 'paused' && (
        <div className="zs-overlay zs-fade-in" role="dialog" aria-modal="true" aria-label="Game Settings">
          {pauseSubView === 'menu' && (
            <div className="zs-panel">
              <h2 className="zs-panel-title">Settings & Pause</h2>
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
                <span>Music & Ambience</span>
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
                <li>Tap Jump for a hop, or hold Jump for a higher leap onto floating planks.</li>
                <li>Collect glowing lanterns, Shield (blocks one hit), Speed Boost (4s sprint), and the hidden Key shortcut.</li>
                <li>Watch out for crumbling cracked planks — they shake briefly before dropping!</li>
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

      {/* LEVEL COMPLETE OVERLAY */}
      {phase === 'won' && (
        <div className="zs-overlay zs-fade-in" role="dialog" aria-modal="true" aria-label="Level Complete">
          <div className="zs-panel">
            <h2 className="zs-panel-title">Level {activeCfg.level} Complete</h2>
            <div className="zs-result-stars" aria-label={`${outcomeInfo.stars} out of 3 stars`}>
              {[1, 2, 3].map((s) => (
                <img
                  key={s}
                  src={getAssetUrl('ui/star.png')}
                  alt=""
                  className={`zs-icon-star-lg ${s <= outcomeInfo.stars ? 'zs-icon-gold' : 'zs-icon-dim'}`}
                />
              ))}
            </div>
            <div className="zs-result-stats tabular">
              <div className="zs-stat-box">
                <span className="zs-stat-label">Time Left</span>
                <span className="zs-stat-val">{outcomeInfo.timeLeft.toFixed(1)}s</span>
              </div>
              <div className="zs-stat-box">
                <span className="zs-stat-label">Lanterns</span>
                <span className="zs-stat-val">
                  {outcomeInfo.lanterns}/{outcomeInfo.lanternsTotal}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="zs-btn zs-btn--primary"
              onClick={() => startLevel(activeCfg.level)}
            >
              Replay Level
            </button>
            <button
              type="button"
              className="zs-btn zs-btn--secondary"
              onClick={() => {
                zombieAudio.playTap();
                setPhase('levels');
              }}
            >
              Level Select
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER OVERLAY */}
      {phase === 'lost' && (
        <div className="zs-overlay zs-fade-in" role="dialog" aria-modal="true" aria-label="Game Over">
          <div className="zs-panel">
            <h2 className="zs-panel-title">Game Over</h2>
            <p className="zs-rotate-sub" style={{ maxWidth: 'none', textAlign: 'center' }}>
              {outcomeInfo.loseReason || 'You did not escape in time.'}
            </p>
            <div className="zs-result-stats tabular">
              <div className="zs-stat-box">
                <span className="zs-stat-label">Lanterns</span>
                <span className="zs-stat-val">
                  {outcomeInfo.lanterns}/{outcomeInfo.lanternsTotal}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="zs-btn zs-btn--primary"
              onClick={() => startLevel(activeCfg.level)}
            >
              Retry
            </button>
            <button
              type="button"
              className="zs-btn zs-btn--secondary"
              onClick={() => {
                zombieAudio.playTap();
                setPhase('levels');
              }}
            >
              Level Select
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
