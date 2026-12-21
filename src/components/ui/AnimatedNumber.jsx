import { useEffect, useRef, useState } from 'react';

export function AnimatedNumber({ value = 0, decimals = 2, className = '' }) {
  const numericTarget = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [animValue, setAnimValue] = useState(null);
  const prevRef = useRef(numericTarget);

  useEffect(() => {
    const start = prevRef.current;
    prevRef.current = numericTarget;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || numericTarget <= start) {
      return undefined;
    }

    const durationMs = 450;
    const t0 = performance.now();
    let raf = 0;

    const step = (now) => {
      const p = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      if (p < 1) {
        setAnimValue(start + (numericTarget - start) * eased);
        raf = requestAnimationFrame(step);
      } else {
        setAnimValue(null);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [numericTarget]);

  const shown = animValue !== null ? animValue : numericTarget;
  const formatted =
    Number.isInteger(shown) && decimals === 0
      ? shown.toLocaleString()
      : Number(shown).toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        });

  return <span className={`tabular ${className}`.trim()}>{formatted}</span>;
}
