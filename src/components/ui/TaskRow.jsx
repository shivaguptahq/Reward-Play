import { Check, Lock } from 'lucide-react';
import { DiamondArt } from '../art/GameArt.jsx';
import './ui.css';

export function TaskRow({
  icon,
  title,
  rewardText,
  rewardIcon,
  hideDiamond = false,
  bonusLabel = '',
  status = 'go', // 'go' | 'claim' | 'claimed' | 'locked'
  actionLabel,
  onAction,
  disabled = false,
  gold = false,
  progressCurrent = null,
  progressTarget = null,
}) {
  const showProgress =
    Number.isFinite(progressCurrent) &&
    Number.isFinite(progressTarget) &&
    progressTarget > 0;
  const pct = showProgress
    ? Math.min(100, Math.max(0, Math.round((progressCurrent / progressTarget) * 100)))
    : 0;

  const resolvedLabel =
    actionLabel ||
    (status === 'claim'
      ? 'Claim'
      : status === 'claimed'
      ? 'Claimed'
      : status === 'locked'
      ? 'Locked'
      : 'Go');

  return (
    <div className={`rp-task-row ${gold ? 'rp-task-row--gold' : ''}`.trim()}>
      <div className="rp-task-icon-box" aria-hidden="true">
        {icon}
      </div>
      <div className="rp-task-content">
        <div className="rp-task-title">{title}</div>
        <div className="rp-task-meta">
          <span className="row" style={{ gap: 4 }}>
            {!hideDiamond && (rewardIcon || <DiamondArt size={14} />)}
            <span className="tabular">{rewardText}</span>
          </span>
          {bonusLabel && (
            <span className="rp-task-badge rp-task-badge--bonus">{bonusLabel}</span>
          )}
        </div>
        {showProgress && (
          <div className="rp-task-progress-wrap">
            <div className="rp-task-progress-bar">
              <div className="rp-task-progress-fill" style={{ width: `${pct}%` }} />
            </div>
            <span className="rp-task-progress-text tabular">
              {progressCurrent} / {progressTarget}
            </span>
          </div>
        )}
      </div>

      <button
        type="button"
        className={`rp-task-action rp-task-action--${status}`}
        disabled={disabled || status === 'claimed' || status === 'locked'}
        onClick={onAction}
      >
        {status === 'claimed' && <Check size={15} strokeWidth={3} />}
        {status === 'locked' && <Lock size={14} strokeWidth={2.5} />}
        <span>{resolvedLabel}</span>
      </button>
    </div>
  );
}
