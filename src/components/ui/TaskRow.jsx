import { Loader2 } from 'lucide-react';
import { DiamondArt } from '../art/GameArt.jsx';
import './ui.css';

function formatRewardNumber(val) {
  if (val === null || val === undefined || val === '') return '';
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val).replace(/^[+]/, '').trim();
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

export function TaskRow({
  icon,
  title,
  rewardValue,
  rewardText,
  buttonLabel,
  status = 'go', // 'go' | 'claim' | 'claimed' | 'locked'
  onAction,
  disabled = false,
  loading = false,
  gold = false,
}) {
  const displayAmount =
    buttonLabel ||
    formatRewardNumber(
      rewardValue !== undefined ? rewardValue : String(rewardText || '').match(/\d+(?:\.\d+)?/)?.[0]
    );

  return (
    <div className={`rp-task-row ${gold ? 'rp-task-row--gold' : ''}`.trim()}>
      <div className="rp-task-icon-box" aria-hidden="true">
        {icon}
      </div>
      <div className="rp-task-content">
        <div className="rp-task-title">{title}</div>
      </div>

      <button
        type="button"
        className={`rp-task-action rp-task-action--${status}`}
        disabled={Boolean(disabled || loading || status === 'claimed' || status === 'locked')}
        aria-busy={loading || undefined}
        onClick={onAction}
      >
        {loading ? (
          <Loader2 size={15} className="rp-spin" />
        ) : (
          <>
            <DiamondArt size={15} />
            <span className="tabular">{displayAmount}</span>
          </>
        )}
      </button>
    </div>
  );
}
