import { useState } from 'react';
import { motion } from 'motion/react';
import { Calendar, Trophy } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { RP_EASE } from '../styles/motion.js';
import { CrownArt, LeaderboardAvatar } from '../components/art/GameArt.jsx';
import { EmptyState } from '../components/ui/index.js';
import './Leaderboard.css';

const DEMO_PLAYERS = [
  { id: 'd1', name: 'AaravK', score: 9420, seed: 1 },
  { id: 'd2', name: 'MeeraPlay', score: 8150, seed: 2 },
  { id: 'd3', name: 'RohanDev', score: 7640, seed: 3 },
  { id: 'd4', name: 'KavyaS', score: 6210, seed: 4 },
  { id: 'd5', name: 'Vivaan99', score: 5490, seed: 5 },
  { id: 'd6', name: 'ZoyaM', score: 4880, seed: 0 },
];

export default function Leaderboard() {
  const { user, isBrowserDemo } = useRewards();
  const [demoPreviewCount, setDemoPreviewCount] = useState(6);

  const players = isBrowserDemo ? DEMO_PLAYERS.slice(0, demoPreviewCount) : [];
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

  return (
    <div className="lb-page page-enter">
      {/* Dark Green Header + Podium */}
      <section className="lb-hero" aria-label="Weekly Leaderboard">
        <div className="lb-topbar">
          <div className="lb-title-group">
            <CrownArt size={30} />
            <div>
              <h1 className="lb-title">Leaderboard</h1>
              <div className="lb-sub">Ranked by weekly score • No prizes</div>
            </div>
          </div>

          <span className="lb-week-pill">
            <Calendar size={14} />
            <span>This Week</span>
          </span>
        </div>

        {isBrowserDemo && (
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {[6, 2, 1, 0].map((cnt) => (
              <button
                key={cnt}
                type="button"
                className="lb-week-pill"
                style={{
                  minHeight: 34,
                  background:
                    demoPreviewCount === cnt
                      ? 'var(--rp-lime)'
                      : 'rgba(255,253,245,0.12)',
                  color: demoPreviewCount === cnt ? 'var(--rp-green-deep)' : '#FFFDF5',
                }}
                onClick={() => setDemoPreviewCount(cnt)}
              >
                {cnt === 0 ? 'Empty' : `${cnt} Players`}
              </button>
            ))}
          </div>
        )}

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
          <span className="rp-caption">Resets Mon 00:00 IST</span>
        </div>

        {players.length === 0 ? (
          <EmptyState
            icon={<Trophy size={42} color="var(--rp-green)" />}
            title={isBrowserDemo ? 'No Ranked Players' : 'Weekly Leaderboard Starts Soon'}
            message={
              isBrowserDemo
                ? 'Switch player preview above or play a game once live tracking activates.'
                : 'Real player scores will appear here once server-validated games launch in Phase 4–5.'
            }
          />
        ) : rest.length === 0 ? (
          <EmptyState
            icon={<Trophy size={38} color="var(--rp-green)" />}
            title="Top Podium Filled"
            message="More players will list here from Rank 4 onwards as weekly rounds are played."
          />
        ) : (
          rest.map((player, idx) => (
            <div key={player.id} className="lb-rank-row">
              <span className="lb-rank-num">{idx + 4}</span>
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
            {isBrowserDemo && players.length > 0 ? `#${players.length + 1}` : 'You'}
          </span>
          <LeaderboardAvatar
            seed={user?.uniqueId ? Number(String(user.uniqueId).slice(-2)) : 0}
            size={32}
          />
          <span className="lb-rank-name" style={{ color: '#FFFDF5' }}>
            {user?.firstName || 'You'}
          </span>
          <span className="rp-caption tabular" style={{ color: 'var(--rp-lime)' }}>
            {isBrowserDemo && players.length > 0 ? '3,410 pts' : '0 pts'}
          </span>
        </div>
      </div>
    </div>
  );
}
