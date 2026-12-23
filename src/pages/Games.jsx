import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Star } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import {
  MASTER_GAMES_CATALOG,
  formatDiamonds,
  getMasterGameById,
} from '../config/masterGames.js';
import { fetchLobbyState } from '../services/gamePlatformClient.js';
import { audioManager } from '../services/audioManager.js';
import { MasterGameArtwork } from '../components/art/MasterGameArt.jsx';
import { DiamondIcon } from '../components/art/DiamondIcon.jsx';
import { UserAvatar } from '../components/art/UserAvatar.jsx';
import { BalancePill, Button, Skeleton } from '../components/ui/index.js';
import '../components/games/games.css';
import './Games.css';

export default function Games() {
  const nav = useNavigate();
  const { user, balance } = useRewards();
  const [lobby, setLobby] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadLobby = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchLobbyState();
      setLobby(res);
    } catch {
      // Keep graceful defaults if offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLobby();
  }, [loadLobby]);

  const globalDailyEarned = lobby?.dailyLimits?.globalEarnedDiamonds ?? 0;
  const globalDailyCap = lobby?.dailyLimits?.globalCapDiamonds ?? 5;
  const globalDailyRemaining = Math.max(0, globalDailyCap - globalDailyEarned);

  const continueGame = lobby?.continuePlaying?.gameId
    ? getMasterGameById(lobby.continuePlaying.gameId)
    : null;

  const openGame = (game) => {
    audioManager.unlockFromGesture();
    audioManager.play('tap');
    nav(`/game/${game.id}`);
  };

  return (
    <div className="mg-lobby page-enter">
      {/* Header: Avatar + Live Diamond Balance */}
      <header className="mg-header">
        <div className="mg-header-user">
          <button
            type="button"
            className="home-avatar-tap"
            aria-label="Open Profile"
            onClick={() => nav('/profile')}
          >
            <UserAvatar user={user} size={40} />
          </button>
          <div>
            <h1 className="rp-title" style={{ fontSize: 22 }}>Games</h1>
            <div className="mg-daily-cap-pill tabular" aria-label="Today's gameplay Diamond limit">
              <DiamondIcon size={14} />
              <span>
                {formatDiamonds(globalDailyEarned)} / {globalDailyCap} today
              </span>
            </div>
          </div>
        </div>

        <BalancePill
          balance={balance}
          decimals={2}
          onAction={() => nav('/wallet')}
          actionLabel="Go to Wallet"
        />
      </header>

      {/* Continue Playing Card */}
      {continueGame && (
        <section className="mg-continue-card" aria-label="Continue playing">
          <div className="row" style={{ gap: 12, minWidth: 0 }}>
            <MasterGameArtwork gameId={continueGame.id} size={56} rounded={14} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', opacity: 0.85 }}>
                Continue Playing
              </div>
              <div style={{ fontSize: 17, fontWeight: 900 }}>{continueGame.title}</div>
              <div style={{ fontSize: 12, opacity: 0.9 }}>
                Level {lobby?.continuePlaying?.level || 1} •{' '}
                {lobby?.continuePlaying?.mode || 'standard'}
              </div>
            </div>
          </div>
          <Button variant="lime" size="sm" onClick={() => openGame(continueGame)}>
            <Play size={15} />
            <span>Resume</span>
          </Button>
        </section>
      )}

      {/* Five Games in One Unified List */}
      {loading && !lobby ? (
        <div className="col" style={{ gap: 12 }}>
          <Skeleton height={156} />
          <Skeleton height={156} />
          <Skeleton height={156} />
        </div>
      ) : (
        <section className="mg-game-cards" aria-label="Playable Games">
          {MASTER_GAMES_CATALOG.map((game) => {
            const p = lobby?.progress?.[game.id];
            const dayInfo = lobby?.dailyLimits?.byGame?.[game.id];
            const totalStars = Object.values(p?.starsByLevel || {}).reduce(
              (acc, v) => acc + Number(v || 0),
              0
            );
            const remaining =
              dayInfo?.diamondsRemaining !== undefined
                ? dayInfo.diamondsRemaining
                : Math.min(globalDailyRemaining, game.dailyCapDiamonds);

            return (
              <article key={game.id} className="mg-duo-card">
                <div className="mg-duo-card-top">
                  <MasterGameArtwork
                    gameId={game.id}
                    size={88}
                    rounded={18}
                    className="mg-duo-card-icon"
                  />

                  <div className="mg-duo-card-info">
                    <div className="mg-duo-card-title-row">
                      <h2 className="mg-duo-card-title">{game.title}</h2>
                      {totalStars > 0 && (
                        <span className="row tabular" style={{ gap: 3, fontSize: 12, fontWeight: 900, color: '#B45309', flexShrink: 0 }}>
                          <Star size={13} fill="#F5B82E" color="#D97706" />
                          {totalStars}
                        </span>
                      )}
                    </div>

                    <p className="mg-duo-card-desc">{game.description}</p>

                    <div className="mg-game-meta tabular">
                      <span>
                        {p?.bestScore > 0
                          ? `Best ${p.bestScore.toLocaleString()}`
                          : `Lvl ${p?.unlockedLevel || 1}`}
                      </span>
                      <span className="row" style={{ gap: 4 }}>
                        <DiamondIcon size={14} />
                        {remaining > 0
                          ? `${formatDiamonds(remaining)} left today`
                          : 'Daily limit reached'}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="duo-play-btn duo-play-btn--lobby"
                  onClick={() => openGame(game)}
                  aria-label={`Play ${game.title}`}
                >
                  <Play size={18} fill="currentColor" strokeWidth={2.5} />
                  <span>PLAY</span>
                </button>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
