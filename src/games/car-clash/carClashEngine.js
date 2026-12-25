import { CAR_CLASH_CONFIG } from './carClashConfig.js';

const DEG = Math.PI / 180;
const HALF = CAR_CLASH_CONFIG.halfArena;

// Preallocated spatial hash grid for fast O(1) trail collision checks (zero per-frame allocs)
const GRID_CELL = 160;
const GRID_SIDE = Math.ceil((CAR_CLASH_CONFIG.arenaSize + 400) / GRID_CELL);
const GRID_ORIGIN = -HALF - 200;
const MAX_SEG_REFS = 16 * 80;

const gridStamp = new Int32Array(GRID_SIDE * GRID_SIDE);
const gridHead = new Int32Array(GRID_SIDE * GRID_SIDE);
const segNext = new Int32Array(MAX_SEG_REFS);
const segCarIdx = new Int16Array(MAX_SEG_REFS);
const segAx = new Float32Array(MAX_SEG_REFS);
const segAz = new Float32Array(MAX_SEG_REFS);
const segBx = new Float32Array(MAX_SEG_REFS);
const segBz = new Float32Array(MAX_SEG_REFS);
let gridGen = 1;
let segCount = 0;

function resetGrid() {
  gridGen += 1;
  if (gridGen > 1_000_000_000) {
    gridStamp.fill(0);
    gridGen = 1;
  }
  segCount = 0;
}

