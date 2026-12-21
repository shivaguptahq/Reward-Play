import { DiamondArt } from '../art/GameArt.jsx';
import { Button } from './Button.jsx';
import './ui.css';

export function EmptyState({ icon, title, message, actionLabel, onAction }) {
  return (
    <div className="rp-state-card">
      <div>{icon || <DiamondArt size={44} />}</div>
      <div className="rp-heading" style={{ fontSize: 16 }}>{title}</div>
      <p className="muted" style={{ maxWidth: 280 }}>{message}</p>
      {actionLabel && onAction && (
        <Button variant="soft" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
