// Phase 1 Preloader for all supplied & cleaned Zombie Survival Horror assets.
// Uses top-level Vite import.meta.glob so all paths resolve reliably in production builds.

const cleanedPngModules = import.meta.glob(
  '../../../assets/zombie_survival/cleaned/**/*.png',
  { eager: true, import: 'default' }
);

const bgModules = import.meta.glob(
  '../../../assets/zombie_survival/Bg *.jpeg',
  { eager: true, import: 'default' }
);

const mp3Modules = import.meta.glob(
  '../../../assets/zombie_survival/cleaned/audio/*.mp3',
  { eager: true, import: 'default' }
);

const imageCache = new Map();
const imageUrls = new Map();
const audioUrls = new Map();

function normalizeCleanedKey(globPath) {
  const idx = globPath.indexOf('/cleaned/');
  return idx >= 0 ? globPath.slice(idx + '/cleaned/'.length) : globPath;
}

for (const [k, url] of Object.entries(cleanedPngModules)) {
  imageUrls.set(normalizeCleanedKey(k), url);
}
for (const [k, url] of Object.entries(bgModules)) {
  const fileName = k.split('/').pop();
  imageUrls.set(`bg/${fileName}`, url);
}
for (const [k, url] of Object.entries(mp3Modules)) {
  const fileName = k.split('/').pop();
  audioUrls.set(fileName, url);
}

export function getHorrorImageUrl(key) {
  return imageUrls.get(key) || '';
}

export function getHorrorImage(key) {
  return imageCache.get(key) || null;
}

export function getHorrorAudioUrl(fileName) {
  return audioUrls.get(fileName) || '';
}

export function getHorrorAudioUrls() {
  return Object.fromEntries(audioUrls.entries());
}

export function getAllHorrorImageKeys() {
  return Array.from(imageUrls.keys()).sort();
}

let preloadPromise = null;

/**
 * Preloads all images behind a progress callback (0..100%).
 * Fails softly and reports any failed asset key instead of rendering invisible objects.
 */
export function preloadHorrorAssets(onProgress) {
  if (preloadPromise) return preloadPromise;

  const keys = getAllHorrorImageKeys();
  const total = Math.max(1, keys.length);
  let loaded = 0;
  const failed = [];

  preloadPromise = Promise.all(
    keys.map(
      (key) =>
        new Promise((resolve) => {
          const url = imageUrls.get(key);
          if (!url || typeof Image === 'undefined') {
            loaded += 1;
            if (typeof onProgress === 'function') onProgress(Math.round((loaded / total) * 100));
            resolve();
            return;
          }
          const img = new Image();
          img.onload = () => {
            imageCache.set(key, img);
            loaded += 1;
            if (typeof onProgress === 'function') onProgress(Math.round((loaded / total) * 100));
            resolve();
          };
          img.onerror = () => {
            failed.push(key);
            loaded += 1;
            if (typeof onProgress === 'function') onProgress(Math.round((loaded / total) * 100));
            resolve();
          };
          img.src = url;
        })
    )
  ).then(() => ({
    ok: failed.length === 0,
    total: keys.length,
    loadedCount: imageCache.size,
    failedKeys: failed,
  }));

  return preloadPromise;
}

export function resetHorrorPreloadCache() {
  preloadPromise = null;
}
