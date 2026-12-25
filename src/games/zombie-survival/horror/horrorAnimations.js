// Phase 1 Hero & Layered Zombie Animation Renderer + Reusable Object Pools.
// - All 20 hero frames are aligned on a shared foot line (FOOT_Y=178 on 160x192 canvas).
// - Zombies animate in layers (legs, body, arm) pinned cleanly to the ground line.

import { HORROR_ZOMBIE_TYPES } from './horrorConfig.js';
import { getHorrorImage } from './horrorAssets.js';

const HERO_CANVAS_H = 192;
const HERO_FOOT_Y = 178;

export function createPool(factory, initialSize = 24) {
  const active = [];
  const free = [];
  for (let i = 0; i < initialSize; i++) free.push(factory());
  return {
    active,
    acquire(initFn) {
      const item = free.length > 0 ? free.pop() : factory();
      if (initFn) initFn(item);
      active.push(item);
      return item;
    },
    releaseAt(index) {
      const item = active[index];
      active[index] = active[active.length - 1];
      active.pop();
      free.push(item);
    },
    clear() {
      while (active.length > 0) free.push(active.pop());
    },
  };
}

export function pickHorrorHeroFrameKey(hero, tSec) {
  const st = hero.animState || 'idle';
  if (st === 'run') return `hero/hero_run_${Math.floor((hero.animTime || tSec) * 11) % 5}.png`;
  if (st === 'walk') return `hero/hero_walk_${Math.floor((hero.animTime || tSec) * 9) % 5}.png`;
  if (st === 'jump') return 'hero/hero_jump_2.png';
  if (st === 'fall') return 'hero/hero_jump_3.png';
  if (st === 'land') return 'hero/hero_jump_4.png';
  if (st === 'aim' || st === 'throw') return 'hero/hero_idle_0.png';
  if (st === 'attack') return 'hero/hero_run_1.png';
  return `hero/hero_idle_${Math.floor(tSec * 4) % 5}.png`;
}

