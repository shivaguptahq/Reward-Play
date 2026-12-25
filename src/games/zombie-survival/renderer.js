// 2D Sprite & Tile Canvas Renderer for Zombie Survival (100% CC0 Kenney sprites & parallax horror night).

import { LOGICAL_HEIGHT, PHYSICS } from './constants.js';
import { getImage } from './sprites.js';
import { drawHorrorHero, drawLayeredHorrorZombie } from './horror/horrorAnimations.js';
import { getHorrorImage } from './horror/horrorAssets.js';

const STAR_FIELD = Array.from({ length: 34 }, (_, i) => ({
  rx: ((i * 197 + 31) % 1000) / 1000,
  ry: ((i * 313 + 17) % 440) / 1000,
  r: 0.7 + ((i * 13) % 11) * 0.12,
  phase: i * 0.85,
}));

function drawParallaxLayer(ctx, img, scrollX, yBottom, drawH, viewWidth) {
  if (!img || !img.width || !img.height) return;
  const drawW = (img.width / img.height) * drawH;
  if (drawW <= 1) return;
  const offset = -((scrollX % drawW + drawW) % drawW);
  for (let x = offset; x < viewWidth + drawW; x += drawW - 1) {
    ctx.drawImage(img, x, yBottom - drawH, drawW, drawH);
  }
}

function drawTiledGround(ctx, p) {
  const tile = 32;
  const cols = Math.ceil(p.w / tile);
  const rows = Math.ceil(p.h / tile);

  const tl = getImage('tiles/terrain_grass_block_top_left.png');
  const tm = getImage('tiles/terrain_grass_block_top.png');
  const tr = getImage('tiles/terrain_grass_block_top_right.png');
  const ml = getImage('tiles/terrain_grass_block_left.png');
  const mm = getImage('tiles/terrain_grass_block_center.png');
  const mr = getImage('tiles/terrain_grass_block_right.png');

  if (!tl || !tm || !tr || !ml || !mm || !mr) return;

  for (let row = 0; row < rows; row++) {
    const dy = p.y + row * tile;
    const isTop = row === 0;
    for (let col = 0; col < cols; col++) {
      const dx = p.x + col * tile;
      const wClip = Math.min(tile, p.x + p.w - dx);
      const isLeft = col === 0;
      const isRight = col === cols - 1;
      const img = isTop
        ? (isLeft ? tl : isRight ? tr : tm)
        : (isLeft ? ml : isRight ? mr : mm);

      if (wClip < tile && !isRight) {
        const sw = Math.max(1, Math.round((wClip / tile) * img.width));
        ctx.drawImage(img, 0, 0, sw, img.height, dx, dy, wClip, tile);
      } else if (isRight && wClip < tile) {
        ctx.drawImage(img, p.x + p.w - tile, dy, tile, tile);
      } else {
        ctx.drawImage(img, dx, dy, tile, tile);
      }
    }
  }
}

function drawHorizontalStrip(ctx, x, y, w, h, leftImg, midImg, rightImg) {
  if (!leftImg || !midImg || !rightImg) return;
  const segW = Math.min(32, w / 2);
  ctx.drawImage(leftImg, x, y, segW, h);
  const midStart = x + segW;
  const midEnd = x + w - segW;
  for (let mx = midStart; mx < midEnd - 0.5; mx += segW) {
    const sliceW = Math.min(segW, midEnd - mx);
    if (sliceW < segW) {
      const sw = Math.max(1, Math.round((sliceW / segW) * midImg.width));
      ctx.drawImage(midImg, 0, 0, sw, midImg.height, mx, y, sliceW, h);
    } else {
      ctx.drawImage(midImg, mx, y, segW, h);
    }
  }
  ctx.drawImage(rightImg, x + w - segW, y, segW, h);
}