function insertSegment(carIdx, ax, az, bx, bz) {
  if (segCount >= MAX_SEG_REFS) return;
  const minX = Math.min(ax, bx);
  const maxX = Math.max(ax, bx);
  const minZ = Math.min(az, bz);
  const maxZ = Math.max(az, bz);
  const cx0 = clamp(Math.floor((minX - GRID_ORIGIN) / GRID_CELL), 0, GRID_SIDE - 1);
  const cx1 = clamp(Math.floor((maxX - GRID_ORIGIN) / GRID_CELL), 0, GRID_SIDE - 1);
  const cz0 = clamp(Math.floor((minZ - GRID_ORIGIN) / GRID_CELL), 0, GRID_SIDE - 1);
  const cz1 = clamp(Math.floor((maxZ - GRID_ORIGIN) / GRID_CELL), 0, GRID_SIDE - 1);
  for (let cz = cz0; cz <= cz1; cz++) {
    const row = cz * GRID_SIDE;
    for (let cx = cx0; cx <= cx1; cx++) {
      if (segCount >= MAX_SEG_REFS) return;
      const cell = row + cx;
      const id = segCount++;
      segCarIdx[id] = carIdx;
      segAx[id] = ax;
      segAz[id] = az;
      segBx[id] = bx;
      segBz[id] = bz;
      if (gridStamp[cell] !== gridGen) {
        gridStamp[cell] = gridGen;
        segNext[id] = -1;
      } else {
        segNext[id] = gridHead[cell];
      }
      gridHead[cell] = id;
    }
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function distSqToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  let t = 0;
  if (lenSq > 0.0001) {
    t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
  }
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

function randRange(lo, hi) {
  return lo + Math.random() * (hi - lo);
}

function pickBotSkill() {
  const r = Math.random();
  if (r < CAR_CLASH_CONFIG.botSkillWeights.easy) return 'easy';
  if (r < CAR_CLASH_CONFIG.botSkillWeights.easy + CAR_CLASH_CONFIG.botSkillWeights.medium) {
    return 'medium';
  }
  return 'hard';
}

function pickRandomCarModel(exclude = -1) {
  const id = Math.floor(Math.random() * 4);
  if (id === exclude) return (id + 1 + Math.floor(Math.random() * 3)) % 4;
  return id;
}

const MAX_TRAIL_PTS = 48;

function makeTrailPool() {
  const pts = [];
  for (let i = 0; i < MAX_TRAIL_PTS; i++) {
    pts.push({ x: 0, z: 0, dist: 0 });
  }
  return pts;
}

function makeCar({ id, carIdx, isPlayer, modelId, x, z, heading, skill = 'medium' }) {
  const [minDelay, maxDelay] = CAR_CLASH_CONFIG.botReactionMs[skill] || [240, 360];
  return {
    id,
    carIdx,
    isPlayer,
    modelId,
    alive: true,
    x,
    z,
    prevX: x,
    prevZ: z,
    vx: Math.sin(heading) * CAR_CLASH_CONFIG.cruiseSpeed,
    vz: Math.cos(heading) * CAR_CLASH_CONFIG.cruiseSpeed,
    heading,
    prevHeading: heading,
    speed: CAR_CLASH_CONFIG.cruiseSpeed,
    driftHeld: false,
    driftTime: 0,
    gripFactor: CAR_CLASH_CONFIG.gripNormal,
    releaseBlend: 1,
    boostTimer: 0,
    boostCharge: 0, // seconds charged (0..boostCooldownSec)
    boostReady: false,
    slipAmount: 0,
    shieldTimer: CAR_CLASH_CONFIG.spawnShieldSec,
    respawnTimer: 0,
    // Preallocated circular trail buffer (zero allocations during gameplay)
    trail: [], // kept for backwards test compatibility when overridden
    trailBuf: makeTrailPool(),
    trailHead: 0,
    trailLen: 0,
    trailTotalDist: 0,
    skidAccum: 0,
    smokeAccum: 0,
    skill,
    reactionDelaySec: randRange(minDelay, maxDelay) / 1000,
    aiTimer: 0,
    aiTargetAngle: heading,
    aiWantDrift: false,
    aiMode: 'wander',
    aiModeTimer: randRange(1.5, 3.5),
    wanderAngle: heading,
  };
}

function resetCarInPlace(car, { modelId, x, z, heading, skill }) {
  const [minDelay, maxDelay] = CAR_CLASH_CONFIG.botReactionMs[skill] || [240, 360];
  car.modelId = modelId;
  car.alive = true;
  car.x = x;
  car.z = z;
  car.prevX = x;
  car.prevZ = z;
  car.vx = Math.sin(heading) * CAR_CLASH_CONFIG.cruiseSpeed;
  car.vz = Math.cos(heading) * CAR_CLASH_CONFIG.cruiseSpeed;
  car.heading = heading;
  car.prevHeading = heading;
  car.speed = CAR_CLASH_CONFIG.cruiseSpeed;
  car.driftHeld = false;
  car.driftTime = 0;
  car.gripFactor = CAR_CLASH_CONFIG.gripNormal;
  car.releaseBlend = 1;
  car.boostTimer = 0;
  car.boostCharge = 0;
  car.boostReady = false;
  car.slipAmount = 0;
  car.shieldTimer = CAR_CLASH_CONFIG.spawnShieldSec;
  car.respawnTimer = 0;
  car.trail = [];
  car.trailHead = 0;
  car.trailLen = 0;
  car.trailTotalDist = 0;
  car.skidAccum = 0;
  car.smokeAccum = 0;
  car.skill = skill;
  car.reactionDelaySec = randRange(minDelay, maxDelay) / 1000;
  car.aiTimer = 0;
  car.aiTargetAngle = heading;
  car.aiWantDrift = false;
  car.aiMode = 'wander';
  car.aiModeTimer = randRange(1.5, 3.5);
  car.wanderAngle = heading;
}

function getTrailPointCount(car) {
  return car.trail && car.trail.length > 0 ? car.trail.length : car.trailLen;
}

function getTrailPointAt(car, logicalIdx) {
  if (car.trail && car.trail.length > 0) return car.trail[logicalIdx];
  const idx = (car.trailHead - car.trailLen + logicalIdx + MAX_TRAIL_PTS) % MAX_TRAIL_PTS;
  return car.trailBuf[idx];
}

function pushTrailPoint(car) {
  const rx = car.x - Math.sin(car.heading) * CAR_CLASH_CONFIG.rearOffset;
  const rz = car.z - Math.cos(car.heading) * CAR_CLASH_CONFIG.rearOffset;
  if (car.trailLen === 0) {
    const p = car.trailBuf[0];
    p.x = rx;
    p.z = rz;
    p.dist = 0;
    car.trailHead = 1;
    car.trailLen = 1;
    car.trailTotalDist = 0;
    return;
  }
  const prevIdx = (car.trailHead - 1 + MAX_TRAIL_PTS) % MAX_TRAIL_PTS;
  const prev = car.trailBuf[prevIdx];
  const d = Math.hypot(rx - prev.x, rz - prev.z);
  if (d >= CAR_CLASH_CONFIG.trailSegmentSpacing) {
    car.trailTotalDist += d;
    const slot = car.trailBuf[car.trailHead];
    slot.x = rx;
    slot.z = rz;
    slot.dist = car.trailTotalDist;
    car.trailHead = (car.trailHead + 1) % MAX_TRAIL_PTS;
    if (car.trailLen < MAX_TRAIL_PTS) car.trailLen += 1;
    const cutoff = car.trailTotalDist - CAR_CLASH_CONFIG.trailLength;
    while (car.trailLen > 2) {
      const oldestIdx = (car.trailHead - car.trailLen + 1 + MAX_TRAIL_PTS) % MAX_TRAIL_PTS;
      if (car.trailBuf[oldestIdx].dist < cutoff) car.trailLen -= 1;
      else break;
    }
  }
}

function createParticlePool(size, factory) {
  const arr = [];
  for (let i = 0; i < size; i++) arr.push(factory());
  return { items: arr, cursor: 0, size };
}

export function createCarClashState({ selectedCarId = null, lastCarId = -1 } = {}) {
  // Always assign player a random car model on each new run (changes across runs when lastCarId given)
  const playerModelId =
    selectedCarId !== null && Number.isFinite(selectedCarId)
      ? clamp(Math.floor(selectedCarId), 0, 3)
      : pickRandomCarModel(lastCarId);

  const player = makeCar({
    id: 'player',
    carIdx: 0,
    isPlayer: true,
    modelId: playerModelId,
    x: 0,
    z: 0,
    heading: 0,
  });
  pushTrailPoint(player);

  const bots = [];
  for (let i = 0; i < CAR_CLASH_CONFIG.botTargetCount; i++) {
    const angle = (i / CAR_CLASH_CONFIG.botTargetCount) * Math.PI * 2;
    const radius = randRange(760, 1240);
    const bot = makeCar({
      id: `bot_${i}`,
      carIdx: i + 1,
      isPlayer: false,
      modelId: Math.floor(Math.random() * 4),
      x: clamp(Math.cos(angle) * radius, -HALF + 160, HALF - 160),
      z: clamp(Math.sin(angle) * radius, -HALF + 160, HALF - 160),
      heading: angle + Math.PI * 0.5 + randRange(-0.4, 0.4),
      skill: pickBotSkill(),
    });
    pushTrailPoint(bot);
    bots.push(bot);
  }

  return {
    player,
    bots,
    allCars: [player, ...bots],
    diamonds: [],
    skidPool: createParticlePool(CAR_CLASH_CONFIG.maxSkidMarks, () => ({
      active: false, x: 0, z: 0, heading: 0, age: 0, life: 1,
    })),
    smokePool: createParticlePool(CAR_CLASH_CONFIG.maxSmokeParticles, () => ({
      active: false, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, age: 0, life: 1, size: 10,
    })),
    sparkPool: createParticlePool(CAR_CLASH_CONFIG.maxSparkParticles, () => ({
      active: false, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, age: 0, life: 1, size: 6, color: '#FDE047',
    })),
    nextDiamondTimer: randRange(1.0, 2.0),
    diamondSeq: 1,
    elapsedSec: 0,
    diamondsTenths: 0,
    eliminations: 0,
    gameOver: false,
    deathReason: '',
    shakeTimer: 0,
    shakePower: 0,
    camX: 0,
    camZ: 0,
    events: [],
    qualityLevel: 2, // 2 = high, 1 = medium, 0 = low (auto-scales if FPS drops)
  };
}

function safeSpawnPointForBot(state) {
  const p = state.player;
  for (let attempt = 0; attempt < 20; attempt++) {
    const x = randRange(-HALF + 160, HALF - 160);
    const z = randRange(-HALF + 160, HALF - 160);
    if (Math.hypot(x - p.x, z - p.z) < CAR_CLASH_CONFIG.botSpawnMinPlayerDist) continue;
    let tooClose = false;
    for (let i = 0; i < state.bots.length; i++) {
      const b = state.bots[i];
      if (b.alive && Math.hypot(x - b.x, z - b.z) < 220) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) return { x, z };
  }
  return {
    x: p.x >= 0 ? -HALF + 260 : HALF - 260,
    z: p.z >= 0 ? -HALF + 260 : HALF - 260,
  };
}

function spawnDiamond(state) {
  const margin = CAR_CLASH_CONFIG.diamondMinSafeWallDist;
  for (let attempt = 0; attempt < 20; attempt++) {
    const x = randRange(-HALF + margin, HALF - margin);
    const z = randRange(-HALF + margin, HALF - margin);
    if (Math.hypot(x - state.player.x, z - state.player.z) < CAR_CLASH_CONFIG.diamondMinPlayerDist) {
      continue;
    }
    let bad = false;
    for (let i = 0; i < state.diamonds.length; i++) {
      const d = state.diamonds[i];
      if (Math.hypot(x - d.x, z - d.z) < 240) {
        bad = true;
        break;
      }
    }
    if (!bad) {
      state.diamonds.push({
        id: `dia_${Date.now()}_${state.diamondSeq++}`,
        x,
        z,
        age: 0,
        life: CAR_CLASH_CONFIG.diamondLifeSec,
      });
      state.events.push({ type: 'diamond_spawn', x, z });
      return;
    }
  }
}

function emitCrash(state, x, z, color) {
  const count = state.qualityLevel === 0 ? 8 : state.qualityLevel === 1 ? 14 : 20;
  const pool = state.sparkPool;
  for (let i = 0; i < count; i++) {
    const slot = pool.items[pool.cursor];
    pool.cursor = (pool.cursor + 1) % pool.size;
    const ang = randRange(0, Math.PI * 2);
    const spd = randRange(80, 310);
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.y = 16;
    slot.vx = Math.cos(ang) * spd;
    slot.vz = Math.sin(ang) * spd;
    slot.vy = randRange(90, 240);
    slot.age = 0;
    slot.life = randRange(0.3, 0.65);
    slot.color = i % 2 === 0 ? color : '#FDE047';
    slot.size = randRange(5, 10);
  }
}

function killCar(state, car, reason) {
  if (!car.alive) return;
  car.alive = false;
  car.respawnTimer = CAR_CLASH_CONFIG.botRespawnSec;
  car.trailLen = 0;
  car.trail = [];
  emitCrash(state, car.x, car.z, car.isPlayer ? '#B8F03C' : '#FF8A4C');
  state.events.push({
    type: 'crash',
    isPlayer: car.isPlayer,
    x: car.x,
    z: car.z,
    reason,
  });

  if (car.isPlayer) {
    state.gameOver = true;
    state.deathReason = reason;
    state.shakeTimer = 0.4;
    state.shakePower = 18;
  } else {
    state.shakeTimer = Math.max(state.shakeTimer, 0.12);
    state.shakePower = Math.max(state.shakePower, 5);
  }
}

function updateBotAi(state, bot, dt) {
  bot.aiTimer -= dt;
  bot.aiModeTimer -= dt;
  if (bot.aiModeTimer <= 0) {
    const r = Math.random();
    if (state.diamonds.length > 0 && r < 0.42) bot.aiMode = 'diamond';
    else if (state.player.alive && r < (bot.skill === 'hard' ? 0.78 : bot.skill === 'medium' ? 0.62 : 0.48)) {
      bot.aiMode = 'cutoff';
    } else {
      bot.aiMode = 'wander';
      bot.wanderAngle = bot.heading + randRange(-1.4, 1.4);
    }
    bot.aiModeTimer = randRange(1.4, 3.0);
  }
  if (bot.aiTimer > 0) return;
  bot.aiTimer = bot.reactionDelaySec;

  let targetX = bot.x + Math.sin(bot.wanderAngle) * 400;
  let targetZ = bot.z + Math.cos(bot.wanderAngle) * 400;

  if (bot.aiMode === 'diamond' && state.diamonds.length > 0) {
    let best = state.diamonds[0];
    let bestD = Infinity;
    for (let i = 0; i < state.diamonds.length; i++) {
      const d = state.diamonds[i];
      const dist = Math.hypot(d.x - bot.x, d.z - bot.z);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    targetX = best.x;
    targetZ = best.z;
  } else if (bot.aiMode === 'cutoff' && state.player.alive) {
    const lead = bot.skill === 'hard' ? 240 : bot.skill === 'medium' ? 180 : 110;
    targetX = state.player.x + Math.sin(state.player.heading) * lead;
    targetZ = state.player.z + Math.cos(state.player.heading) * lead;
  }

  const wallMargin = 240;
  if (bot.x > HALF - wallMargin) targetX = bot.x - 420;
  else if (bot.x < -HALF + wallMargin) targetX = bot.x + 420;
  if (bot.z > HALF - wallMargin) targetZ = bot.z - 420;
  else if (bot.z < -HALF + wallMargin) targetZ = bot.z + 420;

  const avoidChance = bot.skill === 'hard' ? 0.92 : bot.skill === 'medium' ? 0.72 : 0.45;
  if (Math.random() < avoidChance) {
    const px = bot.x + Math.sin(bot.heading) * 175;
    const pz = bot.z + Math.cos(bot.heading) * 175;
    const cx = clamp(Math.floor((px - GRID_ORIGIN) / GRID_CELL), 0, GRID_SIDE - 1);
    const cz = clamp(Math.floor((pz - GRID_ORIGIN) / GRID_CELL), 0, GRID_SIDE - 1);
    const cell = cz * GRID_SIDE + cx;
    if (gridStamp[cell] === gridGen) {
      let id = gridHead[cell];
      const dangerR2 = 68 * 68;
      while (id !== -1) {
        if (segCarIdx[id] !== bot.carIdx && distSqToSegment(px, pz, segAx[id], segAz[id], segBx[id], segBz[id]) < dangerR2) {
          const turnDir = Math.sin(wrapAngle(Math.atan2(targetX - bot.x, targetZ - bot.z) - bot.heading)) >= 0 ? 1 : -1;
          bot.aiTargetAngle = bot.heading + turnDir * 1.3;
          bot.aiWantDrift = bot.skill !== 'easy';
          return;
        }
        id = segNext[id];
      }
    }
  }

  const desired = Math.atan2(targetX - bot.x, targetZ - bot.z);
  const diff = Math.abs(wrapAngle(desired - bot.heading));
  bot.aiTargetAngle = desired;
  bot.aiWantDrift = diff > 0.75 && bot.skill !== 'easy';
}

function stepCarPhysics(state, car, steerInput, throttleHeld, dt, isBot = false) {
  car.prevX = car.x;
  car.prevZ = car.z;
  car.prevHeading = car.heading;
  if (car.shieldTimer > 0) car.shieldTimer = Math.max(0, car.shieldTimer - dt);

  // Player 10s boost charging (does not stack once ready; pauses while boost is active)
  if (car.isPlayer) {
    if (car.boostTimer > 0) {
      car.boostTimer = Math.max(0, car.boostTimer - dt);
    } else if (!car.boostReady) {
      car.boostCharge = Math.min(CAR_CLASH_CONFIG.boostCooldownSec, car.boostCharge + dt);
      if (car.boostCharge >= CAR_CLASH_CONFIG.boostCooldownSec) {
        car.boostReady = true;
        state.events.push({ type: 'boost_ready' });
      }
    }
  } else if (car.boostTimer > 0) {
    car.boostTimer = Math.max(0, car.boostTimer - dt);
  }

  const boosting = car.boostTimer > 0;
  // Natural drift on sharp turns (or stronger drift while boost is active)
  const sharpTurn = Math.abs(steerInput) >= CAR_CLASH_CONFIG.sharpTurnDriftThreshold;
  const driftingNow = sharpTurn || boosting;

  const wasDrifting = car.driftHeld;
  car.driftHeld = driftingNow;

  if (car.driftHeld) {
    car.driftTime += dt;
    car.releaseBlend = 0;
    car.gripFactor = boosting ? CAR_CLASH_CONFIG.gripDrift * 0.8 : CAR_CLASH_CONFIG.gripDrift;
  } else {
    if (wasDrifting && !car.isPlayer && car.driftTime >= CAR_CLASH_CONFIG.exitBoostMinDriftSec) {
      car.boostTimer = CAR_CLASH_CONFIG.exitBoostSec;
    }
    car.driftTime = 0;
    car.releaseBlend = Math.min(1, car.releaseBlend + dt / CAR_CLASH_CONFIG.gripRecoverySec);
    const s = car.releaseBlend * car.releaseBlend * (3 - 2 * car.releaseBlend);
    car.gripFactor = CAR_CLASH_CONFIG.gripDrift + (CAR_CLASH_CONFIG.gripNormal - CAR_CLASH_CONFIG.gripDrift) * s;
  }

  const turnDeg = car.driftHeld ? CAR_CLASH_CONFIG.turnRateDriftDeg : CAR_CLASH_CONFIG.turnRateNormalDeg;
  // Only steer proportionally to forward motion (still allows quick pivot during boost)
  const steerScale = boosting || throttleHeld || isBot ? 1 : Math.min(1, car.speed / 120);
  car.heading = wrapAngle(car.heading + steerInput * turnDeg * DEG * dt * steerScale);

  // Speed target: boost keeps moving forward at +70%; holding throttle drives; releasing slows down smoothly
  let targetSpeed = 0;
  if (boosting) {
    targetSpeed = CAR_CLASH_CONFIG.cruiseSpeed * CAR_CLASH_CONFIG.boostSpeedMult;
  } else if (throttleHeld || isBot) {
    targetSpeed = CAR_CLASH_CONFIG.cruiseSpeed;
    if (sharpTurn) targetSpeed *= CAR_CLASH_CONFIG.driftSpeedKeep;
  }

  const speedRate = targetSpeed >= car.speed ? CAR_CLASH_CONFIG.accelRate : CAR_CLASH_CONFIG.decelRate;
  const nextSpeed = car.speed + (targetSpeed - car.speed) * (1 - Math.exp(-speedRate * dt));

  const targetVx = Math.sin(car.heading) * nextSpeed;
  const targetVz = Math.cos(car.heading) * nextSpeed;
  const latBlend = 1 - Math.exp(-car.gripFactor * dt);
  car.vx += (targetVx - car.vx) * latBlend;
  car.vz += (targetVz - car.vz) * latBlend;
  const rawMag = Math.hypot(car.vx, car.vz);
  if (rawMag > 0.001) {
    const s = nextSpeed / rawMag;
    car.vx *= s;
    car.vz *= s;
    car.speed = nextSpeed;
  } else {
    car.vx = 0;
    car.vz = 0;
    car.speed = 0;
  }
  car.x += car.vx * dt;
  car.z += car.vz * dt;

  const rightX = Math.cos(car.heading);
  const rightZ = -Math.sin(car.heading);
  const lateralVel = Math.abs(car.vx * rightX + car.vz * rightZ);
  car.slipAmount = clamp(lateralVel / 180, 0, 1);

  if (state.qualityLevel > 0 && car.speed > 40 && (car.slipAmount > 0.2 || boosting)) {
    car.skidAccum += dt;
    car.smokeAccum += dt;
    const rx = car.x - Math.sin(car.heading) * 24;
    const rz = car.z - Math.cos(car.heading) * 24;
    if (car.skidAccum >= 0.045) {
      car.skidAccum = 0;
      const side = 13;
      const sp = state.skidPool;
      let s1 = sp.items[sp.cursor]; sp.cursor = (sp.cursor + 1) % sp.size;
      s1.active = true; s1.x = rx + rightX * side; s1.z = rz + rightZ * side; s1.heading = car.heading; s1.age = 0; s1.life = CAR_CLASH_CONFIG.skidLifeSec;
      let s2 = sp.items[sp.cursor]; sp.cursor = (sp.cursor + 1) % sp.size;
      s2.active = true; s2.x = rx - rightX * side; s2.z = rz - rightZ * side; s2.heading = car.heading; s2.age = 0; s2.life = CAR_CLASH_CONFIG.skidLifeSec;
    }
    const smokeEvery = boosting ? 0.032 : state.qualityLevel === 2 ? 0.06 : 0.1;
    if (car.smokeAccum >= smokeEvery) {
      car.smokeAccum = 0;
      const mp = state.smokePool;
      const m = mp.items[mp.cursor]; mp.cursor = (mp.cursor + 1) % mp.size;
      m.active = true; m.x = rx + randRange(-12, 12); m.z = rz + randRange(-12, 12); m.y = 8;
      m.vx = randRange(-16, 16); m.vz = randRange(-16, 16); m.vy = randRange(16, 36);
      m.age = 0; m.life = randRange(0.42, 0.72); m.size = boosting ? randRange(12, 20) : randRange(9, 16);

      // Gentle trailing energy sparks along the smooth cartoon ribbon
      if (state.qualityLevel >= 1 && (boosting || Math.random() < 0.45)) {
        const sp = state.sparkPool;
        const sk = sp.items[sp.cursor]; sp.cursor = (sp.cursor + 1) % sp.size;
        sk.active = true;
        sk.x = rx + randRange(-10, 10);
        sk.z = rz + randRange(-10, 10);
        sk.y = 6;
        sk.vx = randRange(-26, 26);
        sk.vz = randRange(-26, 26);
        sk.vy = randRange(12, 48);
        sk.age = 0;
        sk.life = boosting ? randRange(0.26, 0.48) : randRange(0.18, 0.34);
        sk.size = boosting ? randRange(5, 9) : randRange(3.5, 6);
        sk.color = car.isPlayer ? '#E4FF9A' : '#FFC49B';
      }
    }
  }

  pushTrailPoint(car);
}

export function triggerPlayerBoost(state) {
  const p = state?.player;
  if (!p || !p.alive || !p.boostReady || p.boostTimer > 0) return false;
  p.boostReady = false;
  p.boostCharge = 0;
  p.boostTimer = CAR_CLASH_CONFIG.boostDurationSec;
  state.events.push({ type: 'exit_boost', isPlayer: true, x: p.x, z: p.z });
  return true;
}

export function stepCarClash(state, dt, input = {}) {
  if (state.gameOver) {
    if (state.shakeTimer > 0) state.shakeTimer = Math.max(0, state.shakeTimer - dt);
    updateEffects(state, dt);
    return;
  }

  state.elapsedSec += dt;
  if (state.shakeTimer > 0) state.shakeTimer = Math.max(0, state.shakeTimer - dt);

  // Build spatial grid from current trail segments (zero heap allocs)
  resetGrid();
  const all = state.allCars;
  for (let c = 0; c < all.length; c++) {
    const car = all[c];
    if (!car.alive) continue;
    const len = getTrailPointCount(car);
    for (let k = 1; k < len; k++) {
      const a = getTrailPointAt(car, k - 1);
      const b = getTrailPointAt(car, k);
      insertSegment(c, a.x, a.z, b.x, b.z);
    }
  }

  // Player step (throttleHeld defaults to true when omitted for backwards unit test compatibility)
  const p = state.player;
  if (p.alive) {
    let steer = 0;
    const sens = clamp(Number(input.sensitivity || 1.0), 0.6, 1.6);
    if (input.targetAngle !== null && Number.isFinite(input.targetAngle)) {
      steer = clamp((wrapAngle(input.targetAngle - p.heading) / 0.55) * sens, -1, 1);
    } else if (Number.isFinite(input.steer)) {
      steer = clamp(input.steer * sens, -1, 1);
    }
    const throttleHeld = input.throttle !== undefined ? Boolean(input.throttle) : true;
    stepCarPhysics(state, p, steer, throttleHeld, dt, false);
  }

  // Bots step & safe respawn (reused in place!)
  for (let i = 0; i < state.bots.length; i++) {
    const bot = state.bots[i];
    if (!bot.alive) {
      bot.respawnTimer -= dt;
      if (bot.respawnTimer <= 0) {
        const sp = safeSpawnPointForBot(state);
        const heading = Math.atan2(p.x - sp.x, p.z - sp.z) + randRange(-0.9, 0.9);
        resetCarInPlace(bot, {
          modelId: Math.floor(Math.random() * 4),
          x: sp.x,
          z: sp.z,
          heading,
          skill: pickBotSkill(),
        });
        pushTrailPoint(bot);
      }
      continue;
    }
    updateBotAi(state, bot, dt);
    const steer = clamp(wrapAngle(bot.aiTargetAngle - bot.heading) / 0.55, -1, 1);
    stepCarPhysics(state, bot, steer, true, dt, true);
  }

  // Wall collisions: BOUNCE off boundary wall instead of eliminating!
  const wallLimit = HALF - CAR_CLASH_CONFIG.carBodyRadius;
  for (let i = 0; i < all.length; i++) {
    const car = all[i];
    if (!car.alive) continue;
    let bounced = false;
    if (car.x > wallLimit) {
      car.x = wallLimit;
      car.vx = -Math.abs(car.vx) * 0.65;
      bounced = true;
    } else if (car.x < -wallLimit) {
      car.x = -wallLimit;
      car.vx = Math.abs(car.vx) * 0.65;
      bounced = true;
    }
    if (car.z > wallLimit) {
      car.z = wallLimit;
      car.vz = -Math.abs(car.vz) * 0.65;
      bounced = true;
    } else if (car.z < -wallLimit) {
      car.z = -wallLimit;
      car.vz = Math.abs(car.vz) * 0.65;
      bounced = true;
    }
    if (bounced && Math.hypot(car.vx, car.vz) > 10) {
      car.heading = Math.atan2(car.vx, car.vz);
      if (car.isPlayer) {
        state.shakeTimer = Math.max(state.shakeTimer, 0.1);
        state.shakePower = Math.max(state.shakePower, 4);
      }
    }
  }

  // Body collisions: NOBODY is eliminated on car-to-car bump! Both cars physically bounce apart.
  // Only hitting another car's TRAIL eliminates a car.
  const minDist = CAR_CLASH_CONFIG.carBodyRadius * 2.0;
  const minDistSq = minDist * minDist;
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < all.length; j++) {
      const b = all[j];
      if (!b.alive) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        const d = Math.sqrt(Math.max(dSq, 0.01));
        const nx = dx / d;
        const nz = dz / d;
        const push = (minDist - d) * 0.55 + 2;
        a.x -= nx * push; a.z -= nz * push;
        b.x += nx * push; b.z += nz * push;
        const bounceImpulse = 135;
        a.vx -= nx * bounceImpulse; a.vz -= nz * bounceImpulse;
        b.vx += nx * bounceImpulse; b.vz += nz * bounceImpulse;
        if (a.isPlayer || b.isPlayer) {
          state.shakeTimer = Math.max(state.shakeTimer, 0.12);
          state.shakePower = Math.max(state.shakePower, 6);
        }
      }
    }
  }

  // Spatial-grid trail collisions (own trail harmless; rival trail eliminates)
  const hitR = CAR_CLASH_CONFIG.carBodyRadius * 0.72 + CAR_CLASH_CONFIG.trailCoreRadius;
  const hitRSq = hitR * hitR;
  for (let c = 0; c < all.length; c++) {
    const car = all[c];
    if (!car.alive || car.shieldTimer > 0) continue;
    const cx = clamp(Math.floor((car.x - GRID_ORIGIN) / GRID_CELL), 0, GRID_SIDE - 1);
    const cz = clamp(Math.floor((car.z - GRID_ORIGIN) / GRID_CELL), 0, GRID_SIDE - 1);
    const cell = cz * GRID_SIDE + cx;
    if (gridStamp[cell] !== gridGen) continue;
    let id = gridHead[cell];
    while (id !== -1) {
      const ownerIdx = segCarIdx[id];
      if (ownerIdx !== c && all[ownerIdx]?.alive) {
        if (distSqToSegment(car.x, car.z, segAx[id], segAz[id], segBx[id], segBz[id]) <= hitRSq) {
          if (ownerIdx === 0 && !car.isPlayer) state.eliminations += 1;
          killCar(state, car, car.isPlayer ? 'Hit a rival trail' : 'Eliminated by trail');
          break;
        }
      }
      id = segNext[id];
    }
  }

  // Diamond spawn & pickup
  state.nextDiamondTimer -= dt;
  if (state.nextDiamondTimer <= 0 && state.diamonds.length < CAR_CLASH_CONFIG.diamondMaxActive) {
    spawnDiamond(state);
    state.nextDiamondTimer = randRange(CAR_CLASH_CONFIG.diamondSpawnMinSec, CAR_CLASH_CONFIG.diamondSpawnMaxSec);
  }
  for (let i = state.diamonds.length - 1; i >= 0; i--) {
    const d = state.diamonds[i];
    d.age += dt;
    if (d.age >= d.life) {
      state.diamonds.splice(i, 1);
      continue;
    }
    if (p.alive && Math.hypot(p.x - d.x, p.z - d.z) <= CAR_CLASH_CONFIG.diamondPickupRadius) {
      state.diamondsTenths += CAR_CLASH_CONFIG.diamondTenthsPerPickup;
      state.events.push({ type: 'diamond_pickup', diamondId: d.id, x: d.x, z: d.z });
      state.diamonds.splice(i, 1);
    }
  }

  const camAlpha = 1 - Math.pow(1 - CAR_CLASH_CONFIG.cameraLerp, dt * 60);
  state.camX += (p.x - state.camX) * camAlpha;
  state.camZ += (p.z - state.camZ) * camAlpha;

  updateEffects(state, dt);
}

