import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Calendar, Trophy } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { MASTER_GAMES_CATALOG } from '../config/masterGames.js';
import { fetchGameLeaderboard } from '../services/gamePlatformClient.js';
import { RP_EASE } from '../styles/motion.js';
import { CrownArt, LeaderboardAvatar } from '../components/art/GameArt.jsx';
import { EmptyState, Skeleton } from '../components/ui/index.js';
import './Leaderboard.css';

const FILTER_OPTIONS = [
  { id: 'all', label: 'Global' },
  ...MASTER_GAMES_CATALOG.map((g) => ({ id: g.id, label: g.title })),
];

export default function Leaderboard() {
  const { user, isBrowserDemo } = useRewards();
  const [selectedGame, setSelectedGame] = useState('all');
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadRankings = useCallback(async (gameFilter) => {
    setLoading(true);
    try {
      const res = await fetchGameLeaderboard(gameFilter);
      setEntries(Array.isArray(res?.entries) ? res.entries : []);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRankings(selectedGame);
  }, [loadRankings, selectedGame]);

  const players = entries.map((e, idx) => ({
    id: `${e.rank}_${idx}`,
    rank: e.rank || idx + 1,
    name: e.name || 'Player',
    score: Number(e.score || 0),
    isSelf: Boolean(e.isSelf),
    seed: idx % 6,
  }));

  const first = players[0] || null;
  const second = players[1] || null;
  const third = players[2] || null;
  const rest = players.slice(3);

  const podiumSlots =
    players.length === 1
      ? [{ rank: 1, player: first }]
      : players.length === 2
      ? [
          { rank: 2, player: second },
          { rank: 1, player: first },
        ]
      : players.length >= 3
      ? [
          { rank: 2, player: second },
          { rank: 1, player: first },
          { rank: 3, player: third },
        ]
      : [];

  const selfEntry = players.find((p) => p.isSelf);

  return (
    <div className="lb-page page-enter">
      {/* Dark Green Header + Game Filter + Podium */}
      <section className="lb-hero" aria-label="Weekly Leaderboard">
        <div className="lb-topbar">
          <div className="lb-title-group">
            <CrownArt size={30} />
            <div>
              <h1 className="lb-title">Leaderboard</h1>
              <div className="lb-sub">Verified non-boosted scores • Real players only</div>
            </div>
          </div>

          <span className="lb-week-pill">
            <Calendar size={14} />
            <span>This Week</span>
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="lb-week-pill"
              style={{
                minHeight: 34,
                flexShrink: 0,
                background:
                  selectedGame === opt.id
                    ? 'var(--rp-lime)'
                    : 'rgba(255,253,245,0.12)',
                color: selectedGame === opt.id ? 'var(--rp-green-deep)' : '#FFFDF5',
              }}
              onClick={() => setSelectedGame(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {podiumSlots.length > 0 && (
          <div className={`lb-podium lb-podium--count-${Math.min(3, players.length)}`}>
            {podiumSlots.map(({ rank, player }) => (
              <div key={player.id} className="lb-pod-col">
                <div className="lb-pod-avatar-wrap">
                  {rank === 1 && <CrownArt size={24} className="lb-pod-crown" />}
                  <LeaderboardAvatar seed={player.seed} size={rank === 1 ? 58 : 48} />
                </div>
                <div className="lb-pod-name">{player.name}</div>
                <div className="lb-pod-score">{player.score.toLocaleString()}</div>
                <motion.div
                  className={`lb-pod-block lb-pod-block--${rank}`}
                  style={{ transformOrigin: 'bottom' }}
                  initial={{ scaleY: 0.35, opacity: 0.45 }}
                  animate={{ scaleY: 1, opacity: 1 }}
                  transition={{ duration: 0.32, delay: rank * 0.05, ease: RP_EASE }}
                >
                  {rank}
                </motion.div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Cream/White Rounded Sheet for Ranks 4+ */}
      <section className="lb-sheet" aria-label="Player rankings list">
        <div className="lb-sheet-head">
          <h2 className="rp-heading" style={{ fontSize: 16 }}>
            Standings
          </h2>
          <span className="rp-caption">Excludes ad-boosted rounds</span>
        </div>

        {loading ? (
          <div className="col" style={{ gap: 8 }}>
            <Skeleton height={52} />
            <Skeleton height={52} />
          </div>
        ) : players.length === 0 ? (
          <EmptyState
            icon={<Trophy size={42} color="var(--rp-green)" />}
            title="No Verified Scores Yet"
            message={
              isBrowserDemo
                ? 'Play a round of any game without ad boosts to record your Demo Player score here.'
                : 'Complete a verified round without ad boosts to claim your spot on this week’s board!'
            }
          />
        ) : rest.length === 0 ? (
          <EmptyState
            icon={<Trophy size={38} color="var(--rp-green)" />}
            title="Top Podium Recorded"
            message="More players will list here from Rank 4 onwards as verified rounds are played."
          />
        ) : (
          rest.map((player) => (
            <div key={player.id} className="lb-rank-row">
              <span className="lb-rank-num">{player.rank}</span>
              <LeaderboardAvatar seed={player.seed} size={38} />
              <span className="lb-rank-name">{player.name}</span>
              <span className="lb-rank-score">{player.score.toLocaleString()}</span>
            </div>
          ))
        )}
      </section>

      {/* Pinned My Rank Bar */}
      <div className="lb-my-rank-dock">
        <div className="lb-my-rank-pill">
          <span className="rp-caption" style={{ color: 'var(--rp-lime)', minWidth: 32 }}>
            {selfEntry ? `#${selfEntry.rank}` : 'You'}
          </span>
          <LeaderboardAvatar
            seed={user?.uniqueId ? Number(String(user.uniqueId).slice(-2)) : 0}
            size={32}
          />
          <span className="lb-rank-name" style={{ color: '#FFFDF5' }}>
            {user?.firstName || 'You'}
          </span>
          <span className="rp-caption tabular" style={{ color: 'var(--rp-lime)' }}>
            {selfEntry ? `${selfEntry.score.toLocaleString()} pts` : '0 pts'}
          </span>
        </div>
      </div>
    </div>
  );
}
