import { Play } from 'lucide-react';
import { MasterGameArtwork } from '../art/MasterGameArt.jsx';
import './ui.css';

export function GameCard({ game, onPlay }) {
  return (
    <div className="rp-game-card">
      <div className="rp-game-card-art">
        <MasterGameArtwork gameId={game.id} fill />
      </div>

      <div className="rp-game-card-body">
        <div className="rp-game-card-title">{game.title}</div>

        <button
          type="button"
          className="duo-play-btn duo-play-btn--home"
          onClick={() => onPlay(game)}
          aria-label={`Play ${game.title}`}
        >
          <Play size={16} fill="currentColor" strokeWidth={2.5} />
          <span>PLAY</span>
        </button>
      </div>
    </div>
  );
}
