// Local device persistence for Zombie Survival progress with non-destructive 10 -> 15 level migration.
// Legacy v1 save (rp_zombie_survival_save_v1) is read if v2 is absent and kept intact for rollback safety.

const LEGACY_SAVE_KEY = 'rp_zombie_survival_save_v1';
const SAVE_KEY = 'rp_zombie_survival_save_v2';
const MAX_LEVEL = 15;

const DEFAULT_SAVE = {
  saveVersion: 2,
  horrorCampaignVersion: 2,
  unlockedLevel: 1,
  starsByLevel: {},
  bestTimeByLevel: {},
  bestFinishTimeByLevel: {},
  bestLanternsByLevel: {},
  bestScoreByLevel: {},
  diamondsByLevel: {},
  collectedDiamondsByLevel: {},
  totalDiamonds: 0,
  bombs: 2,
  soundEffects: true,
  music: true,
  vibration: true,
  tutorialSeen: false,
};

function sanitizeSave(parsed) {
  if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SAVE };
  const unlockedLevel = Number.isInteger(parsed.unlockedLevel)
    ? Math.max(1, Math.min(MAX_LEVEL, parsed.unlockedLevel))
    : 1;
  const starsByLevel =
    parsed.starsByLevel && typeof parsed.starsByLevel === 'object' ? { ...parsed.starsByLevel } : {};
  const bestTimeByLevel =
    parsed.bestTimeByLevel && typeof parsed.bestTimeByLevel === 'object'
      ? { ...parsed.bestTimeByLevel }
      : {};
  const bestFinishTimeByLevel =
    parsed.bestFinishTimeByLevel && typeof parsed.bestFinishTimeByLevel === 'object'
      ? { ...parsed.bestFinishTimeByLevel }
      : {};
  const bestLanternsByLevel =
    parsed.bestLanternsByLevel && typeof parsed.bestLanternsByLevel === 'object'
      ? { ...parsed.bestLanternsByLevel }
      : {};
  const bestScoreByLevel =
    parsed.bestScoreByLevel && typeof parsed.bestScoreByLevel === 'object'
      ? { ...parsed.bestScoreByLevel }
      : {};
  const diamondsByLevel =
    parsed.diamondsByLevel && typeof parsed.diamondsByLevel === 'object'
      ? { ...parsed.diamondsByLevel }
      : {};
  const collectedDiamondsByLevel =
    parsed.collectedDiamondsByLevel && typeof parsed.collectedDiamondsByLevel === 'object'
      ? { ...parsed.collectedDiamondsByLevel }
      : {};
  const bombs = Number.isFinite(parsed.bombs) ? Math.max(0, Math.floor(parsed.bombs)) : 2;
  const totalDiamonds = Number.isFinite(parsed.totalDiamonds)
    ? Math.max(0, Math.floor(parsed.totalDiamonds))
    : 0;

  return {
    saveVersion: 2,
    horrorCampaignVersion: 2,
    unlockedLevel,
    starsByLevel,
    bestTimeByLevel,
    bestFinishTimeByLevel,
    bestLanternsByLevel,
    bestScoreByLevel,
    diamondsByLevel,
    collectedDiamondsByLevel,
    totalDiamonds,
    bombs,
    soundEffects: parsed.soundEffects !== false,
    music: parsed.music !== false,
    vibration: parsed.vibration !== false,
    tutorialSeen: parsed.tutorialSeen === true,
  };
}

export function loadZombieSave() {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SAVE };
    const rawV2 = localStorage.getItem(SAVE_KEY);
    if (rawV2) {
      return sanitizeSave(JSON.parse(rawV2));
    }
    // Non-destructive migration from legacy v1 (10-level save) without deleting v1
    const rawV1 = localStorage.getItem(LEGACY_SAVE_KEY);
    if (rawV1) {
      const legacy = JSON.parse(rawV1);
      const migrated = sanitizeSave(legacy);
      // If a player had already completed Level 10, unlock Level 11 smoothly
      if (migrated.starsByLevel['10'] && migrated.unlockedLevel < 11) {
        migrated.unlockedLevel = 11;
      }
      localStorage.setItem(SAVE_KEY, JSON.stringify(migrated));
      return migrated;
    }
    return { ...DEFAULT_SAVE };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function writeZombieSave(saveData) {
  try {
    if (typeof localStorage === 'undefined') return saveData;
    localStorage.setItem(SAVE_KEY, JSON.stringify(sanitizeSave(saveData)));
  } catch {
    // ignore storage errors in private mode
  }
  return saveData;
}

