import { MASTER_GAMES_CATALOG, MASTER_GAME_CATEGORIES, getMasterGameById } from './masterGames.js';

export const GAME_CATEGORIES = MASTER_GAME_CATEGORIES;

const VISIBLE_LIST = MASTER_GAMES_CATALOG.filter((g) => g.visible);
const POPULAR_VISIBLE_IDS = new Set(VISIBLE_LIST.slice(0, 2).map((g) => g.id));

export const GAMES_CATALOG = VISIBLE_LIST.map((g) => ({
  id: g.id,
  slug: g.slug,
  title: g.title,
  subtitle: g.description,
  visible: g.visible,
  category: g.category,
  rewardRange: g.rewardRange,
  dailyLimit: g.dailyLimitSessions,
  popular: POPULAR_VISIBLE_IDS.has(g.id),
  accent: g.accent,
  demoPlaysLeft: g.dailyLimitSessions,
  demoBestScore: 0,
}));

export function getGameById(gameId) {
  return getMasterGameById(gameId) || GAMES_CATALOG[0];
}
