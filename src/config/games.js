import { MASTER_GAMES_CATALOG, MASTER_GAME_CATEGORIES, getMasterGameById } from './masterGames.js';

export const GAME_CATEGORIES = MASTER_GAME_CATEGORIES;

export const GAMES_CATALOG = MASTER_GAMES_CATALOG.map((g, idx) => ({
  id: g.id,
  slug: g.slug,
  title: g.title,
  subtitle: g.description,
  category: g.category,
  rewardRange: g.rewardRange,
  dailyLimit: g.dailyLimitSessions,
  popular: idx < 2,
  accent: g.accent,
  demoPlaysLeft: g.dailyLimitSessions,
  demoBestScore: 0,
}));

export function getGameById(gameId) {
  return getMasterGameById(gameId) || GAMES_CATALOG[0];
}
