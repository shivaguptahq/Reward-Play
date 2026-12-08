import { memo, useEffect, useRef, useState } from 'react';

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const TAU_MS = 100;
const ROLL_DURATION_MS = 180;
const FAST_DIGIT_CUTOFF_MS = 220;
const ROLL_TRANSITION = `transform ${ROLL_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
const SLOT_HEIGHT_EM = 1.25;
const COUNTER_COLOR = '#58CC02';
const COUNTER_SHADOW = '0 2px 0 #58A700';
const COUNTER_FONT = "'Nunito', 'DIN Rounded', 'Segoe UI', system-ui, -apple-system, sans-serif";

function getEffectiveEndTime(startTime, endTime, dur) {
  const computedEnd = startTime + dur;
  return Number.isFinite(endTime) && endTime > startTime
    ? Math.min(computedEnd, endTime)
    : computedEnd;
}

function computeTargetReward({
  startTime,
  duration,
  miningRate,
  miningLevel,
  status,
  fallbackValue,
}) {
  if (status === 'idle' || status === 'claimed') {
    return 0;
  }
  if (!Number.isFinite(startTime) || startTime <= 0) {
    return Number.isFinite(fallbackValue) ? Math.max(0, fallbackValue) : 0;
  }

  const dur = Number.isFinite(duration) && duration > 0 ? duration : FOUR_HOURS_MS;
  const rate = Number.isFinite(miningRate) && miningRate > 0 ? miningRate : 0.5;
  const level = Number.isInteger(miningLevel) && miningLevel >= 1 ? miningLevel : 1;
  const effectiveRate = rate * (level === 1 ? 1 : 2);
  const rawElapsed = Math.max(0, Date.now() - startTime);
  const elapsed = Math.min(rawElapsed, dur);
  const reward = (elapsed / 1000) * (effectiveRate / (dur / 1000));

  return Math.min(reward, effectiveRate);
}

function isFastDigitSlot(slotIndex, dotIndex, duration, miningRate, miningLevel) {
  if (slotIndex === dotIndex) return false;
  const durSec = (Number.isFinite(duration) && duration > 0 ? duration : FOUR_HOURS_MS) / 1000;
  const rate = Number.isFinite(miningRate) && miningRate > 0 ? miningRate : 0.5;
  const level = Number.isInteger(miningLevel) && miningLevel >= 1 ? miningLevel : 1;
  const ratePerSec = (rate * (level === 1 ? 1 : 2)) / durSec;
  if (ratePerSec <= 0) return false;

  const power = slotIndex < dotIndex ? dotIndex - 1 - slotIndex : -(slotIndex - dotIndex);
  const placeValue = Math.pow(10, power);
  const msPerChange = (placeValue / ratePerSec) * 1000;
  return msPerChange < FAST_DIGIT_CUTOFF_MS;
}

const counterContainerStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontFamily: COUNTER_FONT,
  fontSize: 22,
  fontWeight: 800,
  lineHeight: 1,
  color: COUNTER_COLOR,
  textShadow: COUNTER_SHADOW,
  fontVariantNumeric: 'tabular-nums',
  fontFeatureSettings: '"tnum" 1',
};

function RollingNumber({
  value,
  decimals = 6,
  sessionId = null,
  startTime = null,
  endTime = null,
  duration = FOUR_HOURS_MS,
  miningRate = 0.5,
  miningLevel = 1,
  status = 'idle',
}) {
  const getInitialValue = () => {
    if (status === 'mining') {
      return computeTargetReward({
        startTime,
        duration,
        miningRate,
        miningLevel,
        status,
        fallbackValue: value,
      });
    }
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  };

  const [charCount, setCharCount] = useState(() => getInitialValue().toFixed(decimals).length);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const stripRefs = useRef([]);
  const fastRefs = useRef([]);
  const plainTextRef = useRef(null);
  const prevCodesRef = useRef([]);
  const displayedRef = useRef(0);
  const lastSessionIdRef = useRef(sessionId);
  const rafIdRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (lastSessionIdRef.current !== sessionId || status === 'idle' || status === 'claimed') {
      lastSessionIdRef.current = sessionId;
      displayedRef.current = 0;
    }

    const prevCodes = prevCodesRef.current;
    prevCodes.length = 0;

    const applyStringToDom = (nextStr, animate) => {
      if (reducedMotion) {
        if (plainTextRef.current && plainTextRef.current.textContent !== nextStr) {
          plainTextRef.current.textContent = nextStr;
        }
        return;
      }

      const len = nextStr.length;
      if (len !== charCount) {
        setCharCount(len);
        return;
      }

      for (let i = 0; i < len; i++) {
        const code = nextStr.charCodeAt(i);
        if (code === prevCodes[i]) continue;
        prevCodes[i] = code;

        if (code === 46) continue;

        const fastEl = fastRefs.current[i];
        if (fastEl) {
          fastEl.textContent = nextStr[i];
          continue;
        }

        const stripEl = stripRefs.current[i];
        if (stripEl) {
          const digit = code - 48;
          if (digit >= 0 && digit <= 9) {
            stripEl.style.transition = animate ? ROLL_TRANSITION : 'none';
            stripEl.style.transform = `translateY(-${digit * SLOT_HEIGHT_EM}em) translateZ(0)`;
          }
        }
      }
    };

    const getTarget = () => {
      if (status === 'mining') {
        return computeTargetReward({
          startTime,
          duration,
          miningRate,
          miningLevel,
          status,
          fallbackValue: value,
        });
      }
      const n = Number(value);
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    };

    const snapToTarget = (animate) => {
      const target = getTarget();
      if (status === 'idle' || status === 'claimed') {
        displayedRef.current = 0;
      } else {
        displayedRef.current = Math.max(displayedRef.current, target);
        if (displayedRef.current > target) displayedRef.current = target;
      }
      applyStringToDom(displayedRef.current.toFixed(decimals), animate);
    };

    const stopLoop = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };

    const startLoop = () => {
      if (
        rafIdRef.current !== null ||
        status !== 'mining' ||
        !Number.isFinite(startTime) ||
        startTime <= 0 ||
        document.visibilityState === 'hidden'
      ) {
        return;
      }

      const dur = Number.isFinite(duration) && duration > 0 ? duration : FOUR_HOURS_MS;
      const effectiveEnd = getEffectiveEndTime(startTime, endTime, dur);
      let prevRafTime = null;

      const tick = (rafTime) => {
        if (document.visibilityState === 'hidden' || status !== 'mining') {
          rafIdRef.current = null;
          return;
        }

        const nowMs = Date.now();
        const target = getTarget();

        if (nowMs >= effectiveEnd) {
          displayedRef.current = target;
          applyStringToDom(target.toFixed(decimals), true);
          rafIdRef.current = null;
          return;
        }

        const gapMs = prevRafTime !== null ? rafTime - prevRafTime : 0;
        prevRafTime = rafTime;

        if (gapMs <= 0 || gapMs > 1000) {
          displayedRef.current = target;
        } else {
          const alpha = 1 - Math.exp(-gapMs / TAU_MS);
          let nextVal = displayedRef.current + (target - displayedRef.current) * alpha;
          if (nextVal > target) nextVal = target;
          if (nextVal < displayedRef.current) nextVal = displayedRef.current;
          displayedRef.current = nextVal;
        }

        applyStringToDom(displayedRef.current.toFixed(decimals), true);
        rafIdRef.current = requestAnimationFrame(tick);
      };

      rafIdRef.current = requestAnimationFrame(tick);
    };

    // Snap immediately on mount / state transition without piling up transitions
    snapToTarget(false);

    if (status === 'mining') {
      startLoop();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stopLoop();
      } else {
        snapToTarget(false);
        startLoop();
      }
    };

    const handleResume = () => {
      if (document.visibilityState === 'hidden') return;
      stopLoop();
      snapToTarget(false);
      startLoop();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleResume);
    window.addEventListener('pageshow', handleResume);

    return () => {
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pageshow', handleResume);
    };
  }, [
    value,
    decimals,
    sessionId,
    startTime,
    endTime,
    duration,
    miningRate,
    miningLevel,
    status,
    charCount,
    reducedMotion,
  ]);

  if (reducedMotion) {
    return (
      <span ref={plainTextRef} style={counterContainerStyle}>
        {getInitialValue().toFixed(decimals)}
      </span>
    );
  }

  const dotIndex = charCount - decimals - 1;

  return (
    <div style={counterContainerStyle}>
      {Array.from({ length: charCount }).map((_, i) => {
        if (i === dotIndex) {
          return (
            <span key={`dot-${i}`} style={{ margin: '0 2px' }}>
              .
            </span>
          );
        }

        const fastSlot = isFastDigitSlot(i, dotIndex, duration, miningRate, miningLevel);

        if (fastSlot) {
          return (
            <span
              key={`fast-${i}`}
              ref={(el) => {
                fastRefs.current[i] = el;
              }}
              style={{
                display: 'inline-block',
                width: '0.62em',
                height: `${SLOT_HEIGHT_EM}em`,
                lineHeight: `${SLOT_HEIGHT_EM}em`,
                textAlign: 'center',
              }}
            />
          );
        }

        return (
          <span
            key={`slot-${i}`}
            style={{
              display: 'inline-block',
              width: '0.62em',
              height: `${SLOT_HEIGHT_EM}em`,
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            <span
              ref={(el) => {
                stripRefs.current[i] = el;
              }}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                willChange: 'transform',
                transform: 'translateZ(0)',
              }}
            >
              {Array.from({ length: 10 }).map((__, d) => (
                <span
                  key={d}
                  style={{
                    height: `${SLOT_HEIGHT_EM}em`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </div>
  );
}

export default memo(RollingNumber, (prev, next) => {
  if (
    prev.status !== next.status ||
    prev.sessionId !== next.sessionId ||
    prev.startTime !== next.startTime ||
    prev.endTime !== next.endTime ||
    prev.duration !== next.duration ||
    prev.miningRate !== next.miningRate ||
    prev.miningLevel !== next.miningLevel ||
    prev.decimals !== next.decimals
  ) {
    return false;
  }
  if (next.status === 'mining') {
    return true;
  }
  return prev.value === next.value;
});
