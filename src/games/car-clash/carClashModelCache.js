import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { CAR_MODEL_URLS } from './carClashAssets.js';
import { CAR_CLASH_CONFIG, CAR_MODELS } from './carClashConfig.js';

// Module-level cache so the second launch is near-instant (no re-download / re-parse)
let cachedTemplates = null;
let inflightPromise = null;

function normalizeCarTemplate(gltfScene) {
  const root = new THREE.Group();
  const inner = gltfScene.clone(true);
  root.add(inner);

  const box = new THREE.Box3().setFromObject(inner);
  const size = new THREE.Vector3();
  box.getSize(size);

  const horizMax = Math.max(size.x, size.z, 0.001);
  const scale = CAR_CLASH_CONFIG.carLength / horizMax;
  inner.scale.setScalar(scale);

  if (size.x > size.z * 1.15) {
    inner.rotation.y = Math.PI / 2;
  }

  inner.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(inner);
  const c2 = new THREE.Vector3();
  box2.getCenter(c2);
  inner.position.x -= c2.x;
  inner.position.z -= c2.z;
  inner.position.y -= box2.min.y;

  // Eliminate expensive transmission render pass (Car Model 2) & disable dynamic shadow map passes
  inner.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = false;
    obj.receiveShadow = false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.transmission && mat.transmission > 0) {
        mat.transmission = 0;
        mat.transparent = true;
        mat.opacity = 0.45;
      }
      if (mat.clearcoat && mat.clearcoat > 0) {
        mat.clearcoat = 0;
      }
      mat.needsUpdate = true;
    }
  });

  return root;
}

export async function preloadCarClashModels(onProgress) {
  if (cachedTemplates && cachedTemplates.every(Boolean)) {
    onProgress?.(100);
    return { ok: true, templates: cachedTemplates, failed: [] };
  }
  if (inflightPromise) return inflightPromise;

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  inflightPromise = (async () => {
    const progressByIdx = [0, 0, 0, 0];
    const report = () => {
      const sum = progressByIdx[0] + progressByIdx[1] + progressByIdx[2] + progressByIdx[3];
      onProgress?.(Math.min(100, Math.round(sum / 4)));
    };

    const results = new Array(CAR_MODEL_URLS.length).fill(null);
    const failed = [];

    await Promise.all(
      CAR_MODEL_URLS.map(
        (url, idx) =>
          new Promise((resolve) => {
            loader.load(
              url,
              (gltf) => {
                results[idx] = normalizeCarTemplate(gltf.scene);
                progressByIdx[idx] = 100;
                report();
                resolve();
              },
              (xhr) => {
                if (xhr && xhr.total > 0) {
                  progressByIdx[idx] = Math.min(99, Math.round((xhr.loaded / xhr.total) * 100));
                  report();
                }
              },
              (err) => {
                failed.push(CAR_MODELS[idx]?.name || `Car Model ${idx + 1}`);
                console.error('[Car Clash] Failed to load model:', url, err);
                progressByIdx[idx] = 100;
                report();
                resolve();
              }
            );
          })
      )
    );

    if (failed.length === 0) {
      cachedTemplates = results;
      return { ok: true, templates: results, failed: [] };
    }
    inflightPromise = null;
    return { ok: false, templates: null, failed };
  })();

  return inflightPromise;
}

export function getCachedCarTemplates() {
  return cachedTemplates;
}
