import { Component, Suspense, lazy } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getMasterGameById, normalizeGameId } from '../config/masterGames.js';
import { GameLoadingScreen } from '../components/games/index.js';

const BrainBattleGame = lazy(() => import('../games/brain-battle/BrainBattleGame.jsx'));
const TerritoryWarsGame = lazy(() => import('../games/territory-wars/TerritoryWarsGame.jsx'));
const PizzaEmpireGame = lazy(() => import('../games/pizza-empire/PizzaEmpireGame.jsx'));
const TinyKingdomGame = lazy(() => import('../games/tiny-kingdom/TinyKingdomGame.jsx'));
const MazeEscapeGame = lazy(() => import('../games/maze-escape/MazeEscapeGame.jsx'));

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

  if (!meta) {
    return (
      <GameLoadingScreen
        gameId="brain_battle"
        title="Game Not Found"
        error="This game could not be found. Return to the Games Lobby to pick one of the five games."
        onRetry={() => nav('/games')}
        onBack={() => nav('/games')}
      />
    );
  }

  let View = BrainBattleGame;
  if (gameId === 'territory_wars') View = TerritoryWarsGame;
  else if (gameId === 'pizza_empire') View = PizzaEmpireGame;
  else if (gameId === 'tiny_kingdom') View = TinyKingdomGame;
  else if (gameId === 'maze_escape') View = MazeEscapeGame;

  return (
    <GameLoadBoundary
      gameId={meta.id}
      title={meta.title}
      onBack={() => nav('/games')}
    >
      <Suspense
        fallback={
          <GameLoadingScreen
            gameId={meta.id}
            title={meta.title}
            progress={68}
            tip={meta.description}
          />
        }
      >
        <View />
      </Suspense>
    </GameLoadBoundary>
  );
}
