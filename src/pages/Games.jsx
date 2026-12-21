import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gamepad2 } from 'lucide-react';
import { useRewards } from '../context/RewardContext.jsx';
import { GAME_CATEGORIES, GAMES_CATALOG } from '../config/games.js';
import { BalancePill, EmptyState, GameCard, Tabs } from '../components/ui/index.js';
import './Games.css';

export default function Games() {
  const nav = useNavigate();
  const { balance, isBrowserDemo } = useRewards();
  const [category, setCategory] = useState('all');

  const filteredGames = useMemo(() => {
    if (category === 'all') return GAMES_CATALOG;
    return GAMES_CATALOG.filter((g) => g.category === category);
  }, [category]);

  return (
    <div className="games-page page-enter">
      <header className="games-header">
        <div>
          <h1 className="rp-title">Games</h1>
          <p className="muted" style={{ marginTop: 4 }}>
            Play skill games, win diamonds!
          </p>
        </div>
        <BalancePill
          balance={balance}
          decimals={0}
          onAction={() => nav('/wallet')}
          actionLabel="Go to Wallet"
        />
      </header>

      <Tabs
        items={GAME_CATEGORIES}
        value={category}
        onChange={setCategory}
        ariaLabel="Game categories"
      />

      {filteredGames.length === 0 ? (
        <EmptyState
          icon={<Gamepad2 size={42} color="var(--rp-green)" />}
          title="No games in this category yet"
          message="Try Puzzle or Arcade to play available skill games right now."
          actionLabel="View All Games"
          onAction={() => setCategory('all')}
        />
      ) : (
        <section className="games-grid" aria-label="Playable games">
          {filteredGames.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              playsLeftText={
                isBrowserDemo
                  ? `${game.demoPlaysLeft}/${game.dailyLimit} left`
                  : `Up to ${game.dailyLimit}/day`
              }
              onPlay={(g) => nav(`/game/${g.id}`)}
            />
          ))}
        </section>
      )}
    </div>
  );
}
