import { Check, Loader2, Lock } from 'lucide-react';
import { DiamondArt } from '../art/GameArt.jsx';
import './ui.css';

export function TaskRow({
  icon,
  title,
  subtitle = '',
  rewardText,
  rewardIcon,
  hideDiamond = false,
  bonusLabel = '',
  status = 'go', // 'go' | 'claim' | 'claimed' | 'locked'
  actionLabel,
  onAction,
  disabled = false,
  loading = false,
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
        {subtitle && (
          <div className="rp-caption" style={{ marginTop: 2 }}>
            {subtitle}
          </div>
        )}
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
        disabled={Boolean(disabled || loading || status === 'claimed' || status === 'locked')}
        aria-busy={loading || undefined}
        onClick={onAction}
      >
        {loading && <Loader2 size={15} className="rp-spin" />}
        {!loading && status === 'claimed' && <Check size={15} strokeWidth={3} />}
        {!loading && status === 'locked' && <Lock size={14} strokeWidth={2.5} />}
        <span>{resolvedLabel}</span>
      </button>
    </div>
  );
}
