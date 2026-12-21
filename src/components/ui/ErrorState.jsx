import { AlertTriangle, RotateCw } from 'lucide-react';
import { Button } from './Button.jsx';
import './ui.css';

export function ErrorState({ title = 'Something went wrong', message, onRetry, retryLabel = 'Retry' }) {
  return (
    <div className="rp-state-card rp-state-card--error" role="alert">
      <AlertTriangle size={34} color="var(--rp-danger)" />
      <div className="rp-heading" style={{ fontSize: 16, color: 'var(--rp-danger)' }}>{title}</div>
      {message && <p className="muted" style={{ color: '#7A2525' }}>{message}</p>}
      {onRetry && (
        <Button variant="danger" size="sm" onClick={onRetry}>
          <RotateCw size={15} />
          <span>{retryLabel}</span>
        </Button>
      )}
    </div>
  );
}
