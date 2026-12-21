import { ChevronRight } from 'lucide-react';
import {
  BlockPuzzleArt,
  DiamondArt,
  FruitMergeArt,
  SnakeGameArt,
} from '../art/GameArt.jsx';
import './ui.css';

function renderGameArtwork(gameId) {
  switch (gameId) {
    case 'block-puzzle':
      return <BlockPuzzleArt />;
    case 'fruit-merge':
      return <FruitMergeArt />;
    case 'snake':
    default:
      return <SnakeGameArt />;
  }
}

export function GameCard({ game, playsLeftText, onPlay, compact = false }) {
  return (
    <button
      type="button"
      className="rp-game-card"
      onClick={() => onPlay(game)}
      aria-label={`Play ${game.title}, reward ${game.rewardRange} diamonds`}
    >
      <div className="rp-game-card-art">
        {renderGameArtwork(game.id)}
        {playsLeftText && !compact && <span className="rp-game-card-plays">{playsLeftText}</span>}
      </div>
      <div className="rp-game-card-body">
        <div>
          <div className="rp-game-card-title">{game.title}</div>
          <div className="rp-game-card-reward tabular">
            <DiamondArt size={15} />
            <span>+{game.rewardRange}</span>
          </div>
        </div>
        <span className="rp-game-card-go" aria-hidden="true">
          <ChevronRight size={20} strokeWidth={3} />
        </span>
      </div>
    </button>
  );
}
