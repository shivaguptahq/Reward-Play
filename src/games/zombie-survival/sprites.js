// Asset preloader & typed sprite/tile/UI/SFX registry for Zombie Survival (CC0 Kenney packs).

const assetModules =
  typeof import.meta !== 'undefined' && typeof import.meta.glob === 'function'
    ? import.meta.glob('./assets/**/*.{png,ogg}', { eager: true, import: 'default' })
    : {};

const URL_BY_REL = {};
for (const [fullPath, url] of Object.entries(assetModules)) {
  const rel = fullPath.replace(/^\.\/assets\//, '');
  URL_BY_REL[rel] = url;
}

const IMAGE_CACHE = new Map();
let preloadPromise = null;

export function getAssetUrl(relPath) {
  return URL_BY_REL[relPath] || '';
}

export function getImage(relPath) {
  return IMAGE_CACHE.get(relPath) || null;
}

export function preloadZombieAssets(onProgress) {
  if (typeof Image === 'undefined') {
    if (onProgress) onProgress(1);
    return Promise.resolve();
  }
  if (preloadPromise) {
    if (onProgress) onProgress(1);
    return preloadPromise;
  }

  const imageKeys = Object.keys(URL_BY_REL).filter((k) => k.endsWith('.png'));
  const total = Math.max(1, imageKeys.length);
  let loaded = 0;

  preloadPromise = Promise.all(
    imageKeys.map(
      (rel) =>
        new Promise((resolve) => {
          const img = new Image();
          const done = () => {
            loaded += 1;
            if (onProgress) onProgress(loaded / total);
            resolve();
          };
          img.onload = () => {
            IMAGE_CACHE.set(rel, img);
            done();
          };
          img.onerror = () => {
            done();
          };
          img.src = URL_BY_REL[rel];
        })
    )
  ).then(() => {
    if (onProgress) onProgress(1);
  });

  return preloadPromise;
}

export function getSfxUrls() {
  return {
    jump: getAssetUrl('sfx/sfx_jump.ogg'),
    bump: getAssetUrl('sfx/sfx_bump.ogg'),
    coin: getAssetUrl('sfx/sfx_coin.ogg'),
    magic: getAssetUrl('sfx/sfx_magic.ogg'),
    hurt: getAssetUrl('sfx/sfx_hurt.ogg'),
    disappear: getAssetUrl('sfx/sfx_disappear.ogg'),
    select: getAssetUrl('sfx/sfx_select.ogg'),
  };
}
