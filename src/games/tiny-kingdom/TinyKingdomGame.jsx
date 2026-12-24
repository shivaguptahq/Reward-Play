import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FastForward, Heart, Lock, Play, Shield, Sparkles, Star, Trash2, ArrowUpCircle, Video } from 'lucide-react';
import { useRewards } from '../../context/RewardContext.jsx';
import { useTelegramBackButton } from '../../hooks/useTelegramBackButton.js';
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
import { Button, Card, Toast } from '../../components/ui/index.js';
import { KINGDOM_STAR_UPGRADES, TOWER_DEFS, getTinyKingdomLevel } from './levelsData.js';
import { TinyKingdomSimulation } from './simulation.js';
import { TinyKingdomScene3D } from './scene3d.js';
import './tinyKingdom.css';

const TUTORIAL_STEPS = [
  'Tap a glowing yellow Pad on the 3D map and pick a Tower (start with Archer for 50 BP!).',
  'Upgrade placed towers up to Tier 3, or switch targeting (First / Last / Strongest / Closest).',
  'Survive all zombie waves to win Stars & Diamonds! Call Wave Early for bonus Build Points & Score.',
];

// Temporary blank screen while new Zombie Survival gameplay is being specified.
// Legacy Tiny Kingdom component and logic remain intact below.
export default function TinyKingdomGame() {
  const nav = useNavigate();

  const handleBack = useCallback(() => {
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
  }, [nav]);

  useTelegramBackButton(true, handleBack);

  return (
    <div
      className="tk-blank-screen"
      style={{
        minHeight: '100dvh',
        width: '100%',
        background: 'var(--rp-bg, #FAF7EA)',
        padding: 'calc(12px + var(--rp-safe-top, 0px)) 16px calc(20px + var(--rp-safe-bottom, 0px))',
        boxSizing: 'border-box',
      }}
    >
      <button
        type="button"
        className="rp-btn rp-btn--icon"
        aria-label="Back"
        onClick={handleBack}
      >
        <ArrowLeft size={20} color="var(--rp-green-deep)" />
      </button>
    </div>
  );
}