export function drawHorrorHero(ctx, hero, tSec) {
  const key = pickHorrorHeroFrameKey(hero, tSec);
  const img = getHorrorImage(key);
  if (!img) return;

  const drawH = hero.renderH || 66;
  const footRatio = HERO_FOOT_Y / HERO_CANVAS_H;
  const scale = drawH / HERO_CANVAS_H;
  const drawW = img.width * scale;

  // Procedural state polish (feet always anchored at hero.y)
  let scaleX = 1;
  let scaleY = 1;
  let leanRad = 0;
  let rotRad = 0;
  let bobY = 0;

  const st = hero.animState || 'idle';
  if (st === 'idle') {
    scaleY = 1 + Math.sin(tSec * 3.1) * 0.025;
    scaleX = 1 - Math.sin(tSec * 3.1) * 0.015;
  } else if (st === 'run' || st === 'walk') {
    bobY = -Math.abs(Math.sin((hero.animTime || tSec) * 11)) * 2.5;
    leanRad = st === 'run' ? 0.08 : 0.03;
  } else if (st === 'jump') {
    scaleX = 0.93;
    scaleY = 1.07;
  } else if (st === 'land') {
    scaleX = 1.09;
    scaleY = 0.91;
  } else if (st === 'attack') {
    leanRad = 0.14;
  } else if (st === 'throw') {
    leanRad = 0.12;
  } else if (st === 'death') {
    rotRad = -Math.PI * 0.48 * Math.min(1, hero.deathProgress || 1);
  }

  ctx.save();
  if (hero.invulnLeftSec > 0 && Math.floor(tSec * 16) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }
  ctx.translate(hero.x, hero.y + bobY);
  if (rotRad) ctx.rotate((hero.facing || 1) * rotRad);
  ctx.scale((hero.facing || 1) * scaleX, scaleY);
  if (leanRad) ctx.rotate(leanRad);

  ctx.drawImage(img, -drawW / 2, -drawH * footRatio, drawW, drawH);

  // Bomb held in hand during aim mode (Phase 2 hook)
  if (hero.animState === 'aim' || hero.holdingBomb) {
    const bombImg = getHorrorImage('bomb.png');
    if (bombImg) {
      ctx.drawImage(bombImg, 6, -drawH * 0.56, 20, 20);
    }
  }

  ctx.restore();

  if (hero.hurtFlashSec > 0 && Math.floor(tSec * 24) % 2 === 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.36)';
    ctx.beginPath();
    ctx.ellipse(hero.x, hero.y - drawH * 0.42, drawW * 0.35, drawH * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Reusable offscreen scratch canvas so zombie tint & hit flash ONLY affect zombie pixels (zero square box!)
let _zombieTintCanvas = null;
function getZombieTintCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  if (!_zombieTintCanvas) _zombieTintCanvas = document.createElement('canvas');
  const tw = Math.max(1, Math.ceil(w));
  const th = Math.max(1, Math.ceil(h));
  if (_zombieTintCanvas.width < tw) _zombieTintCanvas.width = tw;
  if (_zombieTintCanvas.height < th) _zombieTintCanvas.height = th;
  return _zombieTintCanvas;
}

export function drawLayeredHorrorZombie(ctx, z, tSec) {
  const cfg = HORROR_ZOMBIE_TYPES[z.type] || HORROR_ZOMBIE_TYPES.lvl1;
  const baseKey = `zombies/zombie_${z.type}`;
  const fullImg = getHorrorImage(`${baseKey}.png`);
  if (!fullImg) return;

  const legsImg = getHorrorImage(`${baseKey}_legs.png`) || fullImg;
  const bodyImg = getHorrorImage(`${baseKey}_body.png`) || fullImg;
  const armImg = getHorrorImage(`${baseKey}_arm.png`);

  const drawH = z.renderH || cfg.renderH;
  const drawW = (fullImg.width / fullImg.height) * drawH;
  const flipDir = cfg.facesLeftInSprite ? -(z.facing || 1) : z.facing || 1;
  const phase = (tSec + (z.animOffset || 0)) * (z.type === 'lvl2' ? 9.5 : z.type === 'lvl3' ? 4.8 : 6.2);

  let alpha = 1;
  let riseOffset = 0;
  let bodyLean = Math.sin(phase) * 0.04;
  let legShiftX = Math.sin(phase) * 2.2;
  let legBobY = -Math.abs(Math.sin(phase)) * 1.4;
  let armSwing = Math.sin(phase + Math.PI * 0.5) * 0.14;
  let collapseRot = 0;

  if (z.state === 'rise') {
    riseOffset = z.riseOffset || 0;
  } else if (z.state === 'windup') {
    bodyLean = -0.14;
    armSwing = -0.45;
  } else if (z.state === 'attack') {
    bodyLean = 0.18;
    armSwing = 0.38;
  } else if (z.state === 'death') {
    const p = Math.min(1, z.deathProgress || 0);
    collapseRot = p * Math.PI * 0.5;
    alpha = Math.max(0, 1 - p * 1.15);
  }

  const paintLayers = (targetCtx) => {
    targetCtx.save();
    targetCtx.translate(legShiftX, legBobY);
    targetCtx.drawImage(legsImg, -drawW / 2, -drawH, drawW, drawH);
    targetCtx.restore();

    targetCtx.save();
    targetCtx.translate(0, -drawH * 0.3);
    targetCtx.rotate(bodyLean);
    targetCtx.drawImage(bodyImg, -drawW / 2, -drawH * 0.7, drawW, drawH);

    if (z.showEyeGlow !== false && z.state !== 'death') {
      targetCtx.fillStyle = cfg.eyeGlow;
      targetCtx.globalAlpha = 0.68;
      targetCtx.beginPath();
      targetCtx.arc(-drawW * 0.12, -drawH * 0.34, 2.2, 0, Math.PI * 2);
      targetCtx.arc(drawW * 0.1, -drawH * 0.34, 2.2, 0, Math.PI * 2);
      targetCtx.fill();
    }
    targetCtx.restore();

    if (armImg) {
      targetCtx.save();
      targetCtx.translate(0, -drawH * 0.42);
      targetCtx.rotate(armSwing);
      targetCtx.drawImage(armImg, -drawW / 2, -drawH * 0.58, drawW, drawH);
      targetCtx.restore();
    }
  };

  ctx.save();
  if (z.state === 'rise') {
    ctx.beginPath();
    ctx.rect(z.x - drawW, z.y - drawH - 12, drawW * 2, drawH + 14);
    ctx.clip();
  }

  ctx.globalAlpha = alpha;
  ctx.translate(z.x, z.y + riseOffset);
  if (collapseRot) ctx.rotate(-flipDir * collapseRot);
  ctx.scale(flipDir, 1);

  const needsOverlay = z.hitFlashSec > 0 || Boolean(z.tint);
  const pad = 28;
  const offW = Math.ceil(drawW + pad * 2);
  const offH = Math.ceil(drawH + pad * 2);
  const off = needsOverlay ? getZombieTintCanvas(offW, offH) : null;

  if (off) {
    const octx = off.getContext('2d');
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, offW, offH);
    octx.save();
    octx.translate(offW / 2, offH - pad);
    paintLayers(octx);
    // Composite tint / hit flash strictly onto zombie alpha pixels ONLY!
    octx.globalCompositeOperation = 'source-atop';
    octx.fillStyle = z.hitFlashSec > 0 ? 'rgba(255, 255, 255, 0.58)' : z.tint;
    octx.fillRect(-offW, -offH, offW * 2, offH * 2);
    octx.restore();
    ctx.drawImage(off, 0, 0, offW, offH, -offW / 2, -(offH - pad), offW, offH);
  } else {
    paintLayers(ctx);
  }

  ctx.restore();
}
