import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { audioManager } from '../../services/audioManager.js';

const VISIBLE_HALF = 3;
const STEP_ANGLE = 0.43;
const RADIUS = 2.55;
const COLOR_WHITE = new THREE.Color('#FFFFFF');
const COLOR_LIME = new THREE.Color('#B6FF3B');

function modIndex(idx, len) {
  return ((idx % len) + len) % len;
}

function makeCategoryTexture(label, blurred = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Adaptive font sizing so long names like "General Knowledge" never clip on 320px
  let fontSize = 68;
  ctx.font = `900 ${fontSize}px Nunito, system-ui, -apple-system, sans-serif`;
  while (ctx.measureText(label).width > canvas.width - 72 && fontSize > 42) {
    fontSize -= 2;
    ctx.font = `900 ${fontSize}px Nunito, system-ui, -apple-system, sans-serif`;
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (blurred) {
    ctx.filter = 'blur(3.2px)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  } else {
    ctx.filter = 'none';
    ctx.fillStyle = '#FFFFFF';
  }

  ctx.fillText(label, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export default function CategoryWheel3D({ categories, value, onChange, onMovingChange }) {
  const mountRef = useRef(null);
  const [webglReady, setWebglReady] = useState(true);
  const [fallbackPos, setFallbackPos] = useState(() =>
    Math.max(0, categories.indexOf(value))
  );

  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onMovingChangeRef = useRef(onMovingChange);
  onMovingChangeRef.current = onMovingChange;
  const movingStateRef = useRef(false);

  const setWheelMoving = (moving) => {
    const next = Boolean(moving);
    if (movingStateRef.current !== next) {
      movingStateRef.current = next;
      if (onMovingChangeRef.current) {
        onMovingChangeRef.current(next);
      }
    }
  };

  const initialIdx = Math.max(0, categories.indexOf(value));
  const physicsRef = useRef({
    pos: initialIdx,
    target: initialIdx,
    vel: 0,
    dragging: false,
    lastY: 0,
    lastTs: 0,
    pointerId: null,
    movedDist: 0,
    lastTickIdx: initialIdx,
    animatingToTarget: false,
  });

  // Sync external prop change without jumping mid-drag
  useEffect(() => {
    const idx = categories.indexOf(value);
    if (idx < 0) return;
    const p = physicsRef.current;
    if (p.dragging) return;
    const len = categories.length;
    const curWrapped = modIndex(Math.round(p.pos), len);
    if (curWrapped !== idx) {
      let delta = idx - curWrapped;
      if (delta > len / 2) delta -= len;
      if (delta < -len / 2) delta += len;
      p.target = Math.round(p.pos) + delta;
      p.animatingToTarget = true;
    }
  }, [categories, value]);

  // Three.js WebGL 3D cylindrical wheel loop
  useEffect(() => {
    const host = mountRef.current;
    if (!host) return undefined;

    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
    }

    let scene = null;
    let camera = null;
    let slots = [];
    let crispTextures = [];
    let blurTextures = [];
    let geometry = null;
    let rafId = 0;

    if (renderer) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setClearColor(0x000000, 0);
      host.innerHTML = '';
      host.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
      camera.position.set(0, 0, 5.2);

      const updateSize = () => {
        const w = Math.max(240, host.clientWidth || 320);
        const h = Math.max(260, host.clientHeight || 340);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.fov = w < 350 ? 39 : 34;
        camera.updateProjectionMatrix();
      };
      updateSize();

      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
      if (ro) ro.observe(host);

      crispTextures = categoriesRef.current.map((cat) => makeCategoryTexture(cat, false));
      blurTextures = categoriesRef.current.map((cat) => makeCategoryTexture(cat, true));
      geometry = new THREE.PlaneGeometry(3.15, 0.58);

      for (let i = -VISIBLE_HALF; i <= VISIBLE_HALF; i++) {
        const mat = new THREE.MeshBasicMaterial({
          map: crispTextures[0],
          color: COLOR_WHITE.clone(),
          transparent: true,
          opacity: 1,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geometry, mat);
        scene.add(mesh);
        slots.push({ slotOffset: i, mesh, mat, highlightBlend: 0 });
      }

      let prevTime = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - prevTime) / 1000));
        prevTime = now;

        const p = physicsRef.current;
        const cats = categoriesRef.current;

        if (!p.dragging) {
          if (p.animatingToTarget) {
            p.pos = THREE.MathUtils.lerp(p.pos, p.target, 1 - Math.exp(-13 * dt));
            if (Math.abs(p.pos - p.target) < 0.002) {
              p.pos = p.target;
              p.animatingToTarget = false;
            }
          } else {
            p.pos += p.vel * dt;
            p.vel *= Math.exp(-7.5 * dt);
            if (Math.abs(p.vel) < 0.35) {
              p.vel = 0;
              const snapTarget = Math.round(p.pos);
              p.pos = THREE.MathUtils.lerp(p.pos, snapTarget, 1 - Math.exp(-14 * dt));
              if (Math.abs(p.pos - snapTarget) < 0.002) {
                p.pos = snapTarget;
              }
            }
          }
        }

        const isMovingNow =
          p.dragging ||
          p.animatingToTarget ||
          Math.abs(p.vel) > 0.01 ||
          Math.abs(p.pos - Math.round(p.pos)) > 0.015;
        setWheelMoving(isMovingNow);

        const centerIdx = Math.round(p.pos);
        if (centerIdx !== p.lastTickIdx) {
          p.lastTickIdx = centerIdx;
          audioManager.play('scrollTick');
          const nextCat = cats[modIndex(centerIdx, cats.length)];
          if (nextCat && onChangeRef.current) {
            onChangeRef.current(nextCat);
          }
        }

        const baseFloor = Math.round(p.pos);
        for (let i = 0; i < slots.length; i++) {
          const item = slots[i];
          const virtIdx = baseFloor + item.slotOffset;
          const catIdx = modIndex(virtIdx, cats.length);
          const offset = virtIdx - p.pos;
          const absOff = Math.abs(offset);
          const theta = offset * STEP_ANGLE;

          item.mesh.position.y = -Math.sin(theta) * RADIUS;
          item.mesh.position.z = (Math.cos(theta) - 1) * RADIUS;
          item.mesh.rotation.x = theta;

          const scale = Math.max(0.7, 1 - absOff * 0.09);
          item.mesh.scale.set(scale, scale, 1);

          const isCenterSnapped = absOff < 0.36;
          const targetHighlight = isCenterSnapped ? 1 : 0;
          item.highlightBlend = THREE.MathUtils.lerp(
            item.highlightBlend,
            targetHighlight,
            1 - Math.exp(-15 * dt) // ~200ms smooth transition
          );
          item.mat.color.copy(COLOR_WHITE).lerp(COLOR_LIME, item.highlightBlend);

          const isBlurred = absOff > 0.42;
          const nextMap = isBlurred ? blurTextures[catIdx] : crispTextures[catIdx];
          if (item.mat.map !== nextMap) {
            item.mat.map = nextMap;
            item.mat.needsUpdate = true;
          }
          item.mat.opacity = absOff > 2.85 ? 0 : Math.max(0.16, 1 - absOff * 0.34);
        }

        renderer.render(scene, camera);
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);

      return () => {
        cancelAnimationFrame(rafId);
        if (ro) ro.disconnect();
        slots.forEach((s) => s.mat.dispose());
        if (geometry) geometry.dispose();
        crispTextures.forEach((t) => t && t.dispose());
        blurTextures.forEach((t) => t && t.dispose());
        renderer.dispose();
        if (renderer.domElement.parentNode === host) {
          host.removeChild(renderer.domElement);
        }
      };
    }

    // Fallback CSS 3D loop if WebGL is unavailable
    let prevTime = performance.now();
    const fallbackTick = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - prevTime) / 1000));
      prevTime = now;
      const p = physicsRef.current;
      const cats = categoriesRef.current;
      if (!p.dragging) {
        if (p.animatingToTarget) {
          p.pos = THREE.MathUtils.lerp(p.pos, p.target, 1 - Math.exp(-13 * dt));
          if (Math.abs(p.pos - p.target) < 0.002) {
            p.pos = p.target;
            p.animatingToTarget = false;
          }
        } else {
          p.pos += p.vel * dt;
          p.vel *= Math.exp(-7.5 * dt);
          if (Math.abs(p.vel) < 0.35) {
            p.vel = 0;
            const snapTarget = Math.round(p.pos);
            p.pos = THREE.MathUtils.lerp(p.pos, snapTarget, 1 - Math.exp(-14 * dt));
            if (Math.abs(p.pos - snapTarget) < 0.002) {
              p.pos = snapTarget;
            }
          }
        }
      }
      const isMovingNow =
        p.dragging ||
        p.animatingToTarget ||
        Math.abs(p.vel) > 0.01 ||
        Math.abs(p.pos - Math.round(p.pos)) > 0.015;
      setWheelMoving(isMovingNow);
      const centerIdx = Math.round(p.pos);
      if (centerIdx !== p.lastTickIdx) {
        p.lastTickIdx = centerIdx;
        audioManager.play('scrollTick');
        const nextCat = cats[modIndex(centerIdx, cats.length)];
        if (nextCat && onChangeRef.current) onChangeRef.current(nextCat);
      }
      setFallbackPos(p.pos);
      rafId = requestAnimationFrame(fallbackTick);
    };
    rafId = requestAnimationFrame(fallbackTick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handlePointerDown = (e) => {
    audioManager.unlockFromGesture();
    const p = physicsRef.current;
    p.dragging = true;
    p.animatingToTarget = false;
    p.vel = 0;
    p.lastY = e.clientY;
    p.lastTs = performance.now();
    p.movedDist = 0;
    p.pointerId = e.pointerId;
    setWheelMoving(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e) => {
    const p = physicsRef.current;
    if (!p.dragging || p.pointerId !== e.pointerId) return;
    const now = performance.now();
    const dy = e.clientY - p.lastY;
    const dt = Math.max(0.004, (now - p.lastTs) / 1000);
    p.movedDist += Math.abs(dy);
    const deltaSlots = -dy / 64;
    p.pos += deltaSlots;
    p.vel = THREE.MathUtils.clamp(deltaSlots / dt, -14, 14);
    p.lastY = e.clientY;
    p.lastTs = now;
  };

  const handlePointerUp = (e) => {
    const p = physicsRef.current;
    if (!p.dragging || p.pointerId !== e.pointerId) return;
    p.dragging = false;
    p.pointerId = null;

    // Tap above/below center snaps one slot in that direction
    if (p.movedDist < 8) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relY = e.clientY - (rect.top + rect.height / 2);
      if (Math.abs(relY) > 34) {
        p.target = Math.round(p.pos) + (relY > 0 ? 1 : -1);
        p.vel = 0;
        p.animatingToTarget = true;
      }
    }
  };

  const handleWheel = (e) => {
    audioManager.unlockFromGesture();
    const p = physicsRef.current;
    p.dragging = false;
    p.animatingToTarget = true;
    const dir = e.deltaY > 0 ? 1 : -1;
    p.target = Math.round(p.pos) + dir;
    setWheelMoving(true);
  };

  const stepCategory = (dir) => {
    audioManager.unlockFromGesture();
    const p = physicsRef.current;
    p.dragging = false;
    p.vel = 0;
    p.target = Math.round(p.pos) + dir;
    p.animatingToTarget = true;
    setWheelMoving(true);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepCategory(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepCategory(-1);
    }
  };

  const fallbackFloor = Math.round(fallbackPos);

  return (
    <div
      className="qz-wheel-stage"
      tabIndex={0}
      role="listbox"
      aria-label="Quiz Categories"
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
    >
      {/* Three.js WebGL Mount */}
      <div ref={mountRef} className="qz-wheel-canvas-wrap" />

      {/* CSS3D Fallback if WebGL unavailable */}
      {!webglReady && (
        <div className="qz-wheel-fallback" aria-hidden="true">
          {[-2, -1, 0, 1, 2].map((slotOffset) => {
            const virtIdx = fallbackFloor + slotOffset;
            const cat = categories[modIndex(virtIdx, categories.length)];
            const offset = virtIdx - fallbackPos;
            const absOff = Math.abs(offset);
            const yPx = -offset * 66;
            const rotDeg = offset * 24;
            const opacity = Math.max(0.18, 1 - absOff * 0.34);
            const blurPx = absOff > 0.42 ? Math.min(3.5, absOff * 1.4) : 0;
            const isSelected = absOff < 0.36;
            return (
              <div
                key={slotOffset}
                className="qz-wheel-fallback-item"
                style={{
                  transform: `translateY(${yPx}px) perspective(650px) rotateX(${rotDeg}deg) scale(${Math.max(0.75, 1 - absOff * 0.09)})`,
                  opacity,
                  color: isSelected ? '#B6FF3B' : '#FFFFFF',
                  filter: blurPx > 0 ? `blur(${blurPx}px)` : 'none',
                }}
              >
                {cat}
              </div>
            );
          })}
        </div>
      )}

      {/* Accessible hidden selector buttons for assistive tech */}
      <div className="sr-only">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            role="option"
            aria-selected={value === cat}
            onClick={() => onChange(cat)}
          >
            {cat}
          </button>
        ))}
      </div>
    </div>
  );
}
