export const GAME_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'puzzle', label: 'Puzzle' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'action', label: 'Action' },
];

export const GAMES_CATALOG = [
  {
    id: 'block-puzzle',
    slug: 'block-puzzle',
    title: 'Block Puzzle',
    subtitle: 'Fit wooden-jade blocks cleanly and clear full rows.',
    category: 'puzzle',
    rewardRange: '2–5',
    dailyLimit: 5,
    popular: true,
    accent: 'emerald',
    demoPlaysLeft: 4,
    demoBestScore: 1840,
  },
  {
    id: 'fruit-merge',
    slug: 'fruit-merge',
    title: 'Fruit Merge',
    subtitle: 'Drop and combine orchard fruits into giant melons.',
    category: 'puzzle',
    rewardRange: '2–5',
    dailyLimit: 5,
    popular: true,
    accent: 'orchard',
    demoPlaysLeft: 5,
    demoBestScore: 1420,
  },
  {
    id: 'snake',
    slug: 'snake',
    title: 'Snake Rush',
    subtitle: 'Collect glowing diamonds across the garden grid.',
    category: 'arcade',
    rewardRange: '2–5',
    dailyLimit: 5,
    popular: false,
    accent: 'forest',
    demoPlaysLeft: 3,
    demoBestScore: 320,
  },
];

export function getGameById(gameId) {
  return GAMES_CATALOG.find((g) => g.id === gameId || g.slug === gameId) || null;
}
