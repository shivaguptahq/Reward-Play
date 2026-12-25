// Temporary visibility flags for pages and playable games.
// Flip any flag back to `true` to restore the original screen or game.

export const FEATURE_FLAGS = {
  showLeaderboard: false,
};

export const GAME_VISIBILITY = {
  brain_battle: true,
  territory_wars: false,
  pizza_empire: false,
  tiny_kingdom: true, // Shown to users as "Zombie Survival"
  maze_escape: false,
  car_clash: true,
};

export function isGameVisible(gameId) {
  return Boolean(GAME_VISIBILITY[gameId]);
}

export function getVisibleGameIds() {
  return Object.entries(GAME_VISIBILITY)
    .filter(([, visible]) => Boolean(visible))
    .map(([id]) => id);
}
