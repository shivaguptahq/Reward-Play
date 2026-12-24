// Asset preloader & typed sprite/tile/UI/SFX registry for Zombie Survival (CC0 Kenney packs).

const assetModules = import.meta.glob('./assets/**/*.{png,ogg}', {
  eager: true,
  import: 'default',
});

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

export function getLoadedAssetStats() {
  const totalImages = Object.keys(URL_BY_REL).filter((k) => k.endsWith('.png')).length;
  return { totalImages, loadedImages: IMAGE_CACHE.size };
}

export function preloadZombieAssets() {
  if (typeof Image === 'undefined') {
    return Promise.resolve({ ok: true, failedAssets: [], total: 0 });
  }
  if (preloadPromise) {
    return preloadPromise;
  }

  const imageKeys = Object.keys(URL_BY_REL).filter((k) => k.endsWith('.png'));
  if (imageKeys.length === 0) {
    return Promise.resolve({
      ok: false,
      failedAssets: ['No sprite assets bundled'],
      total: 0,
    });
  }

  const failedAssets = [];
  preloadPromise = Promise.all(
    imageKeys.map(
      (rel) =>
        new Promise((resolve) => {
          const url = URL_BY_REL[rel];
          if (!url) {
            failedAssets.push(rel);
            resolve();
            return;
          }
          if (IMAGE_CACHE.has(rel)) {
            resolve();
            return;
          }
          const img = new Image();
          img.onload = () => {
            IMAGE_CACHE.set(rel, img);
            resolve();
          };
          img.onerror = () => {
            failedAssets.push(rel);
            resolve();
          };
          img.src = url;
        })
    )
  ).then(() => ({
    ok: failedAssets.length === 0 && IMAGE_CACHE.size > 0,
    failedAssets,
    total: imageKeys.length,
  }));

  return preloadPromise;
}

export function retryPreloadZombieAssets() {
  preloadPromise = null;
  return preloadZombieAssets();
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
