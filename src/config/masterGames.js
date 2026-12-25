import { isGameVisible } from './featureFlags.js';

export const GAME_IDS = {
  BRAIN_BATTLE: 'brain_battle',
  TERRITORY_WARS: 'territory_wars',
  PIZZA_EMPIRE: 'pizza_empire',
  TINY_KINGDOM: 'tiny_kingdom',
  MAZE_ESCAPE: 'maze_escape',
  CAR_CLASH: 'car_clash',
};

export const MASTER_GAME_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'tycoon', label: 'Tycoon' },
  { id: 'strategy', label: '3D Strategy' },
  { id: 'adventure', label: '3D Escape' },
];

export const DEFAULT_PLATFORM_LIMITS = {
  globalDailyGameplayCapDiamonds: 5,
  dailyMissionDiamonds: 0.2,
  weeklyChallengeDiamonds: 0.5,
  missionsPerDay: 3,
  challengesPerWeek: 3,
};

export const MASTER_GAMES_CATALOG = [
  {
    id: GAME_IDS.BRAIN_BATTLE,
    slug: 'brain_battle',
    title: 'Brain Battle',
    description: 'Fast 10-question quiz with streaks and daily challenge.',
    visible: isGameVisible(GAME_IDS.BRAIN_BATTLE),
    category: 'quiz',
    accent: 'violet',
    themeColors: {
      primary: '#6D28D9',
      secondary: '#4C1D95',
      highlight: '#F5B82E',
      surface: '#F5F0FF',
    },
    rewardRange: 'Up to 5.0',
    rewardNote: '0.2–0.5 per correct answer × 1.0–1.5 bonus',
    dailyLimitSessions: 5,
    dailyCapDiamonds: 5,
    adLimits: {
      result_double: 5,
      lifeline_5050: 3,
    },
    roundDurationText: '1 min',
    order: 1,
    rules: {
      easyDiamonds: 0.2,
      mediumDiamonds: 0.3,
      hardDiamonds: 0.5,
      maxGameDiamonds: 5,
      questionsPerQuiz: 10,
      secondsPerQuestion: 5,
      minDurationMs: 5000,
    },
  },
  {
    id: GAME_IDS.TERRITORY_WARS,
    slug: 'territory_wars',
    title: 'Territory Wars',
    description: 'Capture glowing zones, slice rival trails and dominate.',
    visible: isGameVisible(GAME_IDS.TERRITORY_WARS),
    category: 'arcade',
    accent: 'neon',
    themeColors: {
      primary: '#0891B2',
      secondary: '#0F172A',
      highlight: '#22D3EE',
      surface: '#ECFEFF',
    },
    rewardRange: '0.10–0.40',
    rewardNote: '0.10 (10%) to 0.40 (1st + 50% area)',
    dailyLimitSessions: 8,
    dailyCapDiamonds: 3.2,
    adLimits: {
      result_double: 5,
      start_shield: 3,
    },
    roundDurationText: '90s–3 min',
    order: 2,
    rules: {
      tier10Diamonds: 0.1,
      tier25Diamonds: 0.2,
      tierFirstDiamonds: 0.3,
      tierFirst50Diamonds: 0.4,
      minDurationSec: 45,
      minPeakPct: 5,
    },
  },
  {
    id: GAME_IDS.PIZZA_EMPIRE,
    slug: 'pizza_empire',
    title: 'Pizza Empire',
    description: 'Bake fresh orders fast and grow into a bustling chain.',
    visible: isGameVisible(GAME_IDS.PIZZA_EMPIRE),
    category: 'tycoon',
    accent: 'tomato',
    themeColors: {
      primary: '#DC2626',
      secondary: '#991B1B',
      highlight: '#F59E0B',
      surface: '#FFF7ED',
    },
    rewardRange: '0.15/day',
    rewardNote: '0.15 per completed business day',
    dailyLimitSessions: 8,
    dailyCapDiamonds: 2.4,
    adLimits: {
      day_double: 4,
      vip_rush: 3,
    },
    roundDurationText: '2–3 min',
    order: 3,
    rules: {
      dayClearDiamonds: 0.15,
      maxDaysPerDay: 8,
      minDurationMs: 20000,
    },
  },
  {
    id: GAME_IDS.TINY_KINGDOM,
    slug: 'tiny_kingdom',
    title: 'Zombie Survival',
    description: 'Survive from Zombies',
    visible: isGameVisible(GAME_IDS.TINY_KINGDOM),
    category: 'strategy',
    accent: 'kingdom',
    themeColors: {
      primary: '#15803D',
      secondary: '#44403C',
      highlight: '#B8E661',
      surface: '#F0FDF4',
    },
    rewardRange: '0.05–1.0',
    rewardNote: '0.30 first clear • 1.00 boss • 0.05 replay',
    dailyLimitSessions: 6,
    dailyCapDiamonds: 5.0,
    adLimits: {
      victory_double: 5,
      defeat_revive: 3,
      start_bp: 3,
    },
    roundDurationText: '2–4 min',
    order: 4,
    rules: {
      firstClearDiamonds: 0.3,
      replayDiamonds: 0.05,
      bossFirstClearDiamonds: 1.0,
      minDurationMs: 20000,
    },
  },
  {
    id: GAME_IDS.MAZE_ESCAPE,
    slug: 'maze_escape',
    title: 'Maze Escape',
    description: 'Outsmart zombies and unlock keys in 3D corridors.',
    visible: isGameVisible(GAME_IDS.MAZE_ESCAPE),
    category: 'adventure',
    accent: 'abyss',
    themeColors: {
      primary: '#1E3A8A',
      secondary: '#0F172A',
      highlight: '#F59E0B',
      surface: '#EFF6FF',
    },
    rewardRange: '0.20–0.50',
    rewardNote: '0.20–0.50 first clear • 0.05 replay',
    dailyLimitSessions: 6,
    dailyCapDiamonds: 5.0,
    adLimits: {
      victory_double: 5,
      caught_revive: 3,
      pregame_item: 3,
    },
    roundDurationText: '1–4 min',
    order: 5,
    rules: {
      firstClearMinDiamonds: 0.2,
      firstClearMaxDiamonds: 0.5,
      replayDiamonds: 0.05,
      minDurationMs: 12000,
    },
  },
  {
    id: GAME_IDS.CAR_CLASH,
    slug: 'car_clash',
    title: 'Car Clash',
    description: 'Drift, cut off rivals, and collect diamonds in the arena.',
    visible: isGameVisible(GAME_IDS.CAR_CLASH),
    category: 'arcade',
    accent: 'lime',
    themeColors: {
      primary: '#4F6D5A',
      secondary: '#1F2E27',
      highlight: '#B8F03C',
      surface: '#EAF4EE',
    },
    rewardRange: '0.1/pickup',
    rewardNote: '0.1 diamond per pickup • endless drift mode',
    dailyLimitSessions: 20,
    dailyCapDiamonds: 2.0,
    adLimits: {},
    roundDurationText: 'Endless',
    order: 6,
    rules: {
      pickupTenths: 1,
      minDurationMs: 3000,
    },
  },
];

