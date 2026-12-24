import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame, Play, Star } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import {
  MASTER_GAMES_CATALOG,
  formatDiamonds,
} from '../config/masterGames.js';
import { fetchLobbyState } from '../services/gamePlatformClient.js';
import { audioManager } from '../services/audioManager.js';
import { MasterGameArtwork } from '../components/art/MasterGameArt.jsx';
import { DiamondIcon } from '../components/art/DiamondIcon.jsx';
import { UserAvatar } from '../components/art/UserAvatar.jsx';
import { BalancePill, Skeleton } from '../components/ui/index.js';
import '../components/games/games.css';
import './Games.css';

const HOT_CACHE_LIVE_KEY = 'rp_hot_game_live_v1';
const HOT_CACHE_DEMO_KEY = 'rp_hot_game_demo_v1';
const VISIBLE_GAMES = MASTER_GAMES_CATALOG.filter((g) => g.visible);
const VALID_GAME_IDS = new Set(VISIBLE_GAMES.map((g) => g.id));

function readCachedHotGameId(isDemo) {
  try {
    const raw = localStorage.getItem(isDemo ? HOT_CACHE_DEMO_KEY : HOT_CACHE_LIVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.gameId === 'string' && VALID_GAME_IDS.has(parsed.gameId)
      ? parsed.gameId
      : null;
  } catch {
    return null;
  }
}

function writeCachedHotGame(isDemo, hotGame) {
  try {
    const key = isDemo ? HOT_CACHE_DEMO_KEY : HOT_CACHE_LIVE_KEY;
    if (hotGame?.gameId && VALID_GAME_IDS.has(hotGame.gameId)) {
      localStorage.setItem(
        key,
        JSON.stringify({
          gameId: hotGame.gameId,
          updatedAt: Number(hotGame.updatedAt || Date.now()),
        })
      );
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export default function Games() {
  const nav = useNavigate();
  const { user, balance, isBrowserDemo } = useRewards();
  const [lobby, setLobby] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hotGameId, setHotGameId] = useState(() => readCachedHotGameId(isBrowserDemo));

  const loadLobby = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchLobbyState();
      setLobby(res);
      if (res && Object.prototype.hasOwnProperty.call(res, 'hotGame')) {
        const nextHotId =
          res.hotGame?.gameId && VALID_GAME_IDS.has(res.hotGame.gameId)
            ? res.hotGame.gameId
            : null;
        setHotGameId(nextHotId);
        writeCachedHotGame(isBrowserDemo, res.hotGame);
      }
    } catch {
      // Keep graceful defaults and any cached HOT game if offline
    } finally {
      setLoading(false);
    }
  }, [isBrowserDemo]);

  useEffect(() => {
    loadLobby();
  }, [loadLobby]);

  const globalDailyEarned = lobby?.dailyLimits?.globalEarnedDiamonds ?? 0;
  const globalDailyCap = lobby?.dailyLimits?.globalCapDiamonds ?? 5;
  const globalDailyRemaining = Math.max(0, globalDailyCap - globalDailyEarned);

  const openGame = (game) => {
    audioManager.unlockFromGesture();
    audioManager.play('tap');
    nav(`/game/${game.id}`);
  };

  return (
    <div className="mg-lobby page-enter">
      {/* Header: Avatar + Title + Live Diamond Balance */}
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
          <h1 className="rp-title" style={{ fontSize: 22 }}>Games</h1>
        </div>

        <BalancePill
          balance={balance}
          decimals={2}
          onAction={() => nav('/wallet')}
          actionLabel="Go to Wallet"
        />
      </header>

      {/* Visible Games in One Unified List */}
      {loading && !lobby ? (
        <div className="col" style={{ gap: 12 }}>
          <Skeleton height={156} />
          <Skeleton height={156} />
        </div>
      ) : (
        <section className="mg-game-cards" aria-label="Playable Games">
          {VISIBLE_GAMES.map((game) => {
            const p = lobby?.progress?.[game.id];
            const dayInfo = lobby?.dailyLimits?.byGame?.[game.id];
            const isHot = hotGameId === game.id;
            const totalStars = Object.values(p?.starsByLevel || {}).reduce(
              (acc, v) => acc + Number(v || 0),
              0
            );
            const remaining =
              dayInfo?.diamondsRemaining !== undefined
                ? dayInfo.diamondsRemaining
                : Math.min(globalDailyRemaining, game.dailyCapDiamonds);

            return (
              <article
                key={game.id}
                className={`mg-duo-card${isHot ? ' mg-duo-card--hot' : ''}`}
              >
                {isHot && (
                  <span className="mg-hot-badge" aria-label="Most played game">
                    <Flame size={12} fill="currentColor" strokeWidth={2.2} />
                    <span>HOT</span>
                  </span>
                )}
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
