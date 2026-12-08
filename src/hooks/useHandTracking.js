import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  createHandGestureTracker,
  extractMirroredPalmCenter,
} from '../utils/handControl.js';

const WASM_ROOT = '/mediapipe/wasm';
const HAND_MODEL_PATH = '/mediapipe/models/hand_landmarker.task';
const MIN_DETECT_INTERVAL_MS = 33; // ~30 fps max inference to keep gameplay smooth

function drawHandOverlay(canvas, landmarks, gestureUpdate) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.clientWidth || canvas.width || 240;
  const h = canvas.clientHeight || canvas.height || 180;
  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  if (!landmarks || landmarks.length === 0) {
    ctx.restore();
    return;
  }

  // Draw mirrored hand skeleton connections (mirrored X matches selfie preview)
  const connections = HandLandmarker.HAND_CONNECTIONS || [];
  ctx.strokeStyle = 'rgba(53, 182, 255, 0.72)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';

  for (const conn of connections) {
    const start = landmarks[conn.start];
    const end = landmarks[conn.end];
    if (!start || !end) continue;
    ctx.beginPath();
    ctx.moveTo((1 - start.x) * w, start.y * h);
    ctx.lineTo((1 - end.x) * w, end.y * h);
    ctx.stroke();
  }

  // Draw subtle landmark dots
  ctx.fillStyle = '#FFFFFF';
  for (let i = 0; i < landmarks.length; i++) {
    const pt = landmarks[i];
    if (!pt) continue;
    ctx.beginPath();
    ctx.arc((1 - pt.x) * w, pt.y * h, i === 8 ? 3.5 : 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw neutral anchor & smoothed palm center reticle
  if (gestureUpdate && gestureUpdate.anchor && gestureUpdate.smoothed) {
    const ax = gestureUpdate.anchor.x * w;
    const ay = gestureUpdate.anchor.y * h;
    const sx = gestureUpdate.smoothed.x * w;
    const sy = gestureUpdate.smoothed.y * h;

    ctx.strokeStyle = 'rgba(39, 133, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ax, ay, 14, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(53, 182, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(sx, sy);
    ctx.stroke();

    ctx.fillStyle = '#35B6FF';
    ctx.beginPath();
    ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function useHandTracking({
  enabled,
  onDirection,
  getCurrentDirection,
}) {
  const videoRef = useRef(null);
  const overlayCanvasRef = useRef(null);

  const [cameraStatus, setCameraStatus] = useState('idle'); // 'idle' | 'requesting' | 'loading_model' | 'active' | 'denied' | 'unavailable' | 'error'
  const [handDetected, setHandDetected] = useState(false);
  const [lastGestureDir, setLastGestureDir] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const trackingRafRef = useRef(null);
  const attemptIdRef = useRef(0);
  const trackerRef = useRef(createHandGestureTracker());

  const onDirectionRef = useRef(onDirection);
  const getCurrentDirectionRef = useRef(getCurrentDirection);
  const handDetectedRef = useRef(false);
  const lastGestureDirRef = useRef(null);

  useEffect(() => {
    onDirectionRef.current = onDirection;
  }, [onDirection]);

  useEffect(() => {
    getCurrentDirectionRef.current = getCurrentDirection;
  }, [getCurrentDirection]);

  const releaseResources = useCallback(() => {
    attemptIdRef.current += 1;

    if (trackingRafRef.current !== null) {
      cancelAnimationFrame(trackingRafRef.current);
      trackingRafRef.current = null;
    }

    if (streamRef.current) {
      try {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      } catch {
        // Ignore cleanup error
      }
      streamRef.current = null;
    }

    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // Ignore cleanup error
      }
    }

    if (landmarkerRef.current) {
      try {
        landmarkerRef.current.close();
      } catch {
        // Ignore cleanup error
      }
      landmarkerRef.current = null;
    }

    if (overlayCanvasRef.current) {
      const ctx = overlayCanvasRef.current.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
      }
    }

    trackerRef.current.reset();
    handDetectedRef.current = false;
    lastGestureDirRef.current = null;
  }, []);

  const stopCamera = useCallback(() => {
    releaseResources();
    setHandDetected(false);
    setLastGestureDir(null);
    setCameraStatus('idle');
    setErrorMessage('');
  }, [releaseResources]);

  const startTrackingLoop = useCallback((attemptId) => {
    let lastVideoTime = -1;
    let lastInferMs = 0;

    const loop = (nowMs) => {
      if (attemptIdRef.current !== attemptId) return;

      const video = videoRef.current;
      const landmarker = landmarkerRef.current;

      if (
        video &&
        landmarker &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.currentTime !== lastVideoTime &&
        nowMs - lastInferMs >= MIN_DETECT_INTERVAL_MS
      ) {
        lastVideoTime = video.currentTime;
        lastInferMs = nowMs;

        try {
          const result = landmarker.detectForVideo(video, nowMs);
          const landmarks =
            result && result.landmarks && result.landmarks.length > 0
              ? result.landmarks[0]
              : null;

          if (landmarks) {
            if (!handDetectedRef.current) {
              handDetectedRef.current = true;
              setHandDetected(true);
            }

            const center = extractMirroredPalmCenter(landmarks);
            const currentDir =
              typeof getCurrentDirectionRef.current === 'function'
                ? getCurrentDirectionRef.current()
                : null;
            const update = trackerRef.current.update(center, nowMs, currentDir);

            drawHandOverlay(overlayCanvasRef.current, landmarks, update);

            if (update.direction) {
              if (lastGestureDirRef.current !== update.direction) {
                lastGestureDirRef.current = update.direction;
                setLastGestureDir(update.direction);
              }
              if (typeof onDirectionRef.current === 'function') {
                onDirectionRef.current(update.direction);
              }
            }
          } else {
            if (handDetectedRef.current) {
              handDetectedRef.current = false;
              setHandDetected(false);
            }
            trackerRef.current.loseHand();
            drawHandOverlay(overlayCanvasRef.current, null, null);
          }
        } catch {
          // Keep loop resilient across transient frame decoding glitches
        }
      }

      trackingRafRef.current = requestAnimationFrame(loop);
    };

    trackingRafRef.current = requestAnimationFrame(loop);
  }, []);

  const startCamera = useCallback(async () => {
    // Stop any existing stream/session first so we never create duplicate streams
    stopCamera();
    const myAttemptId = attemptIdRef.current;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraStatus('unavailable');
      setErrorMessage(
        'Camera access is unavailable in this browser or context. Hand control requires camera support.'
      );
      return false;
    }

    setCameraStatus('requesting');
    setErrorMessage('');

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 320, max: 640 },
          height: { ideal: 240, max: 480 },
        },
        audio: false,
      });
    } catch (err) {
      if (attemptIdRef.current !== myAttemptId) return false;
      const errName = err && err.name ? err.name : '';
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError'
      ) {
        setCameraStatus('denied');
        setErrorMessage(
          'Camera permission was denied. Allow front camera access to steer the snake with hand gestures.'
        );
      } else if (
        errName === 'NotFoundError' ||
        errName === 'DevicesNotFoundError' ||
        errName === 'OverconstrainedError'
      ) {
        setCameraStatus('unavailable');
        setErrorMessage(
          'No front-facing camera was found on this device. Connect a camera and retry.'
        );
      } else {
        setCameraStatus('error');
        setErrorMessage(
          'Unable to start the camera. Check that no other app is using it, then retry.'
        );
      }
      return false;
    }

    if (attemptIdRef.current !== myAttemptId) {
      for (const track of stream.getTracks()) track.stop();
      return false;
    }

    streamRef.current = stream;

    // Attach local stream immediately so preview shows smoothly while model loads
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      try {
        await videoRef.current.play();
      } catch {
        // Video autoPlay / muted handles playback on mobile browsers
      }
    }

    setCameraStatus('loading_model');

    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_ROOT);
      if (attemptIdRef.current !== myAttemptId) {
        for (const track of stream.getTracks()) track.stop();
        return false;
      }

      let landmarker = null;
      try {
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_PATH,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
      } catch {
        // Fallback to CPU delegate when WebGL GPU delegate is unavailable
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_PATH,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
      }

      if (attemptIdRef.current !== myAttemptId) {
        landmarker.close();
        for (const track of stream.getTracks()) track.stop();
        return false;
      }

      landmarkerRef.current = landmarker;
      setCameraStatus('active');
      startTrackingLoop(myAttemptId);
      return true;
    } catch {
      if (attemptIdRef.current !== myAttemptId) return false;
      stopCamera();
      setCameraStatus('error');
      setErrorMessage(
        'Hand tracking model failed to initialize. Tap Retry Camera Access to try again.'
      );
      return false;
    }
  }, [startTrackingLoop, stopCamera]);

  // Release camera immediately whenever modal closes, unmounts, or page hides
  useEffect(() => {
    if (!enabled) {
      releaseResources();
      return undefined;
    }

    const onPageHide = () => releaseResources();
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      releaseResources();
    };
  }, [enabled, releaseResources]);

  return {
    videoRef,
    overlayCanvasRef,
    cameraStatus,
    handDetected,
    lastGestureDir,
    errorMessage,
    startCamera,
    stopCamera,
  };
}
