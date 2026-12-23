import { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Lock, Play, Pizza, Slice, Sparkles, Star, Trash2, Video } from 'lucide-react';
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
import { Button, Card, Toast } from '../../components/ui/index.js';
import {
  CUSTOMER_TYPES,
  LOCATIONS,
  RECIPES,
  SHOP_STAR_UPGRADES,
  TOPPINGS,
  buildPizzaDayConfig,
  isRecipeMatch,
} from './pizzaData.js';
import './pizzaEmpire.css';

const TUTORIAL_STEPS = [
  'Check customer tickets at the top! Tap Dough → Sauce → Toppings matching their order.',
  'Bake in the oven and tap Remove inside the glowing Green Zone for a Perfect Bake (+50 bonus).',
  'Slice & Box your baked pizza, then tap a customer ticket to serve! Build up to 3x Combo!',
];

export default function PizzaEmpireGame() {
  const { syncServerBalance } = useRewards();
  const [phase, setPhase] = useState('home'); // home | playing
  const [selectedDay, setSelectedDay] = useState(1);
  const [selectedLocId, setSelectedLocId] = useState('street_cart');
  const [paused, setPaused] = useState(false);
  const [vipRushPreGame, setVipRushPreGame] = useState(false);
  const [lobbyInfo, setLobbyInfo] = useState(null);
  const [toast, setToast] = useState('');

  // Day session state
  const [sessionId, setSessionId] = useState('');
  const [timeLeftMs, setTimeLeftMs] = useState(120_000);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [perfectOrders, setPerfectOrders] = useState(0);
  const [regularOrders, setRegularOrders] = useState(0);
  const [orders, setOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);

  // Prep board
  const [prep, setPrep] = useState({ hasDough: false, hasSauce: false, toppings: [] });
  // Ovens & Box
  const [ovens, setOvens] = useState([]);
  const [boxedPizzas, setBoxedPizzas] = useState([]);

  // Results
  const [resultOpen, setResultOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [resultData, setResultData] = useState(null);
  const [adDoubling, setAdDoubling] = useState(false);
  const [alreadyDoubled, setAlreadyDoubled] = useState(false);

  const pausedRef = useRef(false);
  const finishedRef = useRef(false);
  const nextOrderIdRef = useRef(1);
  const spawnTimerRef = useRef(0);
  const scoreRef = useRef(0);
  const perfectRef = useRef(0);
  const regularRef = useRef(0);
  const servingGuardRef = useRef(false);

  pausedRef.current = paused;
  scoreRef.current = score;
  perfectRef.current = perfectOrders;
  regularRef.current = regularOrders;

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2300);
  }, []);

  const refreshLobby = useCallback(async () => {
    try {
      const data = await fetchLobbyState();
      setLobbyInfo(data);
      const unlocked = Math.min(40, Number(data?.progress?.pizza_empire?.unlockedLevel || 1));
      setSelectedDay(unlocked);
      const loc = buildPizzaDayConfig(unlocked).location;
      setSelectedLocId(loc.id);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    refreshLobby();
    return () => {
      audioManager.stopMusic();
    };
  }, [refreshLobby]);

  const prog = lobbyInfo?.progress?.pizza_empire || { unlockedLevel: 1, bestScore: 0, starsByLevel: {} };
  const totalStars = Object.values(prog.starsByLevel || {}).reduce((a, b) => a + Number(b || 0), 0);
  const hasTwinOven = totalStars >= 3 || selectedDay >= 4;
  const hasPatioSeats = totalStars >= 8;
  const hasHelperChef = totalStars >= 15;
  const hasTripleOven = totalStars >= 24;
  const hasDecor = totalStars >= 35;

  const greenMin = hasTripleOven ? 0.48 : 0.54;
  const greenMax = hasTripleOven ? 0.85 : 0.80;

  const dayCfg = buildPizzaDayConfig(selectedDay);

  const spawnCustomerOrder = useCallback(
    (dayConf, vipFlag) => {
      const availableRecipes = RECIPES.filter((r) => r.minDay <= dayConf.day);
      const recipe =
        availableRecipes[Math.floor(Math.random() * availableRecipes.length)] || RECIPES[0];
      const pool = vipFlag && Math.random() < 0.45 ? ['vip'] : dayConf.customerPool;
      const typeKey = pool[Math.floor(Math.random() * pool.length)] || 'regular';
      const cust = CUSTOMER_TYPES[typeKey];
      const maxPatienceMs = Math.round(cust.patienceSec * 1000 * (hasPatioSeats ? 1.2 : 1));
      const id = `ord_${nextOrderIdRef.current++}`;
      audioManager.play('doorBell');
      return {
        id,
        typeKey,
        label: cust.label,
        recipe,
        pizzasRemaining: dayConf.guided ? 1 : cust.pizzas,
        bonusScore: cust.bonusScore,
        strictPerfect: cust.strictPerfect,
        patienceMs: maxPatienceMs,
        maxPatienceMs,
      };
    },
    [hasPatioSeats]
  );

  const finishBusinessDay = useCallback(
    async (sid, conf) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      audioManager.stopMusic();
      setVerifying(true);
      setVerifyError('');
      setResultOpen(true);

      const finalScore = scoreRef.current;
      const reachedTarget = finalScore >= conf.salesTarget;
      const stars = !reachedTarget
        ? 0
        : finalScore >= conf.starThresholds[2]
        ? 3
        : finalScore >= conf.starThresholds[1]
        ? 2
        : 1;

      try {
        const res = await submitGameSession({
          sessionId: sid,
          gameId: 'pizza_empire',
          level: conf.day,
          mode: conf.isEvent ? 'event' : 'standard',
          result: reachedTarget ? 'win' : 'loss',
          reachedTarget,
          score: finalScore,
          stars,
          perfectOrders: perfectRef.current,
          regularOrders: regularRef.current,
          boosted: vipRushPreGame,
        });
        setResultData(res);
        setVerifying(false);
        if (res.balance !== undefined && res.balance !== null) {
          await syncServerBalance(res.balance, {
            balanceUnits: res.balanceUnits,
            refreshHistory: true,
          });
        }
        audioManager.play(reachedTarget ? 'victory' : 'defeat');
        if (res.isNewRecord) setTimeout(() => audioManager.play('newRecord'), 450);
        refreshLobby();
      } catch (err) {
        setVerifying(false);
        setVerifyError(err?.message || 'Unable to verify business day.');
      }
    },
    [refreshLobby, syncServerBalance, vipRushPreGame]
  );

  const startBusinessDay = async (dayNum = selectedDay) => {
    audioManager.unlockFromGesture();
    audioManager.play('levelStart');
    const conf = buildPizzaDayConfig(dayNum);
    setSelectedDay(dayNum);
    finishedRef.current = false;
    servingGuardRef.current = false;
    setResultOpen(false);
    setResultData(null);
    setAlreadyDoubled(false);
    setVerifyError('');

    let sid = `pe_local_${Date.now()}`;
    try {
      const sRes = await startGameSession({
        gameId: 'pizza_empire',
        level: conf.day,
        mode: conf.isEvent ? 'event' : 'standard',
        adPreGameUsed: vipRushPreGame,
      });
      sid = sRes.sessionId;
    } catch {
      // fallback offline
    }

    setSessionId(sid);
    setScore(0);
    setCombo(1);
    setPerfectOrders(0);
    setRegularOrders(0);
    setTimeLeftMs(conf.durationSec * 1000);
    setPrep({ hasDough: hasHelperChef, hasSauce: false, toppings: [] });
    setOvens(Array.from({ length: hasTripleOven ? 3 : conf.day >= 4 || hasTwinOven ? 2 : 1 }, (_, i) => ({
      slot: i,
      pizza: null,
      progress: 0,
      dinged: false,
      burntSounded: false,
    })));
    setBoxedPizzas([]);
    const firstOrder = spawnCustomerOrder(conf, vipRushPreGame);
    setOrders([firstOrder]);
    setSelectedOrderId(firstOrder.id);
    spawnTimerRef.current = 4500;
    setPaused(false);
    setPhase('playing');
    audioManager.startMusic('pizza_empire', { rateMultiplier: conf.isEvent ? 1.2 : 1 });
  };

  // Fixed-tick kitchen loop (100ms ticks cleanly paused during pause/ads/blur)
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const conf = buildPizzaDayConfig(selectedDay);
    const id = setInterval(() => {
      if (pausedRef.current || finishedRef.current) return;

      setTimeLeftMs((prev) => {
        const next = Math.max(0, prev - 100);
        if (next <= 20_000) audioManager.setMusicTempo(1.28);
        if (next <= 0) {
          finishBusinessDay(sessionId, conf);
        }
        return next;
      });

      // Update customer patience & spawn new orders
      setOrders((prevOrders) => {
        const updated = [];
        let lostPatience = false;
        for (const o of prevOrders) {
          const left = o.patienceMs - 100;
          if (left <= 0) {
            lostPatience = true;
          } else {
            updated.push({ ...o, patienceMs: left });
          }
        }
        if (lostPatience) {
          audioManager.play('customerGrumble');
          setCombo(1);
        }

        spawnTimerRef.current -= 100;
        if (updated.length === 0 || (spawnTimerRef.current <= 0 && updated.length < (conf.guided ? 1 : 3))) {
          spawnTimerRef.current = conf.isEvent ? 4800 : 6200;
          updated.push(spawnCustomerOrder(conf, vipRushPreGame));
        }
        return updated;
      });

      // Update ovens
      setOvens((prevOvens) =>
        prevOvens.map((slot) => {
          if (!slot.pizza) return slot;
          const speed = hasTwinOven ? 0.0155 : 0.0185; // ~5.5s total bake
          const nextProg = Math.min(1.05, slot.progress + speed);
          if (!slot.dinged && nextProg >= greenMin) {
            audioManager.play('ovenDing');
          }
          if (!slot.burntSounded && nextProg > greenMax) {
            audioManager.play('burnSizzle');
          }
          return {
            ...slot,
            progress: nextProg,
            dinged: slot.dinged || nextProg >= greenMin,
            burntSounded: slot.burntSounded || nextProg > greenMax,
          };
        })
      );
    }, 100);

    return () => clearInterval(id);
  }, [
    finishBusinessDay,
    greenMax,
    greenMin,
    hasTwinOven,
    phase,
    selectedDay,
    sessionId,
    spawnCustomerOrder,
    vipRushPreGame,
  ]);

  const activeOrder = orders.find((o) => o.id === selectedOrderId) || orders[0] || null;
  const availableToppings = TOPPINGS.filter((t) => t.unlockDay <= dayCfg.day);

  const handlePutInOven = () => {
    if (!prep.hasDough || !prep.hasSauce) {
      audioManager.play('error');
      showToast('Add Dough and Sauce first!');
      return;
    }
    const emptyIdx = ovens.findIndex((o) => !o.pizza);
    if (emptyIdx === -1) {
      audioManager.play('error');
      showToast('All ovens busy! Remove a pizza first.');
      return;
    }
    const built = { toppings: [...prep.toppings] };
    setOvens((prev) =>
      prev.map((slot, i) =>
        i === emptyIdx
          ? { ...slot, pizza: built, progress: 0, dinged: false, burntSounded: false }
          : slot
      )
    );
    setPrep({ hasDough: hasHelperChef, hasSauce: false, toppings: [] });
    audioManager.play('tap');
  };

  const handleTakeFromOven = (slotIdx) => {
    const slot = ovens[slotIdx];
    if (!slot || !slot.pizza) return;
    if (slot.progress < greenMin) {
      audioManager.play('error');
      showToast('Still raw! Wait for the Green Zone.');
      return;
    }
    const burnt = slot.progress > greenMax;
    const perfectBake = !burnt && slot.progress >= greenMin && slot.progress <= greenMax;

    setOvens((prev) =>
      prev.map((s, i) => (i === slotIdx ? { ...s, pizza: null, progress: 0, dinged: false, burntSounded: false } : s))
    );

    if (burnt) {
      audioManager.play('burnSizzle');
      setCombo(1);
      showToast('Burnt pizza trashed! Combo reset.');
      return;
    }

    audioManager.play('slicer');
    setBoxedPizzas((prev) => [
      ...prev.slice(-2),
      {
        id: `box_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        toppings: slot.pizza.toppings,
        perfectBake,
      },
    ]);
  };

  const handleServeOrder = (order) => {
    if (servingGuardRef.current) return; // Prevent double-tap double serve
    if (boxedPizzas.length === 0) {
      setSelectedOrderId(order.id);
      audioManager.play('tap');
      return;
    }

    servingGuardRef.current = true;
    const boxIdx = boxedPizzas.findIndex((b) => isRecipeMatch(b.toppings, order.recipe));
    const chosenBox = boxIdx >= 0 ? boxedPizzas[boxIdx] : boxedPizzas[0];
    const removeIdx = boxIdx >= 0 ? boxIdx : 0;
    const recipeCorrect = isRecipeMatch(chosenBox.toppings, order.recipe);

    setBoxedPizzas((prev) => prev.filter((_, i) => i !== removeIdx));

    if (!recipeCorrect || (order.strictPerfect && !chosenBox.perfectBake)) {
      audioManager.play('customerGrumble');
      setCombo(1);
      showToast(
        order.strictPerfect
          ? 'Food Critic demanded perfection! Combo reset.'
          : 'Wrong toppings for this order! Combo reset.'
      );
      setTimeout(() => { servingGuardRef.current = false; }, 120);
      return;
    }

    const patienceRatio = order.patienceMs / order.maxPatienceMs;
    const patienceBonus = Math.round(patienceRatio * 50);
    const bakeBonus = chosenBox.perfectBake ? 50 : 0;
    const basePts = 100 + patienceBonus + bakeBonus + (order.bonusScore || 0);
    const earned = Math.round(basePts * combo * (hasDecor ? 1.1 : 1));
    const nextCombo = Math.min(3, combo + 0.5);

    setScore((s) => s + earned);
    setCombo(nextCombo);
    if (chosenBox.perfectBake) setPerfectOrders((p) => p + 1);
    else setRegularOrders((r) => r + 1);

    audioManager.play('customerCheer', { combo: Math.round(nextCombo * 2) });

    setOrders((prev) =>
      prev.flatMap((o) => {
        if (o.id !== order.id) return [o];
        if (o.pizzasRemaining > 1) {
          return [{ ...o, pizzasRemaining: o.pizzasRemaining - 1 }];
        }
        return [];
      })
    );
    setTimeout(() => { servingGuardRef.current = false; }, 120);
  };

  const handleVipRushAd = async () => {
    if (vipRushPreGame) return;
    audioManager.unlockFromGesture();
    const res = await adManager.watchRewardedAd({
      gameId: 'pizza_empire',
      placement: 'vip_rush',
      format: 'popup',
    });
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    setVipRushPreGame(true);
    audioManager.play('powerup');
    showToast('VIP Rush activated for this business day!');
  };

  const handleDoubleReward = async () => {
    if (adDoubling || alreadyDoubled || !resultData?.credited) return;
    setAdDoubling(true);
    const adRes = await adManager.watchRewardedAd({
      gameId: 'pizza_empire',
      sessionId,
      placement: 'day_double',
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
        gameId: 'pizza_empire',
        placement: 'day_double',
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

  const locConf = LOCATIONS.find((l) => l.id === selectedLocId) || LOCATIONS[0];
  const dayOptions = Array.from(
    { length: locConf.days[1] - locConf.days[0] + 1 },
    (_, i) => locConf.days[0] + i
  );
  const globalRemaining = lobbyInfo?.dailyLimits?.globalRemainingDiamonds ?? 5;
  const dayStats = lobbyInfo?.dailyLimits?.byGame?.pizza_empire || {
    rewardedSessions: 0,
    sessionLimit: 8,
    adCounts: {},
    adLimits: { day_double: 4, vip_rush: 3 },
  };
  const canDouble =
    Boolean(resultData?.credited > 0) &&
    !alreadyDoubled &&
    globalRemaining > 0 &&
    (dayStats.adCounts?.day_double || 0) < (dayStats.adLimits?.day_double || 4);

  const reachedTarget = score >= dayCfg.salesTarget;

  return (
    <GameShell
      gameId="pizza_empire"
      title="Pizza Empire"
      subtitle={phase === 'playing' ? dayCfg.name : '40-Day Kitchen Tycoon'}
      inMatch={phase === 'playing'}
      isRewardedRound
      paused={paused}
      onPauseChange={setPaused}
      onRestart={() => startBusinessDay(selectedDay)}
      onExit={() => {
        audioManager.stopMusic();
        setPhase('home');
      }}
      tutorialSteps={TUTORIAL_STEPS}
    >
      <Toast message={toast} tone="danger" />

      {phase === 'home' && (
        <div className="pe-wrap">
          <div className="pe-hero">
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#FDE68A' }}>
                5 LOCATIONS • 40 BUSINESS DAYS
              </div>
              <h2 style={{ margin: '4px 0', fontSize: 21, fontWeight: 900 }}>
                0.15 Diamonds Per Day Clear
              </h2>
              <div style={{ fontSize: 12, opacity: 0.92 }}>
                Earn Stars to unlock bigger ovens &amp; Helper Chef!
              </div>
            </div>
            <MasterGameArtwork gameId="pizza_empire" size={64} />
          </div>

          <div className="row" style={{ gap: 8 }}>
            <Card style={{ flex: 1, textAlign: 'center', padding: 10 }}>
              <div className="rp-caption">Best Score</div>
              <div className="tabular" style={{ fontWeight: 900, fontSize: 16 }}>
                {(prog.bestScore || 0).toLocaleString()}
              </div>
            </Card>
            <Card style={{ flex: 1, textAlign: 'center', padding: 10 }}>
              <div className="rp-caption">Shop Stars</div>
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

          {/* Locations Strip */}
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
            {LOCATIONS.map((l) => (
              <button
                key={l.id}
                type="button"
                className={`bb-cat-chip ${selectedLocId === l.id ? 'bb-cat-chip--active' : ''}`}
                style={selectedLocId === l.id ? { background: l.color, borderColor: l.color } : undefined}
                onClick={() => {
                  audioManager.play('tap');
                  setSelectedLocId(l.id);
                }}
              >
                {l.name}
              </button>
            ))}
          </div>

          <div className="pe-days-grid">
            {dayOptions.map((d) => {
              const unlocked = d <= (prog.unlockedLevel || 1);
              const dStars = Number(prog.starsByLevel?.[String(d)] || 0);
              return (
                <button
                  key={d}
                  type="button"
                  disabled={!unlocked}
                  className={`pe-day-btn ${selectedDay === d ? 'pe-day-btn--active' : ''} ${!unlocked ? 'pe-day-btn--locked' : ''}`}
                  onClick={() => {
                    audioManager.play('tap');
                    setSelectedDay(d);
                  }}
                >
                  <span>D{d}</span>
                  {unlocked ? (
                    <span className="rp-caption tabular" style={{ fontSize: 10 }}>
                      {d % 5 === 0 ? '★EVT' : dStars > 0 ? `${dStars}★` : 'Open'}
                    </span>
                  ) : (
                    <Lock size={11} />
                  )}
                </button>
              );
            })}
          </div>

          <Card>
            <div style={{ fontWeight: 900, fontSize: 14 }}>{dayCfg.name}</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{dayCfg.note}</div>
            <div className="rp-caption tabular" style={{ marginTop: 6 }}>
              Sales Target: {dayCfg.salesTarget} pts • Reward: 0.15 Diamonds
            </div>
          </Card>

          <Card style={{ padding: 10 }}>
            <div className="rp-caption" style={{ fontWeight: 900, marginBottom: 4 }}>
              Kitchen Upgrades ({totalStars} Stars)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {SHOP_STAR_UPGRADES.map((u) => {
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
            variant={vipRushPreGame ? 'lime' : 'gold'}
            block
            disabled={vipRushPreGame}
            onClick={handleVipRushAd}
          >
            {vipRushPreGame ? <Sparkles size={18} /> : <Video size={18} />}
            <span>
              {vipRushPreGame ? 'VIP Rush Ready!' : 'Watch Ad: VIP Rush (+Bonus Score)'}
            </span>
          </Button>

          <Button variant="primary" block size="lg" onClick={() => startBusinessDay(selectedDay)}>
            <Play size={19} />
            <span>Open Kitchen (Day {selectedDay})</span>
          </Button>
        </div>
      )}

      {phase === 'playing' && (
        <div className="pe-wrap">
          {/* HUD Bar */}
          <div className="pe-hud-strip">
            <div>
              <div className="rp-caption">Sales Target: {dayCfg.salesTarget}</div>
              <div className="tabular" style={{ fontWeight: 900, fontSize: 17, color: score >= dayCfg.salesTarget ? '#15803D' : '#991B1B' }}>
                {score} pts {combo > 1 ? `(${combo}x)` : ''}
              </div>
            </div>
            <div className="tabular" style={{ fontWeight: 900, fontSize: 16 }}>
              {Math.floor(timeLeftMs / 60000)}:{String(Math.ceil((timeLeftMs % 60000) / 1000) % 60).padStart(2, '0')}
            </div>
          </div>

          {/* Customer Order Tickets */}
          <div className="pe-orders-row" aria-label="Customer Orders">
            {orders.map((o) => {
              const pct = Math.max(0, Math.round((o.patienceMs / o.maxPatienceMs) * 100));
              const isSelected = activeOrder?.id === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  className={`pe-ticket ${isSelected ? 'pe-ticket--selected' : ''}`}
                  onClick={() => handleServeOrder(o)}
                >
                  <div className="row" style={{ justifyContent: 'space-between', fontSize: 11, fontWeight: 900 }}>
                    <span>{o.label}</span>
                    {boxedPizzas.length > 0 && (
                      <span style={{ color: '#15803D' }}>Tap to Serve!</span>
                    )}
                  </div>
                  <div style={{ fontWeight: 900, fontSize: 13 }}>{o.recipe.name}</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#9A3412' }}>
                    {o.recipe.toppings.map((t) => TOPPINGS.find((x) => x.id === t)?.name).join(' + ')}
                    {o.pizzasRemaining > 1 ? ` (×${o.pizzasRemaining})` : ''}
                  </div>
                  <div className="progress" style={{ height: 6 }}>
                    <span style={{ width: `${pct}%`, background: pct < 30 ? '#DC2626' : '#16A34A' }} />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Prep Station */}
          <div className="pe-station">
            <div className="pe-pizza-board">
              <div
                className={`pe-pizza-disc ${prep.hasSauce ? 'pe-pizza-disc--sauce' : prep.hasDough ? 'pe-pizza-disc--dough' : ''}`}
              >
                {!prep.hasDough && <span className="rp-caption">Dough</span>}
                {prep.hasDough && !prep.hasSauce && <span className="rp-caption">Sauce</span>}
                {prep.hasSauce && (
                  <span style={{ fontSize: 11, fontWeight: 900, color: '#FFF' }}>
                    {prep.toppings.length} Top
                  </span>
                )}
              </div>

              <div className="col" style={{ flex: 1, gap: 6 }}>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`pe-ing-btn ${dayCfg.guided && !prep.hasDough ? 'pe-ing-btn--hint' : ''}`}
                    disabled={prep.hasDough}
                    onClick={() => {
                      audioManager.play('doughSlap');
                      setPrep((p) => ({ ...p, hasDough: true }));
                    }}
                  >
                    1. Dough
                  </button>
                  <button
                    type="button"
                    className={`pe-ing-btn ${dayCfg.guided && prep.hasDough && !prep.hasSauce ? 'pe-ing-btn--hint' : ''}`}
                    disabled={!prep.hasDough || prep.hasSauce}
                    onClick={() => {
                      audioManager.play('sauceSquish');
                      setPrep((p) => ({ ...p, hasSauce: true }));
                    }}
                  >
                    2. Sauce
                  </button>
                  <button
                    type="button"
                    className="pe-ing-btn"
                    onClick={() => {
                      audioManager.play('tap');
                      setPrep({ hasDough: hasHelperChef, hasSauce: false, toppings: [] });
                    }}
                    aria-label="Trash current pizza"
                  >
                    <Trash2 size={14} /> Trash
                  </button>
                </div>

                <div className="pe-toppings-grid">
                  {availableToppings.map((top) => {
                    const added = prep.toppings.includes(top.id);
                    const neededByActive = activeOrder?.recipe?.toppings.includes(top.id);
                    const highlightGuided = dayCfg.guided && prep.hasSauce && neededByActive && !added;
                    return (
                      <button
                        key={top.id}
                        type="button"
                        disabled={!prep.hasSauce || added}
                        className={`pe-ing-btn ${highlightGuided ? 'pe-ing-btn--hint' : ''}`}
                        style={added ? { background: '#DCFCE7', borderColor: '#16A34A' } : undefined}
                        onClick={() => {
                          audioManager.play('sprinkle');
                          setPrep((p) => ({ ...p, toppings: [...p.toppings, top.id] }));
                        }}
                      >
                        {added ? `✓ ${top.name}` : top.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <Button variant="primary" size="sm" onClick={handlePutInOven}>
              <Flame size={16} />
              <span>Bake in Oven</span>
            </Button>
          </div>

          {/* Ovens + Slice/Box Counter */}
          <div className="col" style={{ gap: 8 }}>
            {ovens.map((slot, idx) => (
              <div key={slot.slot} className="pe-oven-slot">
                <div className="row" style={{ justifyContent: 'space-between', fontSize: 12, fontWeight: 800 }}>
                  <span>
                    Oven #{idx + 1}:{' '}
                    {!slot.pizza
                      ? 'Empty'
                      : slot.progress > greenMax
                      ? 'BURNT!'
                      : slot.progress >= greenMin
                      ? 'GREEN ZONE — REMOVE NOW!'
                      : 'Baking...'}
                  </span>
                  {slot.pizza && (
                    <Button
                      size="sm"
                      variant={slot.progress >= greenMin && slot.progress <= greenMax ? 'lime' : 'danger'}
                      onClick={() => handleTakeFromOven(idx)}
                    >
                      <Slice size={14} /> Remove &amp; Slice
                    </Button>
                  )}
                </div>
                <div className="pe-oven-track">
                  <div
                    className="pe-oven-green"
                    style={{ left: `${greenMin * 100}%`, width: `${(greenMax - greenMin) * 100}%` }}
                  />
                  {slot.pizza && (
                    <div
                      className="pe-oven-cursor"
                      style={{
                        width: `${Math.min(100, slot.progress * 100)}%`,
                        background: slot.progress > greenMax ? '#EF4444' : slot.progress >= greenMin ? '#22C55E' : '#F59E0B',
                      }}
                    />
                  )}
                </div>
              </div>
            ))}

            {boxedPizzas.length > 0 && (
              <Card style={{ padding: 10, background: '#DCFCE7', borderColor: '#22C55E' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="row" style={{ gap: 6, fontWeight: 900, fontSize: 13, color: '#14532D' }}>
                    <Pizza size={16} /> Ready to Serve: {boxedPizzas.length} Boxed
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#166534' }}>
                    Tap matching customer ticket above!
                  </span>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      <GameResultModal
        open={resultOpen}
        won={reachedTarget}
        title={reachedTarget ? `Day ${selectedDay} Cleared!` : 'Target Missed'}
        stars={resultData?.stars ?? 0}
        score={resultData?.score ?? score}
        bestScore={prog.bestScore || 0}
        isNewRecord={Boolean(resultData?.isNewRecord)}
        breakdown={[
          { label: 'Sales Target', value: `${dayCfg.salesTarget} pts` },
          { label: 'Perfect Bakes', value: String(perfectOrders) },
          { label: 'Total Orders', value: String(perfectOrders + regularOrders) },
        ]}
        lossReason={reachedTarget ? '' : `Reached ${score} out of ${dayCfg.salesTarget} sales points.`}
        lossTip="Serve pizzas in the glowing Green Zone to keep your 3x combo multiplier high!"
        progressPct={Math.min(100, Math.round((score / dayCfg.salesTarget) * 100))}
        nextGoalText={
          reachedTarget
            ? `Unlocked Day ${Math.min(40, selectedDay + 1)}!`
            : `Need ${Math.max(1, dayCfg.salesTarget - score)} more points to clear Day ${selectedDay}.`
        }
        verifying={verifying}
        verifyError={verifyError}
        onRetryVerify={() => finishBusinessDay(sessionId, dayCfg)}
        diamondsGranted={resultData?.credited ?? 0}
        canDoubleWithAd={canDouble}
        adDoubling={adDoubling}
        alreadyDoubled={alreadyDoubled}
        onDoubleWithAd={handleDoubleReward}
        primaryLabel={reachedTarget && selectedDay < 40 ? `Next Day (${selectedDay + 1})` : 'Back to Kitchen Map'}
        onPrimary={() => {
          setResultOpen(false);
          if (reachedTarget && selectedDay < 40) {
            startBusinessDay(selectedDay + 1);
          } else {
            setPhase('home');
          }
        }}
        secondaryLabel="Replay Day"
        onSecondary={() => startBusinessDay(selectedDay)}
      />
    </GameShell>
  );
}