function drawTiledPlank(ctx, x, y, w, h, isCrumble, shakeOffsetX, shakeTimer) {
  const bridge = getImage(isCrumble ? 'tiles/bridge_logs.png' : 'tiles/bridge.png');
  const plank = getImage('tiles/block_plank.png');
  if (!bridge && !plank) return;
  const img = bridge || plank;
  const tileW = 32;
  const drawY = y;
  const drawX = x + shakeOffsetX;
  for (let px = 0; px < w; px += tileW) {
    const slice = Math.min(tileW, w - px);
    if (slice < tileW) {
      const sw = Math.max(1, Math.round((slice / tileW) * img.width));
      ctx.drawImage(img, 0, 0, sw, img.height, drawX + px, drawY, slice, 28);
    } else {
      ctx.drawImage(img, drawX + px, drawY, tileW, 28);
    }
  }

  if (isCrumble) {
    ctx.strokeStyle = shakeTimer > 0 ? '#FCA5A5' : 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = shakeTimer > 0 ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.moveTo(drawX + w * 0.28, drawY + 2);
    ctx.lineTo(drawX + w * 0.34, drawY + 11);
    ctx.lineTo(drawX + w * 0.29, drawY + h - 2);
    ctx.moveTo(drawX + w * 0.68, drawY + 2);
    ctx.lineTo(drawX + w * 0.62, drawY + 10);
    ctx.lineTo(drawX + w * 0.7, drawY + h - 2);
    ctx.stroke();
  }
}

function drawWorldProps(ctx, level, camX, viewWidth) {
  for (const prop of level.props || []) {
    if (prop.x + prop.w < camX - 40 || prop.x > camX + viewWidth + 40) continue;
    const keyMap = {
      fence: 'tiles/fence.png',
      fence_broken: 'tiles/fence_broken.png',
      grass: 'tiles/grass.png',
      rock: 'tiles/rock.png',
      bush: 'tiles/bush.png',
      sign_right: 'tiles/sign_right.png',
      sign_exit: 'tiles/sign_exit.png',
    };
    const img = getImage(keyMap[prop.type]);
    if (img) {
      ctx.drawImage(img, prop.x, prop.y - prop.h, prop.w, prop.h);
    }
  }
}

