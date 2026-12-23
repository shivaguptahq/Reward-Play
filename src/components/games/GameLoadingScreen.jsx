import { MasterGameArtwork } from '../art/MasterGameArt.jsx';
import { Button } from '../ui/index.js';
import './games.css';

export function GameLoadingScreen({
  gameId,
  title,
  progress = 60,
  tip = 'Earn Diamonds with high scores and smart plays!',
  error = '',
  onRetry,
  onBack,
}) {
  return (
    <div className="gsh-loading" role="status" aria-live="polite">
      <MasterGameArtwork gameId={gameId} size={92} />
      <h2 className="rp-heading" style={{ fontSize: 22 }}>{title}</h2>

      {error ? (
        <>
          <p className="muted" style={{ maxWidth: 300, fontSize: 14 }}>
            {error}
          </p>
          <div className="row" style={{ gap: 10 }}>
            <Button variant="primary" onClick={onRetry}>
              Retry
            </Button>
            <Button variant="soft" onClick={onBack}>
              Back
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="gsh-progress-track" aria-label="Loading progress">
            <div
              className="gsh-progress-fill"
              style={{ width: `${Math.min(100, Math.max(8, progress))}%` }}
            />
          </div>
          <p className="muted" style={{ maxWidth: 300, fontSize: 13, fontWeight: 700 }}>
            Tip: {tip}
          </p>
        </>
      )}
    </div>
  );
}
