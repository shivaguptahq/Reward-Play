import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { diamondIconImg } from '../../config/assets.js';
import { CAR_CLASH_COLORS, CAR_CLASH_CONFIG } from './carClashConfig.js';
import { getTrailPointsExport, stepCarClash } from './carClashEngine.js';

const MAX_TRAIL_VERTS = 48;
const dummyMatrix = new THREE.Matrix4();
const dummyPos = new THREE.Vector3();
const dummyQuat = new THREE.Quaternion();
const dummyScale = new THREE.Vector3();
const yAxis = new THREE.Vector3(0, 1, 0);
const xNeg90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const tmpColor = new THREE.Color();

// Preallocated scratch buffers for trail ribbon updates (zero per-frame allocations)
const trailX = new Float32Array(MAX_TRAIL_VERTS);
const trailZ = new Float32Array(MAX_TRAIL_VERTS);
const trailDist = new Float32Array(MAX_TRAIL_VERTS);

function createGroundTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  // Solid matte lime-matched ground surface (#5B8A56) with subtle fine matte grain (no patches/grid)
  ctx.fillStyle = CAR_CLASH_COLORS.ground;
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  let seed = 1337;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const delta = ((seed % 11) - 5) * 1.1; // very subtle ±5 matte mineral variation
    data[i] = Math.max(0, Math.min(255, data[i] + delta));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + delta));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + delta));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftSparkTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlobShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 58);
  g.addColorStop(0, 'rgba(10, 18, 14, 0.55)');
  g.addColorStop(0.65, 'rgba(10, 18, 14, 0.25)');
  g.addColorStop(1, 'rgba(10, 18, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function createYouMarkerTexture() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(31,46,39,0.92)';
  ctx.beginPath();
  ctx.roundRect(18, 10, 124, 44, 22);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 28px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('YOU', 80, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTrailRibbon(colorHex) {
  const maxSegs = MAX_TRAIL_VERTS - 1;
  const positions = new Float32Array(MAX_TRAIL_VERTS * 2 * 3);
  const uvs = new Float32Array(MAX_TRAIL_VERTS * 2 * 2);
  const indices = new Uint16Array(maxSegs * 6);
  for (let i = 0; i < maxSegs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    const idx = i * 6;
    indices[idx] = a; indices[idx + 1] = b; indices[idx + 2] = c;
    indices[idx + 3] = b; indices[idx + 4] = d; indices[idx + 5] = c;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.setDrawRange(0, 0);

  // Smooth cartoon energy trail: bright narrow core + soft outer glow + gentle flow
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uBoost: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        // vUv.y: 0 (tail) -> 1 (car rear); vUv.x: 0..1 across width
        float d = abs(vUv.x - 0.5) * 2.0;
        float core = exp(-d * d * 7.5);
        float glow = pow(max(0.0, 1.0 - d), 1.9);
        float flow = 0.88 + 0.12 * sin(vUv.y * 18.0 - uTime * 9.0);
        float taperFade = smoothstep(0.0, 0.25, vUv.y) * (0.28 + 0.72 * vUv.y);
        vec3 baseCol = mix(uColor, vec3(1.0), core * (0.58 + uBoost * 0.28));
        vec3 col = baseCol * (1.0 + uBoost * 0.45) * flow;
        float alpha = (glow * 0.62 + core * 0.52) * taperFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, geo, positions, uvs, mat };
}

function updateTrailRibbon(ribbon, car, elapsedSec) {
  const n = getTrailPointsExport(car, trailX, trailZ, trailDist);
  if (n < 2) {
    ribbon.geo.setDrawRange(0, 0);
    return;
  }
  const pos = ribbon.positions;
  const uvs = ribbon.uvs;
  const boosting = car.boostTimer > 0;
  const firstDist = trailDist[0];
  const totalLen = Math.max(1, trailDist[n - 1] - firstDist);

  ribbon.mat.uniforms.uTime.value = elapsedSec;
  ribbon.mat.uniforms.uBoost.value = boosting ? 1.0 : 0.0;

  for (let i = 0; i < n; i++) {
    const pi = i > 0 ? i - 1 : 0;
    const ni = i < n - 1 ? i + 1 : n - 1;
    let dx = trailX[ni] - trailX[pi];
    let dz = trailZ[ni] - trailZ[pi];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const nx = -dz;
    const nz = dx;
    const fade = Math.max(0.0, Math.min(1, (trailDist[i] - firstDist) / totalLen));
    // Thicker tapered cartoon ribbon matching visible glowing core & hitbox
    const halfW = (boosting ? 11 : 8.5) + Math.pow(fade, 0.72) * (boosting ? 25 : 20);
    const vi = i * 6;
    pos[vi] = trailX[i] + nx * halfW;
    pos[vi + 1] = 4;
    pos[vi + 2] = trailZ[i] + nz * halfW;
    pos[vi + 3] = trailX[i] - nx * halfW;
    pos[vi + 4] = 4;
    pos[vi + 5] = trailZ[i] - nz * halfW;

    const ui = i * 4;
    uvs[ui] = 0;
    uvs[ui + 1] = fade;
    uvs[ui + 2] = 1;
    uvs[ui + 3] = fade;
  }
  ribbon.geo.attributes.position.needsUpdate = true;
  ribbon.geo.attributes.uv.needsUpdate = true;
  ribbon.geo.setDrawRange(0, (n - 1) * 6);
}

function lerpAngle(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export default function CarClashScene({
  templates,
  stateRef,
  phaseRef,
  inputRef,
  settingsRef,
  accumRef,
  boostRingRef,
  onSimEvents,
  onHudTick,
}) {
  const { camera, gl } = useThree();

  // Persistent scene resources (created once, disposed cleanly on unmount)
  const groundTex = useMemo(() => createGroundTexture(), []);
  const blobShadowTex = useMemo(() => createBlobShadowTexture(), []);
  const softSparkTex = useMemo(() => createSoftSparkTexture(), []);
  const youTex = useMemo(() => createYouMarkerTexture(), []);
  const diamondTex = useMemo(() => {
    const loader = new THREE.TextureLoader();
    const t = loader.load(diamondIconImg);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);

  // Preallocated car object slots (1 player + botTargetCount bots), cloning ONLY real GLB templates
  const carGroupRef = useRef(null);
  const trailGroupRef = useRef(null);
  const youSpriteRef = useRef(null);
  const blobShadowsRef = useRef(null);
  const skidsRef = useRef(null);
  const smokeRef = useRef(null);
  const sparksRef = useRef(null);
  const diamondSpritesRef = useRef([]);

  const carSlotsRef = useRef([]);
  const trailSlotsRef = useRef([]);
  const fpsAccumRef = useRef({ time: 0, frames: 0, lowStreak: 0 });
  const hudTimerRef = useRef(0);

  // Build car slots & trail ribbons once templates are ready (NEVER uses BoxGeometry placeholder!)
  useEffect(() => {
    const carGrp = carGroupRef.current;
    const trailGrp = trailGroupRef.current;
    if (!carGrp || !trailGrp || !templates || templates.some((t) => !t)) return undefined;

    const total = 1 + CAR_CLASH_CONFIG.botTargetCount;
    const carSlots = [];
    const trailSlots = [];
    for (let i = 0; i < total; i++) {
      const holder = new THREE.Group();
      holder.visible = false;
      carGrp.add(holder);
      carSlots.push({ holder, modelId: -1, child: null });

      const ribbon = makeTrailRibbon(i === 0 ? CAR_CLASH_COLORS.playerTrail : CAR_CLASH_COLORS.botTrail);
      trailGrp.add(ribbon.mesh);
      trailSlots.push(ribbon);
    }
    carSlotsRef.current = carSlots;
    trailSlotsRef.current = trailSlots;

    return () => {
      for (const s of carSlots) carGrp.remove(s.holder);
      for (const r of trailSlots) {
        trailGrp.remove(r.mesh);
        r.geo.dispose();
        r.mesh.material.dispose();
      }
      carSlotsRef.current = [];
      trailSlotsRef.current = [];
    };
  }, [templates]);

  // Dispose textures cleanly on unmount
  useEffect(() => {
    return () => {
      groundTex.dispose();
      blobShadowTex.dispose();
      softSparkTex.dispose();
      youTex.dispose();
      diamondTex.dispose();
    };
  }, [groundTex, blobShadowTex, softSparkTex, youTex, diamondTex]);

  const half = CAR_CLASH_CONFIG.halfArena;
  const wallT = CAR_CLASH_CONFIG.wallThickness;
  const wallH = 44;
  const wallSpan = CAR_CLASH_CONFIG.arenaSize + wallT * 2;
  const totalCars = 1 + CAR_CLASH_CONFIG.botTargetCount;

  useFrame((clockState, rawDelta) => {
    const st = stateRef.current;
    if (!st) return;

    const dt = Math.min(CAR_CLASH_CONFIG.maxFrameDt, rawDelta);

    // Dynamic FPS monitor -> auto-lower effects if FPS dips below 45 on mobile
    const fps = fpsAccumRef.current;
    fps.time += rawDelta;
    fps.frames += 1;
    if (fps.time >= 1.5) {
      const avgFps = fps.frames / fps.time;
      if (avgFps < 42) {
        fps.lowStreak += 1;
        if (fps.lowStreak >= 1 && st.qualityLevel > 0) {
          st.qualityLevel -= 1;
          gl.setPixelRatio(Math.min(st.qualityLevel === 0 ? 1.0 : 1.25, window.devicePixelRatio || 1));
          fps.lowStreak = 0;
        }
      } else {
        fps.lowStreak = 0;
      }
      fps.time = 0;
      fps.frames = 0;
    }

    // Fixed 60 Hz physics step (in refs — zero React setState per frame!)
    if (phaseRef.current === 'playing') {
      accumRef.current += dt;
      let steps = 0;
      while (accumRef.current >= CAR_CLASH_CONFIG.fixedDt && steps < 4) {
        stepCarClash(st, CAR_CLASH_CONFIG.fixedDt, {
          targetAngle: inputRef.current.targetAngle,
          steer: inputRef.current.steer,
          throttle: inputRef.current.throttle,
          sensitivity: settingsRef.current.sensitivity,
        });
        accumRef.current -= CAR_CLASH_CONFIG.fixedDt;
        steps += 1;
      }
      if (st.events.length > 0) {
        onSimEvents(st);
      }
      hudTimerRef.current += rawDelta;
      if (hudTimerRef.current >= 0.12) {
        hudTimerRef.current = 0;
        onHudTick(st);
      }
    }

    // Render interpolation alpha between last & current physics step
    const alpha = Math.min(1, Math.max(0, accumRef.current / CAR_CLASH_CONFIG.fixedDt));
    const all = st.allCars;
    const carSlots = carSlotsRef.current;
    const trailSlots = trailSlotsRef.current;
    const shadows = blobShadowsRef.current;

    for (let i = 0; i < all.length && i < carSlots.length; i++) {
      const car = all[i];
      const slot = carSlots[i];
      const ribbon = trailSlots[i];
      if (!car.alive) {
        slot.holder.visible = false;
        ribbon.geo.setDrawRange(0, 0);
        if (shadows) {
          dummyScale.set(0, 0, 0);
          dummyMatrix.compose(dummyPos.set(0, -100, 0), xNeg90, dummyScale);
          shadows.setMatrixAt(i, dummyMatrix);
        }
        continue;
      }

      // Bind real GLB template only when slot's modelId changes (reuses geometry & materials!)
      if (slot.modelId !== car.modelId && templates[car.modelId]) {
        if (slot.child) slot.holder.remove(slot.child);
        const clone = templates[car.modelId].clone(true);
        slot.holder.add(clone);
        slot.child = clone;
        slot.modelId = car.modelId;
      }

      const rx = car.prevX + (car.x - car.prevX) * alpha;
      const rz = car.prevZ + (car.z - car.prevZ) * alpha;
      const rh = lerpAngle(car.prevHeading, car.heading, alpha);

      slot.holder.visible = true;
      slot.holder.position.set(rx, 0, rz);
      slot.holder.rotation.y = rh;

      if (shadows) {
        dummyPos.set(rx, 1.0, rz);
        dummyQuat.setFromAxisAngle(yAxis, rh).multiply(xNeg90);
        dummyScale.set(58, 96, 1);
        dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
        shadows.setMatrixAt(i, dummyMatrix);
      }

      updateTrailRibbon(ribbon, car, clockState.clock.elapsedTime);
    }
    if (shadows) shadows.instanceMatrix.needsUpdate = true;

    // Player "YOU" marker only (no circle/ring around the car!)
    const p = st.player;
    const prx = p.prevX + (p.x - p.prevX) * alpha;
    const prz = p.prevZ + (p.z - p.prevZ) * alpha;
    if (youSpriteRef.current) {
      youSpriteRef.current.visible = p.alive;
      youSpriteRef.current.position.set(prx, 66, prz - 54);
    }

    // Smooth 60 FPS boost charge ring update directly on SVG DOM ref (zero React setState!)
    if (boostRingRef?.current) {
      const pct = p.boostReady ? 1 : Math.min(1, p.boostCharge / CAR_CLASH_CONFIG.boostCooldownSec);
      const circ = 2 * Math.PI * 44;
      boostRingRef.current.style.strokeDashoffset = String(circ * (1 - pct));
    }

    // Pooled diamond sprites (max 5 active, blink in last 2s)
    const tSec = clockState.clock.elapsedTime;
    const diaPool = diamondSpritesRef.current;
    for (let i = 0; i < CAR_CLASH_CONFIG.diamondMaxActive; i++) {
      const sp = diaPool[i];
      if (!sp) continue;
      const d = st.diamonds[i];
      if (!d) {
        sp.visible = false;
        continue;
      }
      const rem = d.life - d.age;
      sp.visible = rem > CAR_CLASH_CONFIG.diamondBlinkSec || Math.floor(tSec * 9) % 2 === 0;
      sp.position.set(d.x, 26 + Math.sin(tSec * 4 + d.x * 0.01) * 7, d.z);
    }

    // Instanced skid marks
    const skidsMesh = skidsRef.current;
    if (skidsMesh) {
      const items = st.skidPool.items;
      let visCount = 0;
      for (let i = 0; i < items.length; i++) {
        const s = items[i];
        if (!s.active) continue;
        dummyPos.set(s.x, 1.3, s.z);
        dummyQuat.setFromAxisAngle(yAxis, s.heading).multiply(xNeg90);
        dummyScale.set(6, 18, 1);
        dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
        skidsMesh.setMatrixAt(visCount++, dummyMatrix);
      }
      skidsMesh.count = visCount;
      skidsMesh.instanceMatrix.needsUpdate = true;
    }

    // Instanced smoke puffs
    const smokeMesh = smokeRef.current;
    if (smokeMesh) {
      const items = st.smokePool.items;
      let visCount = 0;
      for (let i = 0; i < items.length; i++) {
        const s = items[i];
        if (!s.active) continue;
        const sc = s.size * Math.max(0.1, 1 - s.age / s.life);
        dummyPos.set(s.x, s.y, s.z);
        dummyQuat.identity();
        dummyScale.set(sc, sc, sc);
        dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
        smokeMesh.setMatrixAt(visCount++, dummyMatrix);
      }
      smokeMesh.count = visCount;
      smokeMesh.instanceMatrix.needsUpdate = true;
    }

    // Instanced crash sparks
    const sparksMesh = sparksRef.current;
    if (sparksMesh) {
      const items = st.sparkPool.items;
      let visCount = 0;
      for (let i = 0; i < items.length; i++) {
        const s = items[i];
        if (!s.active) continue;
        const sc = s.size * Math.max(0.2, 1 - (s.age / s.life) * 0.5);
        dummyPos.set(s.x, s.y, s.z);
        dummyQuat.identity();
        dummyScale.set(sc, sc, sc);
        dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
        sparksMesh.setMatrixAt(visCount, dummyMatrix);
        tmpColor.set(s.color);
        sparksMesh.setColorAt(visCount, tmpColor);
        visCount += 1;
      }
      sparksMesh.count = visCount;
      sparksMesh.instanceMatrix.needsUpdate = true;
      if (sparksMesh.instanceColor) sparksMesh.instanceColor.needsUpdate = true;
    }

    // Top-down camera tilted 17 deg, non-rotating, player stays centered
    const tiltRad = (CAR_CLASH_CONFIG.cameraTiltDeg * Math.PI) / 180;
    const h = CAR_CLASH_CONFIG.cameraHeight;
    const zOff = Math.tan(tiltRad) * h;
    let sx = 0;
    let sz = 0;
    if (st.shakeTimer > 0) {
      sx = (Math.random() - 0.5) * st.shakePower * 2;
      sz = (Math.random() - 0.5) * st.shakePower * 2;
    }
    camera.position.set(st.camX + sx, h, st.camZ + zOff + sz);
    camera.lookAt(st.camX + sx, 0, st.camZ + sz);
  });

  return (
    <>
      <color attach="background" args={[CAR_CLASH_COLORS.ground]} />
      <hemisphereLight args={['#F0FDF4', '#1F2E27', 1.35]} />
      <directionalLight position={[500, 1100, 420]} intensity={1.15} color="#FFFBEB" />

      {/* Ground: solid matte lime-green-matched surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow={false}>
        <planeGeometry args={[CAR_CLASH_CONFIG.arenaSize, CAR_CLASH_CONFIG.arenaSize]} />
        <meshStandardMaterial map={groundTex} roughness={0.95} metalness={0.02} />
      </mesh>

      {/* Arena Walls (#E9C46A) */}
      <mesh position={[0, wallH / 2, -half - wallT / 2]}>
        <boxGeometry args={[wallSpan, wallH, wallT]} />
        <meshLambertMaterial color={CAR_CLASH_COLORS.arenaWall} />
      </mesh>
      <mesh position={[0, wallH / 2, half + wallT / 2]}>
        <boxGeometry args={[wallSpan, wallH, wallT]} />
        <meshLambertMaterial color={CAR_CLASH_COLORS.arenaWall} />
      </mesh>
      <mesh position={[-half - wallT / 2, wallH / 2, 0]}>
        <boxGeometry args={[wallT, wallH, wallSpan]} />
        <meshLambertMaterial color={CAR_CLASH_COLORS.arenaWall} />
      </mesh>
      <mesh position={[half + wallT / 2, wallH / 2, 0]}>
        <boxGeometry args={[wallT, wallH, wallSpan]} />
        <meshLambertMaterial color={CAR_CLASH_COLORS.arenaWall} />
      </mesh>

      {/* Simple instanced blob shadows (1 draw call for ALL 13-15 cars!) */}
      <instancedMesh ref={blobShadowsRef} args={[undefined, undefined, totalCars]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={blobShadowTex} transparent depthWrite={false} />
      </instancedMesh>

      {/* Cars & Trails containers */}
      <group ref={trailGroupRef} />
      <group ref={carGroupRef} />

      {/* Player "YOU" marker (circles/rings removed) */}
      <sprite ref={youSpriteRef} scale={[76, 30, 1]} renderOrder={25}>
        <spriteMaterial map={youTex} transparent depthTest={false} />
      </sprite>

      {/* Pooled Diamond sprites (max 5) */}
      {Array.from({ length: CAR_CLASH_CONFIG.diamondMaxActive }).map((_, i) => (
        <sprite
          key={i}
          ref={(el) => { diamondSpritesRef.current[i] = el; }}
          visible={false}
          scale={[52, 52, 1]}
        >
          <spriteMaterial map={diamondTex} transparent depthWrite={false} />
        </sprite>
      ))}

      {/* Instanced Skid Marks (1 draw call) */}
      <instancedMesh ref={skidsRef} args={[undefined, undefined, CAR_CLASH_CONFIG.maxSkidMarks]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#1F2E27" transparent opacity={0.32} depthWrite={false} side={THREE.DoubleSide} />
      </instancedMesh>

      {/* Instanced Smoke Puffs (1 draw call) */}
      <instancedMesh ref={smokeRef} args={[undefined, undefined, CAR_CLASH_CONFIG.maxSmokeParticles]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial color="#E2E8F0" transparent opacity={0.42} depthWrite={false} />
      </instancedMesh>

      {/* Instanced Crash & Trail Sparks (soft radial glow sprite, 1 draw call) */}
      <instancedMesh ref={sparksRef} args={[undefined, undefined, CAR_CLASH_CONFIG.maxSparkParticles]} frustumCulled={false}>
        <planeGeometry args={[1.6, 1.6]} />
        <meshBasicMaterial map={softSparkTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </instancedMesh>
    </>
  );
}
