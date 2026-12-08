export const SNAKE_OPPOSITES = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

const PALM_LANDMARK_INDICES = [0, 5, 9, 17];

export function extractMirroredPalmCenter(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 18) return null;

  let sumX = 0;
  let sumY = 0;
  for (const idx of PALM_LANDMARK_INDICES) {
    const pt = landmarks[idx];
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
    sumX += pt.x;
    sumY += pt.y;
  }

  const rawX = sumX / PALM_LANDMARK_INDICES.length;
  const rawY = sumY / PALM_LANDMARK_INDICES.length;

  return {
    // Mirror horizontally so moving your hand right in front of the selfie camera yields +x
    x: Math.min(1, Math.max(0, 1 - rawX)),
    y: Math.min(1, Math.max(0, rawY)),
  };
}

export function createHandGestureTracker({
  emaAlpha = 0.42,
  threshold = 0.06,
  cooldownMs = 160,
  anchorPull = 0.035,
} = {}) {
  let smoothed = null;
  let anchor = null;
  let lastTriggerMs = -Infinity;

  return {
    reset() {
      smoothed = null;
      anchor = null;
      lastTriggerMs = -Infinity;
    },

    loseHand() {
      smoothed = null;
      anchor = null;
    },

    update(point, timestampMs = performance.now(), currentDirection = null) {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        return { direction: null, smoothed, anchor, dx: 0, dy: 0 };
      }

      if (!smoothed) {
        smoothed = { x: point.x, y: point.y };
        anchor = { x: point.x, y: point.y };
        return { direction: null, smoothed: { ...smoothed }, anchor: { ...anchor }, dx: 0, dy: 0 };
      }

      smoothed = {
        x: emaAlpha * point.x + (1 - emaAlpha) * smoothed.x,
        y: emaAlpha * point.y + (1 - emaAlpha) * smoothed.y,
      };

      if (!anchor) {
        anchor = { ...smoothed };
      }

      const dx = smoothed.x - anchor.x;
      const dy = smoothed.y - anchor.y;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      let emittedDirection = null;

      if (
        (absDx >= threshold || absDy >= threshold) &&
        timestampMs - lastTriggerMs >= cooldownMs
      ) {
        const candidate =
          absDx >= absDy
            ? dx > 0
              ? 'RIGHT'
              : 'LEFT'
            : dy > 0
            ? 'DOWN'
            : 'UP';

        anchor = { ...smoothed };
        lastTriggerMs = timestampMs;

        if (!currentDirection || SNAKE_OPPOSITES[candidate] !== currentDirection) {
          emittedDirection = candidate;
        }
      } else {
        // Slowly settle anchor toward resting hand position when inside threshold
        anchor = {
          x: anchor.x + dx * anchorPull,
          y: anchor.y + dy * anchorPull,
        };
      }

      return {
        direction: emittedDirection,
        smoothed: { ...smoothed },
        anchor: { ...anchor },
        dx,
        dy,
      };
    },
  };
}
