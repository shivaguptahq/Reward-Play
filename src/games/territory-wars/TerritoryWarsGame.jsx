import { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, Play, Shield, Star, Video, Zap } from 'lucide-react';
import { useRewards } from '../../context/RewardContext.jsx';
import { audioManager } from '../../services/audioManager.js';
import { adManager } from '../../services/adManager.js';
import {
  claimAdDoubleBonus,
  fetchLobbyState,
  startGameSession,
  submitGameSession,
} from '../../services/gamePlatformClient.js';
import { MasterGameArtwork } from '../../components/art/MasterGameArt.jsx';
import { GameResultModal, GameShell } from '../../components/games/index.js';
import { Button, Card, Tabs, Toast } from '../../components/ui/index.js';
import { ARENAS, TerritorySimulation } from './simulation.js';
import { TerritoryRenderer } from './renderer.js';
import './territoryWars.css';

const TUTORIAL_STEPS = [
  'Swipe anywhere (or use Arrow keys / WASD) to steer out of your base and draw a glowing trail.',
  'Loop back into your colored zone to capture the trail and everything enclosed inside! Stay inside at first for quick captures.',
  'Slice across a rival’s exposed trail to eliminate them—never cross your own trail!',
];

export default function TerritoryWarsGame() {
  const { syncServerBalance } = useRewards();
  const [phase, setPhase] = useState('home'); // home | playing
  const [mode, setMode] = useState('classic');
  const [arenaId, setArenaId] = useState('neon_city');
  const [controlMode, setControlMode] = useState('swipe');
  const [paused, setPaused] = useState(false);
  const [shieldPreGame, setShieldPreGame] = useState(false);
  const [lobbyInfo, setLobbyInfo] = useState(null);
  const [toast, setToast] = useState('');

  // Live HUD reactive snapshot (updated ~6Hz, never 60Hz!)
  const [hud, setHud] = useState({
    pct: 0.4,
    timeLeft: 180,
    rank: 1,
    totalPlayers: 6,
    elims: 0,
    dashReady: true,
    banner: '',
    rankings: [],
  });

  // Result state
  const [sessionId, setSessionId] = useState('');
  const [resultOpen, setResultOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [resultData, setResultData] = useState(null);
  const [lastSummary, setLastSummary] = useState(null);
  const [adDoubling, setAdDoubling] = useState(false);
  const [alreadyDoubled, setAlreadyDoubled] = useState(false);

  const canvasRef = useRef(null);
  const minimapRef = useRef(null);
  const simRef = useRef(null);
  const rendererRef = useRef(null);
  const rafRef = useRef(null);
  const pausedRef = useRef(false);
  const pointerStartRef = useRef(null);
  const lastHbRef = useRef(0);
  const lastCountdownSecRef = useRef(-1);
  const joyOffsetRef = useRef({ x: 0, y: 0 });
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  pausedRef.current = paused;

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  }, []);

  const refreshLobby = useCallback(async () => {
    try {
      const data = await fetchLobbyState();
      setLobbyInfo(data);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    refreshLobby();
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audioManager.stopMusic();
    };
  }, [refreshLobby]);

  const settleMatch = useCallback(
    async (sid, summary, chosenMode) => {
      audioManager.stopMusic();
      setVerifying(true);
      setVerifyError('');
      setLastSummary(summary);
      setResultOpen(true);

      try {
        const res = await submitGameSession({
          sessionId: sid,
          gameId: 'territory_wars',
          level: 1,
          mode: chosenMode,
          ...summary,
          boosted: shieldPreGame,
        });
        setResultData(res);
        setVerifying(false);
        if (res.balance !== undefined && res.balance !== null) {
          await syncServerBalance(res.balance, {
            balanceUnits: res.balanceUnits,
            refreshHistory: true,
          });
        }
        audioManager.play(summary.result === 'win' ? 'victory' : 'defeat');
        if (res.isNewRecord) {
          setTimeout(() => audioManager.play('newRecord'), 450);
        }
        refreshLobby();
      } catch (err) {
        setVerifying(false);
        setVerifyError(err?.message || 'Unable to verify match reward.');
      }
    },
    [refreshLobby, shieldPreGame, syncServerBalance]
  );

  const startMatch = async (chosenMode = mode) => {
    audioManager.unlockFromGesture();
    audioManager.play('levelStart');
    setMode(chosenMode);
    setResultOpen(false);
    setResultData(null);
    setAlreadyDoubled(false);
    setVerifyError('');

    let sid = `tw_local_${Date.now()}`;
    let seed = `${Date.now()}`;
    try {
      const startRes = await startGameSession({
        gameId: 'territory_wars',
        level: 1,
        mode: chosenMode,
        adPreGameUsed: shieldPreGame && chosenMode === 'practice',
      });
      sid = startRes.sessionId;
      seed = startRes.seed || seed;
    } catch (err) {
      showToast(err?.message || 'Starting in offline practice check.');
    }

    setSessionId(sid);
    simRef.current = new TerritorySimulation({
      mode: chosenMode,
      arenaId,
      startShield: shieldPreGame && chosenMode === 'practice',
      seed,
    });
    rendererRef.current = new TerritoryRenderer();
    setShieldPreGame(false);
    setPaused(false);
    setPhase('playing');
    audioManager.startMusic('territory_wars');
  };

  // Main 60 FPS requestAnimationFrame loop cleanly decoupled from React state
  useEffect(() => {
    if (phase !== 'playing') return undefined;

    let lastTs = performance.now();
    let hudAccum = 0;

    const tick = (nowTs) => {
      const dt = Math.min(50, Math.max(0, nowTs - lastTs));
      lastTs = nowTs;

      const sim = simRef.current;
      const renderer = rendererRef.current;
      const canvas = canvasRef.current;

      if (sim && renderer && canvas) {
        if (!pausedRef.current && !sim.finished) {
          sim.step(dt);

          // Consume sound & banner cues
          while (sim.events.length > 0) {
            const ev = sim.events.shift();
            if (ev.type === 'move') audioManager.play('movePulse');
            else if (ev.type === 'capture') audioManager.play('captureWhoosh', { cells: ev.cells });
            else if (ev.type === 'powerup') {
              audioManager.play('powerup');
              setHud((h) => ({ ...h, banner: ev.label }));
            } else if (ev.type === 'powerupSpawn') {
              setHud((h) => ({ ...h, banner: ev.label }));
            } else if (ev.type === 'elim') {
              audioManager.play('elimPop');
              setHud((h) => ({ ...h, banner: ev.label }));
            } else if (ev.type === 'danger' && nowTs - lastHbRef.current > 650) {
              lastHbRef.current = nowTs;
              audioManager.play('heartbeat');
            }
          }

          if (sim.mode !== 'practice') {
            const secLeft = Math.max(0, Math.ceil((sim.durationLimitMs - sim.elapsedMs) / 1000));
            if (secLeft <= 10 && secLeft > 0 && secLeft !== lastCountdownSecRef.current) {
              lastCountdownSecRef.current = secLeft;
              audioManager.play('countdownTick', { urgent: secLeft <= 3 });
            }
          }

          if (sim.finished) {
            const summary = sim.getSummary();
            settleMatch(sessionId, summary, sim.mode);
          }
        }

        // Resize canvas safely for DPR up to 2
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.max(300, Math.floor(rect.width * dpr));
        const targetH = Math.max(300, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.scale(dpr, dpr);
        const mmCtx = minimapRef.current ? minimapRef.current.getContext('2d') : null;
        renderer.render(ctx, sim, rect.width, rect.height, mmCtx);
        ctx.restore();

        hudAccum += dt;
        if (hudAccum >= 180) {
          hudAccum = 0;
          const rankings = sim.getRankings();
          const myRow = rankings.find((r) => r.id === 1);
          const human = sim.players[0];
          setHud((h) => ({
            ...h,
            pct: myRow?.pct || 0,
            rank: myRow?.rank || rankings.length,
            totalPlayers: rankings.filter((r) => r.alive).length,
            elims: sim.playerEliminations,
            timeLeft:
              sim.mode === 'practice'
                ? Math.floor(sim.elapsedMs / 1000)
                : Math.max(0, Math.ceil((sim.durationLimitMs - sim.elapsedMs) / 1000)),
            dashReady: human ? sim.elapsedMs >= human.dashCooldownUntil : false,
            rankings: rankings.slice(0, 3),
          }));
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [phase, sessionId, settleMatch]);

  // Keyboard controls (Arrows + WASD + Space Dash)
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const onKey = (e) => {
      if (!simRef.current || pausedRef.current) return;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') simRef.current.setHumanDirection(0);
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') simRef.current.setHumanDirection(1);
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') simRef.current.setHumanDirection(2);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') simRef.current.setHumanDirection(3);
      else if (e.key === ' ') {
        e.preventDefault();
        simRef.current.triggerHumanDash();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  const handleCanvasPointerDown = (e) => {
    audioManager.unlockFromGesture();
    if (controlMode !== 'swipe') return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCanvasPointerMove = (e) => {
    if (controlMode !== 'swipe' || !pointerStartRef.current || !simRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    if (Math.hypot(dx, dy) < 14) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      simRef.current.setHumanDirection(dx > 0 ? 0 : 2);
    } else {
      simRef.current.setHumanDirection(dy > 0 ? 1 : 3);
    }
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleStartShieldAd = async () => {
    if (mode !== 'practice' || shieldPreGame) return;
    audioManager.unlockFromGesture();
    const res = await adManager.watchRewardedAd({
      gameId: 'territory_wars',
      placement: 'start_shield',
      format: 'popup',
    });
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setShieldPreGame(true);
    audioManager.play('powerup');
    showToast('5-Second Starting Shield activated for next Practice match!');
  };

  const handleDoubleReward = async () => {
    if (adDoubling || alreadyDoubled || !resultData?.credited) return;
    setAdDoubling(true);
    const adRes = await adManager.watchRewardedAd({
      gameId: 'territory_wars',
      sessionId,
      placement: 'result_double',
      format: 'interstitial',
    });
    if (!adRes.ok) {
      setAdDoubling(false);
      showToast(adRes.message);
      return;
    }
    try {
      const bonus = await claimAdDoubleBonus({
        sessionId,
        gameId: 'territory_wars',
        placement: 'result_double',
      });
      setAdDoubling(false);
      if (bonus.ok) {
        setAlreadyDoubled(true);
        audioManager.play('diamondFly');
        setResultData((p) => (p ? { ...p, credited: bonus.totalSessionReward } : p));
        if (bonus.balance !== undefined && bonus.balance !== null) {
          await syncServerBalance(bonus.balance, { balanceUnits: bonus.balanceUnits, refreshHistory: true });
        }
        refreshLobby();
      } else {
        showToast(bonus.message);
      }
    } catch (err) {
      setAdDoubling(false);
      showToast(err?.message || 'Unable to double reward.');
    }
  };

  const prog = lobbyInfo?.progress?.territory_wars || { bestScore: 0, starsByLevel: {} };
  const totalStars = Object.values(prog.starsByLevel || {}).reduce((a, b) => a + Number(b || 0), 0);
  const globalRemaining = lobbyInfo?.dailyLimits?.globalRemainingDiamonds ?? 5;
  const dayStats = lobbyInfo?.dailyLimits?.byGame?.territory_wars || {
    rewardedSessions: 0,
    sessionLimit: 8,
    adCounts: {},
    adLimits: { result_double: 5, start_shield: 3 },
  };
  const canDouble =
    Boolean(resultData?.credited > 0) &&
    !alreadyDoubled &&
    globalRemaining > 0 &&
    (dayStats.adCounts?.result_double || 0) < (dayStats.adLimits?.result_double || 5);

  return (
    <GameShell
      gameId="territory_wars"
      title="Territory Wars"
      subtitle={phase === 'playing' ? `${hud.pct}% Captured • Rank #${hud.rank}` : '80x80 Canvas Arena'}
      inMatch={phase === 'playing'}
      isRewardedRound={mode !== 'practice'}
      paused={paused}
      onPauseChange={setPaused}
      onRestart={() => startMatch(mode)}
      onExit={() => {
        audioManager.stopMusic();
        setPhase('home');
      }}
      controlMode={controlMode}
      onChangeControlMode={setControlMode}
      tutorialSteps={TUTORIAL_STEPS}
    >
      <Toast message={toast} tone="danger" />

      {phase === 'home' && (
        <div className="tw-wrap">
          <div className="tw-hero">
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#67E8F9' }}>
                ARCADE CAPTURE • 0.10–0.40 DIAMONDS
              </div>
              <h2 style={{ margin: '4px 0', fontSize: 21, fontWeight: 900 }}>
                Claim Land, Slice Trails
              </h2>
              <div style={{ fontSize: 12, opacity: 0.9 }}>
                Qualify in ≥45s (or 1st place) with ≥10% peak area!
              </div>
            </div>
            <MasterGameArtwork gameId="territory_wars" size={64} />
          </div>

          <div className="row" style={{ gap: 8 }}>
            <Card style={{ flex: 1, textAlign: 'center', padding: 10 }}>
              <div className="rp-caption">Best Score</div>
              <div className="tabular" style={{ fontWeight: 900, fontSize: 16 }}>
                {(prog.bestScore || 0).toLocaleString()}
              </div>
            </Card>
            <Card style={{ flex: 1, textAlign: 'center', padding: 10 }}>
              <div className="rp-caption">Stars</div>
              <div className="row tabular" style={{ justifyContent: 'center', gap: 4, fontWeight: 900, fontSize: 16 }}>
                <Star size={15} fill="#F5B82E" color="#D97706" /> {totalStars}
              </div>
            </Card>
            <Card style={{ flex: 1, textAlign: 'center', padding: 10 }}>
              <div className="rp-caption">Today Left</div>
              <div className="tabular" style={{ fontWeight: 900, fontSize: 16 }}>
                {Math.max(0, (dayStats.sessionLimit || 8) - (dayStats.rewardedSessions || 0))}/{dayStats.sessionLimit || 8}
              </div>
            </Card>
          </div>

          <div>
            <div className="rp-caption" style={{ fontWeight: 900, marginBottom: 6 }}>Game Mode</div>
            <Tabs
              items={[
                { id: 'classic', label: 'Classic (3m)' },
                { id: 'time_challenge', label: 'Timed (90s)' },
                { id: 'survival', label: 'Survival' },
                { id: 'practice', label: 'Practice' },
              ]}
              value={mode}
              onChange={setMode}
              ariaLabel="Territory Wars Mode"
            />
          </div>

          <div>
            <div className="rp-caption" style={{ fontWeight: 900, marginBottom: 6 }}>Arena Theme</div>
            <div className="tw-arenas">
              {ARENAS.map((a) => {
                const unlocked = totalStars >= a.starsRequired;
                return (
                  <button
                    key={a.id}
                    type="button"
                    disabled={!unlocked}
                    className={`tw-arena-card ${arenaId === a.id ? 'tw-arena-card--active' : ''} ${!unlocked ? 'tw-arena-card--locked' : ''}`}
                    onClick={() => {
                      audioManager.play('tap');
                      setArenaId(a.id);
                    }}
                  >
                    <div style={{ fontWeight: 900, fontSize: 13 }}>{a.name}</div>
                    <div className="rp-caption" style={{ marginTop: 2 }}>
                      {unlocked ? 'Unlocked' : (
                        <span className="row" style={{ gap: 3 }}>
                          <Lock size={11} /> {a.starsRequired} Stars
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {mode === 'practice' && (
            <Button
              variant={shieldPreGame ? 'lime' : 'gold'}
              block
              disabled={shieldPreGame}
              onClick={handleStartShieldAd}
            >
              {shieldPreGame ? <Shield size={18} /> : <Video size={18} />}
              <span>
                {shieldPreGame
                  ? '5-Second Starting Shield Ready!'
                  : 'Watch Ad: 5s Starting Shield (Practice)'}
              </span>
            </Button>
          )}

          <div style={{ marginTop: 'auto' }}>
            <Button variant="primary" block size="lg" onClick={() => startMatch(mode)}>
              <Play size={19} />
              <span>Start Match</span>
            </Button>
          </div>
        </div>
      )}

      {phase === 'playing' && (
        <div
          className="tw-canvas-stage"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={() => { pointerStartRef.current = null; }}
        >
          <canvas ref={canvasRef} className="tw-canvas" />

          <div className="tw-hud-top">
            <div className="col" style={{ gap: 4 }}>
              <div className="tw-hud-pill tabular">
                {hud.pct}% Land • #{hud.rank} ({hud.elims} KOs)
              </div>
              <div className="tw-hud-pill tabular" style={{ fontSize: 11 }}>
                {hud.rankings.map((r) => `${r.rank}. ${r.label} ${r.pct}%`).join('  |  ')}
              </div>
            </div>

            <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
              <div className="tw-hud-pill tabular">
                {Math.floor(hud.timeLeft / 60)}:{String(hud.timeLeft % 60).padStart(2, '0')}
              </div>
              <canvas ref={minimapRef} width={80} height={80} className="tw-minimap" aria-label="Arena Minimap" />
            </div>
          </div>

          {hud.banner && <div className="tw-banner-toast">{hud.banner}</div>}

          <div className="tw-hud-bottom">
            {controlMode === 'joystick' ? (
              <div
                className="tw-joystick"
                onPointerMove={(e) => {
                  if (e.buttons !== 1 && e.pointerType === 'mouse') return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const dx = e.clientX - (rect.left + rect.width / 2);
                  const dy = e.clientY - (rect.top + rect.height / 2);
                  const dist = Math.min(28, Math.hypot(dx, dy));
                  const ang = Math.atan2(dy, dx);
                  const kx = Math.cos(ang) * dist;
                  const ky = Math.sin(ang) * dist;
                  joyOffsetRef.current = { x: kx, y: ky };
                  setJoyKnob({ x: kx, y: ky });
                  if (dist > 8 && simRef.current) {
                    if (Math.abs(dx) > Math.abs(dy)) simRef.current.setHumanDirection(dx > 0 ? 0 : 2);
                    else simRef.current.setHumanDirection(dy > 0 ? 1 : 3);
                  }
                }}
                onPointerUp={() => setJoyKnob({ x: 0, y: 0 })}
              >
                <div
                  className="tw-joystick-knob"
                  style={{ transform: `translate(calc(-50% + ${joyKnob.x}px), calc(-50% + ${joyKnob.y}px))` }}
                />
              </div>
            ) : (
              <div className="tw-hud-pill" style={{ fontSize: 11 }}>Swipe or WASD/Arrows</div>
            )}

            <button
              type="button"
              className="tw-dash-btn"
              disabled={!hud.dashReady}
              onClick={() => {
                audioManager.unlockFromGesture();
                if (simRef.current?.triggerHumanDash()) {
                  audioManager.play('powerup');
                }
              }}
            >
              <Zap size={14} style={{ verticalAlign: 'middle' }} /> Dash
            </button>
          </div>
        </div>
      )}

      <GameResultModal
        open={resultOpen}
        won={lastSummary?.result === 'win'}
        title={lastSummary?.rank === 1 ? 'Arena Champion!' : 'Match Ended'}
        stars={resultData?.stars ?? lastSummary?.stars ?? 0}
        score={resultData?.score ?? lastSummary?.score ?? 0}
        bestScore={prog.bestScore || 0}
        isNewRecord={Boolean(resultData?.isNewRecord)}
        breakdown={[
          { label: 'Final Territory', value: `${lastSummary?.finalTerritoryPct ?? 0}% (Peak ${lastSummary?.peakTerritoryPct ?? 0}%)` },
          { label: 'Final Rank', value: `#${lastSummary?.rank ?? 1}` },
          { label: 'Eliminations', value: String(lastSummary?.eliminations ?? 0) },
          { label: 'Survival Time', value: `${lastSummary?.survivalSec ?? 0}s` },
        ]}
        nextGoalText={
          (lastSummary?.finalTerritoryPct || 0) < 25
            ? 'Reach 25% area for 0.20 Diamonds, or 1st place for 0.30!'
            : (lastSummary?.rank || 2) > 1
            ? 'Finish #1 with 50%+ land for the 0.40 Diamond tier!'
            : 'Dominant victory!'
        }
        verifying={verifying}
        verifyError={verifyError}
        onRetryVerify={() => settleMatch(sessionId, lastSummary, mode)}
        diamondsGranted={resultData?.credited ?? 0}
        canDoubleWithAd={canDouble}
        adDoubling={adDoubling}
        alreadyDoubled={alreadyDoubled}
        onDoubleWithAd={handleDoubleReward}
        primaryLabel="Back to Hub"
        onPrimary={() => {
          setResultOpen(false);
          setPhase('home');
        }}
        secondaryLabel="Play Again"
        onSecondary={() => startMatch(mode)}
      />
    </GameShell>
  );
}
