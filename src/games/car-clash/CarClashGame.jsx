import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Canvas } from '@react-three/fiber';
import {
  Clock,
  Flame,
  HelpCircle,
  Home,
  Music,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DiamondIcon } from '../../components/art/DiamondIcon.jsx';
import { useRewards } from '../../context/RewardContext.jsx';
import { useTelegramBackButton } from '../../hooks/useTelegramBackButton.js';
import { apiRequest } from '../../services/api.js';
import { startGameSession, submitGameSession } from '../../services/gamePlatformClient.js';
import { CarClashAudio } from './carClashAudio.js';
import { CAR_CLASH_ICON } from './carClashAssets.js';
import {
  CAR_CLASH_CONFIG,
  formatTenths,
  loadCarClashBest,
  loadCarClashSettings,
  saveCarClashBest,
  saveCarClashSettings,
} from './carClashConfig.js';
import {
  createCarClashState,
  getAliveCount,
  getNearestDiamond,
  triggerPlayerBoost,
} from './carClashEngine.js';
import { preloadCarClashModels } from './carClashModelCache.js';
import CarClashScene from './CarClashScene.jsx';
import './carClash.css';

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function CarClashGame() {
  const nav = useNavigate();
  const { syncServerBalance, isBrowserDemo } = useRewards();

  // 'start' | 'playing' | 'paused' | 'settings' | 'gameover'
  const [phase, setPhase] = useState('start');
  const [showHowTo, setShowHowTo] = useState(false);
  const [loadPct, setLoadPct] = useState(0);
  const [templates, setTemplates] = useState(null);
  const [loadError, setLoadError] = useState('');

  const [settings, setSettings] = useState(() => loadCarClashSettings());
  const [best, setBest] = useState(() => loadCarClashBest());
  const [hud, setHud] = useState({
    tenths: 0,
    alive: CAR_CLASH_CONFIG.botTargetCount + 1,
    elapsed: 0,
    throttleActive: false,
    boostPct: 0,
    boostReady: false,
    boosting: false,
  });
  const [outcome, setOutcome] = useState({ reason: '', tenths: 0, elapsed: 0, elims: 0 });
  const [notice, setNotice] = useState('');
  const [pickupFlash, setPickupFlash] = useState(false);
  const [joyUi, setJoyUi] = useState({ active: false, bx: 0, by: 0, kx: 0, ky: 0 });
  const [arrowUi, setArrowUi] = useState({ visible: false, x: 0, y: 0, angleDeg: 0 });

  const minimapRef = useRef(null);
  const boostRingRef = useRef(null);
  const audioRef = useRef(null);
  const lastCarIdRef = useRef(-1);
  const stateRef = useRef(null);
  const phaseRef = useRef(phase);
  const settingsRef = useRef(settings);
  const sessionIdRef = useRef('');
  const accumRef = useRef(0);
  const noticeTimerRef = useRef(0);

  // Separate multi-touch pointers so joystick & drift work simultaneously
  const joyPidRef = useRef(null);
  const joyOriginRef = useRef({ x: 0, y: 0 });
  const driftPidRef = useRef(null);
  const inputRef = useRef({ targetAngle: null, steer: 0, throttle: false });
  const keysRef = useRef(new Set());

  phaseRef.current = phase;
  settingsRef.current = settings;

  const resetControls = useCallback(() => {
    joyPidRef.current = null;
    driftPidRef.current = null;
    keysRef.current.clear();
    inputRef.current = { targetAngle: null, steer: 0, throttle: false };
    setJoyUi({ active: false, bx: 0, by: 0, kx: 0, ky: 0 });
    setHud((h) => ({ ...h, throttleActive: false }));
  }, []);

  // Always reset all touch & input state whenever leaving 'playing'
  useEffect(() => {
    if (phase !== 'playing') {
      resetControls();
    }
  }, [phase, resetControls]);

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveCarClashSettings(next);
      audioRef.current?.setSettings(next);
      return next;
    });
  }, []);

  const showNotice = useCallback((msg) => {
    setNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(''), 3200);
  }, []);

  // Preload 4 compressed GLB models (cached across launches) + audio
  useEffect(() => {
    let active = true;
    const audio = new CarClashAudio();
    audio.setSettings(settingsRef.current);
    audioRef.current = audio;

    // Initial preview state (random car model)
    const initSt = createCarClashState({ lastCarId: lastCarIdRef.current });
    lastCarIdRef.current = initSt.player.modelId;
    stateRef.current = initSt;

    preloadCarClashModels((pct) => {
      if (active) setLoadPct(pct);
    }).then((res) => {
      if (!active) return;
      if (res.ok) {
        setTemplates(res.templates);
        setLoadError('');
      } else {
        setLoadError(`Missing or failed to load car model(s): ${res.failed.join(', ')}`);
      }
    });

    const onVis = () => {
      resetControls();
      if (document.hidden) {
        audio.pauseAll();
        if (phaseRef.current === 'playing') {
          setPhase('paused');
        }
      } else {
        audio.resumeAll();
      }
    };
    const onGlobalReset = () => resetControls();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onGlobalReset);
    window.addEventListener('pointercancel', onGlobalReset);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onGlobalReset);
      window.removeEventListener('pointercancel', onGlobalReset);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      audio.dispose();
    };
  }, [resetControls]);

  const drawMinimap = useCallback((st) => {
    const mc = minimapRef.current;
    if (!mc || !st) return;
    const ctx = mc.getContext('2d');
    if (!ctx) return;
    const W = mc.width;
    const H = mc.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(79,109,90,0.45)';
    ctx.fillRect(0, 0, W, H);
    const toMap = (v) => ((v + CAR_CLASH_CONFIG.halfArena) / CAR_CLASH_CONFIG.arenaSize) * W;

    ctx.fillStyle = '#FF8A4C';
    for (let i = 0; i < st.bots.length; i++) {
      const b = st.bots[i];
      if (!b.alive) continue;
      ctx.beginPath();
      ctx.arc(toMap(b.x), toMap(b.z), 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#60A5FA';
    for (let i = 0; i < st.diamonds.length; i++) {
      const d = st.diamonds[i];
      ctx.beginPath();
      ctx.arc(toMap(d.x), toMap(d.z), 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (st.player.alive) {
      ctx.fillStyle = '#B8F03C';
      ctx.beginPath();
      ctx.arc(toMap(st.player.x), toMap(st.player.z), 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }, []);

  // Event handler called by useFrame when simulation emits events
  const handleSimEvents = useCallback(
    (st) => {
      const audio = audioRef.current;
      audio?.updateContinuous({
        active: st.player.alive && phaseRef.current === 'playing',
        speedRatio: st.player.speed / CAR_CLASH_CONFIG.cruiseSpeed,
        slipAmount: st.player.slipAmount,
      });

      while (st.events.length > 0) {
        const ev = st.events.shift();
        if (ev.type === 'diamond_spawn') {
          audio?.playDiamondSpawn();
        } else if (ev.type === 'diamond_pickup') {
          audio?.playDiamondPickup();
          setPickupFlash(true);
          setTimeout(() => setPickupFlash(false), 550);
          if (settingsRef.current.vibration && navigator.vibrate) navigator.vibrate(25);
          if (!isBrowserDemo && sessionIdRef.current) {
            apiRequest('/api/games/car-clash/pickup', {
              method: 'POST',
              body: { sessionId: sessionIdRef.current, pickupId: ev.diamondId },
            })
              .then((res) => {
                if (res?.ok && res.balance !== undefined) {
                  syncServerBalance(res.balance, { balanceUnits: res.balanceUnits });
                }
              })
              .catch((err) => {
                if (err?.code === 'DAILY_CAP_REACHED') {
                  showNotice(err?.message || 'Daily Car Clash diamond limit reached.');
                }
              });
          }
        } else if (ev.type === 'boost_ready') {
          audio?.playBoostReady();
        } else if (ev.type === 'exit_boost' && ev.isPlayer) {
          audio?.playBoost();
        } else if (ev.type === 'crash') {
          const dist = Math.hypot(ev.x - st.player.x, ev.z - st.player.z);
          if (ev.isPlayer || dist < 680) {
            audio?.playCrash(ev.isPlayer);
          }
          if (ev.isPlayer) {
            if (settingsRef.current.vibration && navigator.vibrate) navigator.vibrate([90, 40, 120]);
            audio?.playGameOver();
            audio?.stopMusicLoop();
            const savedBest = saveCarClashBest(st.diamondsTenths, st.elapsedSec, st.eliminations);
            setBest(savedBest);
            setOutcome({
              reason: ev.reason || 'Crashed',
              tenths: st.diamondsTenths,
              elapsed: st.elapsedSec,
              elims: st.eliminations,
            });
            if (!isBrowserDemo && sessionIdRef.current) {
              submitGameSession({
                sessionId: sessionIdRef.current,
                gameId: 'car_clash',
                level: 1,
                mode: 'endless',
                result: 'loss',
                survivedSec: Math.floor(st.elapsedSec),
                pickupsTenths: st.diamondsTenths,
                eliminations: st.eliminations,
                durationMs: Math.round(st.elapsedSec * 1000),
              }).catch(() => {});
            }
            setPhase('gameover');
          }
        }
      }
    },
    [isBrowserDemo, showNotice, syncServerBalance]
  );

  // Throttled HUD sync (~8 Hz instead of every frame!)
  const handleHudTick = useCallback(
    (st) => {
      audioRef.current?.updateContinuous({
        active: st.player.alive && phaseRef.current === 'playing',
        speedRatio: st.player.speed / CAR_CLASH_CONFIG.cruiseSpeed,
        slipAmount: st.player.slipAmount,
      });
      const p = st.player;
      setHud({
        tenths: st.diamondsTenths,
        alive: getAliveCount(st),
        elapsed: st.elapsedSec,
        throttleActive: Boolean(inputRef.current.throttle),
        boostPct: p.boostReady ? 1 : Math.min(1, p.boostCharge / CAR_CLASH_CONFIG.boostCooldownSec),
        boostReady: Boolean(p.boostReady),
        boosting: p.boostTimer > 0,
      });
      drawMinimap(st);

      const nearest = getNearestDiamond(st);
      if (nearest && nearest.dist > 360) {
        const dx = nearest.diamond.x - st.player.x;
        const dz = nearest.diamond.z - st.player.z;
        const rad = Math.min(window.innerWidth, window.innerHeight) * 0.34;
        const ang = Math.atan2(dz, dx);
        setArrowUi({
          visible: true,
          x: Math.cos(ang) * rad,
          y: Math.sin(ang) * rad,
          angleDeg: (ang * 180) / Math.PI + 90,
        });
      } else {
        setArrowUi((a) => (a.visible ? { ...a, visible: false } : a));
      }
    },
    [drawMinimap]
  );

  // Desktop keyboard fallback (Arrows/A/D steer, W/ArrowUp hold drive, Space fresh tap boost)
  useEffect(() => {
    const syncKeys = () => {
      const k = keysRef.current;
      const right = k.has('ArrowRight') || k.has('KeyD');
      const left = k.has('ArrowLeft') || k.has('KeyA');
      if (joyPidRef.current === null) {
        inputRef.current.targetAngle = null;
        inputRef.current.steer = (left ? 1 : 0) - (right ? 1 : 0);
      }
      if (driftPidRef.current === null) {
        inputRef.current.throttle = k.has('KeyW') || k.has('ArrowUp');
      }
    };
    const onDown = (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'].includes(e.code)) e.preventDefault();
      if (e.code === 'Space' && !e.repeat && phaseRef.current === 'playing') {
        triggerPlayerBoost(stateRef.current);
      }
      keysRef.current.add(e.code);
      syncKeys();
    };
    const onUp = (e) => {
      keysRef.current.delete(e.code);
      syncKeys();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const startRun = useCallback(() => {
    if (!templates) return;
    audioRef.current?.unlock();
    audioRef.current?.playClick();
    audioRef.current?.resumeAll();
    // Lazy-start music only after Play
    audioRef.current?.startMusicLoop();

    // Assign a NEW random car model on every run (no selection screen)
    const nextState = createCarClashState({ lastCarId: lastCarIdRef.current });
    lastCarIdRef.current = nextState.player.modelId;
    stateRef.current = nextState;

    accumRef.current = 0;
    resetControls();
    setHud({
      tenths: 0,
      alive: CAR_CLASH_CONFIG.botTargetCount + 1,
      elapsed: 0,
      throttleActive: false,
      boostPct: 0,
      boostReady: false,
      boosting: false,
    });
    setArrowUi({ visible: false, x: 0, y: 0, angleDeg: 0 });
    setNotice('');
    setPhase('playing');

    sessionIdRef.current = '';
    if (!isBrowserDemo) {
      startGameSession({ gameId: 'car_clash', level: 1, mode: 'endless' })
        .then((res) => {
          if (res?.sessionId) sessionIdRef.current = res.sessionId;
        })
        .catch(() => {});
    }
  }, [isBrowserDemo, templates]);

  const handleExit = useCallback(() => {
    resetControls();
    audioRef.current?.playClick();
    audioRef.current?.pauseAll();
    nav('/games', { replace: true });
  }, [nav, resetControls]);

  useTelegramBackButton(() => {
    if (phase === 'playing') setPhase('paused');
    else if (phase === 'settings') setPhase('paused');
    else handleExit();
  });

  // Floating joystick (lower half, multi-touch safe)
  const onSteerDown = (e) => {
    if (phase !== 'playing' || joyPidRef.current !== null) return;
    audioRef.current?.unlock();
    joyPidRef.current = e.pointerId;
    joyOriginRef.current = { x: e.clientX, y: e.clientY };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    setJoyUi({ active: true, bx: e.clientX, by: e.clientY, kx: 0, ky: 0 });
  };
  const onSteerMove = (e) => {
    if (joyPidRef.current !== e.pointerId) return;
    const dx = e.clientX - joyOriginRef.current.x;
    const dy = e.clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const maxR = CAR_CLASH_CONFIG.joyMaxRadius;
    const clamped = Math.min(maxR, dist);
    const kx = dist > 1 ? (dx / dist) * clamped : 0;
    const ky = dist > 1 ? (dy / dist) * clamped : 0;
    setJoyUi((prev) => ({ ...prev, kx, ky }));
    if (dist > maxR * CAR_CLASH_CONFIG.joyDeadZone) {
      inputRef.current.targetAngle = Math.atan2(dx, dy);
      inputRef.current.steer = 0;
    }
  };
  const onSteerUp = (e) => {
    if (joyPidRef.current !== e.pointerId) return;
    joyPidRef.current = null;
    inputRef.current.targetAngle = null;
    setJoyUi({ active: false, bx: 0, by: 0, kx: 0, ky: 0 });
  };

  // Right-side single DRIVE / BOOST button pointer handlers (fresh tap starts boost when ready)
  const onDriveDown = (e) => {
    e.stopPropagation();
    audioRef.current?.unlock();
    driftPidRef.current = e.pointerId;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    inputRef.current.throttle = true;
    const fired = triggerPlayerBoost(stateRef.current);
    setHud((h) => ({
      ...h,
      throttleActive: true,
      ...(fired ? { boostReady: false, boostPct: 0, boosting: true } : {}),
    }));
  };
  const onDriveUp = (e) => {
    if (driftPidRef.current !== e.pointerId) return;
    driftPidRef.current = null;
    inputRef.current.throttle = false;
    setHud((h) => ({ ...h, throttleActive: false }));
  };

  return (
    <div className="cc-root">
      {/* React Three Fiber Canvas — DPR capped at 1.5, no shadow maps, no post-processing */}
      {templates && (
        <Canvas
          className="cc-canvas"
          dpr={[1, 1.5]}
          camera={{ fov: 46, near: 10, far: 6400, position: [0, CAR_CLASH_CONFIG.cameraHeight, Math.round(Math.tan((CAR_CLASH_CONFIG.cameraTiltDeg * Math.PI) / 180) * CAR_CLASH_CONFIG.cameraHeight)] }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <CarClashScene
            templates={templates}
            stateRef={stateRef}
            phaseRef={phaseRef}
            inputRef={inputRef}
            settingsRef={settingsRef}
            accumRef={accumRef}
            boostRingRef={boostRingRef}
            onSimEvents={handleSimEvents}
            onHudTick={handleHudTick}
          />
        </Canvas>
      )}

      {/* Playing HUD */}
      {phase === 'playing' && (
        <>
          <div className="cc-hud-top">
            <div className="cc-pill">
              <DiamondIcon size={16} />
              <span>{formatTenths(hud.tenths)}</span>
            </div>

            <div className="cc-pill">
              <Users size={15} />
              <span>{hud.alive}</span>
              <span style={{ opacity: 0.45 }}>|</span>
              <Clock size={14} />
              <span>{fmtTime(hud.elapsed)}</span>
            </div>

            <button
              type="button"
              className="cc-icon-btn"
              aria-label="Pause"
              onClick={() => {
                audioRef.current?.playClick();
                audioRef.current?.pauseAll();
                setPhase('paused');
              }}
            >
              <Pause size={18} />
            </button>
          </div>

          <canvas ref={minimapRef} width={84} height={84} className="cc-minimap" />

          {arrowUi.visible && (
            <div
              className="cc-diamond-arrow"
              style={{
                transform: `translate(${arrowUi.x}px, ${arrowUi.y}px) rotate(${arrowUi.angleDeg}deg)`,
              }}
            >
              <Navigation size={16} fill="currentColor" />
            </div>
          )}

          {pickupFlash && <div className="cc-popup">+0.1</div>}
          {notice && <div className="cc-notice" role="alert">{notice}</div>}

          <div
            className={`cc-steer-zone ${settings.leftHanded ? 'cc-steer-zone--right' : ''}`.trim()}
            onPointerDown={onSteerDown}
            onPointerMove={onSteerMove}
            onPointerUp={onSteerUp}
            onPointerCancel={onSteerUp}
            onLostPointerCapture={onSteerUp}
          />

          {joyUi.active && (
            <div className="cc-joy-base" style={{ left: joyUi.bx, top: joyUi.by }}>
              <div
                className="cc-joy-knob"
                style={{ transform: `translate(${joyUi.kx}px, ${joyUi.ky}px)` }}
              />
            </div>
          )}

          <button
            type="button"
            aria-label={hud.boostReady ? 'Drive and Boost' : 'Drive'}
            className={`cc-drift-btn ${settings.leftHanded ? 'cc-drift-btn--left' : ''} ${
              hud.boosting
                ? 'cc-drift-btn--boosting'
                : hud.boostReady
                ? 'cc-drift-btn--ready'
                : hud.throttleActive
                ? 'cc-drift-btn--active'
                : ''
            }`.trim()}
            onPointerDown={onDriveDown}
            onPointerUp={onDriveUp}
            onPointerCancel={onDriveUp}
            onLostPointerCapture={onDriveUp}
          >
            <svg className="cc-boost-ring" viewBox="0 0 96 96" aria-hidden="true">
              <circle
                cx="48"
                cy="48"
                r="44"
                fill="none"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="5"
              />
              <circle
                ref={boostRingRef}
                cx="48"
                cy="48"
                r="44"
                fill="none"
                stroke="#B8F03C"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 44}
                strokeDashoffset={2 * Math.PI * 44}
              />
            </svg>
            <Flame size={22} />
            <span>{hud.boosting ? 'BOOST' : hud.boostReady ? 'BOOST' : 'DRIVE'}</span>
          </button>
        </>
      )}

      {/* START SCREEN (no car selector — random car every run!) */}
      {phase === 'start' && (
        <div className="cc-overlay">
          <div className="cc-panel">
            <div className="cc-row">
              <button type="button" className="cc-icon-btn" aria-label="Home" onClick={handleExit}>
                <Home size={18} />
              </button>
              <button
                type="button"
                className="cc-icon-btn"
                aria-label="Toggle Sound"
                onClick={() => updateSettings({ sound: !settings.sound })}
              >
                {settings.sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
            </div>

            <div className="cc-start-hero">
              <img src={CAR_CLASH_ICON} alt="Car Clash" className="cc-icon-img" />
              <h1 className="cc-title">Car Clash</h1>
            </div>

            <div className="cc-best-strip">
              <div className="cc-best-item">
                <span>Best</span>
                <span className="cc-best-val">
                  <DiamondIcon size={14} /> {formatTenths(best.bestTenths)}
                </span>
              </div>
              <div className="cc-best-item">
                <span>Time</span>
                <span className="cc-best-val">{fmtTime(best.bestTimeSec)}</span>
              </div>
              <div className="cc-best-item">
                <span>KOs</span>
                <span className="cc-best-val">{best.bestElims}</span>
              </div>
            </div>

            {/* Real preload progress bar */}
            {!templates && !loadError && (
              <div style={{ width: '100%', height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                <div style={{ width: `${loadPct}%`, height: '100%', background: '#B8F03C', transition: 'width 150ms ease' }} />
              </div>
            )}

            {loadError && (
              <div className="cc-howto" style={{ border: '1px solid #FF8A4C', color: '#FECACA' }}>
                {loadError}
              </div>
            )}

            <button
              type="button"
              className="cc-btn cc-btn--primary"
              disabled={!templates || Boolean(loadError)}
              onClick={startRun}
            >
              <Play size={18} fill="currentColor" />
              <span>{templates ? 'Play' : loadError ? 'Load Failed' : `Loading ${loadPct}%`}</span>
            </button>

            <button
              type="button"
              className="cc-btn cc-btn--secondary"
              onClick={() => setShowHowTo((v) => !v)}
            >
              <HelpCircle size={17} />
              <span>How to play</span>
            </button>

            {showHowTo && (
              <div className="cc-howto">
                You get a random car every run. Use the left joystick to steer. Hold the right button to drive; release to slow down smoothly. When the ring fills after 10s, tap the button again for a 2.5s speed boost.
              </div>
            )}
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {phase === 'paused' && (
        <div className="cc-overlay">
          <div className="cc-panel">
            <h2 className="cc-title" style={{ textAlign: 'center' }}>Paused</h2>
            <button
              type="button"
              className="cc-btn cc-btn--primary"
              onClick={() => {
                audioRef.current?.playClick();
                audioRef.current?.resumeAll();
                audioRef.current?.startMusicLoop();
                setPhase('playing');
              }}
            >
              <Play size={18} fill="currentColor" />
              <span>Resume</span>
            </button>
            <button
              type="button"
              className="cc-btn cc-btn--secondary"
              onClick={() => {
                audioRef.current?.playClick();
                setPhase('settings');
              }}
            >
              <Settings size={17} />
              <span>Settings</span>
            </button>
            <button type="button" className="cc-btn cc-btn--secondary" onClick={handleExit}>
              <Home size={17} />
              <span>Exit</span>
            </button>
          </div>
        </div>
      )}

      {/* SETTINGS OVERLAY */}
      {phase === 'settings' && (
        <div className="cc-overlay">
          <div className="cc-panel">
            <div className="cc-row">
              <h2 className="cc-title" style={{ fontSize: 20 }}>Settings</h2>
              <button type="button" className="cc-icon-btn" aria-label="Close" onClick={() => setPhase('paused')}>
                <X size={18} />
              </button>
            </div>

            <div className="cc-setting-row">
              <span>Left-handed layout</span>
              <button
                type="button"
                className={`cc-toggle ${settings.leftHanded ? 'cc-toggle--on' : ''}`.trim()}
                onClick={() => updateSettings({ leftHanded: !settings.leftHanded })}
              >
                {settings.leftHanded ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="cc-setting-row">
              <span>Sensitivity ({settings.sensitivity.toFixed(1)}x)</span>
              <input
                type="range"
                min="0.6"
                max="1.6"
                step="0.1"
                value={settings.sensitivity}
                onChange={(e) => updateSettings({ sensitivity: Number(e.target.value) })}
              />
            </div>

            <div className="cc-setting-row">
              <span className="cc-row" style={{ gap: 6 }}><Volume2 size={16} /> Sound</span>
              <button
                type="button"
                className={`cc-toggle ${settings.sound ? 'cc-toggle--on' : ''}`.trim()}
                onClick={() => updateSettings({ sound: !settings.sound })}
              >
                {settings.sound ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="cc-setting-row">
              <span className="cc-row" style={{ gap: 6 }}><Music size={16} /> Music</span>
              <button
                type="button"
                className={`cc-toggle ${settings.music ? 'cc-toggle--on' : ''}`.trim()}
                onClick={() => updateSettings({ music: !settings.music })}
              >
                {settings.music ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="cc-setting-row">
              <span>Vibration</span>
              <button
                type="button"
                className={`cc-toggle ${settings.vibration ? 'cc-toggle--on' : ''}`.trim()}
                onClick={() => updateSettings({ vibration: !settings.vibration })}
              >
                {settings.vibration ? 'ON' : 'OFF'}
              </button>
            </div>

            <button type="button" className="cc-btn cc-btn--primary" onClick={() => setPhase('paused')}>
              Done
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER OVERLAY */}
      {phase === 'gameover' && (
        <div className="cc-overlay">
          <div className="cc-panel">
            <h2 className="cc-title" style={{ textAlign: 'center' }}>Game Over</h2>
            <div style={{ textAlign: 'center', fontSize: 13, color: '#FF8A4C', fontWeight: 800 }}>
              {outcome.reason}
            </div>

            <div className="cc-best-strip">
              <div className="cc-best-item">
                <span>Diamonds</span>
                <span className="cc-best-val">
                  <DiamondIcon size={14} /> {formatTenths(outcome.tenths)}
                </span>
              </div>
              <div className="cc-best-item">
                <span>Time</span>
                <span className="cc-best-val">{fmtTime(outcome.elapsed)}</span>
              </div>
              <div className="cc-best-item">
                <span>KOs</span>
                <span className="cc-best-val">{outcome.elims}</span>
              </div>
            </div>

            <button type="button" className="cc-btn cc-btn--primary" onClick={startRun}>
              <RotateCcw size={17} />
              <span>Play Again</span>
            </button>
            <button type="button" className="cc-btn cc-btn--secondary" onClick={handleExit}>
              <Home size={17} />
              <span>Home</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