export const DAILY_MISSIONS_CATALOG = [
  {
    id: 'dm_brain_7',
    gameId: GAME_IDS.BRAIN_BATTLE,
    title: 'Answer 7 Quiz Questions',
    description: 'Answer 7 questions correctly in Brain Battle today.',
    target: 7,
    rewardDiamonds: 0.2,
  },
  {
    id: 'dm_play_2_games',
    gameId: 'any',
    title: 'Complete 2 Rounds',
    description: 'Finish 2 valid rounds in any of the 5 games today.',
    target: 2,
    rewardDiamonds: 0.2,
  },
  {
    id: 'dm_earn_win',
    gameId: 'any',
    title: 'Score a Victory',
    description: 'Win a match, quiz challenge, day, or stage today.',
    target: 1,
    rewardDiamonds: 0.2,
  },
];

export const WEEKLY_CHALLENGES_CATALOG = [
  {
    id: 'wc_rounds_10',
    gameId: 'any',
    title: 'Arcade Regular',
    description: 'Complete 10 verified game rounds this week.',
    target: 10,
    rewardDiamonds: 0.5,
  },
  {
    id: 'wc_stars_12',
    gameId: 'any',
    title: 'Star Collector',
    description: 'Earn 12 total Stars across games this week.',
    target: 12,
    rewardDiamonds: 0.5,
  },
  {
    id: 'wc_variety_3',
    gameId: 'any',
    title: 'Multi-Game Explorer',
    description: 'Play at least 3 different games this week.',
    target: 3,
    rewardDiamonds: 0.5,
  },
];

