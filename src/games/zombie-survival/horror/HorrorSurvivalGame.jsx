import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTelegramBackButton } from '../../../hooks/useTelegramBackButton.js';
import { startGameSession, submitGameSession } from '../../../services/gamePlatformClient.js';
import { useRewards } from '../../../context/RewardContext.jsx';
import { apiRequest } from '../../../services/api.js';
import {
  enterLandscapeFullscreen,
  isViewportLandscape,
  readSafeViewportMetrics,
  restorePortraitAndViewport,
} from '../telegramDisplay.js';
import {
  creditLevelDiamond,
  loadZombieSave,
  recordZombieLevelComplete,
  updateZombieAudioSettings,
} from '../storage.js';
import { BG_FILE_MAP, BOMB_LEVEL_REWARD } from './horrorConfig.js';
import {
  getHorrorImageUrl,
  preloadHorrorAssets,
  resetHorrorPreloadCache,
} from './horrorAssets.js';
import { horrorAudio } from './horrorAudio.js';
import { V2_LEVEL_LIST, V2_VIEW_H } from './horrorV2Levels.js';
import {
  beginBombAimV2,
  cancelBombAimV2,
  createV2Simulation,
  interactV2,
  releaseBombThrowV2,
  stepV2Simulation,
  submitCodeLockV2,
} from './horrorV2Engine.js';
import { renderV2Scene } from './horrorV2Renderer.js';
import { DiamondIcon } from '../../../components/art/DiamondIcon.jsx';
import './horrorGame.css';

