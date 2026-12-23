import { json } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { GAME_IDS, getUtcWeekKey } from '../../../_lib/gamePlatform.js';

export async function onRequestGet(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  const { db, tgUser } = auth;
  const url = new URL(context.request.url);
  const rawGame = (url.searchParams.get('gameId') || 'all').trim();
  const weekKey = getUtcWeekKey(new Date());

  let rows = [];
  if (rawGame === 'all' || !GAME_IDS.includes(rawGame)) {
    // Global weekly leaderboard from verified non-boosted runs only (no fake players)
    const res = await db
      .prepare(
        `SELECT wl.telegram_id, wl.total_score AS score, wl.best_single_score AS bestScore,
                wl.games_played AS gamesPlayed, u.first_name AS firstName, u.username, u.avatar_id AS avatarId
         FROM weekly_leaderboard wl
         JOIN users u ON u.telegram_id = wl.telegram_id
         WHERE wl.week_key = ? AND wl.total_score > 0
         ORDER BY wl.total_score DESC, wl.updated_at ASC
         LIMIT 50`
      )
      .bind(weekKey)
      .all();
    rows = res?.results || [];
  } else {
    // Per-game weekly verified non-boosted top scores
    const res = await db
      .prepare(
        `SELECT gs.telegram_id,
                MAX(gs.score) AS bestScore,
                SUM(gs.score) AS score,
                COUNT(*) AS gamesPlayed,
                u.first_name AS firstName,
                u.username,
                u.avatar_id AS avatarId
         FROM game_sessions gs
         JOIN users u ON u.telegram_id = gs.telegram_id
         WHERE gs.game_id = ? AND gs.week_key = ? AND gs.validation_status = 'verified' AND gs.boosted = 0
         GROUP BY gs.telegram_id
         HAVING score > 0
         ORDER BY bestScore DESC, score DESC
         LIMIT 50`
      )
      .bind(rawGame, weekKey)
      .all();
    rows = res?.results || [];
  }

  const entries = rows.map((r, idx) => ({
    rank: idx + 1,
    isSelf: r.telegram_id === tgUser.telegramId,
    name: r.firstName || (r.username ? `@${r.username}` : `Player ${idx + 1}`),
    avatarId: r.avatarId || 'leaf_1',
    score: Number(r.score || 0),
    bestScore: Number(r.bestScore || 0),
    gamesPlayed: Number(r.gamesPlayed || 0),
  }));

  return json({
    ok: true,
    gameId: rawGame,
    weekKey,
    entries,
  });
}