export function LegacyTinyKingdomGame() {
  const { syncServerBalance } = useRewards();
  const [phase, setPhase] = useState('home'); // home | playing
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [paused, setPaused] = useState(false);
  const [speedMult, setSpeedMult] = useState(1);
  const [pregameBpAd, setPregameBpAd] = useState(false);
  const [lobbyInfo, setLobbyInfo] = useState(null);
  const [toast, setToast] = useState('');

  // Dev overrides (import.meta.env.DEV)
  const [devHpMult, setDevHpMult] = useState(1);
  const [devSpeedMult, setDevSpeedMult] = useState(1);

  // Interactive HUD state
  const [selectedPadId, setSelectedPadId] = useState(null);
  const [selectedTowerId, setSelectedTowerId] = useState(null);
  const [hud, setHud] = useState({
    townHp: 100,
    maxTownHp: 100,
    bp: 100,
    wave: 0,
    totalWaves: 1,
    waveActive: false,
    canCallEarly: false,
    bossBanner: '',
    towers: [],
    canRepair: false,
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
  const simRef = useRef(null);
  const sceneRef = useRef(null);
  const rafRef = useRef(null);
  const pausedRef = useRef(false);
  const speedRef = useRef(1);
  const selectedTowerRef = useRef(null);
  const finishedRef = useRef(false);
  const pinchDistRef = useRef(null);

  pausedRef.current = paused;
  speedRef.current = speedMult;
  selectedTowerRef.current = selectedTowerId;

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2400);
  }, []);

  const refreshLobby = useCallback(async () => {
    try {
      const data = await fetchLobbyState();
      setLobbyInfo(data);
      const unlocked = Math.min(30, Number(data?.progress?.tiny_kingdom?.unlockedLevel || 1));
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

  const prog = lobbyInfo?.progress?.tiny_kingdom || { unlockedLevel: 1, bestScore: 0, starsByLevel: {} };
  const totalStars = Object.values(prog.starsByLevel || {}).reduce((a, b) => a + Number(b || 0), 0);
  const levelCfg = getTinyKingdomLevel(selectedLevel);

  const settleRound = useCallback(
    async (sid, summary, lvlCfg) => {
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
          gameId: 'tiny_kingdom',
          level: lvlCfg.level,
          mode: lvlCfg.isBoss ? 'boss' : 'standard',
          ...summary,
          boosted: pregameBpAd || Boolean(simRef.current?.revivedOnce),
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
        setVerifyError(err?.message || 'Unable to verify stage result.');
      }
    },
    [pregameBpAd, refreshLobby, syncServerBalance]
  );

  const startStage = async (lvlNum = selectedLevel) => {
    audioManager.unlockFromGesture();
    audioManager.play('levelStart');
    const cfg = getTinyKingdomLevel(lvlNum);
    setSelectedLevel(lvlNum);
    setSelectedPadId(cfg.pads[0]?.id ?? null);
    setSelectedTowerId(null);
    finishedRef.current = false;
    setResultOpen(false);
    setResultData(null);
    setAlreadyDoubled(false);
    setVerifyError('');
    setPaused(false);
    setSpeedMult(1);

    let sid = `tk_local_${Date.now()}`;
    try {
      const sRes = await startGameSession({
        gameId: 'tiny_kingdom',
        level: cfg.level,
        mode: cfg.isBoss ? 'boss' : 'standard',
        adPreGameUsed: pregameBpAd,
      });
      sid = sRes.sessionId;
    } catch {
      // offline fallback
    }

    setSessionId(sid);
    simRef.current = new TinyKingdomSimulation({
      levelCfg: cfg,
      totalStars,
      pregameBpBoost: pregameBpAd,
      difficultyOverrides: { hpMult: devHpMult, speedMult: devSpeedMult },
    });
    setPregameBpAd(false);
    setPhase('playing');
    audioManager.startMusic(cfg.isBoss ? 'tiny_kingdom_boss' : 'tiny_kingdom');
  };

  // Mount Three.js scene and 60 FPS loop
  useEffect(() => {
    if (phase !== 'playing' || !canvasRef.current || !simRef.current) return undefined;

    const cfg = getTinyKingdomLevel(selectedLevel);
    const scene3d = new TinyKingdomScene3D(canvasRef.current, cfg, totalStars);
    sceneRef.current = scene3d;

    const onResize = () => scene3d.resize();
    window.addEventListener('resize', onResize);

    let lastTs = performance.now();
    let hudAccum = 0;

    const loop = (nowTs) => {
      const rawDt = Math.min(0.05, Math.max(0, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      const sim = simRef.current;

      if (sim && !pausedRef.current && sim.status === 'playing') {
        sim.step(rawDt * speedRef.current);

        while (sim.events.length > 0) {
          const ev = sim.events.shift();
          if (ev.type === 'bow') audioManager.play('bow');
          else if (ev.type === 'cannon') audioManager.play('cannon');
          else if (ev.type === 'ice') audioManager.play('iceChime');
          else if (ev.type === 'flame') audioManager.play('flameRoar');
          else if (ev.type === 'zap') audioManager.play('electricZap');
          else if (ev.type === 'groan') audioManager.play('zombieGroan');
          else if (ev.type === 'build') audioManager.play('buildHammer');
          else if (ev.type === 'upgrade') audioManager.play('achievement');
          else if (ev.type === 'waveHorn') audioManager.play('waveHorn');
          else if (ev.type === 'alarm') audioManager.play('alarm');
          else if (ev.type === 'bossEntrance') {
            audioManager.play('waveHorn');
            setHud((h) => ({ ...h, bossBanner: `BOSS APPROACHES: ${ev.name}!` }));
          }
        }

        if (sim.status !== 'playing') {
          settleRound(sessionId, sim.getSummary(), cfg);
        }
      }

      scene3d.syncAndRender(sim, selectedTowerRef.current);

      hudAccum += rawDt;
      if (hudAccum >= 0.16 && sim) {
        hudAccum = 0;
        setHud((h) => ({
          ...h,
          townHp: sim.townHp,
          maxTownHp: sim.maxTownHp,
          bp: sim.bp,
          wave: Math.max(0, sim.waveIndex + 1),
          totalWaves: sim.cfg.waves.length,
          waveActive: sim.waveActive,
          canCallEarly: !sim.waveActive && sim.waveIndex + 1 < sim.cfg.waves.length && !sim.cfg.guided,
          towers: [...sim.towers],
          canRepair: !sim.townRepairUsed && sim.townHp < sim.maxTownHp,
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
  }, [phase, selectedLevel, sessionId, settleRound, totalStars]);

  const handleCanvasTap = (e) => {
    audioManager.unlockFromGesture();
    if (!sceneRef.current || !simRef.current) return;
    const hit = sceneRef.current.pickTapTarget(e.clientX, e.clientY);
    if (!hit) {
      setSelectedTowerId(null);
      return;
    }
    audioManager.play('tap');
    if (hit.kind === 'tower') {
      setSelectedTowerId(hit.towerId);
      setSelectedPadId(null);
    } else if (hit.kind === 'pad') {
      const existing = simRef.current.towers.find((t) => t.padId === hit.padId);
      if (existing) {
        setSelectedTowerId(existing.id);
        setSelectedPadId(null);
      } else {
        setSelectedPadId(hit.padId);
        setSelectedTowerId(null);
      }
    }
  };

  const handleBuildTower = (towerType) => {
    if (!simRef.current || selectedPadId === null) {
      showToast('Tap a glowing yellow pad on the map first!');
      return;
    }
    const res = simRef.current.placeTower(selectedPadId, towerType);
    if (!res.ok) {
      audioManager.play('error');
      showToast(res.reason);
      return;
    }
    setSelectedTowerId(res.tower.id);
    setSelectedPadId(null);
  };

  const handleDefeatReviveAd = async () => {
    if (adReviving || !simRef.current || simRef.current.revivedOnce) return;
    setAdReviving(true);
    const adRes = await adManager.watchRewardedAd({
      gameId: 'tiny_kingdom',
      sessionId,
      placement: 'defeat_revive',
      format: 'interstitial',
    });
    setAdReviving(false);
    if (!adRes.ok) {
      showToast(adRes.message);
      return;
    }
    if (simRef.current.reviveFromAd()) {
      finishedRef.current = false;
      setResultOpen(false);
      audioManager.startMusic(levelCfg.isBoss ? 'tiny_kingdom_boss' : 'tiny_kingdom');
      showToast('Town Revived with 40% Health!');
    }
  };

  const handlePregameBpAd = async () => {
    if (pregameBpAd) return;
    audioManager.unlockFromGesture();
    const res = await adManager.watchRewardedAd({
      gameId: 'tiny_kingdom',
      placement: 'start_bp',
      format: 'popup',
    });
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setPregameBpAd(true);
    audioManager.play('powerup');
    showToast('+20% Starting Build Points ready!');
  };

  const handleDoubleReward = async () => {
    if (adDoubling || alreadyDoubled || !resultData?.credited) return;
    setAdDoubling(true);
    const adRes = await adManager.watchRewardedAd({
      gameId: 'tiny_kingdom',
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
        gameId: 'tiny_kingdom',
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

  const selectedTower = hud.towers.find((t) => t.id === selectedTowerId) || null;
  const globalRemaining = lobbyInfo?.dailyLimits?.globalRemainingDiamonds ?? 5;
  const dayStats = lobbyInfo?.dailyLimits?.byGame?.tiny_kingdom || {
    adCounts: {},
    adLimits: { victory_double: 5, defeat_revive: 3, start_bp: 3 },
  };
  const canDouble =
    Boolean(resultData?.credited > 0) &&
    !alreadyDoubled &&
    globalRemaining > 0 &&
    (dayStats.adCounts?.victory_double || 0) < (dayStats.adLimits?.victory_double || 5);

  const devPanelUI = (
    <div className="col" style={{ gap: 6 }}>
      <strong>Zombie Survival Dev Panel</strong>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <Button size="sm" variant="soft" onClick={() => startStage(5)}>Jump L5 Boss</Button>
        <Button size="sm" variant="soft" onClick={() => startStage(20)}>Jump L20 Stalker</Button>
        <Button size="sm" variant="soft" onClick={() => startStage(30)}>Jump L30 Final</Button>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <label>HP Mult: <input type="number" step="0.2" value={devHpMult} onChange={(e) => setDevHpMult(Number(e.target.value) || 1)} style={{ width: 54 }} /></label>
        <label>Spd Mult: <input type="number" step="0.2" value={devSpeedMult} onChange={(e) => setDevSpeedMult(Number(e.target.value) || 1)} style={{ width: 54 }} /></label>
      </div>
    </div>
  );

  return (
    <GameShell
      gameId="tiny_kingdom"
      title="Zombie Survival"
      subtitle={phase === 'playing' ? `Stage ${selectedLevel} • Wave ${hud.wave}/${hud.totalWaves}` : 'Survive from Zombies'}
      inMatch={phase === 'playing'}
      isRewardedRound
      paused={paused}
      onPauseChange={setPaused}
      onRestart={() => startStage(selectedLevel)}
      onExit={() => {
        audioManager.stopMusic();
        setPhase('home');
      }}
      tutorialSteps={TUTORIAL_STEPS}
      devPanel={devPanelUI}
    >
      <Toast message={toast} tone="danger" />

      {phase === 'home' && (
        <div className="tk-wrap">
          <div className="tk-hero">
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#B8E661' }}>
                30 HAND-TUNED STAGES • 6 BOSSES
              </div>
              <h2 style={{ margin: '4px 0', fontSize: 21, fontWeight: 900 }}>
                Defend the 3D Citadel
              </h2>
              <div style={{ fontSize: 12, opacity: 0.92 }}>
                0.30 First Clear • 1.00 Boss Clear • 0.05 Replay
              </div>
            </div>
            <MasterGameArtwork gameId="tiny_kingdom" size={64} />
          </div>

          <div className="row" style={{ gap: 8 }}>
            <Card style={{ flex: 1, textAlign: 'center', padding: 10 }}>
              <div className="rp-caption">Best Score</div>
              <div className="tabular" style={{ fontWeight: 900, fontSize: 16 }}>
                {(prog.bestScore || 0).toLocaleString()}
              </div>
            </Card>
            <Card style={{ flex: 1, textAlign: 'center', padding: 10 }}>
              <div className="rp-caption">Kingdom Stars</div>
              <div className="row tabular" style={{ justifyContent: 'center', gap: 4, fontWeight: 900, fontSize: 16 }}>
                <Star size={15} fill="#F5B82E" color="#D97706" /> {totalStars}
              </div>
            </Card>
            <Card style={{ flex: 1, textAlign: 'center', padding: 10 }}>
              <div className="rp-caption">Unlocked</div>
              <div className="tabular" style={{ fontWeight: 900, fontSize: 16 }}>
                Stage {prog.unlockedLevel || 1}/30
              </div>
            </Card>
          </div>

          <div className="tk-levels-grid" aria-label="Select Stage">
            {Array.from({ length: 30 }, (_, i) => i + 1).map((lvl) => {
              const unlocked = lvl <= (prog.unlockedLevel || 1);
              const lStars = Number(prog.starsByLevel?.[String(lvl)] || 0);
              return (
                <button
                  key={lvl}
                  type="button"
                  disabled={!unlocked}
                  className={`pe-day-btn ${selectedLevel === lvl ? 'pe-day-btn--active' : ''} ${!unlocked ? 'pe-day-btn--locked' : ''}`}
                  style={selectedLevel === lvl ? { borderColor: '#15803D', background: '#DCFCE7', color: '#14532D' } : undefined}
                  onClick={() => {
                    audioManager.play('tap');
                    setSelectedLevel(lvl);
                  }}
                >
                  <span>{lvl}</span>
                  {unlocked ? (
                    <span className="rp-caption tabular" style={{ fontSize: 10 }}>
                      {lvl % 5 === 0 ? 'BOSS' : lStars > 0 ? `${lStars}★` : 'Go'}
                    </span>
                  ) : (
                    <Lock size={11} />
                  )}
                </button>
              );
            })}
          </div>

          <Card>
            <div style={{ fontWeight: 900, fontSize: 14 }}>
              Stage {levelCfg.level}: {levelCfg.name} ({levelCfg.theme.toUpperCase()})
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{levelCfg.note}</div>
            <div className="rp-caption tabular" style={{ marginTop: 6 }}>
              {levelCfg.rewardText}
            </div>
          </Card>

          <Card style={{ padding: 10 }}>
            <div className="rp-caption" style={{ fontWeight: 900, marginBottom: 4 }}>
              Kingdom Upgrades ({totalStars} Stars)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {KINGDOM_STAR_UPGRADES.map((u) => {
                const active = totalStars >= u.starsRequired;
                return (
                  <span
                    key={u.id}
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '3px 8px',
                      borderRadius: 999,
                      background: active ? '#DCFCE7' : '#F1F5F9',
                      color: active ? '#166534' : '#64748B',
                    }}
                  >
                    {active ? '✓ ' : `${u.starsRequired}★ `}
                    {u.label}
                  </span>
                );
              })}
            </div>
          </Card>

          <Button
            variant={pregameBpAd ? 'lime' : 'gold'}
            block
            disabled={pregameBpAd}
            onClick={handlePregameBpAd}
          >
            {pregameBpAd ? <Sparkles size={18} /> : <Video size={18} />}
            <span>{pregameBpAd ? '+20% Build Points Ready!' : 'Watch Ad: +20% Build Points'}</span>
          </Button>

          <Button variant="primary" block size="lg" onClick={() => startStage(selectedLevel)}>
            <Play size={19} />
            <span>Defend Stage {selectedLevel}</span>
          </Button>
        </div>
      )}

      {phase === 'playing' && (
        <div className="tk-wrap">
          <div
            className="tk-stage-wrap"
            onWheel={(e) => sceneRef.current?.setZoom(e.deltaY * 0.008)}
            onTouchMove={(e) => {
              if (e.touches.length === 2) {
                const dist = Math.hypot(
                  e.touches[0].clientX - e.touches[1].clientX,
                  e.touches[0].clientY - e.touches[1].clientY
                );
                if (pinchDistRef.current !== null) {
                  sceneRef.current?.setZoom((pinchDistRef.current - dist) * 0.04);
                }
                pinchDistRef.current = dist;
              }
            }}
            onTouchEnd={() => { pinchDistRef.current = null; }}
          >
            <canvas ref={canvasRef} className="tk-canvas" onClick={handleCanvasTap} />

            <div className="tk-hud-top">
              <div className="row" style={{ gap: 6 }}>
                <span className="tk-pill tabular">
                  <Heart size={12} fill="#EF4444" color="#EF4444" style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {hud.townHp}/{hud.maxTownHp}
                </span>
                <span className="tk-pill tabular">BP: {hud.bp}</span>
              </div>

              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="tk-pill"
                  onClick={() => setSpeedMult((s) => (s === 1 ? 2 : 1))}
                >
                  <FastForward size={12} style={{ verticalAlign: 'middle' }} /> {speedMult}x
                </button>
                {hud.canCallEarly && (
                  <button
                    type="button"
                    className="tk-pill"
                    style={{ background: '#F59E0B', color: '#13251B' }}
                    onClick={() => simRef.current?.startNextWave(true)}
                  >
                    Call Wave (+20 BP)
                  </button>
                )}
                {hud.canRepair && (
                  <button
                    type="button"
                    className="tk-pill"
                    style={{ background: '#38BDF8', color: '#0F172A' }}
                    onClick={() => simRef.current?.repairTown()}
                  >
                    <Shield size={12} /> Repair
                  </button>
                )}
              </div>
            </div>

            {hud.bossBanner && (
              <div className="tw-banner-toast" style={{ background: '#B91C1C' }}>
                {hud.bossBanner}
              </div>
            )}
          </div>

          <div className="tk-controls-dock">
            {selectedTower ? (
              <div className="col" style={{ gap: 8 }}>
                <div className="row" style={{ justifyContent: 'space-between', fontSize: 13, fontWeight: 900 }}>
                  <span>
                    {TOWER_DEFS[selectedTower.type].name} (Tier {selectedTower.level}/3)
                  </span>
                  <span className="rp-caption">
                    {TOWER_DEFS[selectedTower.type].levels[selectedTower.level - 1].special}
                  </span>
                </div>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {['first', 'last', 'strongest', 'closest'].map((tgt) => (
                    <button
                      key={tgt}
                      type="button"
                      className={`bb-cat-chip ${selectedTower.targeting === tgt ? 'bb-cat-chip--active' : ''}`}
                      style={selectedTower.targeting === tgt ? { background: '#15803D', borderColor: '#15803D' } : undefined}
                      onClick={() => simRef.current?.setTowerTargeting(selectedTower.id, tgt)}
                    >
                      {tgt}
                    </button>
                  ))}
                </div>
                <div className="row" style={{ gap: 8 }}>
                  {selectedTower.level < 3 && (
                    <Button
                      size="sm"
                      variant="primary"
                      style={{ flex: 1 }}
                      onClick={() => {
                        const r = simRef.current?.upgradeTower(selectedTower.id);
                        if (r && !r.ok) showToast(r.reason);
                      }}
                    >
                      <ArrowUpCircle size={15} />
                      <span>
                        Upgrade ({TOWER_DEFS[selectedTower.type].levels[selectedTower.level].cost} BP)
                      </span>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      simRef.current?.sellTower(selectedTower.id);
                      setSelectedTowerId(null);
                    }}
                  >
                    <Trash2 size={14} /> Sell (+{Math.round(selectedTower.investedBp * 0.7)})
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="row" style={{ justifyContent: 'space-between', fontSize: 12, fontWeight: 800 }}>
                  <span>
                    {selectedPadId !== null
                      ? `Build on Pad #${selectedPadId + 1}:`
                      : 'Tap a glowing yellow pad to build a tower'}
                  </span>
                  <span className="muted">{levelCfg.note}</span>
                </div>
                <div className="tk-tower-palette">
                  {Object.values(TOWER_DEFS).map((def) => {
                    const unlocked = selectedLevel >= def.unlockLevel;
                    const cost = def.levels[0].cost;
                    return (
                      <button
                        key={def.id}
                        type="button"
                        disabled={!unlocked || hud.bp < cost || selectedPadId === null}
                        className="tk-tower-btn"
                        onClick={() => handleBuildTower(def.id)}
                      >
                        <span style={{ color: def.color }}>{def.name}</span>
                        <span className="tabular">{unlocked ? `${cost} BP` : `Lvl ${def.unlockLevel}`}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <GameResultModal
        open={resultOpen}
        won={Boolean(lastSummary?.won)}
        title={lastSummary?.won ? `Stage ${selectedLevel} Victory!` : 'Town Overrun'}
        stars={resultData?.stars ?? lastSummary?.stars ?? 0}
        score={resultData?.score ?? lastSummary?.score ?? 0}
        bestScore={prog.bestScore || 0}
        isNewRecord={Boolean(resultData?.isNewRecord)}
        breakdown={[
          { label: 'Town Health Left', value: `${lastSummary?.townHealthPct ?? 0}%` },
          { label: 'Ordinary / Special / Boss', value: `${lastSummary?.ordinaryKills ?? 0} / ${lastSummary?.specialKills ?? 0} / ${lastSummary?.bossKills ?? 0}` },
          { label: 'Early Wave Calls', value: String(lastSummary?.earlyWaveCalls ?? 0) },
        ]}
        lossReason={lastSummary?.won ? '' : 'Town health dropped to 0 before repelling all zombie waves.'}
        lossTip="Combine Ice Spires to slow runners & Electric Tesla vs Armored!"
        verifying={verifying}
        verifyError={verifyError}
        onRetryVerify={() => settleRound(sessionId, lastSummary, levelCfg)}
        diamondsGranted={resultData?.credited ?? 0}
        canDoubleWithAd={canDouble}
        adDoubling={adDoubling}
        alreadyDoubled={alreadyDoubled}
        onDoubleWithAd={handleDoubleReward}
        canReviveWithAd={Boolean(!lastSummary?.won && !simRef.current?.revivedOnce)}
        adReviving={adReviving}
        onReviveWithAd={handleDefeatReviveAd}
        primaryLabel={lastSummary?.won && selectedLevel < 30 ? `Next Stage (${selectedLevel + 1})` : 'Back to Map'}
        onPrimary={() => {
          setResultOpen(false);
          if (lastSummary?.won && selectedLevel < 30) startStage(selectedLevel + 1);
          else setPhase('home');
        }}
        secondaryLabel="Replay Stage"
        onSecondary={() => startStage(selectedLevel)}
      />
    </GameShell>
  );
}