const JOY_RADIUS = 38;

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function HorrorSurvivalGame() {
  const nav = useNavigate();
  const { syncServerBalance } = useRewards();

  // 'rotate' | 'loading' | 'error' | 'story' | 'playing' | 'paused' | 'levels' | 'won'
  const [phase, setPhase] = useState('rotate');
  const [isLandscape, setIsLandscape] = useState(() => isViewportLandscape());
  const [loadPct, setLoadPct] = useState(0);
  const [loadErr, setLoadErr] = useState(0);
  const [assetsReady, setAssetsReady] = useState(false);

  const [save, setSave] = useState(() => loadZombieSave());
  const [levelNum, setLevelNum] = useState(1);
  const [storyChars, setStoryChars] = useState(0);

  const [hud, setHud] = useState({
    hp: 100,
    maxHp: 100,
    bombs: 2,
    aimMode: false,
    section: 1,
    progressPct: 0,
    elapsedSec: 0,
    nearInteract: null,
    banner: '',
    scare: '',
    hint: '',
    hasFuse: false,
    radioParts: 0,
    codeLockOpen: false,
    codeLockWrong: false,
  });
  const [codeDigits, setCodeDigits] = useState([0, 0, 0]);
  const [outcome, setOutcome] = useState({
    timeSec: 0,
    bestTimeSec: 0,
    stars: 1,
    noDeath: false,
    secretFound: false,
    kills: 0,
    bombReward: 0,
    diamondReward: 0,
  });

  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const [jumpActive, setJumpActive] = useState(false);
  const [diamondPop, setDiamondPop] = useState(false);
  const [claimNotice, setClaimNotice] = useState('');

  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const simRef = useRef(null);
  const phaseRef = useRef(phase);
  const rafRef = useRef(0);
  const lastMsRef = useRef(0);
  const hudSyncRef = useRef(0);
  const claimNoticeTimerRef = useRef(0);
  const joyPidRef = useRef(null);
  const joyCenterRef = useRef({ x: 0, y: 0 });
  const sessionIdRef = useRef('');
  const pendingClaimsRef = useRef([]);
  const inputRef = useRef({ moveX: 0, moveY: 0, jumpHeld: false, jumpPressed: false });
  const keysRef = useRef(new Set());

  phaseRef.current = phase;

  const activeMeta = V2_LEVEL_LIST[Math.max(0, Math.min(V2_LEVEL_LIST.length - 1, levelNum - 1))];

  useEffect(() => {
    horrorAudio.setMusicEnabled(save.music);
    horrorAudio.setSfxEnabled(save.soundEffects);
  }, [save.music, save.soundEffects]);

  const recalcViewport = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const m = readSafeViewportMetrics();
    const s = root.style;
    s.setProperty('--hg-left', `${m.left}px`);
    s.setProperty('--hg-top', `${m.top}px`);
    s.setProperty('--hg-w', `${m.width}px`);
    s.setProperty('--hg-h', `${m.height}px`);
    s.setProperty('--hg-safe-top', `${m.safeTop}px`);
    s.setProperty('--hg-safe-right', `${m.safeRight}px`);
    s.setProperty('--hg-safe-bottom', `${m.safeBottom}px`);
    s.setProperty('--hg-safe-left', `${m.safeLeft}px`);
  }, []);

  useLayoutEffect(() => {
    recalcViewport();
  }, [phase, recalcViewport]);

  useEffect(() => {
    const sync = () => {
      setIsLandscape(isViewportLandscape());
      recalcViewport();
    };
    const onHidden = () => {
      if (document.hidden) {
        horrorAudio.pauseMusic();
        if (phaseRef.current === 'playing') {
          if (simRef.current) cancelBombAimV2(simRef.current);
          setPhase('paused');
        }
      }
    };
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    window.addEventListener('fullscreenchange', sync);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      window.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [recalcViewport]);

  const resetInputState = useCallback(() => {
    joyPidRef.current = null;
    keysRef.current.clear();
    inputRef.current = { moveX: 0, moveY: 0, jumpHeld: false, jumpPressed: false };
    setJoyKnob({ x: 0, y: 0 });
    setJumpActive(false);
  }, []);

  useEffect(() => {
    const onGlobalReset = () => resetInputState();
    window.addEventListener('blur', onGlobalReset);
    window.addEventListener('pointercancel', onGlobalReset);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (claimNoticeTimerRef.current) clearTimeout(claimNoticeTimerRef.current);
      window.removeEventListener('blur', onGlobalReset);
      window.removeEventListener('pointercancel', onGlobalReset);
      horrorAudio.dispose();
      restorePortraitAndViewport();
    };
  }, [resetInputState]);

  // Always clear stuck joystick/pointer state when leaving 'playing' (e.g. victory/pause/story)
  useEffect(() => {
    if (phase !== 'playing') {
      resetInputState();
    }
  }, [phase, resetInputState]);

  const loadAssets = useCallback((isRetry = false) => {
    if (isRetry) resetHorrorPreloadCache();
    setLoadPct(0);
    setAssetsReady(false);
    preloadHorrorAssets((pct) => setLoadPct(pct)).then((res) => {
      setLoadPct(100);
      setLoadErr(res?.failedKeys?.length || 0);
      setAssetsReady(true);
      if (!res?.ok) setPhase('error');
    });
  }, []);

  useEffect(() => {
    loadAssets(false);
  }, [loadAssets]);

  useEffect(() => {
    if (phase === 'rotate' && isLandscape) {
      enterLandscapeFullscreen();
      setPhase('loading');
    } else if (phase === 'loading' && assetsReady && loadErr === 0) {
      // ALWAYS open the new Level 1 (L1 v3), regardless of saved unlockedLevel (diamonds/stars/settings untouched!)
      setLevelNum(1);
      setStoryChars(0);
      const id = setTimeout(() => setPhase('story'), 260);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [phase, isLandscape, assetsReady, loadErr]);

  useEffect(() => {
    if (phase !== 'story') return undefined;
    const full = `${activeMeta.name} — ${activeMeta.story}`;
    if (storyChars >= full.length) return undefined;
    const id = setTimeout(() => setStoryChars((c) => c + 2), 26);
    return () => clearTimeout(id);
  }, [phase, storyChars, activeMeta.name, activeMeta.story]);

  const startLevel = useCallback((num, overrideBombs) => {
    const safeNum = Math.max(1, Math.min(15, Number(num) || 1));
    const curSave = loadZombieSave();
    const startBombs = Number.isFinite(overrideBombs)
      ? overrideBombs
      : Math.max(0, Number(curSave.bombs ?? 2));
    const rect = rootRef.current?.getBoundingClientRect();
    const aspect = rect && rect.height > 0 ? rect.width / rect.height : 2;
    const viewW = Math.max(480, Math.round(V2_VIEW_H * aspect));

    simRef.current = createV2Simulation(safeNum, { startBombs, viewWidth: viewW });
    resetInputState();
    setLevelNum(safeNum);
    setCodeDigits([0, 0, 0]);
    setHud((h) => ({
      ...h,
      aimMode: false,
      codeLockOpen: false,
      codeLockWrong: false,
      nearInteract: null,
      banner: '',
      scare: '',
      hint: '',
    }));
    lastMsRef.current = performance.now();

    sessionIdRef.current = '';
    startGameSession({ gameId: 'tiny_kingdom', level: safeNum, mode: 'horror_v2' })
      .then((res) => {
        if (res?.sessionId) sessionIdRef.current = res.sessionId;
      })
      .catch(() => {});
    setPhase('playing');
    horrorAudio.startMusic();
  }, [resetInputState]);

  const openStory = useCallback((num) => {
    resetInputState();
    horrorAudio.unlock();
    horrorAudio.playClick();
    setLevelNum(Math.max(1, Math.min(15, Number(num) || 1)));
    setStoryChars(0);
    setPhase('story');
  }, [resetInputState]);

  const performExit = useCallback(() => {
    resetInputState();
    horrorAudio.pauseMusic();
    restorePortraitAndViewport();
    nav('/games', { replace: true });
  }, [nav, resetInputState]);

  const handleBackButton = useCallback(() => {
    if (phase === 'playing') {
      resetInputState();
      horrorAudio.pauseMusic();
      setPhase('paused');
    } else if (phase === 'paused' || phase === 'levels') {
      resetInputState();
      setPhase('playing');
      horrorAudio.startMusic();
    } else {
      performExit();
    }
  }, [performExit, phase, resetInputState]);

  useTelegramBackButton(true, handleBackButton);

  // Main 60 FPS loop
  useEffect(() => {
    const tick = (nowMs) => {
      const sim = simRef.current;
      const canvas = canvasRef.current;
      const root = rootRef.current;

      if (sim && canvas && root) {
        const dtRaw = lastMsRef.current ? Math.min(0.05, (nowMs - lastMsRef.current) / 1000) : 0.016;
        lastMsRef.current = nowMs;

        const rect = root.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.max(1, Math.round(rect.width * dpr));
        const targetH = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const scale = targetH / V2_VIEW_H;
        const viewW = targetW / scale;
        sim.viewWidth = viewW;

        if (phaseRef.current === 'playing') {
          stepV2Simulation(sim, dtRaw, inputRef.current);
          inputRef.current.jumpPressed = false;

          while (sim.events.length > 0) {
            const ev = sim.events.shift();
            if (ev.type === 'click') horrorAudio.playClick();
            else if (ev.type === 'double_jump') horrorAudio.playDoubleJump();
            else if (ev.type === 'hero_hurt') {
              if (ev.amount > 0) horrorAudio.playZombieDamage();
              else horrorAudio.playDistantGroan();
            }
            else if (ev.type === 'bomb_explode') horrorAudio.playExplosion();
            else if (ev.type === 'powerup') horrorAudio.playPowerup();
            else if (ev.type === 'diamond_collect') {
              horrorAudio.playPowerup();
              const dRes = creditLevelDiamond(sim.levelNum, ev.diamondId);
              setSave(dRes.save);
              setDiamondPop(true);
              setTimeout(() => setDiamondPop(false), 620);
              const payload = {
                sessionId: sessionIdRef.current,
                levelNum: sim.levelNum,
                diamondId: ev.diamondId,
              };
              const attemptClaim = (retriesLeft = 2) => {
                if (!payload.sessionId) return;
                apiRequest('/api/games/zombie/claim-diamond', {
                  method: 'POST',
                  body: payload,
                })
                  .then((res) => {
                    if (res?.ok && res.balance !== undefined) {
                      syncServerBalance(res.balance, { balanceUnits: res.balanceUnits, refreshHistory: true });
                    }
                  })
                  .catch((err) => {
                    const code = err?.code || '';
                    if (code === 'DAILY_CAP_REACHED') {
                      setClaimNotice(
                        err?.message || 'Daily Zombie Survival limit (12 diamonds) reached. Come back tomorrow!'
                      );
                      if (claimNoticeTimerRef.current) clearTimeout(claimNoticeTimerRef.current);
                      claimNoticeTimerRef.current = setTimeout(() => setClaimNotice(''), 4500);
                      return;
                    }
                    if (err?.status >= 400 && err?.status < 500 && err?.status !== 429) {
                      return;
                    }
                    if (retriesLeft > 0) {
                      pendingClaimsRef.current.push(payload);
                      setTimeout(() => attemptClaim(retriesLeft - 1), 2500);
                    }
                  });
              };
              attemptClaim();
            }
            else if (ev.type === 'victory') {
              if (sessionIdRef.current) {
                submitGameSession({
                  sessionId: sessionIdRef.current,
                  gameId: 'tiny_kingdom',
                  level: sim.levelNum,
                  mode: 'horror_v2',
                  result: 'win',
                  townHealthPct: Math.max(1, Math.min(100, Math.round((sim.hero.hp / sim.hero.maxHp) * 100))),
                  ordinaryKills: sim.kills || 0,
                  isBoss: sim.levelNum === 15,
                  durationMs: Math.round((sim.elapsedSec || 0) * 1000),
                }).catch(() => {});
              }
              const noDeath = sim.deaths === 0;
              const secretFound = Boolean(sim.secretFound);
              const stars = 1 + (noDeath ? 1 : 0) + (secretFound ? 1 : 0);
              const res = recordZombieLevelComplete(
                sim.levelNum,
                stars,
                sim.elapsedSec,
                0,
                {
                  elapsedSec: sim.elapsedSec,
                  diamonds: sim.level.diamonds,
                  bombReward: BOMB_LEVEL_REWARD,
                  remainingBombs: sim.bombs,
                }
              );
              setSave(res.save);
              setOutcome({
                timeSec: sim.elapsedSec,
                bestTimeSec: res.save.bestFinishTimeByLevel?.[String(sim.levelNum)] || sim.elapsedSec,
                stars,
                noDeath,
                secretFound,
                kills: sim.kills,
                bombReward: res.bombReward,
                diamondReward: res.diamondReward,
              });
              setPhase('won');
            }
          }
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.setTransform(scale, 0, 0, scale, 0, 0);
          renderV2Scene(ctx, sim, viewW, nowMs);
          ctx.restore();
        }

        if (nowMs - hudSyncRef.current > 90) {
          hudSyncRef.current = nowMs;
          setHud({
            hp: Math.ceil(sim.hero.hp),
            maxHp: sim.hero.maxHp,
            bombs: sim.bombs,
            aimMode: sim.aimMode,
            section: sim.activeSection,
            progressPct: Math.min(100, Math.round((sim.hero.x / sim.level.exitX) * 100)),
            elapsedSec: sim.elapsedSec,
            nearInteract: sim.nearInteract,
            banner: sim.bannerLife > 0 ? sim.bannerText : '',
            scare: sim.scareLife > 0 ? sim.scareText : '',
            hint: sim.activeHint,
            hasFuse: sim.hasFuse,
            radioParts: sim.radioParts,
            codeLockOpen: Boolean(sim.codeLock?.modalOpen),
            codeLockWrong: Boolean(sim.codeLock?.wrongFlash > 0),
          });
        }
      } else {
        lastMsRef.current = nowMs;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Keyboard fallback (NO attack keys! Only move, jump, E interact, hold B bomb, Esc cancel)
  useEffect(() => {
    const syncKeys = () => {
      const k = keysRef.current;
      const right = k.has('ArrowRight') || k.has('KeyD');
      const left = k.has('ArrowLeft') || k.has('KeyA');
      const up = k.has('ArrowUp') || k.has('KeyW');
      const down = k.has('ArrowDown') || k.has('KeyS');
      if (joyPidRef.current === null) {
        inputRef.current.moveX = (right ? 1 : 0) - (left ? 1 : 0);
        inputRef.current.moveY = (down ? 1 : 0) - (up ? 1 : 0);
      }
      inputRef.current.jumpHeld = k.has('Space') || up;
    };
    const onDown = (e) => {
      if (phaseRef.current === 'story' && (e.code === 'Space' || e.code === 'Enter')) {
        startLevel(levelNum);
        return;
      }
      if (phaseRef.current !== 'playing') return;
      horrorAudio.unlock();
      const sim = simRef.current;
      if (e.code === 'KeyB' && !e.repeat) {
        if (sim) {
          if (sim.aimMode) releaseBombThrowV2(sim);
          else beginBombAimV2(sim);
        }
        return;
      }
      if ((e.code === 'KeyE' || e.code === 'KeyH') && !e.repeat) {
        if (sim) interactV2(sim);
        return;
      }
      if (e.code === 'Escape') {
        if (sim?.aimMode) cancelBombAimV2(sim);
        else if (sim?.codeLock?.modalOpen) sim.codeLock.modalOpen = false;
        else {
          horrorAudio.pauseMusic();
          setPhase('paused');
        }
        return;
      }
      if ((e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) {
        inputRef.current.jumpPressed = true;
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
  }, [levelNum, startLevel]);

  // Joystick (simultaneous multi-touch with BOMB/JUMP)
  const onJoyDown = (e) => {
    horrorAudio.unlock();
    if (joyPidRef.current !== null) return;
    joyPidRef.current = e.pointerId;
    const r = e.currentTarget.getBoundingClientRect();
    joyCenterRef.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    onJoyMove(e);
  };
  const onJoyMove = (e) => {
    if (joyPidRef.current !== e.pointerId) return;
    const dx = e.clientX - joyCenterRef.current.x;
    const dy = e.clientY - joyCenterRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(JOY_RADIUS, dist);
    const nx = dist > 1 ? (dx / dist) * (clamped / JOY_RADIUS) : 0;
    const ny = dist > 1 ? (dy / dist) * (clamped / JOY_RADIUS) : 0;
    inputRef.current.moveX = nx;
    inputRef.current.moveY = ny;
    setJoyKnob({ x: nx * JOY_RADIUS * 0.72, y: ny * JOY_RADIUS * 0.72 });
  };
  const onJoyUp = (e) => {
    if (joyPidRef.current !== e.pointerId) return;
    joyPidRef.current = null;
    inputRef.current.moveX = 0;
    inputRef.current.moveY = 0;
    setJoyKnob({ x: 0, y: 0 });
  };

  // TAP-to-aim / TAP-to-throw BOMB control (replaces hold-to-release)
  const onBombTap = (e) => {
    e.stopPropagation();
    horrorAudio.unlock();
    const sim = simRef.current;
    if (!sim || sim.activeBomb) return;
    if (sim.aimMode) {
      releaseBombThrowV2(sim);
    } else if (sim.bombs > 0) {
      beginBombAimV2(sim);
    }
  };
  const onBombCancelTap = (e) => {
    e.stopPropagation();
    horrorAudio.unlock();
    if (simRef.current) cancelBombAimV2(simRef.current);
  };

  const levelDiamondsCount = Math.min(
    4,
    (save.collectedDiamondsByLevel?.[String(levelNum)] || []).length
  );

  const bombIconUrl = getHorrorImageUrl('bomb.png');
  const fullStory = `${activeMeta.name} — ${activeMeta.story}`;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));

  return (
    <div ref={rootRef} className="hg-root" onPointerDown={() => horrorAudio.unlock()}>
      {phase === 'rotate' && (
        <div className="hg-center-screen">
          <div className="hg-rotate-icon">📱</div>
          <h1 className="hg-title">Rotate your screen</h1>
          <p className="hg-sub">Turn sideways to play Zombie Survival in landscape.</p>
          <button type="button" className="hg-btn hg-btn--ghost" onClick={performExit}>Exit</button>
        </div>
      )}

      {phase === 'loading' && (
        <div className="hg-center-screen" role="status">
          <div className="hg-spinner" />
          <div className="hg-load-bar"><div className="hg-load-fill" style={{ width: `${loadPct}%` }} /></div>
          <div className="hg-load-txt">Loading assets... {loadPct}%</div>
        </div>
      )}

      {phase === 'error' && (
        <div className="hg-center-screen">
          <h2 className="hg-title">Asset Load Failed</h2>
          <p className="hg-sub">{loadErr} file(s) failed to load.</p>
          <button type="button" className="hg-btn hg-btn--primary" onClick={() => { setPhase('loading'); loadAssets(true); }}>Retry</button>
          <button type="button" className="hg-btn hg-btn--ghost" onClick={performExit}>Exit</button>
        </div>
      )}

      {phase === 'story' && (
        <div
          className="hg-story-screen"
          style={{
            backgroundImage: `linear-gradient(rgba(6,8,15,0.72), rgba(6,8,15,0.88)), url("${getHorrorImageUrl(`bg/${BG_FILE_MAP[activeMeta.bgKey]}`)}")`,
          }}
          onClick={() => { horrorAudio.unlock(); horrorAudio.playClick(); startLevel(levelNum); }}
        >
          <div className="hg-story-card">
            <div className="hg-story-badge">LEVEL {activeMeta.level} · L{activeMeta.level} v3</div>
            <h2 className="hg-story-title">{activeMeta.name}</h2>
            <p className="hg-story-text">{fullStory.slice(0, storyChars)}</p>
            <div className="hg-story-hint">Tap anywhere to start</div>
          </div>
        </div>
      )}

      {(phase === 'playing' || phase === 'paused' || phase === 'levels' || phase === 'won') && (
        <div className="hg-stage">
          <canvas ref={canvasRef} className="hg-canvas" />

          {/* Clean Start-to-End HUD (NO waves, NO wave timers!) */}
          <div className="hg-hud">
            <div className="hg-hud-left">
              <div className={`hg-hp-bar ${hpPct < 30 ? 'hg-hp-bar--low' : ''}`}>
                <div className="hg-hp-fill" style={{ width: `${hpPct}%` }} />
                <span className="hg-hp-txt">{hud.hp}</span>
              </div>
              <div className="hg-chip">L{levelNum} v3</div>
              {hud.hasFuse && <div className="hg-chip hg-chip--obj">FUSE</div>}
              {levelNum === 2 && <div className="hg-chip hg-chip--obj">Parts {hud.radioParts}/3</div>}
            </div>

            <div className="hg-hud-center">
              <div className="hg-timer">{hud.progressPct}%</div>
              <div className="hg-chip">{formatClock(hud.elapsedSec)}</div>
            </div>

            <div className="hg-hud-right">
              <div className={`hg-chip hg-chip--dia ${diamondPop ? 'hg-dia-pop' : ''}`}>
                <DiamondIcon size={15} /> Diamonds {levelDiamondsCount}/4
              </div>
              <div className="hg-chip hg-chip--bomb">
                {bombIconUrl && <img src={bombIconUrl} alt="" className="hg-chip-ico" />} {hud.bombs}
              </div>
              <button
                type="button"
                className="hg-icon-btn"
                aria-label="Pause"
                onClick={() => {
                  resetInputState();
                  horrorAudio.playClick();
                  horrorAudio.pauseMusic();
                  setPhase('paused');
                }}
              >
                ❚❚
              </button>
            </div>
          </div>

          {phase === 'playing' && claimNotice && (
            <div className="hg-tut-pill" role="alert" style={{ borderColor: '#ef4444', color: '#fecaca' }}>
              {claimNotice}
            </div>
          )}
          {phase === 'playing' && !claimNotice && hud.banner && <div className="hg-wave-banner">{hud.banner}</div>}
          {phase === 'playing' && !claimNotice && hud.scare && <div className="hg-tut-pill">{hud.scare}</div>}
          {phase === 'playing' && !claimNotice && !hud.scare && hud.hint && <div className="hg-tut-pill">Hint: {hud.hint}</div>}

          {/* Controls: Joystick left | Hold-to-aim BOMB above JUMP right | NO attack button */}
          {phase === 'playing' && !hud.codeLockOpen && (
            <>
              <div
                className="hg-joystick"
                onPointerDown={onJoyDown}
                onPointerMove={onJoyMove}
                onPointerUp={onJoyUp}
                onPointerCancel={onJoyUp}
                role="presentation"
              >
                <div
                  className={`hg-joy-knob ${hud.aimMode ? 'hg-joy-knob--aim' : ''}`}
                  style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                />
              </div>

              <div className="hg-actions">
                {hud.aimMode && (
                  <button
                    type="button"
                    className="hg-cancel-btn"
                    aria-label="Cancel bomb aim"
                    onPointerDown={onBombCancelTap}
                  >
                    ✕
                  </button>
                )}

                {/* TAP once to aim, TAP again to throw */}
                <button
                  type="button"
                  className={`hg-bomb-btn ${hud.aimMode ? 'hg-bomb-btn--aim' : ''} ${hud.bombs <= 0 ? 'hg-bomb-btn--empty' : ''}`}
                  aria-label={hud.aimMode ? 'Throw bomb' : 'Aim bomb'}
                  disabled={hud.bombs <= 0 && !hud.aimMode}
                  onPointerDown={onBombTap}
                >
                  {bombIconUrl && <img src={bombIconUrl} alt="" className="hg-bomb-ico" />}
                  <span className="hg-bomb-badge">{hud.bombs}</span>
                </button>

                <div className="hg-bottom-row">
                  {hud.nearInteract && (
                    <button
                      type="button"
                      className="hg-attack-btn"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        horrorAudio.unlock();
                        if (simRef.current) interactV2(simRef.current);
                      }}
                      style={{ width: 'auto', padding: '0 12px', borderRadius: 999, fontSize: 10 }}
                    >
                      {hud.nearInteract.label}
                    </button>
                  )}

                  <button
                    type="button"
                    className={`hg-jump-btn ${jumpActive ? 'active' : ''}`}
                    aria-label="Jump"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      horrorAudio.unlock();
                      inputRef.current.jumpPressed = true;
                      inputRef.current.jumpHeld = true;
                      setJumpActive(true);
                    }}
                    onPointerUp={() => { inputRef.current.jumpHeld = false; setJumpActive(false); }}
                    onPointerCancel={() => { inputRef.current.jumpHeld = false; setJumpActive(false); }}
                  >
                    JUMP
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Compact dark-glass puzzle / code box (~35% width, near top, red accent, pauses danger) */}
          {phase === 'playing' && hud.codeLockOpen && (
            <div className="hg-puzzle-glass">
              <div className="hg-puzzle-title">CODE LOCK</div>
              <div className="hg-puzzle-sub">🪦 Grave · 🟥 Window · 💡 Lamp</div>
              <div className="hg-code-row">
                {['🪦', '🟥', '💡'].map((icon, idx) => (
                  <div key={icon} className="hg-code-col">
                    <span>{icon}</span>
                    <button type="button" onClick={() => setCodeDigits((d) => d.map((v, i) => (i === idx ? (v + 1) % 10 : v)))}>+</button>
                    <strong>{codeDigits[idx]}</strong>
                    <button type="button" onClick={() => setCodeDigits((d) => d.map((v, i) => (i === idx ? (v + 9) % 10 : v)))}>−</button>
                  </div>
                ))}
              </div>
              {hud.codeLockWrong && <div className="hg-puzzle-err">Wrong code</div>}
              <div className="hg-puzzle-btns">
                <button type="button" className="hg-pz-ok" onClick={() => simRef.current && submitCodeLockV2(simRef.current, codeDigits)}>UNLOCK</button>
                <button type="button" className="hg-pz-cancel" onClick={() => { if (simRef.current?.codeLock) simRef.current.codeLock.modalOpen = false; }}>CLOSE</button>
              </div>
            </div>
          )}

          {phase === 'paused' && (
            <div className="hg-overlay">
              <div className="hg-modal">
                <h2>Paused</h2>
                <div className="hg-toggle-row">
                  <button type="button" className="hg-chip-btn" onClick={() => { horrorAudio.playClick(); setSave(updateZombieAudioSettings({ music: !save.music })); }}>Music: {save.music ? 'ON' : 'OFF'}</button>
                  <button type="button" className="hg-chip-btn" onClick={() => { horrorAudio.playClick(); setSave(updateZombieAudioSettings({ soundEffects: !save.soundEffects })); }}>SFX: {save.soundEffects ? 'ON' : 'OFF'}</button>
                </div>
                <button type="button" className="hg-btn hg-btn--primary" onClick={() => { horrorAudio.playClick(); horrorAudio.startMusic(); setPhase('playing'); }}>Resume</button>
                <button type="button" className="hg-btn hg-btn--ghost" onClick={() => { horrorAudio.playClick(); startLevel(levelNum, simRef.current?.startBombsForRetry ?? save.bombs); }}>Restart Level</button>
                <button type="button" className="hg-btn hg-btn--ghost" onClick={() => { horrorAudio.playClick(); setPhase('levels'); }}>Levels (15)</button>
                <button type="button" className="hg-btn hg-btn--ghost" onClick={performExit}>Exit</button>
              </div>
            </div>
          )}

          {phase === 'levels' && (
            <div className="hg-overlay">
              <div className="hg-levels-modal">
                <div className="hg-levels-head">
                  <h2>Campaign (15 Levels)</h2>
                  <button type="button" className="hg-icon-btn" onClick={() => setPhase('paused')}>✕</button>
                </div>
                <div className="hg-levels-grid">
                  {V2_LEVEL_LIST.map((lv) => {
                    const playable = lv.built && lv.level <= Math.max(1, save.unlockedLevel || 1);
                    return (
                      <button
                        key={lv.level}
                        type="button"
                        disabled={!playable}
                        className={`hg-level-card ${playable ? '' : 'locked'}`}
                        style={{
                          backgroundImage: `linear-gradient(rgba(8,10,18,0.45), rgba(8,10,18,0.92)), url("${getHorrorImageUrl(`bg/${BG_FILE_MAP[lv.bgKey]}`)}")`,
                        }}
                        onClick={() => openStory(lv.level)}
                      >
                        <span className="hg-lv-num">{lv.level}</span>
                        <span className="hg-lv-name">{lv.name}</span>
                        <span className="hg-lv-meta">{lv.built ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><DiamondIcon size={11} /> {lv.diamonds}</span> : 'Soon'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {phase === 'won' && (
            <div className="hg-overlay">
              <div className="hg-modal">
                <h2>Level {levelNum} Complete!</h2>
                <div className="hg-stars-row" aria-label={`${outcome.stars} of 3 stars`}>
                  {[1, 2, 3].map((s) => (
                    <span key={s} style={{ color: s <= outcome.stars ? '#facc15' : '#334155', fontSize: 26 }}>★</span>
                  ))}
                </div>
                <div className="hg-star-tags">
                  <span>✓ Finish</span>
                  <span style={{ opacity: outcome.noDeath ? 1 : 0.45 }}>{outcome.noDeath ? '✓' : '○'} No Death</span>
                  <span style={{ opacity: outcome.secretFound ? 1 : 0.45 }}>{outcome.secretFound ? '✓' : '○'} Secret</span>
                </div>
                <div className="hg-stats-grid">
                  <div>Time: <b>{formatClock(outcome.timeSec)}</b></div>
                  <div>Best: <b>{formatClock(outcome.bestTimeSec)}</b></div>
                  <div>Bombs: <b>+{outcome.bombReward}</b></div>
                  <div>Diamonds: <b style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>{levelDiamondsCount}/4 <DiamondIcon size={13} /></b></div>
                </div>
                {levelNum < 15 && <button type="button" className="hg-btn hg-btn--primary" onClick={() => openStory(levelNum + 1)}>Next Level (L{levelNum + 1})</button>}
                <button type="button" className="hg-btn hg-btn--ghost" onClick={() => startLevel(levelNum)}>Quick Retry</button>
                <button type="button" className="hg-btn hg-btn--ghost" onClick={() => setPhase('levels')}>Levels</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