export const ACHIEVEMENTS_CATALOG = [
  {
    id: 'ach_quiz_first',
    gameId: GAME_IDS.BRAIN_BATTLE,
    title: 'First Quiz',
    description: 'Complete Brain Battle quizzes.',
    tiers: [
      { tier: 'bronze', target: 1, label: '1 Quiz' },
      { tier: 'silver', target: 10, label: '10 Quizzes' },
      { tier: 'gold', target: 30, label: '30 Quizzes' },
    ],
  },
  {
    id: 'ach_quiz_perfect',
    gameId: GAME_IDS.BRAIN_BATTLE,
    title: 'Perfect 10',
    description: 'Score 10/10 in Brain Battle.',
    tiers: [
      { tier: 'bronze', target: 1, label: '1 Perfect' },
      { tier: 'silver', target: 3, label: '3 Perfects' },
      { tier: 'gold', target: 10, label: '10 Perfects' },
    ],
  },
  {
    id: 'ach_quiz_correct_100',
    gameId: GAME_IDS.BRAIN_BATTLE,
    title: 'Quiz Master',
    description: 'Answer questions correctly across Brain Battle.',
    tiers: [
      { tier: 'bronze', target: 25, label: '25 Correct' },
      { tier: 'silver', target: 100, label: '100 Correct' },
      { tier: 'gold', target: 300, label: '300 Correct' },
    ],
  },
  {
    id: 'ach_territory_king',
    gameId: GAME_IDS.TERRITORY_WARS,
    title: 'Land Baron',
    description: 'Win Territory Wars matches.',
    tiers: [
      { tier: 'bronze', target: 1, label: '1 Win' },
      { tier: 'silver', target: 5, label: '5 Wins' },
      { tier: 'gold', target: 20, label: '20 Wins' },
    ],
  },
  {
    id: 'ach_pizza_chef',
    gameId: GAME_IDS.PIZZA_EMPIRE,
    title: 'Master Pizzaiolo',
    description: 'Complete Pizza Empire business days.',
    tiers: [
      { tier: 'bronze', target: 3, label: '3 Days' },
      { tier: 'silver', target: 15, label: '15 Days' },
      { tier: 'gold', target: 40, label: '40 Days' },
    ],
  },
  {
    id: 'ach_kingdom_defender',
    gameId: GAME_IDS.TINY_KINGDOM,
    title: 'Kingdom Defender',
    description: 'Clear Zombie Survival defense stages.',
    tiers: [
      { tier: 'bronze', target: 3, label: '3 Stages' },
      { tier: 'silver', target: 15, label: '15 Stages' },
      { tier: 'gold', target: 30, label: '30 Stages' },
    ],
  },
  {
    id: 'ach_maze_runner',
    gameId: GAME_IDS.MAZE_ESCAPE,
    title: 'Shadow Escaper',
    description: 'Escape Maze Escape stages.',
    tiers: [
      { tier: 'bronze', target: 3, label: '3 Mazes' },
      { tier: 'silver', target: 15, label: '15 Mazes' },
      { tier: 'gold', target: 30, label: '30 Mazes' },
    ],
  },
];

export function normalizeGameId(raw) {
  const clean = String(raw || '').trim().toLowerCase().replace(/-/g, '_');
  if (clean === 'brain_battle' || clean === 'brainbattle') return GAME_IDS.BRAIN_BATTLE;
  if (clean === 'territory_wars' || clean === 'territorywars') return GAME_IDS.TERRITORY_WARS;
  if (clean === 'pizza_empire' || clean === 'pizzaempire') return GAME_IDS.PIZZA_EMPIRE;
  if (clean === 'tiny_kingdom' || clean === 'tinykingdom') return GAME_IDS.TINY_KINGDOM;
  if (clean === 'maze_escape' || clean === 'mazeescape') return GAME_IDS.MAZE_ESCAPE;
  if (clean === 'car_clash' || clean === 'carclash') return GAME_IDS.CAR_CLASH;
  return clean;
}

export function getMasterGameById(gameId) {
  const norm = normalizeGameId(gameId);
  return MASTER_GAMES_CATALOG.find((g) => g.id === norm) || null;
}

export function formatDiamonds(val, { minDecimals = 0, maxDecimals = 2 } = {}) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '0';
  const rounded = Math.round(num * 100) / 100;
  if (Number.isInteger(rounded) && minDecimals === 0) {
    return rounded.toLocaleString();
  }
  return rounded.toLocaleString(undefined, {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  });
}
