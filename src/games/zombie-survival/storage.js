// Local device persistence for Zombie Survival progress, settings, lanterns, and tutorial flag.
const SAVE_KEY = 'rp_zombie_survival_save_v1';

const DEFAULT_SAVE = {
  unlockedLevel: 1,
  starsByLevel: {},
  bestTimeByLevel: {},
  bestLanternsByLevel: {},
  soundEffects: true,
  music: true,
  vibration: true,
  tutorialSeen: false,
};

export function loadZombieSave() {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SAVE };
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SAVE };
    const unlockedLevel = Number.isInteger(parsed.unlockedLevel)
      ? Math.max(1, Math.min(10, parsed.unlockedLevel))
      : 1;
    const starsByLevel =
      parsed.starsByLevel && typeof parsed.starsByLevel === 'object' ? parsed.starsByLevel : {};
    const bestTimeByLevel =
      parsed.bestTimeByLevel && typeof parsed.bestTimeByLevel === 'object'
        ? parsed.bestTimeByLevel
        : {};
    const bestLanternsByLevel =
      parsed.bestLanternsByLevel && typeof parsed.bestLanternsByLevel === 'object'
        ? parsed.bestLanternsByLevel
        : {};
    return {
      unlockedLevel,
      starsByLevel,
      bestTimeByLevel,
      bestLanternsByLevel,
      soundEffects: parsed.soundEffects !== false,
      music: parsed.music !== false,
      vibration: parsed.vibration !== false,
      tutorialSeen: parsed.tutorialSeen === true,
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function writeZombieSave(saveData) {
  try {
    if (typeof localStorage === 'undefined') return saveData;
    localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
  } catch {
    // ignore storage errors in private mode
  }
  return saveData;
}

export function recordZombieLevelComplete(level, stars, timeLeftSec, lanterns = 0) {
  const cur = loadZombieSave();
  const lvlKey = String(level);
  const prevStars = Number(cur.starsByLevel[lvlKey] || 0);
  const prevBest = Number(cur.bestTimeByLevel[lvlKey] || 0);
  const prevLanterns = Number(cur.bestLanternsByLevel?.[lvlKey] || 0);
  const next = {
    ...cur,
    unlockedLevel: Math.min(10, Math.max(cur.unlockedLevel, level + 1)),
    starsByLevel: {
      ...cur.starsByLevel,
      [lvlKey]: Math.max(prevStars, Math.max(1, Math.min(3, stars))),
    },
    bestTimeByLevel: {
      ...cur.bestTimeByLevel,
      [lvlKey]: Math.max(prevBest, Math.round((timeLeftSec || 0) * 10) / 10),
    },
    bestLanternsByLevel: {
      ...(cur.bestLanternsByLevel || {}),
      [lvlKey]: Math.max(prevLanterns, Number(lanterns) || 0),
    },
  };
  return writeZombieSave(next);
}

export function updateZombieAudioSettings(patch) {
  const cur = loadZombieSave();
  return writeZombieSave({ ...cur, ...patch });
}

export function markZombieTutorialSeen() {
  const cur = loadZombieSave();
  if (cur.tutorialSeen) return cur;
  return writeZombieSave({ ...cur, tutorialSeen: true });
}
