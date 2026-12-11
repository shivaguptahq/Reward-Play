// Rewarded ad runner: never fabricates ad views with a local timer.
// Integrates with the official Adsgram SDK when supported (VITE_ADSGRAM_BLOCK_ID + window.Adsgram).

export function getAdsgramBlockId() {
  return typeof import.meta !== 'undefined' && import.meta.env
    ? String(import.meta.env.VITE_ADSGRAM_BLOCK_ID || '').trim()
    : '';
}

export function isAdsgramSupported() {
  return Boolean(
    getAdsgramBlockId() &&
      typeof window !== 'undefined' &&
      window.Adsgram &&
      typeof window.Adsgram.init === 'function'
  );
}

function showAdStatusDialog(title, message) {
  return new Promise((resolve) => {
    let settled = false;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const overlay = document.createElement('div');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', title);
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
      'gap:12px',
    ].join(';');

    const badge = document.createElement('div');
    badge.textContent = title;
    badge.style.cssText =
      'font-size:12px;font-weight:700;letter-spacing:0.06em;color:#60A5FA;text-transform:uppercase;';

    const desc = document.createElement('div');
    desc.textContent = message;
    desc.style.cssText = 'font-size:14px;line-height:1.45;color:#E2E8F0;';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.style.cssText = [
      'margin-top:4px',
      'padding:10px 16px',
      'border-radius:10px',
      'background:#172238',
      'color:#FFFFFF',
      'font-size:13px',
      'font-weight:600',
      'cursor:pointer',
      'border:1px solid #1f2a44',
    ].join(';');

    const cleanup = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      resolve({ completed: false, unavailable: true });
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') cleanup();
    };

    closeBtn.addEventListener('click', cleanup);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) cleanup();
    });
    window.addEventListener('keydown', onKeyDown);

    card.appendChild(badge);
    card.appendChild(desc);
    card.appendChild(closeBtn);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  });
}

export async function showRewardedAd() {
  const blockId = getAdsgramBlockId();

  const adsgramSdk =
    typeof window !== 'undefined' && window.Adsgram && typeof window.Adsgram.init === 'function'
      ? window.Adsgram
      : null;

  if (!adsgramSdk || !blockId) {
    return showAdStatusDialog(
      'Rewarded Ads Unavailable',
      'Server-verified rewarded ad provider is not configured yet.'
    );
  }

  try {
    const controller = adsgramSdk.init({ blockId });
    const result = await controller.show();
    if (result && result.done === true && !result.error) {
      return {
        completed: true,
        postbackSignature: typeof result.signature === 'string' ? result.signature : '',
      };
    }
    return { completed: false };
  } catch {
    return { completed: false };
  }
}
