export const CAR_MODELS = [
  { id: 0, name: 'Viper', accent: '#B8F03C' },
  { id: 1, name: 'Blaze', accent: '#FF8A4C' },
  { id: 2, name: 'Phantom', accent: '#60A5FA' },
  { id: 3, name: 'Apex', accent: '#FACC15' },
];

export const CAR_CLASH_COLORS = {
  ground: '#5B8A56',
  groundPatch: '#5B8A56',
  arenaWall: '#E9C46A',
  playerTrail: '#B8F03C',
  botTrail: '#FF8A4C',
  hudPanel: '#1F2E27',
  playerOutline: '#FFFFFF',
};

export const CAR_CLASH_CONFIG = {
  // Arena & scale
  arenaSize: 3000,
  halfArena: 1500,
  wallThickness: 42,
  carLength: 80,
  carWidth: 42,
  carBodyRadius: 24,

  // Camera (top-down tilted 17 deg, zoomed out +40% more so nearby rivals are clearly visible)
  cameraTiltDeg: 17,
  cameraHeight: 1456,
  cameraLerp: 0.12,

  // Fixed 60 Hz physics step
  fixedDt: 1 / 60,
  maxFrameDt: 0.05,

  // Drift physics & manual drive/boost (Section 6 + Zoom/Boost update)
  cruiseSpeed: 320,
  decelRate: 5.0, // smooth slowdown when drive button is released
  accelRate: 6.5, // smooth acceleration when holding drive button
  turnRateNormalDeg: 150,
  turnRateDriftDeg: 230,
  sharpTurnDriftThreshold: 0.52,
  gripNormal: 8.0,
  gripDrift: 1.6,
  driftSpeedKeep: 0.92,
  gripRecoverySec: 0.35,
  // 10s charge -> 2.5s +70% speed boost on fresh tap
  boostCooldownSec: 10.0,
  boostDurationSec: 2.5,
  boostSpeedMult: 1.7,
  exitBoostMinDriftSec: 1.0,
  exitBoostMult: 1.15,
  exitBoostSec: 0.6,

  // Trails & elimination (Section 7 — thicker visible ribbon matched to hitbox)
  trailLength: 600,
  trailSegmentSpacing: 16,
  trailCoreRadius: 11.5, // matches thicker glowing visible core
  spawnShieldSec: 2.0,
  rearOffset: 34,

  // Bots (Section 8)
  botTargetCount: 12, // between 10 and 15 alive
  botRespawnSec: 3.0,
  botSpawnMinPlayerDist: 650,
  botSkillWeights: { easy: 0.5, medium: 0.35, hard: 0.15 },
  botReactionMs: {
    easy: [320, 450],
    medium: [220, 340],
    hard: [150, 230],
  },

  // Diamonds & scoring (Section 9, stored in whole tenths: 1 = 0.1)
  diamondSpawnMinSec: 4.0,
  diamondSpawnMaxSec: 6.0,
  diamondMaxActive: 5,
  diamondLifeSec: 8.0,
  diamondBlinkSec: 2.0,
  diamondPickupRadius: 40,
  diamondMinSafeWallDist: 160,
  diamondMinPlayerDist: 180,
  diamondTenthsPerPickup: 1,

  // Effects & controls
  maxSkidMarks: 260,
  skidLifeSec: 3.2,
  maxSmokeParticles: 160,
  maxSparkParticles: 120,
  driftBtnMinPx: 88,
  joyMaxRadius: 56,
  joyDeadZone: 0.12,

  // Local persistence keys
  storageBestKey: 'rp_car_clash_best_v1',
  storageSettingsKey: 'rp_car_clash_settings_v1',
};

export const DEFAULT_CAR_CLASH_SETTINGS = {
  leftHanded: false,
  sensitivity: 1.0,
  sound: true,
  music: true,
  vibration: true,
  selectedCarId: 0,
};

export function formatTenths(tenths) {
  const n = Math.max(0, Math.floor(Number(tenths) || 0));
  return `${Math.floor(n / 10)}.${n % 10}`;
}

export function loadCarClashBest() {
  try {
    const raw = localStorage.getItem(CAR_CLASH_CONFIG.storageBestKey);
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      bestTenths: Math.max(0, Math.floor(Number(parsed?.bestTenths || 0))),
      bestTimeSec: Math.max(0, Number(parsed?.bestTimeSec || 0)),
      bestElims: Math.max(0, Math.floor(Number(parsed?.bestElims || 0))),
    };
  } catch {
    return { bestTenths: 0, bestTimeSec: 0, bestElims: 0 };
  }
}

export function saveCarClashBest(tenths, timeSec, elims) {
  const prev = loadCarClashBest();
  const next = {
    bestTenths: Math.max(prev.bestTenths, Math.floor(tenths || 0)),
    bestTimeSec: Math.max(prev.bestTimeSec, Number(timeSec || 0)),
    bestElims: Math.max(prev.bestElims, Math.floor(elims || 0)),
  };
  try {
    localStorage.setItem(CAR_CLASH_CONFIG.storageBestKey, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function loadCarClashSettings() {
  try {
    const raw = localStorage.getItem(CAR_CLASH_CONFIG.storageSettingsKey);
    if (!raw) return { ...DEFAULT_CAR_CLASH_SETTINGS };
    const p = JSON.parse(raw);
    return {
      leftHanded: Boolean(p.leftHanded),
      sensitivity: Math.min(1.6, Math.max(0.6, Number(p.sensitivity || 1.0))),
      sound: p.sound !== false,
      music: p.music !== false,
      vibration: p.vibration !== false,
      selectedCarId: Math.min(3, Math.max(0, Math.floor(Number(p.selectedCarId || 0)))),
    };
  } catch {
    return { ...DEFAULT_CAR_CLASH_SETTINGS };
  }
}

export function saveCarClashSettings(settings) {
  try {
    localStorage.setItem(CAR_CLASH_CONFIG.storageSettingsKey, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}