export function recordZombieLevelComplete(level, stars, timeLeftSec, lanterns = 0, options = {}) {
  const cur = loadZombieSave();
  const lvlKey = String(level);
  const firstCompletion = !cur.diamondsByLevel?.[lvlKey] && !cur.starsByLevel?.[lvlKey];
  const prevStars = Number(cur.starsByLevel[lvlKey] || 0);
  const prevBest = Number(cur.bestTimeByLevel[lvlKey] || 0);
  const prevBestFinish = Number(cur.bestFinishTimeByLevel?.[lvlKey] || 0);
  const runSec = Math.round((Number(options.elapsedSec ?? timeLeftSec) || 0) * 10) / 10;
  const nextBestFinish =
    runSec > 0 ? (prevBestFinish > 0 ? Math.min(prevBestFinish, runSec) : runSec) : prevBestFinish;
  const prevLanterns = Number(cur.bestLanternsByLevel?.[lvlKey] || 0);
  const diamondReward = firstCompletion ? Math.max(0, Math.floor(Number(options.diamonds) || 0)) : 0;
  const bombReward = firstCompletion ? Math.max(0, Math.floor(Number(options.bombReward) || 0)) : 0;
  const remainingBombs = Number.isFinite(options.remainingBombs)
    ? Math.max(0, Math.floor(options.remainingBombs))
    : cur.bombs;

  const next = {
    ...cur,
    unlockedLevel: Math.min(MAX_LEVEL, Math.max(cur.unlockedLevel, level + 1)),
    starsByLevel: {
      ...cur.starsByLevel,
      [lvlKey]: Math.max(prevStars, Math.max(1, Math.min(3, stars))),
    },
    bestTimeByLevel: {
      ...cur.bestTimeByLevel,
      [lvlKey]: Math.max(prevBest, Math.round((timeLeftSec || 0) * 10) / 10),
    },
    bestFinishTimeByLevel: {
      ...(cur.bestFinishTimeByLevel || {}),
      [lvlKey]: nextBestFinish,
    },
    bestLanternsByLevel: {
      ...(cur.bestLanternsByLevel || {}),
      [lvlKey]: Math.max(prevLanterns, Number(lanterns) || 0),
    },
    diamondsByLevel: {
      ...(cur.diamondsByLevel || {}),
      [lvlKey]: firstCompletion ? diamondReward : Number(cur.diamondsByLevel?.[lvlKey] || 0),
    },
    totalDiamonds: cur.totalDiamonds + diamondReward,
    bombs: remainingBombs + bombReward,
  };
  return {
    save: writeZombieSave(next),
    firstCompletion,
    diamondReward,
    bombReward,
  };
}

export function updateZombieAudioSettings(patch) {
  const cur = loadZombieSave();
  return writeZombieSave({ ...cur, ...patch });
}

export function creditLevelDiamond(level, diamondId) {
  const cur = loadZombieSave();
  const lvlKey = String(level);
  const prevList = Array.isArray(cur.collectedDiamondsByLevel?.[lvlKey])
    ? cur.collectedDiamondsByLevel[lvlKey]
    : [];
  if (prevList.includes(diamondId) || prevList.length >= 4) {
    return { save: cur, added: false, levelCount: prevList.length };
  }
  const nextList = [...prevList, diamondId];
  const next = {
    ...cur,
    collectedDiamondsByLevel: {
      ...(cur.collectedDiamondsByLevel || {}),
      [lvlKey]: nextList,
    },
    totalDiamonds: cur.totalDiamonds + 1,
  };
  return { save: writeZombieSave(next), added: true, levelCount: nextList.length };
}

export function markZombieTutorialSeen() {
  const cur = loadZombieSave();
  if (cur.tutorialSeen) return cur;
  return writeZombieSave({ ...cur, tutorialSeen: true });
}
