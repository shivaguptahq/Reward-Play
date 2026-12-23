import { useCallback, useEffect, useRef, useState } from 'react';
import { Flashlight, Infinity as InfinityIcon, Key, Lock, Play, Star, Video, Zap } from 'lucide-react';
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
import { MAZE_ITEMS, MAZE_THEMES, buildMazeLevel } from './mazeLevels.js';
import { MazeEscapeSimulation } from './simulation.js';
import { MazeEscapeScene3D } from './scene3d.js';
import './mazeEscape.css';

const TUTORIAL_STEPS = [
  'Use the left joystick (or WASD / Arrow keys) to move silently. Sprint drains Stamina and makes noise!',
  'Collect all Gold Keys and activate Power Switches, then run into the glowing Green Exit beacon.',
  'Collect hidden Secret Files for extra Stars, and avoid zombie sight cones & red spikes!',
];

export default function MazeEscapeGame() {
  const { syncServerBalance } = useRewards();
  const [phase, setPhase] = useState('home'); // home | playing
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [mode, setMode] = useState('standard'); // standard | endless
  const [paused, setPaused] = useState(false);
  const [pregameItem, setPregameItem] = useState(null); // null | 'battery' | 'smoke'
  const [lobbyInfo, setLobbyInfo] = useState(null);
  const [toast, setToast] = useState('');

  const [hud, setHud] = useState({
    keysLeft: 1,
    switchesLeft: 0,
    filesCollected: 0,
    totalFiles: 2,
    stamina: 100,
    carriedItem: null,
    chasing: false,
    elapsedSec: 0,
    sprinting: false,
    banner: '',
  });

  // Result modal state
  const [sessionId, setSessionId] = useState('');
  const [resultOpen, setResultOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [resultData, setResultData] = useState(null);
  const [lastSummary, setLastSummary] = useState(null);
  const [adDoubling, setAdDoubling] = useState(false);
  const [alreadyDoubled, setAlreadyDoubled] = useState(false);
  const [adReviving, setAdReviving] = useState(false);

  const canvasRef = useRef(null);
  const minimapRef = useRef(null);
  const simRef = useRef(null);
  const sceneRef = useRef(null);
  const rafRef = useRef(null);
  const pausedRef = useRef(false);
  const finishedRef = useRef(false);
  const joyVecRef = useRef({ x: 0, z: 0 });
  const keyStateRef = useRef({});
  const sprintBtnRef = useRef(false);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  pausedRef.current = paused;

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2300);
  }, []);

  const refreshLobby = useCallback(async () => {
    try {
      const data = await fetchLobbyState();
      setLobbyInfo(data);
      const unlocked = Math.min(30, Number(data?.progress?.maze_escape?.unlockedLevel || 1));
      setSelectedLevel(unlocked);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    refreshLobby();
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (sceneRef.current) sceneRef.current.dispose();
      audioManager.stopMusic();
    };
  }, [refreshLobby]);

  const prog = lobbyInfo?.progress?.maze_escape || { unlockedLevel: 1, bestScore: 0, starsByLevel: {} };
  const levelCfg = buildMazeLevel(selectedLevel, { mode });

  const settleMaze = useCallback(
    async (sid, summary, cfg) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      audioManager.stopMusic();
      setLastSummary(summary);
      setVerifying(true);
      setVerifyError('');
      setResultOpen(true);

      try {
        const res = await submitGameSession({
          sessionId: sid,
          gameId: 'maze_escape',
          level: cfg.level,
          mode: cfg.mode,
          ...summary,
          boosted: Boolean(pregameItem || summary.revivesUsed > 0),
        });
        setResultData(res);
        setVerifying(false);
        if (res.balance !== undefined && res.balance !== null) {
          await syncServerBalance(res.balance, {
            balanceUnits: res.balanceUnits,
            refreshHistory: true,
          });
        }
        audioManager.play(summary.won ? 'victory' : 'defeat');
        if (res.isNewRecord) setTimeout(() => audioManager.play('newRecord'), 450);
        refreshLobby();
      } catch (err) {
        setVerifying(false);
        setVerifyError(err?.message || 'Unable to verify escape reward.');
      }
    },
    [pregameItem, refreshLobby, syncServerBalance]
  );

  const startMaze = async (lvl = selectedLevel, chosenMode = mode) => {
    audioManager.unlockFromGesture();
    audioManager.play('levelStart');
    setMode(chosenMode);
    setSelectedLevel(lvl);
    finishedRef.current = false;
    setResultOpen(false);
    setResultData(null);
    setAlreadyDoubled(false);
    setVerifyError('');
    setPaused(false);

    let sid = `me_local_${Date.now()}`;
    let seed = `${Date.now()}`;
    try {
      const sRes = await startGameSession({
        gameId: 'maze_escape',
        level: lvl,
        mode: chosenMode,
        adPreGameUsed: Boolean(pregameItem),
      });
      sid = sRes.sessionId;
      seed = sRes.seed || seed;
    } catch {
      // offline fallback
    }

    const built = buildMazeLevel(lvl, {
      mode: chosenMode,
      endlessFloor: lvl,
      seed,
    });
    setSessionId(sid);
    simRef.current = new MazeEscapeSimulation({
      levelCfg: built,
      pregameItem,
    });
    setPregameItem(null);
    setPhase('playing');
    audioManager.startMusic('maze_escape');
  };

  // Keyboard listener for web WASD / Arrows / Shift
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const onDown = (e) => {
      keyStateRef.current[e.key.toLowerCase()] = true;
      if (e.key === 'e' || e.key === 'E') simRef.current?.useCarriedItem();
    };
    const onUp = (e) => {
      keyStateRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [phase]);

  // Main Three.js 3D Loop
  useEffect(() => {
    if (phase !== 'playing' || !canvasRef.current || !simRef.current) return undefined;
    const cfg = simRef.current.cfg;
    const scene3d = new MazeEscapeScene3D(canvasRef.current, cfg);
    sceneRef.current = scene3d;

    const onResize = () => scene3d.resize();
    window.addEventListener('resize', onResize);

    let lastTs = performance.now();
    let hudAccum = 0;

    const loop = (nowTs) => {
      const dt = Math.min(0.05, Math.max(0, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      const sim = simRef.current;

      if (sim && !pausedRef.current && sim.status === 'playing') {
        const ks = keyStateRef.current;
        let ix = joyVecRef.current.x;
        let iz = joyVecRef.current.z;
        if (ks.a || ks.arrowleft) ix -= 1;
        if (ks.d || ks.arrowright) ix += 1;
        if (ks.w || ks.arrowup) iz -= 1;
        if (ks.s || ks.arrowdown) iz += 1;
        const sprint = Boolean(sprintBtnRef.current || ks.shift);
        sim.setMoveInput(ix, iz, sprint);
        sim.step(dt);

        while (sim.events.length > 0) {
          const ev = sim.events.shift();
          if (ev.type === 'footstep') audioManager.play('footstep', { surface: ev.surface });
          else if (ev.type === 'key') {
            audioManager.play('keyJingle');
            setHud((h) => ({ ...h, banner: ev.label }));
          } else if (ev.type === 'doorCreak') {
            audioManager.play('doorCreak');
            setHud((h) => ({ ...h, banner: ev.label }));
          } else if (ev.type === 'alert') {
            audioManager.play('alertSting');
            audioManager.startMusic('maze_escape_chase');
          } else if (ev.type === 'heartbeat') audioManager.play('heartbeat');
          else if (ev.type === 'item') {
            audioManager.play('powerup');
            setHud((h) => ({ ...h, banner: ev.label }));
          }
        }

        if (!sim.chasing && audioManager.activeTrack === 'maze_escape_chase') {
          audioManager.startMusic('maze_escape');
        }

        if (sim.status !== 'playing') {
          settleMaze(sessionId, sim.getSummary(), cfg);
        }
      }

      scene3d.syncAndRender(sim, nowTs);

      // Minimap draw (fog of war until scroll collected!)
      if (minimapRef.current && sim) {
        const mCtx = minimapRef.current.getContext('2d');
        const S = sim.size;
        const cell = 72 / S;
        mCtx.fillStyle = '#020617';
        mCtx.fillRect(0, 0, 72, 72);
        for (let z = 0; z < S; z++) {
          for (let x = 0; x < S; x++) {
            const dist = Math.hypot(x + 0.5 - sim.player.x, z + 0.5 - sim.player.z);
            if (!sim.player.scrollRevealed && dist > 4.8) continue;
            mCtx.fillStyle = sim.grid[z * S + x] === 1 ? '#334155' : '#0F172A';
            mCtx.fillRect(x * cell, z * cell, cell, cell);
          }
        }
        // Exit & keys markers
        mCtx.fillStyle = sim.allObjectivesReady() ? '#22C55E' : '#EF4444';
        mCtx.fillRect(cfg.exit.x * cell, cfg.exit.z * cell, cell, cell);
        sim.keys.forEach((k) => {
          if (!k.collected && (sim.player.scrollRevealed || Math.hypot(k.x - sim.player.x, k.z - sim.player.z) <= 5)) {
            mCtx.fillStyle = '#FACC15';
            mCtx.fillRect(k.x * cell, k.z * cell, cell, cell);
          }
        });
        mCtx.fillStyle = '#38BDF8';
        mCtx.fillRect(sim.player.x * cell - 2, sim.player.z * cell - 2, 4, 4);
      }

      hudAccum += dt;
      if (hudAccum >= 0.14 && sim) {
        hudAccum = 0;
        setHud((h) => ({
          ...h,
          keysLeft: sim.keys.filter((k) => !k.collected).length,
          switchesLeft: sim.switches.filter((s) => !s.active).length,
          filesCollected: sim.files.filter((f) => f.collected).length,
          totalFiles: sim.files.length,
          stamina: Math.round(sim.player.stamina),
          carriedItem: sim.player.carriedItem,
          chasing: Boolean(sim.chasing),
          elapsedSec: Math.round(sim.elapsedSec),
        }));
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      window.removeEventListener('resize', onResize);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      scene3d.dispose();
      sceneRef.current = null;
    };
  }, [phase, sessionId, settleMaze]);

  const handlePregameItemAd = async (itemType) => {
    if (pregameItem) return;
    audioManager.unlockFromGesture();
    const res = await adManager.watchRewardedAd({
      gameId: 'maze_escape',
      placement: 'pregame_item',
      format: 'popup',
    });
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setPregameItem(itemType);
    audioManager.play('powerup');
    showToast(`${MAZE_ITEMS[itemType]?.label} equipped for your next run!`);
  };

  const handleCaughtReviveAd = async () => {
    if (adReviving || !simRef.current || simRef.current.revivesUsed >= 1) return;
    setAdReviving(true);
    const adRes = await adManager.watchRewardedAd({
      gameId: 'maze_escape',
      sessionId,
      placement: 'caught_revive',
      format: 'interstitial',
    });
    setAdReviving(false);
    if (!adRes.ok) {
      showToast(adRes.message);
      return;
    }
    if (simRef.current.reviveAtCheckpoint()) {
      finishedRef.current = false;
      setResultOpen(false);
      audioManager.startMusic('maze_escape');
      showToast('Revived at Checkpoint!');
    }
  };

  const handleDoubleReward = async () => {
    if (adDoubling || alreadyDoubled || !resultData?.credited) return;
    setAdDoubling(true);
    const adRes = await adManager.watchRewardedAd({
      gameId: 'maze_escape',
      sessionId,
      placement: 'victory_double',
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
        gameId: 'maze_escape',
        placement: 'victory_double',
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

  const totalStars = Object.values(prog.starsByLevel || {}).reduce((a, b) => a + Number(b || 0), 0);
  const globalRemaining = lobbyInfo?.dailyLimits?.globalRemainingDiamonds ?? 5;
  const dayStats = lobbyInfo?.dailyLimits?.byGame?.maze_escape || {
    adCounts: {},
    adLimits: { victory_double: 5, caught_revive: 3, pregame_item: 3 },
  };
  const canDouble =
    Boolean(resultData?.credited > 0) &&
    !alreadyDoubled &&
    globalRemaining > 0 &&
    (dayStats.adCounts?.victory_double || 0) < (dayStats.adLimits?.victory_double || 5);

  return (
    <GameShell
      gameId="maze_escape"
      title="Maze Escape"
      subtitle={
        phase === 'playing'
          ? `${hud.keysLeft > 0 ? `${hud.keysLeft} Key` : 'Exit Open'} • ${hud.elapsedSec}s`
          : '3D Stealth Labyrinth'
      }
      inMatch={phase === 'playing'}
      isRewardedRound={mode !== 'endless'}
      paused={paused}
      onPauseChange={setPaused}
      onRestart={() => startMaze(selectedLevel, mode)}
      onExit={() => {
        audioManager.stopMusic();
        setPhase('home');
      }}
      tutorialSteps={TUTORIAL_STEPS}
    >
      <Toast message={toast} tone="danger" />

      {phase === 'home' && (
        <div className="me-wrap">
          <div className="me-hero">
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#FCD34D' }}>
                5 THEMES • 30 MAZES + ENDLESS
              </div>
              <h2 style={{ margin: '4px 0', fontSize: 21, fontWeight: 900 }}>
                Unlock Keys, Evade the Horde
              </h2>
              <div style={{ fontSize: 12, opacity: 0.9 }}>
                0.20–0.50 First Clear • 0.05 Replay
              </div>
            </div>
            <MasterGameArtwork gameId="maze_escape" size={64} />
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
              <div className="rp-caption">Unlocked</div>
              <div className="tabular" style={{ fontWeight: 900, fontSize: 16 }}>
                Lvl {prog.unlockedLevel || 1}/30
              </div>
            </Card>
          </div>

          <Tabs
            items={[
              { id: 'standard', label: 'Story Mazes (1–30)' },
              { id: 'endless', label: 'Endless Mode' },
            ]}
            value={mode}
            onChange={setMode}
            ariaLabel="Maze Escape Mode"
          />

          {mode === 'standard' ? (
            <div className="tk-levels-grid">
              {Array.from({ length: 30 }, (_, i) => i + 1).map((lvl) => {
                const unlocked = lvl <= (prog.unlockedLevel || 1);
                const lStars = Number(prog.starsByLevel?.[String(lvl)] || 0);
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={!unlocked}
                    className={`pe-day-btn ${selectedLevel === lvl ? 'pe-day-btn--active' : ''} ${!unlocked ? 'pe-day-btn--locked' : ''}`}
                    style={selectedLevel === lvl ? { borderColor: '#1E3A8A', background: '#DBEAFE', color: '#1E3A8A' } : undefined}
                    onClick={() => {
                      audioManager.play('tap');
                      setSelectedLevel(lvl);
                    }}
                  >
                    <span>{lvl}</span>
                    {unlocked ? (
                      <span className="rp-caption tabular" style={{ fontSize: 10 }}>
                        {lStars > 0 ? `${lStars}★` : lvl % 5 === 0 ? 'SPEC' : 'Go'}
                      </span>
                    ) : (
                      <Lock size={11} />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <Card>
              <div className="row" style={{ gap: 8, fontWeight: 900 }}>
                <InfinityIcon size={18} color="#1E3A8A" />
                <span>Seeded Endless Mode</span>
              </div>
              <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                Procedurally validated solvable mazes for high-score runs and missions (no level Diamond cap beyond missions).
              </p>
            </Card>
          )}

          <Card>
            <div style={{ fontWeight: 900, fontSize: 14 }}>
              {levelCfg.name} • {levelCfg.theme.name}
            </div>
            <div className="rp-caption tabular" style={{ marginTop: 4 }}>
              First Clear: {MAZE_THEMES[Math.min(4, Math.floor((selectedLevel - 1) / 6))]?.reward.toFixed(2)} Diamonds • Target Time: {levelCfg.targetTimeSec}s
            </div>
          </Card>

          <div className="row" style={{ gap: 8 }}>
            <Button
              variant={pregameItem === 'battery' ? 'lime' : 'gold'}
              size="sm"
              style={{ flex: 1 }}
              disabled={Boolean(pregameItem)}
              onClick={() => handlePregameItemAd('battery')}
            >
              <Video size={14} /> <span>{pregameItem === 'battery' ? 'Battery Ready!' : 'Flashlight+'}</span>
            </Button>
            <Button
              variant={pregameItem === 'smoke' ? 'lime' : 'gold'}
              size="sm"
              style={{ flex: 1 }}
              disabled={Boolean(pregameItem)}
              onClick={() => handlePregameItemAd('smoke')}
            >
              <Video size={14} /> <span>{pregameItem === 'smoke' ? 'Smoke Ready!' : 'Smoke Bomb'}</span>
            </Button>
          </div>

          <Button variant="primary" block size="lg" onClick={() => startMaze(mode === 'endless' ? 1 : selectedLevel, mode)}>
            <Play size={19} />
            <span>Enter Maze</span>
          </Button>
        </div>
      )}

      {phase === 'playing' && (
        <div className="me-stage-wrap">
          <canvas ref={canvasRef} className="tw-canvas" />
          {hud.chasing && <div className="me-chase-vignette" aria-hidden="true" />}

          <div className="me-hud-top">
            <div className="col" style={{ gap: 4 }}>
              <div className="me-pill tabular">
                <Key size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                {hud.keysLeft > 0 ? `${hud.keysLeft} Key Left` : 'Keys Done'}
                {hud.switchesLeft > 0 ? ` • ${hud.switchesLeft} Switch` : ''}
                {` • Files ${hud.filesCollected}/${hud.totalFiles}`}
              </div>
              <div className="me-pill tabular">
                Stamina: {hud.stamina}% • Time: {hud.elapsedSec}s
              </div>
            </div>

            <canvas ref={minimapRef} width={72} height={72} className="me-minimap" aria-label="Maze Minimap" />
          </div>

          {hud.banner && <div className="tw-banner-toast" style={{ background: '#1E3A8A' }}>{hud.banner}</div>}

          <div className="me-controls-bottom">
            {/* Left Virtual Joystick */}
            <div
              className="tw-joystick"
              onPointerMove={(e) => {
                if (e.buttons !== 1 && e.pointerType === 'mouse') return;
                const rect = e.currentTarget.getBoundingClientRect();
                const dx = e.clientX - (rect.left + rect.width / 2);
                const dy = e.clientY - (rect.top + rect.height / 2);
                const dist = Math.min(32, Math.hypot(dx, dy));
                const ang = Math.atan2(dy, dx);
                const kx = Math.cos(ang) * dist;
                const ky = Math.sin(ang) * dist;
                setJoyKnob({ x: kx, y: ky });
                joyVecRef.current = dist > 5 ? { x: kx / 32, z: ky / 32 } : { x: 0, z: 0 };
              }}
              onPointerUp={() => {
                setJoyKnob({ x: 0, y: 0 });
                joyVecRef.current = { x: 0, z: 0 };
              }}
              onPointerLeave={() => {
                setJoyKnob({ x: 0, y: 0 });
                joyVecRef.current = { x: 0, z: 0 };
              }}
            >
              <div
                className="tw-joystick-knob"
                style={{
                  background: '#F59E0B',
                  transform: `translate(calc(-50% + ${joyKnob.x}px), calc(-50% + ${joyKnob.y}px))`,
                }}
              />
            </div>

            {/* Right Action Cluster: Carried Item + Sprint + Context */}
            <div className="me-action-cluster">
              {hud.carriedItem && (
                <button
                  type="button"
                  className="me-action-btn"
                  onClick={() => simRef.current?.useCarriedItem()}
                >
                  <Flashlight size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Use {MAZE_ITEMS[hud.carriedItem]?.label}
                </button>
              )}
              <button
                type="button"
                className="me-action-btn"
                onPointerDown={() => { sprintBtnRef.current = true; }}
                onPointerUp={() => { sprintBtnRef.current = false; }}
                onPointerLeave={() => { sprintBtnRef.current = false; }}
              >
                <Zap size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} /> Sprint
              </button>
            </div>
          </div>
        </div>
      )}

      <GameResultModal
        open={resultOpen}
        won={Boolean(lastSummary?.won)}
        title={lastSummary?.won ? 'Escaped the Maze!' : 'Caught in the Dark!'}
        stars={resultData?.stars ?? lastSummary?.stars ?? 0}
        score={resultData?.score ?? lastSummary?.score ?? 0}
        bestScore={prog.bestScore || 0}
        isNewRecord={Boolean(resultData?.isNewRecord)}
        breakdown={[
          { label: 'Escape Time', value: `${lastSummary?.elapsedSec ?? 0}s` },
          { label: 'Secret Files', value: `${lastSummary?.hiddenFilesCollected ?? 0} / ${lastSummary?.totalHiddenFiles ?? 2}` },
          { label: 'Stealth Bonus', value: lastSummary?.neverSpotted ? 'Never Spotted (+500)' : 'Spotted' },
        ]}
        lossReason={lastSummary?.won ? '' : 'A zombie caught you or floor spikes triggered.'}
        lossTip="Break line of sight around corners or drop a Smoke Bomb to escape chases!"
        verifying={verifying}
        verifyError={verifyError}
        onRetryVerify={() => settleMaze(sessionId, lastSummary, levelCfg)}
        diamondsGranted={resultData?.credited ?? 0}
        canDoubleWithAd={canDouble}
        adDoubling={adDoubling}
        alreadyDoubled={alreadyDoubled}
        onDoubleWithAd={handleDoubleReward}
        canReviveWithAd={Boolean(!lastSummary?.won && (simRef.current?.revivesUsed || 0) === 0)}
        adReviving={adReviving}
        onReviveWithAd={handleCaughtReviveAd}
        primaryLabel={
          lastSummary?.won && mode === 'standard' && selectedLevel < 30
            ? `Next Maze (${selectedLevel + 1})`
            : 'Back to Mazes'
        }
        onPrimary={() => {
          setResultOpen(false);
          if (lastSummary?.won && mode === 'standard' && selectedLevel < 30) {
            startMaze(selectedLevel + 1, 'standard');
          } else {
            setPhase('home');
          }
        }}
        secondaryLabel="Retry Maze"
        onSecondary={() => startMaze(selectedLevel, mode)}
      />
    </GameShell>
  );
}