function updateEffects(state, dt) {
  const skids = state.skidPool.items;
  for (let i = 0; i < skids.length; i++) {
    const s = skids[i];
    if (!s.active) continue;
    s.age += dt;
    if (s.age >= s.life) s.active = false;
  }
  const smoke = state.smokePool.items;
  for (let i = 0; i < smoke.length; i++) {
    const s = smoke[i];
    if (!s.active) continue;
    s.age += dt;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.y += s.vy * dt;
    s.size += dt * 15;
    if (s.age >= s.life) s.active = false;
  }
  const sparks = state.sparkPool.items;
  for (let i = 0; i < sparks.length; i++) {
    const s = sparks[i];
    if (!s.active) continue;
    s.age += dt;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.y = Math.max(0, s.y + s.vy * dt);
    s.vy -= 480 * dt;
    if (s.age >= s.life) s.active = false;
  }
}

export function getTrailPointsExport(car, outX, outZ, outDist) {
  const len = car.trailLen;
  for (let i = 0; i < len; i++) {
    const idx = (car.trailHead - len + i + MAX_TRAIL_PTS) % MAX_TRAIL_PTS;
    const pt = car.trailBuf[idx];
    outX[i] = pt.x;
    outZ[i] = pt.z;
    outDist[i] = pt.dist;
  }
  return len;
}

export function getAliveCount(state) {
  let count = state.player.alive ? 1 : 0;
  for (let i = 0; i < state.bots.length; i++) if (state.bots[i].alive) count += 1;
  return count;
}

export function getNearestDiamond(state) {
  if (!state.diamonds.length) return null;
  let best = state.diamonds[0];
  let bestD = Infinity;
  for (let i = 0; i < state.diamonds.length; i++) {
    const d = state.diamonds[i];
    const dist = Math.hypot(d.x - state.player.x, d.z - state.player.z);
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  return best ? { diamond: best, dist: bestD } : null;
}

export { pickRandomCarModel };