function drawLeversAndGates(ctx, level, tSec) {
  for (const lever of level.levers || []) {
    const img = getImage(lever.pulled ? 'tiles/lever_right.png' : 'tiles/lever_left.png');
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 4.5);
    if (!lever.pulled) {
      const halo = ctx.createRadialGradient(lever.x, lever.y - 16, 2, lever.x, lever.y - 16, 26);
      halo.addColorStop(0, `rgba(251, 146, 60, ${0.42 + pulse * 0.2})`);
      halo.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(lever.x, lever.y - 16, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    if (img) {
      ctx.drawImage(img, lever.x - 16, lever.y - 32, 32, 32);
    }
  }

  for (const gate of level.gates || []) {
    const visibleH = Math.max(0, gate.h - (gate.openOffset || 0));
    if (visibleH <= 2) continue;

    const topImg = getImage(gate.isOpen ? 'tiles/door_open_top.png' : 'tiles/door_closed_top.png');
    const bodyImg = getImage(gate.isOpen ? 'tiles/door_open.png' : 'tiles/door_closed.png');
    const tileH = 32;
    const drawBaseY = gate.y;

    ctx.save();
    ctx.beginPath();
    ctx.rect(gate.x - 2, gate.y, gate.w + 4, visibleH);
    ctx.clip();

    if (topImg) {
      ctx.drawImage(topImg, gate.x, drawBaseY, gate.w, tileH);
    }
    if (bodyImg) {
      for (let gy = drawBaseY + tileH; gy < gate.y + visibleH + tileH; gy += tileH) {
        ctx.drawImage(bodyImg, gate.x, gy, gate.w, tileH);
      }
    }

    if (gate.requiresKey && !gate.isOpen) {
      const lockImg = getImage('tiles/lock_yellow.png');
      if (lockImg) {
        ctx.drawImage(lockImg, gate.x + 2, gate.y + visibleH * 0.36, 24, 24);
      }
    }
    ctx.restore();
  }
}

function drawCollectibles(ctx, level, camX, viewWidth, tSec) {
  const torchFrame = Math.floor(tSec * 7) % 2 === 0 ? 'tiles/torch_on_a.png' : 'tiles/torch_on_b.png';
  const lanternImg = getImage(torchFrame);
  const speedImg = getImage('items/pickup_speed.png');
  const shieldImg = getImage('items/pickup_shield.png');
  const medkitImg = getImage('items/pickup_medkit.png');
  const keyImg = getImage('tiles/key_yellow.png');

  for (const item of level.collectibles || []) {
    if (item.collected) continue;
    if (item.x < camX - 40 || item.x > camX + viewWidth + 40) continue;

    const bob = Math.sin(tSec * 4.2 + item.x * 0.03) * 3;
    const cy = item.y + bob;

    if (item.type === 'lantern') {
      const halo = ctx.createRadialGradient(item.x, cy - 3, 2, item.x, cy - 3, 22);
      halo.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
      halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(item.x, cy - 3, 22, 0, Math.PI * 2);
      ctx.fill();
      if (lanternImg) ctx.drawImage(lanternImg, item.x - 13, cy - 14, 26, 26);
    } else if (item.type === 'speed') {
      const halo = ctx.createRadialGradient(item.x, cy, 3, item.x, cy, 24);
      halo.addColorStop(0, 'rgba(245, 158, 11, 0.52)');
      halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(item.x, cy, 24, 0, Math.PI * 2);
      ctx.fill();
      if (speedImg) ctx.drawImage(speedImg, item.x - 14, cy - 14, 28, 28);
    } else if (item.type === 'shield') {
      const halo = ctx.createRadialGradient(item.x, cy, 3, item.x, cy, 24);
      halo.addColorStop(0, 'rgba(56, 189, 248, 0.52)');
      halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(item.x, cy, 24, 0, Math.PI * 2);
      ctx.fill();
      if (shieldImg) ctx.drawImage(shieldImg, item.x - 14, cy - 14, 28, 28);
    } else if (item.type === 'medkit') {
      const halo = ctx.createRadialGradient(item.x, cy, 3, item.x, cy, 25);
      halo.addColorStop(0, 'rgba(74, 222, 128, 0.58)');
      halo.addColorStop(1, 'rgba(74, 222, 128, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(item.x, cy, 25, 0, Math.PI * 2);
      ctx.fill();
      if (medkitImg) ctx.drawImage(medkitImg, item.x - 14, cy - 14, 28, 28);
    } else if (item.type === 'key') {
      const halo = ctx.createRadialGradient(item.x, cy, 3, item.x, cy, 26);
      halo.addColorStop(0, 'rgba(250, 204, 21, 0.62)');
      halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(item.x, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      if (keyImg) ctx.drawImage(keyImg, item.x - 15, cy - 15, 30, 30);
    }
  }
}

function drawFinishFlag(ctx, finishX, floorY, tSec) {
  const flagImg = getImage(Math.floor(tSec * 4) % 2 === 0 ? 'tiles/flag_green_a.png' : 'tiles/flag_green_b.png');
  const halo = ctx.createRadialGradient(finishX, floorY - 34, 4, finishX, floorY - 34, 44);
  halo.addColorStop(0, 'rgba(74, 222, 128, 0.4)');
  halo.addColorStop(1, 'rgba(74, 222, 128, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(finishX, floorY - 34, 44, 0, Math.PI * 2);
  ctx.fill();

  if (flagImg) {
    ctx.drawImage(flagImg, finishX - 24, floorY - 58, 48, 58);
  }
}

function pickHeroSpriteKey(sim, tSec) {
  const p = sim.player;
  const st = p.animState;
  if (st === 'victory') return Math.floor(tSec * 6) % 2 === 0 ? 'hero/victory0.png' : 'hero/victory1.png';
  if (st === 'caught') return Math.floor(tSec * 8) % 2 === 0 ? 'hero/caught0.png' : 'hero/caught1.png';
  if (st === 'jump') return 'hero/jump.png';
  if (st === 'fall') return 'hero/fall.png';
  if (st === 'land') return 'hero/land.png';
  if (st === 'crouch') return 'hero/crouch.png';
  if (st === 'push') return Math.floor(tSec * 7) % 2 === 0 ? 'hero/push0.png' : 'hero/push1.png';
  if (st === 'run') {
    if (sim.speedBoostLeftSec > 0) {
      const rIdx = Math.floor(p.animTime * 11) % 3;
      return `hero/run${rIdx}.png`;
    }
    const wIdx = Math.floor(p.animTime * 11) % 8;
    return `hero/walk${wIdx}.png`;
  }
  return 'hero/idle.png';
}

function mapKindToHorrorTier(kind) {
  if (kind === 'brute' || kind === 'armoured' || kind === 'giant') return 'lvl3';
  if (kind === 'runner' || kind === 'tall' || kind === 'leaper' || kind === 'spitter' || kind === 'stalker') {
    return 'lvl2';
  }
  return 'lvl1';
}

function drawHero(ctx, sim, tSec) {
  const p = sim.player;
  const useHorrorHero = Boolean(getHorrorImage('hero/hero_idle_0.png'));
  if (useHorrorHero) {
    let animState = p.animState || 'idle';
    if (animState === 'run') {
      animState = sim.speedBoostLeftSec > 0 || Math.abs(p.vx) > 125 ? 'run' : 'walk';
    } else if (animState === 'crouch' || animState === 'push') {
      animState = 'walk';
    } else if (animState === 'victory' || animState === 'caught') {
      animState = 'idle';
    }
    const drawH = p.crouching ? 48 : 64;
    drawHorrorHero(
      ctx,
      {
        x: p.x,
        y: p.y,
        facing: p.facing || 1,
        animState,
        animTime: p.animTime || tSec,
        renderH: drawH,
        invulnLeftSec: sim.invulnLeftSec,
        hurtFlashSec: sim.hitFlashLeftSec,
      },
      tSec
    );
    if (sim.hasShield) {
      const pulse = 0.5 + 0.5 * Math.sin(tSec * 5);
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.55 + pulse * 0.25})`;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - drawH * 0.46, 18, drawH * 0.54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  const img = getImage(pickHeroSpriteKey(sim, tSec));
  if (!img) return;

  // 1.2s invulnerability blinking & red flicker right after hit
  if (sim.invulnLeftSec > 0 && Math.floor(tSec * 16) % 2 === 0) {
    ctx.globalAlpha = 0.42;
  }

  const drawH = p.crouching ? 44 : 54;
  const drawW = (img.width / img.height) * drawH;

  if (sim.speedBoostLeftSec > 0 && Math.abs(p.vx) > 60) {
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.translate(p.x - p.facing * 11, p.y);
    ctx.scale(p.facing, 1);
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.facing || 1, 1);
  ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
  ctx.restore();

  // Brief soft red hit flicker silhouette highlight
  if (sim.hitFlashLeftSec > 0 && Math.floor(tSec * 22) % 2 === 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - drawH * 0.48, drawW * 0.44, drawH * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.globalAlpha = 1;

  if (sim.hasShield) {
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 5);
    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.55 + pulse * 0.25})`;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - drawH * 0.46, 18, drawH * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawGraves(ctx, level, camX, viewWidth, tSec) {
  const sign = getImage('tiles/rock.png');
  for (const g of level.graves || []) {
    if (g.x < camX - 48 || g.x > camX + viewWidth + 48) continue;
    const shake = g.state === 'warn' ? Math.sin(tSec * 48) * 2.2 : 0;
    if (g.state === 'warn') {
      const pulse = 0.5 + 0.5 * Math.sin(tSec * 14);
      const warnGlow = ctx.createRadialGradient(g.x, g.y - 12, 3, g.x, g.y - 12, 26);
      warnGlow.addColorStop(0, `rgba(251, 146, 60, ${0.45 + pulse * 0.35})`);
      warnGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = warnGlow;
      ctx.beginPath();
      ctx.arc(g.x, g.y - 12, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    if (sign) {
      ctx.drawImage(sign, g.x - 16 + shake, g.y - 28, 32, 28);
    }
    if (g.state === 'warn') {
      ctx.fillStyle = '#FB923C';
      ctx.font = '900 13px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', g.x + shake, g.y - 32);
    }
  }
}

function drawLevelMechanics(ctx, level, camX, viewWidth, _tSec) {
  const plankImg = getImage('tiles/block_plank.png');
  const spikesImg = getImage('tiles/spikes.png');

  // Mud / Swamp slow strips
  for (const m of level.mudZones || []) {
    if (m.x + m.w < camX - 20 || m.x > camX + viewWidth + 20) continue;
    ctx.fillStyle = 'rgba(74, 59, 44, 0.88)';
    ctx.fillRect(m.x, m.y - 4, m.w, 10);
    ctx.fillStyle = 'rgba(120, 96, 68, 0.65)';
    ctx.fillRect(m.x, m.y - 4, m.w, 3);
  }

  // Painted wall symbols / colour codes (Levels 5 & 8)
  for (const sym of level.symbols || []) {
    if (sym.x < camX - 40 || sym.x > camX + viewWidth + 40) continue;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 18, 34, 0.82)';
    ctx.strokeStyle = sym.color || '#FACC15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sym.x - 13, sym.y - 13, 26, 26, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sym.color || '#FACC15';
    ctx.font = '900 13px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sym.label || '*', sym.x, sym.y + 1);
    ctx.restore();
  }

  // Pressure plates
  for (const pl of level.plates || []) {
    if (pl.x + pl.w < camX - 20 || pl.x > camX + viewWidth + 20) continue;
    ctx.fillStyle = pl.pressed ? '#4ADE80' : '#F97316';
    const ph = pl.pressed ? 3 : 6;
    ctx.fillRect(pl.x, pl.y - ph, pl.w, ph);
  }

  // Pushable wooden crates
  for (const c of level.crates || []) {
    if (c.x + c.w < camX - 20 || c.x > camX + viewWidth + 20) continue;
    if (plankImg) {
      ctx.drawImage(plankImg, c.x, c.y, c.w, c.h);
    } else {
      ctx.fillStyle = '#B45309';
      ctx.fillRect(c.x, c.y, c.w, c.h);
    }
  }

  // Hazards (spikes / factory crushers)
  for (const hz of level.hazards || []) {
    if (hz.x + hz.w < camX - 20 || hz.x > camX + viewWidth + 20) continue;
    if (hz.kind === 'crusher') {
      const grad = ctx.createLinearGradient(hz.x, hz.y, hz.x + hz.w, hz.y);
      grad.addColorStop(0, '#334155');
      grad.addColorStop(1, '#1E293B');
      ctx.fillStyle = grad;
      ctx.fillRect(hz.x, hz.baseY - 70, hz.w, hz.y - (hz.baseY - 70) + 4);
      ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
      ctx.strokeStyle = '#FB923C';
      ctx.lineWidth = 2;
      ctx.strokeRect(hz.x + 1, hz.y + 1, hz.w - 2, hz.h - 2);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(hz.x + 3, hz.y + hz.h - 5, hz.w - 6, 4);
    } else if (spikesImg) {
      const tw = 28;
      for (let sx = hz.x; sx < hz.x + hz.w; sx += tw) {
        const sw = Math.min(tw, hz.x + hz.w - sx);
        ctx.drawImage(spikesImg, sx, hz.y - 4, sw, hz.h + 4);
      }
    }
  }
}

function drawZombie(ctx, z, tSec) {
  const tier = mapKindToHorrorTier(z.kind);
  if (getHorrorImage(`zombies/zombie_${tier}.png`)) {
    let horrorState = 'walk';
    if (z.state === 'rise') horrorState = 'rise';
    else if (z.actionPhase === 'windup') horrorState = 'windup';
    else if (z.state === 'grab') horrorState = 'attack';
    drawLayeredHorrorZombie(
      ctx,
      {
        type: tier,
        x: z.x,
        y: z.y,
        facing: z.facing || 1,
        renderH: Math.max(58, z.renderH || z.h || 64),
        animOffset: z.animOffset || 0,
        state: horrorState,
        riseOffset: z.riseOffset || 0,
        showEyeGlow: true,
      },
      tSec
    );
    return;
  }

  const animT = tSec + (z.animOffset || 0);
  let frameName = 'walk0.png';
  if (z.state === 'climb') {
    frameName = `climb${Math.floor(animT * 6) % 2}.png`;
  } else if (z.state === 'grab') {
    frameName = `grab${Math.floor(animT * 9) % 3}.png`;
  } else {
    const walkCount = z.kind === 'walker' ? 8 : z.kind === 'crawler' ? 4 : 6;
    frameName = `walk${Math.floor(animT * 7.5) % walkCount}.png`;
  }

  const img = getImage(`zombies/${z.kind}/${frameName}`) || getImage(`zombies/walker/${frameName}`);
  if (!img) return;

  const drawH = z.renderH || z.h;
  const drawW = (img.width / img.height) * drawH;
  const riseY = z.state === 'rise' ? z.riseOffset || 0 : 0;

  ctx.save();
  if (z.state === 'rise') {
    ctx.beginPath();
    ctx.rect(z.x - drawW, z.y - drawH - 8, drawW * 2, drawH + 8);
    ctx.clip();
  }

  // Stalker fades mysteriously into fog while eyes remain bright
  const stalkAlpha = z.kind === 'stalker' ? 0.22 + 0.56 * (0.5 + 0.5 * Math.sin(tSec * 2.4 + z.animOffset)) : 1.0;

  // Wind-up or haste telegraph glow
  if (z.actionPhase === 'windup' || z.hasteLeftSec > 0) {
    ctx.save();
    ctx.strokeStyle = z.actionPhase === 'windup' ? 'rgba(251, 146, 60, 0.8)' : 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(z.x, z.y - drawH * 0.45 + riseY, drawW * 0.46, drawH * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.translate(z.x, z.y + riseY);
  ctx.scale(z.facing || 1, 1);
  ctx.globalAlpha = stalkAlpha;
  ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
  ctx.globalAlpha = 1;

  // Stalker eerie red eyes remain fully bright even when body fades into fog
  if (z.kind === 'stalker') {
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(-4, -drawH * 0.62, 2.3, 0, Math.PI * 2);
    ctx.arc(4, -drawH * 0.62, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function renderZombieScene(ctx, sim, viewWidth, nowMs) {
  const tSec = nowMs / 1000;
  const { level, camX, camY } = sim;

  const shakeX = sim.screenShake > 0.1 ? (Math.random() - 0.5) * sim.screenShake * 2 : 0;
  const shakeY = sim.screenShake > 0.1 ? (Math.random() - 0.5) * sim.screenShake * 1.4 : 0;

  // 1. Horror Night Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  skyGrad.addColorStop(0, '#070B1E');
  skyGrad.addColorStop(0.56, '#151234');
  skyGrad.addColorStop(1, '#10212D');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewWidth, LOGICAL_HEIGHT);

  for (const s of STAR_FIELD) {
    const alpha = 0.25 + 0.35 * Math.sin(tSec * 2.1 + s.phase);
    ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(s.rx * viewWidth, s.ry * LOGICAL_HEIGHT, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pale CC0 Moon
  const moonX = viewWidth * 0.78 - camX * 0.025;
  const moonY = 52;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 10, moonX, moonY, 70);
  moonGlow.addColorStop(0, 'rgba(241, 245, 224, 0.28)');
  moonGlow.addColorStop(1, 'rgba(241, 245, 224, 0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 70, 0, Math.PI * 2);
  ctx.fill();

  const moonImg = getImage('bg/moon_full.png');
  if (moonImg) ctx.drawImage(moonImg, moonX - 27, moonY - 27, 54, 54);

  drawParallaxLayer(ctx, getImage('bg/clouds1.png'), camX * 0.06 + tSec * 6, 122, 60, viewWidth);
  drawParallaxLayer(ctx, getImage('bg/clouds2.png'), camX * 0.1 + tSec * 4, 138, 52, viewWidth);

  drawParallaxLayer(ctx, getImage('bg/hills_far.png'), camX * 0.16, LOGICAL_HEIGHT - 86, 94, viewWidth);
  drawParallaxLayer(ctx, getImage('bg/hills_mid.png'), camX * 0.28, LOGICAL_HEIGHT - 68, 82, viewWidth);

  const tree1 = getImage('bg/dead_tree1.png');
  const tree2 = getImage('bg/dead_tree2.png');
  const houseTall = getImage('bg/house_tall.png');
  const houseShort = getImage('bg/house_short.png');
  const midSpan = 210;
  const midStart = Math.floor((camX * 0.42) / midSpan) - 1;
  const midEnd = Math.ceil((camX * 0.42 + viewWidth) / midSpan) + 1;
  const horizonY = level.floorY - camY * 0.4 - 4;

  for (let i = midStart; i <= midEnd; i++) {
    const wx = i * midSpan - camX * 0.42;
    const mod = ((i % 4) + 4) % 4;
    if (mod === 0 && houseTall) {
      ctx.drawImage(houseTall, wx, horizonY - 92, 60, 92);
    } else if (mod === 1 && tree1) {
      ctx.drawImage(tree1, wx + 22, horizonY - 82, 52, 82);
    } else if (mod === 2 && houseShort) {
      ctx.drawImage(houseShort, wx + 10, horizonY - 64, 62, 64);
    } else if (tree2) {
      ctx.drawImage(tree2, wx + 16, horizonY - 74, 50, 74);
    }
  }

  const fogGrad = ctx.createLinearGradient(0, horizonY - 24, 0, horizonY + 24);
  fogGrad.addColorStop(0, 'rgba(71, 92, 90, 0)');
  fogGrad.addColorStop(0.55, 'rgba(71, 92, 90, 0.24)');
  fogGrad.addColorStop(1, 'rgba(71, 92, 90, 0.04)');
  ctx.fillStyle = fogGrad;
  ctx.fillRect(0, horizonY - 24, viewWidth, 48);

  // WORLD CAMERA SPACE
  ctx.save();
  ctx.translate(-camX + shakeX, -camY + shakeY);

  // Moving platform guides
  ctx.save();
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.26)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  for (const p of level.platforms || []) {
    if (p.kind !== 'moving') continue;
    ctx.beginPath();
    if (p.axis === 'x') {
      const cy = p.baseY + p.h / 2;
      ctx.moveTo(p.baseX - p.rangeX + p.w / 2, cy);
      ctx.lineTo(p.baseX + p.rangeX + p.w / 2, cy);
    } else {
      const cx = p.baseX + p.w / 2;
      ctx.moveTo(cx, p.baseY - p.rangeY + 4);
      ctx.lineTo(cx, p.baseY + p.rangeY + 12);
    }
    ctx.stroke();
  }
  ctx.restore();

  const grassL = getImage('tiles/terrain_grass_horizontal_left.png');
  const grassM = getImage('tiles/terrain_grass_horizontal_middle.png');
  const grassR = getImage('tiles/terrain_grass_horizontal_right.png');

  for (const p of level.platforms || []) {
    if (p.x + p.w < camX - 48 || p.x > camX + viewWidth + 48) continue;
    if (p.kind === 'earth_grass') {
      drawTiledGround(ctx, p);
    } else if (p.kind === 'grass_ledge') {
      drawHorizontalStrip(ctx, p.x, p.y, p.w, 28, grassL, grassM, grassR);
    } else if (p.kind === 'wood_plank' || p.kind === 'moving') {
      drawTiledPlank(ctx, p.x, p.y, p.w, p.h, false, 0, 0);
      if (p.requiresSwitch && !p.activated) {
        ctx.fillStyle = '#FB923C';
        ctx.fillRect(p.x + p.w / 2 - 4, p.y + 3, 8, 4);
      }
    } else if (p.kind === 'sink') {
      drawTiledPlank(ctx, p.x, p.y + (p.sinkOffset || 0), p.w, p.h, false, 0, 0);
    } else if (p.kind === 'crumble') {
      if (p.crumbleState === 'gone') continue;
      const shakeOx =
        p.crumbleState === 'shaking' ? Math.sin(tSec * 52) * 3.2 : 0;
      drawTiledPlank(
        ctx,
        p.x,
        p.y + (p.fallOffset || 0),
        p.w,
        p.h,
        true,
        shakeOx,
        p.shakeTimer
      );
    }
  }

  drawWorldProps(ctx, level, camX, viewWidth);
  drawGraves(ctx, level, camX, viewWidth, tSec);
  drawLevelMechanics(ctx, level, camX, viewWidth, tSec);
  drawLeversAndGates(ctx, level, tSec);
  drawFinishFlag(ctx, level.finishX, level.floorY, tSec);
  drawCollectibles(ctx, level, camX, viewWidth, tSec);

  for (const z of sim.zombies) {
    if (z.x + 80 >= camX && z.x - 80 <= camX + viewWidth) {
      drawZombie(ctx, z, tSec);
    }
  }
  drawHero(ctx, sim, tSec);

  // Spitter toxic acid projectiles
  for (const pr of sim.projectiles || []) {
    const g = ctx.createRadialGradient(pr.x, pr.y, 1, pr.x, pr.y, pr.r * 2);
    g.addColorStop(0, '#BEF264');
    g.addColorStop(0.55, '#65A30D');
    g.addColorStop(1, 'rgba(101, 163, 13, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, pr.r * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Screamer sonic wave rings
  for (const sr of sim.screamRings || []) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sr.life / sr.maxLife);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sr.x, sr.y, sr.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Blackout Tunnel hero torch cone + lantern light pools (Level 8)
  if (level.darkness) {
    const hx = sim.player.x;
    const hy = sim.player.y - 26;
    const radius = 148 + Math.sin(tSec * 9) * 4;
    const darknessGrad = ctx.createRadialGradient(hx, hy, 42, hx, hy, radius);
    darknessGrad.addColorStop(0, 'rgba(253, 224, 71, 0.06)');
    darknessGrad.addColorStop(0.45, 'rgba(7, 11, 30, 0.25)');
    darknessGrad.addColorStop(1, 'rgba(4, 7, 18, 0.84)');
    ctx.fillStyle = darknessGrad;
    ctx.fillRect(camX - 24, camY - 120, viewWidth + 48, LOGICAL_HEIGHT + 240);
  }

  // Particles
  for (const pt of sim.particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    if (pt.glow) {
      ctx.globalAlpha = a * 0.38;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating "+60", "-30", "-50", "BLOCKED" text
  ctx.font = '900 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  for (const ft of sim.floatingTexts || []) {
    const a = Math.max(0, Math.min(1, ft.life / (ft.maxLife * 0.6)));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#070B1E';
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // Foreground dark grass silhouette strip at very bottom
  drawParallaxLayer(ctx, getImage('bg/fg_grass1.png'), camX * 1.18, LOGICAL_HEIGHT + 2, 24, viewWidth);

  // Left-edge proximity danger glow
  if (sim.leftDangerGlow > 0.02) {
    const pulse = 0.72 + 0.28 * Math.sin(tSec * 9);
    const edge = ctx.createLinearGradient(0, 0, 56, 0);
    edge.addColorStop(0, `rgba(220, 38, 38, ${(sim.leftDangerGlow * 0.65 * pulse).toFixed(2)})`);
    edge.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 56, LOGICAL_HEIGHT);
  }

  // Soft 0.3s red flash around all screen edges on hit
  if (sim.hitFlashLeftSec > 0) {
    const a = (sim.hitFlashLeftSec / PHYSICS.hitFlashDurationSec) * 0.42;
    const rad = ctx.createRadialGradient(
      viewWidth / 2,
      LOGICAL_HEIGHT / 2,
      LOGICAL_HEIGHT * 0.25,
      viewWidth / 2,
      LOGICAL_HEIGHT / 2,
      viewWidth * 0.62
    );
    rad.addColorStop(0, 'rgba(239, 68, 68, 0)');
    rad.addColorStop(1, `rgba(239, 68, 68, ${a.toFixed(2)})`);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, viewWidth, LOGICAL_HEIGHT);
  }
}
