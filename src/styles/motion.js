import { useEffect, useState } from 'react';

export const RP_EASE = [0.22, 1, 0.36, 1];

export const RP_DURATIONS = {
  page: 0.21,
  micro: 0.18,
  sheet: 0.24,
};

export const RP_SPRINGS = {
  press: { type: 'spring', stiffness: 520, damping: 30, mass: 0.7 },
  switchKnob: { type: 'spring', stiffness: 500, damping: 22, mass: 0.8 },
  sheet: { type: 'spring', stiffness: 420, damping: 32, mass: 0.85 },
  navPill: { type: 'spring', stiffness: 480, damping: 32, mass: 0.75 },
  pop: { type: 'spring', stiffness: 460, damping: 20, mass: 0.7 },
};

export const RP_PAGE_TRANSITION = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: RP_DURATIONS.page, ease: RP_EASE },
};

export function usePageVisible() {
  const [visible, setVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );

  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return visible;
}

export function useShouldAnimate(appAnimationsEnabled = true) {
  const visible = usePageVisible();
  const [prefersReduced, setPrefersReduced] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return Boolean(appAnimationsEnabled) && !prefersReduced && visible;
}
