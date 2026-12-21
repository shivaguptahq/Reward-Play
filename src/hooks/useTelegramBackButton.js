import { useEffect } from 'react';

export function useTelegramBackButton(enabled, onBack) {
  useEffect(() => {
    const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
    const backBtn = tg?.BackButton;
    if (!backBtn || typeof backBtn.show !== 'function') return undefined;

    if (!enabled) {
      if (typeof backBtn.hide === 'function') backBtn.hide();
      return undefined;
    }

    backBtn.show();
    if (typeof backBtn.onClick === 'function' && typeof onBack === 'function') {
      backBtn.onClick(onBack);
    }

    return () => {
      if (typeof backBtn.offClick === 'function' && typeof onBack === 'function') {
        backBtn.offClick(onBack);
      }
      if (typeof backBtn.hide === 'function') {
        backBtn.hide();
      }
    };
  }, [enabled, onBack]);
}
