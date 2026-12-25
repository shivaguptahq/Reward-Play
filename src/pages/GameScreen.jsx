import { Component, Suspense, lazy } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { isGameVisible } from '../config/featureFlags.js';
import { getMasterGameById, normalizeGameId } from '../config/masterGames.js';
import { GameLoadingScreen } from '../components/games/index.js';
import { Button } from '../components/ui/index.js';
import '../components/games/games.css';

const BrainBattleGame = lazy(() => import('../games/brain-battle/BrainBattleGame.jsx'));
const TerritoryWarsGame = lazy(() => import('../games/territory-wars/TerritoryWarsGame.jsx'));
const PizzaEmpireGame = lazy(() => import('../games/pizza-empire/PizzaEmpireGame.jsx'));
const TinyKingdomGame = lazy(() => import('../games/tiny-kingdom/TinyKingdomGame.jsx'));
const MazeEscapeGame = lazy(() => import('../games/maze-escape/MazeEscapeGame.jsx'));
const CarClashGame = lazy(() => import('../games/car-clash/CarClashGame.jsx'));

function BrainBattleLoadingFallback({ error = '', onRetry, onBack }) {
  return (
    <div className="gsh-brain-loading" role="status" aria-live="polite" aria-busy={!error}>
      {error ? (
        <>
          <p className="gsh-brain-error">{error}</p>
          <div className="row" style={{ gap: 10 }}>
            <Button variant="lime" onClick={onRetry}>
              Retry
            </Button>
            <Button variant="soft" onClick={onBack}>
              Back
            </Button>
          </div>
        </>
      ) : (
        <div className="gsh-brain-spinner" aria-label="Loading" />
      )}
    </div>
  );
}

class GameLoadBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(err) {
    return { hasError: true, errorMsg: err?.message || 'Unable to load game module.' };
  }
  render() {
    if (this.state.hasError) {
      if (this.props.gameId === 'brain_battle') {
        return (
          <BrainBattleLoadingFallback
            error={this.state.errorMsg}
            onRetry={() => window.location.reload()}
            onBack={this.props.onBack}
          />
        );
      }
      return (
        <GameLoadingScreen
          gameId={this.props.gameId}
          title={this.props.title}
          error={this.state.errorMsg}
          onRetry={() => window.location.reload()}
          onBack={this.props.onBack}
        />
      );
    }
    return this.props.children;
  }
}

export default function GameScreen() {
  const { gameId: rawId } = useParams();
  const nav = useNavigate();
  const gameId = normalizeGameId(rawId);
  const meta = getMasterGameById(gameId);

  if (!meta || !isGameVisible(meta.id)) {
    return <Navigate to="/games" replace />;
  }

  let View = BrainBattleGame;
  if (gameId === 'territory_wars') View = TerritoryWarsGame;
  else if (gameId === 'pizza_empire') View = PizzaEmpireGame;
  else if (gameId === 'tiny_kingdom') View = TinyKingdomGame;
  else if (gameId === 'maze_escape') View = MazeEscapeGame;
  else if (gameId === 'car_clash') View = CarClashGame;

  const suspenseFallback =
    meta.id === 'brain_battle' ? (
      <BrainBattleLoadingFallback />
    ) : (
      <GameLoadingScreen
        gameId={meta.id}
        title={meta.title}
        progress={68}
        tip={meta.description}
      />
    );

  return (
    <GameLoadBoundary
      gameId={meta.id}
      title={meta.title}
      onBack={() => nav('/games')}
    >
      <Suspense fallback={suspenseFallback}>
        <View />
      </Suspense>
    </GameLoadBoundary>
  );
}
