import './ui.css';

export function Toast({ message, tone = 'default' }) {
  if (!message) return null;
  return (
    <div
      className={`rp-toast ${tone === 'danger' ? 'rp-toast--danger' : ''}`.trim()}
      role="status"
      aria-live="polite"
    >
      {message}
    </div>
  );
}
