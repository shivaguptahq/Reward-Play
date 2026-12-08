// REPLACE THIS WITH THE REAL REWARDED AD SDK. The reward flow in the Task page must not change.

const AD_DURATION_SECONDS = 5;

export function showRewardedAd() {
  return new Promise((resolve) => {
    let settled = false;
    let remaining = AD_DURATION_SECONDS;
    let intervalId = null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const overlay = document.createElement('div');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Rewarded Ad Placeholder');
    overlay.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:1300',
      'background:rgba(8,20,60,0.8)',
      'backdrop-filter:blur(4px)',
      '-webkit-backdrop-filter:blur(4px)',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:16px',
    ].join(';');

    const card = document.createElement('div');
    card.style.cssText = [
      'width:min(92vw,340px)',
      'background:#121A2B',
      'border:1px solid #1f2a44',
      'border-radius:20px',
      'padding:24px 20px',
      'text-align:center',
      'color:#FFFFFF',
      'box-shadow:0 12px 32px rgba(0,0,0,0.45)',
      'display:flex',
      'flex-direction:column',
      'gap:14px',
    ].join(';');

    const badge = document.createElement('div');
    badge.textContent = 'REWARDED AD PLACEHOLDER';
    badge.style.cssText =
      'font-size:11px;font-weight:700;letter-spacing:0.08em;color:#A3AEC2;';

    const status = document.createElement('div');
    status.textContent = `Ad playing... ${remaining}s`;
    status.style.cssText =
      'font-size:18px;font-weight:700;font-variant-numeric:tabular-nums;';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close Early (No Reward)';
    closeBtn.style.cssText = [
      'padding:10px 16px',
      'border-radius:10px',
      'background:#172238',
      'color:#A3AEC2',
      'font-size:13px',
      'font-weight:600',
      'cursor:pointer',
      'border:1px solid #1f2a44',
    ].join(';');

    const cleanup = (completed) => {
      if (settled) return;
      settled = true;
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      resolve({ completed });
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') cleanup(false);
    };

    closeBtn.addEventListener('click', () => cleanup(false));
    window.addEventListener('keydown', onKeyDown);

    card.appendChild(badge);
    card.appendChild(status);
    card.appendChild(closeBtn);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    intervalId = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        cleanup(true);
      } else {
        status.textContent = `Ad playing... ${remaining}s`;
      }
    }, 1000);
  });
}
