// Level Design Prompt v2 Renderer: Start-to-End Horror Journey (Levels 1-3).
// Cover-fit Bg 1-5 (no stretching), themed rocky platforms with bright top edges,
// solid un-skippable puzzle gates, 96px crates, checkpoints, clues, blackout candles,
// Level 3 countable props (strictly outside blackout), bomb arc & 14-frame blast.

import { BG_FILE_MAP, PLATFORM_THEMES } from './horrorConfig.js';
import { getHorrorImage } from './horrorAssets.js';
import { drawHorrorHero, drawLayeredHorrorZombie } from './horrorAnimations.js';
import { predictBombTrajectoryV2 } from './horrorV2Engine.js';
import { V2_VIEW_H } from './horrorV2Levels.js';
import { diamondIconImg } from '../../../config/assets.js';

let _walletDiamondImg = null;
function getWalletDiamondImage() {
  if (typeof Image === 'undefined') return null;
  if (!_walletDiamondImg) {
    _walletDiamondImg = new Image();
    _walletDiamondImg.src = diamondIconImg;
  }
  return _walletDiamondImg.complete && _walletDiamondImg.naturalWidth > 0 ? _walletDiamondImg : null;
}

function drawCoverBg(ctx, img, viewW, viewH, camX) {
  if (!img || !img.width || !img.height) {
    ctx.fillStyle = '#070B14';
    ctx.fillRect(0, 0, viewW, viewH);
    return;
  }
  // Seamless mirrored horizontal tiling with slow parallax — zero stretching, zero seams!
  const scale = viewH / img.height;
  const tileW = Math.max(200, img.width * scale);
  const scrollX = camX * 0.28;
  const startIdx = Math.floor(scrollX / tileW) - 1;
  const endIdx = Math.ceil((scrollX + viewW) / tileW) + 1;

  for (let i = startIdx; i <= endIdx; i++) {
    const dx = i * tileW - scrollX;
    const mirrored = Math.abs(i) % 2 === 1;
    ctx.save();
    if (mirrored) {
      ctx.translate(dx + tileW, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, tileW + 1, viewH);
    } else {
      ctx.drawImage(img, dx, 0, tileW + 1, viewH);
    }
    ctx.restore();

    // Soft feathered vertical blend across every mirrored seam
    const seamGrad = ctx.createLinearGradient(dx - 24, 0, dx + 24, 0);
    seamGrad.addColorStop(0, 'rgba(6,10,18,0)');
    seamGrad.addColorStop(0.5, 'rgba(6,10,18,0.22)');
    seamGrad.addColorStop(1, 'rgba(6,10,18,0)');
    ctx.fillStyle = seamGrad;
    ctx.fillRect(dx - 24, 0, 48, viewH);
  }
}

function drawFog(ctx, viewW, tSec, color, speed, baseY, h) {
  const span = viewW + 240;
  for (let i = 0; i < 4; i++) {
    const px = ((i * (span / 4) + tSec * speed) % span) - 120;
    const py = baseY + Math.sin(tSec * 0.4 + i * 2) * 7;
    const g = ctx.createRadialGradient(px, py, 8, px, py, h * 1.5);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, h * 1.9, h * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function renderV2Scene(ctx, sim, viewWidth, nowMs) {
  const tSec = nowMs / 1000;
  const { level, hero, camX } = sim;
  const theme = PLATFORM_THEMES[level.bgKey] || PLATFORM_THEMES.BG1;
  const bgImg = getHorrorImage(`bg/${BG_FILE_MAP[level.bgKey] || BG_FILE_MAP.BG1}`);

  const shakeX = sim.screenShake > 0.1 ? (Math.random() - 0.5) * sim.screenShake * 2 : 0;
  const shakeY = sim.screenShake > 0.1 ? (Math.random() - 0.5) * sim.screenShake * 1.4 : 0;

  // 1. Living seamless mirrored background (ONE Bg image per level, slow parallax)
  drawCoverBg(ctx, bgImg, viewWidth, V2_VIEW_H, camX);
  ctx.fillStyle = sim.lightsOut ? 'rgba(3, 6, 14, 0.52)' : theme.tintOverlay;
  ctx.fillRect(0, 0, viewWidth, V2_VIEW_H);

  // Flying crows flapping across the sky
  ctx.save();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.lineWidth = 1.6;
  for (const c of sim.crows || []) {
    const flap = Math.sin(c.wing) * 4.5;
    ctx.beginPath();
    ctx.moveTo(c.x - 7, c.y + flap);
    ctx.quadraticCurveTo(c.x - 3, c.y - 4, c.x, c.y);
    ctx.quadraticCurveTo(c.x + 3, c.y - 4, c.x + 7, c.y + flap);
    ctx.stroke();
  }
  ctx.restore();

  // Distant zombie shadows shambling in the fog
  ctx.save();
  ctx.fillStyle = 'rgba(12, 18, 28, 0.34)';
  for (const ds of sim.distantShadows || []) {
    const bob = Math.abs(Math.sin(tSec * 2.8 + ds.x * 0.05)) * 2.5;
    ctx.fillRect(ds.x - 4, V2_VIEW_H - 96 - bob, 8, 28);
    ctx.beginPath();
    ctx.arc(ds.x, V2_VIEW_H - 101 - bob, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawFog(ctx, viewWidth, tSec, theme.fogColor, 16, V2_VIEW_H - 96, 64);

  // WORLD SPACE
  ctx.save();
  ctx.translate(-camX + shakeX, shakeY);

  const visible = (x, w = 80) => x + w >= camX - 90 && x <= camX + viewWidth + 90;

  // Random-spaced silhouette props (broken poles, dead trees, fences) to hide repeat
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 22, 0.62)';
  for (const sp of level.silhouettes || []) {
    if (!visible(sp.x - 40, 80)) continue;
    if (sp.kind === 'pole') {
      ctx.fillRect(sp.x - 3, level.floorY - 148, 6, 148);
      ctx.fillRect(sp.x - 24, level.floorY - 134, 48, 4);
      // Swaying broken wire
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.6)';
      ctx.lineWidth = 1.2;
      const sway = Math.sin(tSec * 2.2 + sp.x * 0.02) * 5;
      ctx.beginPath();
      ctx.moveTo(sp.x + 22, level.floorY - 132);
      ctx.quadraticCurveTo(sp.x + 28 + sway, level.floorY - 90, sp.x + 20 + sway * 1.4, level.floorY - 58);
      ctx.stroke();
    } else if (sp.kind === 'tree') {
      ctx.fillRect(sp.x - 5, level.floorY - 108, 10, 108);
      ctx.beginPath();
      ctx.moveTo(sp.x, level.floorY - 76);
      ctx.lineTo(sp.x - 28, level.floorY - 118);
      ctx.moveTo(sp.x, level.floorY - 82);
      ctx.lineTo(sp.x + 26, level.floorY - 122);
      ctx.strokeStyle = 'rgba(10, 14, 22, 0.62)';
      ctx.lineWidth = 4;
      ctx.stroke();
    } else if (sp.kind === 'fence') {
      for (let fx = sp.x; fx < sp.x + 88; fx += 14) {
        ctx.fillRect(fx, level.floorY - 52, 3, 52);
      }
      ctx.fillRect(sp.x, level.floorY - 38, 86, 3);
    }
  }
  ctx.restore();

  // Flickering street lamps (dramatically die out after sim.lightsOut!)
  for (const sl of level.streetLamps || []) {
    if (!visible(sl.x - 60, 120)) continue;
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(sl.x - 2.5, level.floorY - 132, 5, 132);
    ctx.fillRect(sl.x - 2, level.floorY - 132, 22, 4);
    const alive = !sim.lightsOut && Math.sin(tSec * 9.5 + sl.flick * 8) > -0.65;
    if (alive) {
      const lg = ctx.createRadialGradient(sl.x + 18, level.floorY - 124, 4, sl.x + 18, level.floorY - 84, 72);
      lg.addColorStop(0, 'rgba(253, 224, 71, 0.34)');
      lg.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(sl.x + 18, level.floorY - 92, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(sl.x + 18, level.floorY - 126, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Burning fires & subtle rising smoke
  for (const f of level.fires || []) {
    if (!visible(f.x - 40, 80)) continue;
    const fPulse = 0.78 + Math.sin(tSec * 14 + f.x) * 0.22;
    const fg = ctx.createRadialGradient(f.x, f.y - 16, 2, f.x, f.y - 16, 42 * fPulse);
    fg.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
    fg.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 16, 42 * fPulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(f.x - 9, f.y - 18, 18, 18);
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 22, 6, 9 * fPulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 20, 3, 5 * fPulse, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rising smoke wisps
    for (let s = 0; s < 3; s++) {
      const sy = f.y - 34 - ((tSec * 28 + s * 18) % 52);
      ctx.fillStyle = `rgba(71, 85, 105, ${0.28 - ((f.y - 34 - sy) / 52) * 0.22})`;
      ctx.beginPath();
      ctx.arc(f.x + Math.sin(tSec * 2 + s) * 6, sy, 6 + s * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. START Door (Safe House) & END Gate (Clinic / Transmitter / Back Gate)
  if (visible(40, 120)) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(68, level.floorY - 96, 68, 96);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(76, level.floorY - 86, 52, 86);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(118, level.floorY - 40, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '900 10px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText('START', 102, level.floorY - 104);
  }
  if (visible(level.exitX - 80, 160)) {
    const isRed = Boolean(level.exitGateRed);
    const g = ctx.createRadialGradient(level.exitX, level.floorY - 56, 6, level.exitX, level.floorY - 56, 84);
    g.addColorStop(0, isRed ? 'rgba(239, 68, 68, 0.62)' : 'rgba(74, 222, 128, 0.55)');
    g.addColorStop(1, isRed ? 'rgba(239, 68, 68, 0)' : 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(level.exitX, level.floorY - 56, 84, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isRed ? '#7F1D1D' : '#14532D';
    ctx.strokeStyle = isRed ? '#EF4444' : '#4ADE80';
    ctx.lineWidth = 3.5;
    const gw = isRed ? 78 : 64;
    const gh = isRed ? 132 : 110;
    ctx.fillRect(level.exitX - gw / 2, level.floorY - gh, gw, gh);
    ctx.strokeRect(level.exitX - gw / 2, level.floorY - gh, gw, gh);
    // Gate slams shut visually after victory
    if (isRed && sim.status === 'won') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(level.exitX - gw / 2 + 4, level.floorY - gh + 4, gw - 8, gh - 8);
    }
    ctx.font = '900 12px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isRed ? '#FECACA' : '#BBF7D0';
    ctx.fillText(level.exitLabel || 'EXIT', level.exitX, level.floorY - gh - 8);
  }

  // 3. Decor Props (Level 3 countable Graves, Red Windows, Broken Lamps + Candles)
  for (const dp of level.decorProps || []) {
    if (!visible(dp.x - 40, 80)) continue;
    if (dp.kind === 'grave') {
      ctx.fillStyle = '#64748B';
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(dp.x - 14, dp.y - 44, 28, 44, [14, 14, 2, 2]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(dp.x - 2, dp.y - 30, 4, 18);
      ctx.fillRect(dp.x - 7, dp.y - 24, 14, 4);
    } else if (dp.kind === 'red_window') {
      const wg = ctx.createRadialGradient(dp.x, dp.y, 4, dp.x, dp.y, 46);
      wg.addColorStop(0, 'rgba(239, 68, 68, 0.55)');
      wg.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(dp.x, dp.y, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = '#FECACA';
      ctx.lineWidth = 2;
      ctx.fillRect(dp.x - 18, dp.y - 24, 36, 48);
      ctx.strokeRect(dp.x - 18, dp.y - 24, 36, 48);
      ctx.fillStyle = '#1E1B18';
      ctx.fillRect(dp.x - 2, dp.y - 24, 4, 48);
      ctx.fillRect(dp.x - 18, dp.y - 2, 36, 4);
    } else if (dp.kind === 'broken_lamp') {
      ctx.fillStyle = '#475569';
      ctx.fillRect(dp.x - 3, dp.y - 68, 6, 68);
      ctx.save();
      ctx.translate(dp.x, dp.y - 68);
      ctx.rotate(0.45);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(-10, -4, 22, 7);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(10, 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (dp.kind === 'candle') {
      const flicker = 0.8 + Math.sin(tSec * 12 + dp.x) * 0.2;
      const cg = ctx.createRadialGradient(dp.x, dp.y - 16, 2, dp.x, dp.y - 16, 68 * flicker);
      cg.addColorStop(0, 'rgba(253, 224, 71, 0.52)');
      cg.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(dp.x, dp.y - 16, 68 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(dp.x - 3, dp.y - 14, 6, 14);
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.ellipse(dp.x, dp.y - 18, 3, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Platforms, cars, crumbling rocks, and 230px solid walls
  for (const pl of level.platforms) {
    if (!visible(pl.x, pl.w)) continue;
    if (pl.kind === 'crumble' || pl.kind === 'trick') {
      const cs = sim.crumbleState?.[pl.id];
      const isTrick = pl.kind === 'trick';
      if (cs?.state === 'gone') {
        ctx.save();
        ctx.strokeStyle = isTrick ? 'rgba(239, 68, 68, 0.45)' : 'rgba(251, 146, 60, 0.35)';
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(pl.x, pl.y, pl.w, pl.h);
        ctx.restore();
        continue;
      }
      const shaking = cs?.state === 'shake';
      const flashOn = shaking && isTrick && Math.floor(tSec * 18) % 2 === 0;
      const sx = shaking ? Math.sin(tSec * 62) * 3.5 : 0;
      ctx.fillStyle = flashOn ? '#DC2626' : shaking ? '#7C2D12' : isTrick ? '#581C87' : '#4B3A32';
      ctx.beginPath();
      ctx.roundRect(pl.x + sx, pl.y, pl.w, pl.h, 5);
      ctx.fill();
      ctx.fillStyle = flashOn ? '#FEF08A' : isTrick ? '#F472B6' : '#FCA5A5';
      ctx.fillRect(pl.x + sx + 2, pl.y, pl.w - 4, 3.5);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pl.x + sx + pl.w * 0.32, pl.y);
      ctx.lineTo(pl.x + sx + pl.w * 0.4, pl.y + pl.h * 0.65);
      ctx.lineTo(pl.x + sx + pl.w * 0.55, pl.y + pl.h);
      ctx.stroke();
      continue;
    }
    if (pl.kind === 'ground' || pl.kind === 'solid_wall') {
      const grad = ctx.createLinearGradient(0, pl.y, 0, pl.y + Math.min(80, pl.h));
      grad.addColorStop(0, theme.rockTop);
      grad.addColorStop(0.28, theme.rockBody);
      grad.addColorStop(1, theme.rockDeep);
      ctx.fillStyle = grad;
      ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
      ctx.fillStyle = theme.rockEdge;
      ctx.fillRect(pl.x, pl.y, pl.w, 4);
      ctx.strokeStyle = theme.crack;
      ctx.lineWidth = 1.3;
      const sx = Math.max(pl.x, Math.floor(camX / 48) * 48);
      for (let bx = sx; bx < Math.min(pl.x + pl.w, camX + viewWidth + 48); bx += 48) {
        ctx.strokeRect(bx, pl.y + 8, 46, 18);
      }
    } else if (pl.kind === 'car') {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(pl.x, pl.y + 8, pl.w, pl.h - 8, 6);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.fillRect(pl.x + 18, pl.y, pl.w - 36, 16);
      ctx.fillStyle = theme.rockEdge;
      ctx.fillRect(pl.x + 18, pl.y, pl.w - 36, 3);
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(pl.x + 22, pl.y + pl.h, 11, 0, Math.PI * 2);
      ctx.arc(pl.x + pl.w - 22, pl.y + pl.h, 11, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = theme.rockBody;
      ctx.beginPath();
      ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 5);
      ctx.fill();
      ctx.fillStyle = theme.rockEdge;
      ctx.fillRect(pl.x + 2, pl.y, pl.w - 4, 3.5);
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(pl.x, pl.y, pl.w, pl.h);
    }
  }

  // Vertical lifts (Level 11)
  for (const ml of sim.movingLifts || []) {
    if (!visible(ml.x, ml.w)) continue;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ml.x + ml.w / 2, ml.baseY - ml.rangeY);
    ctx.lineTo(ml.x + ml.w / 2, ml.baseY + ml.rangeY + 18);
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.fillRect(ml.x, ml.y, ml.w, ml.h);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(ml.x + 2, ml.y, ml.w - 4, 3.5);
  }
  // Fire gaps (Level 8)
  for (const fg of level.fireGaps || []) {
    if (!visible(fg.x, fg.w)) continue;
    for (let fx = fg.x + 8; fx < fg.x + fg.w - 4; fx += 18) {
      const fh = 16 + Math.abs(Math.sin(tSec * 14 + fx)) * 18;
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.ellipse(fx, level.floorY - fh * 0.4, 7, fh * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.ellipse(fx, level.floorY - fh * 0.25, 3.5, fh * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Rising toxic flood (Level 14)
  if (sim.toxicFloodY !== null) {
    ctx.fillStyle = 'rgba(34, 197, 94, 0.42)';
    ctx.fillRect(camX - 20, sim.toxicFloodY, viewWidth + 40, 200);
    ctx.fillStyle = '#4ADE80';
    ctx.fillRect(camX - 20, sim.toxicFloodY, viewWidth + 40, 4);
  }

  // Moving platforms & lever-called moving rocks
  for (const mp of sim.movingPlatforms) {
    if (!visible(mp.x, mp.w)) continue;
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(mp.x, mp.y, mp.w, mp.h, 5);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(mp.x + 4, mp.y, mp.w - 8, 3.5);
  }
  for (const lr of sim.leverRocks || []) {
    if (!visible(lr.startX - 160, lr.endX - lr.startX + 340)) continue;
    // Track line
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(lr.startX + lr.w / 2, lr.y + lr.h / 2);
    ctx.lineTo(lr.endX + lr.w / 2, lr.y + lr.h / 2);
    ctx.stroke();
    ctx.restore();
    // Moving rock platform
    ctx.fillStyle = '#1E3A5F';
    ctx.beginPath();
    ctx.roundRect(lr.x, lr.y, lr.w, lr.h, 5);
    ctx.fill();
    ctx.fillStyle = '#7DD3FC';
    ctx.fillRect(lr.x + 3, lr.y, lr.w - 6, 3.5);
    // Call lever beside the edge
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(lr.leverX - 8, lr.leverY - 10, 16, 10);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(lr.leverX - 2.5, lr.leverY - 34, 5, 24);
    ctx.beginPath();
    ctx.arc(lr.leverX, lr.leverY - 36, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '800 8px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#BAE6FD';
    ctx.fillText('ROCK', lr.leverX, lr.leverY - 45);
  }

  // Painted clues
  for (const cl of level.clues || []) {
    if (!visible(cl.x - 140, 280)) continue;
    ctx.save();
    ctx.font = '900 13px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(cl.x - 115, cl.y - 16, 230, 24);
    ctx.fillStyle = cl.color || '#FDE047';
    ctx.fillText(cl.text, cl.x, cl.y);
    ctx.restore();
  }

  // Checkpoints (safe glowing lanterns)
  for (const cp of level.checkpoints) {
    if (!visible(cp.x - 20, 40)) continue;
    const on = sim.activatedCheckpointIds.has(cp.id);
    const col = on ? '#38BDF8' : '#94A3B8';
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(cp.x - 3, cp.y - 46, 6, 46);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cp.x, cp.y - 48, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '800 9px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = col;
    ctx.fillText(on ? 'SAVED' : `CP${cp.section / 2}`, cp.x, cp.y - 60);
  }

  // Plates (Plate & Crate puzzle)
  for (const p of sim.plates) {
    if (!visible(p.x, p.w)) continue;
    ctx.fillStyle = p.pressed ? '#4ADE80' : '#F97316';
    ctx.fillRect(p.x, p.y - (p.pressed ? 3 : 7), p.w, p.pressed ? 3 : 7);
  }

  // 96px tall pushable crates + reset switch
  for (const c of sim.crates) {
    if (visible(c.x, c.w)) {
      ctx.fillStyle = '#92400E';
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(c.x + 1, c.y + 1, c.w - 2, c.h - 2);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + c.w, c.y + c.h);
      ctx.moveTo(c.x + c.w, c.y);
      ctx.lineTo(c.x, c.y + c.h);
      ctx.stroke();
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(c.x + 2, c.y, c.w - 4, 4);
    }
    if (visible(c.resetX - 18, 36)) {
      ctx.fillStyle = '#0284C7';
      ctx.fillRect(c.resetX - 10, level.floorY - 22, 20, 22);
      ctx.font = '800 8px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#BAE6FD';
      ctx.fillText('RESET', c.resetX, level.floorY - 26);
    }
  }

  // Solid ceiling-to-floor puzzle gates
  for (const g of sim.gates) {
    if (g.open || !visible(g.x, g.w)) continue;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.94)';
    ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    ctx.strokeRect(g.x + 1, g.y, g.w - 2, g.h);
    ctx.font = '900 9px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FECACA';
    ctx.fillText(g.label || 'LOCKED', g.x + g.w / 2, level.floorY - 76);
  }

  // Levers + Power Lamps display
  for (const l of sim.levers) {
    if (!visible(l.x - 24, 48)) continue;
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(l.x - 8, l.y - 12, 16, 12);
    ctx.save();
    ctx.translate(l.x, l.y - 10);
    ctx.rotate(l.pulled ? 0.5 : -0.5);
    ctx.fillStyle = l.pulled ? '#4ADE80' : '#F97316';
    ctx.fillRect(-3, -28, 6, 28);
    ctx.beginPath();
    ctx.arc(0, -28, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.font = '900 12px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(l.label, l.x, l.y - 46);
  }
  for (const pz of sim.puzzles) {
    if (pz.type === 'power_lamps' && visible(6560, 320)) {
      for (let i = 0; i < 3; i++) {
        const lx = 6640 + i * 80;
        const on = pz.lamps[i];
        ctx.fillStyle = on ? '#4ADE80' : '#334155';
        ctx.beginPath();
        ctx.arc(lx, level.floorY - 154, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = on ? '#BBF7D0' : '#64748B';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    if (pz.type === 'fuse_panel' && visible(pz.panelX - 24, 48)) {
      ctx.fillStyle = pz.solved ? '#16A34A' : '#B45309';
      ctx.fillRect(pz.panelX - 16, pz.panelY - 48, 32, 48);
      ctx.font = '800 9px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FEF08A';
      ctx.fillText(pz.solved ? 'ON' : 'FUSE', pz.panelX, pz.panelY - 54);
    }
  }

  // Memory lamps puzzle tiles (L3 S5)
  if (sim.memory && visible(sim.memory.tiles[0].x - 40, 620)) {
    for (const tile of sim.memory.tiles) {
      const lit = sim.memory.litIdx === tile.idx || sim.memory.solved;
      ctx.fillStyle = lit ? tile.color : '#1E293B';
      ctx.fillRect(tile.x, tile.y - 8, tile.w, 8);
      ctx.beginPath();
      ctx.arc(tile.x + tile.w / 2, tile.y - 96, lit ? 16 : 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '900 11px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(tile.label, tile.x + tile.w / 2, tile.y - 118);
    }
  }

  // Code lock panel (L3 S7)
  if (sim.codeLock && visible(sim.codeLock.x - 24, 48)) {
    ctx.fillStyle = sim.codeLock.solved ? '#15803D' : '#1E293B';
    ctx.strokeStyle = sim.codeLock.solved ? '#4ADE80' : '#FACC15';
    ctx.lineWidth = 2;
    ctx.fillRect(sim.codeLock.x - 16, sim.codeLock.y - 52, 32, 38);
    ctx.strokeRect(sim.codeLock.x - 16, sim.codeLock.y - 52, 32, 38);
    ctx.font = '900 9px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FEF08A';
    ctx.fillText('CODE', sim.codeLock.x, sim.codeLock.y - 58);
  }

  // Poison pits (Level 5): bubbling glowing green hazard
  for (const pp of level.poisonPits || []) {
    if (!visible(pp.x, pp.w)) continue;
    const pg = ctx.createLinearGradient(0, level.floorY - 12, 0, level.floorY + 34);
    pg.addColorStop(0, '#4ADE80');
    pg.addColorStop(0.5, '#15803D');
    pg.addColorStop(1, '#052E16');
    ctx.fillStyle = pg;
    ctx.fillRect(pp.x, level.floorY - 6, pp.w, 46);
    for (let bx = pp.x + 18; bx < pp.x + pp.w - 14; bx += 36) {
      const by = level.floorY - 6 - ((tSec * 24 + bx) % 14);
      ctx.fillStyle = 'rgba(187, 247, 208, 0.72)';
      ctx.beginPath();
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Pickups (Medkit, Gate Fuse, Radio Parts, Bomb pickups, Wallet Diamonds)
  const bombSprite = getHorrorImage('bomb.png');
  const walletDiamond = getWalletDiamondImage();
  for (const pk of sim.pickups) {
    if (pk.collected || !visible(pk.x - 20, 40)) continue;
    const py = pk.y + Math.sin(tSec * 4 + pk.x) * 3.5;
    if (pk.kind === 'diamond') {
      const dg = ctx.createRadialGradient(pk.x, py, 2, pk.x, py, 20);
      dg.addColorStop(0, pk.hidden ? 'rgba(250, 204, 21, 0.48)' : 'rgba(56, 189, 248, 0.48)');
      dg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(pk.x, py, 20, 0, Math.PI * 2);
      ctx.fill();
      if (walletDiamond) {
        ctx.drawImage(walletDiamond, pk.x - 12, py - 12, 24, 24);
      }
      continue;
    }
    if (pk.kind === 'bomb') {
      const bg = ctx.createRadialGradient(pk.x, py, 2, pk.x, py, 20);
      bg.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
      bg.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(pk.x, py, 20, 0, Math.PI * 2);
      ctx.fill();
      if (bombSprite) ctx.drawImage(bombSprite, pk.x - 11, py - 11, 22, 22);
      continue;
    }
    const col = pk.kind === 'medkit' ? '#4ADE80' : pk.kind === 'fuse' ? '#FACC15' : '#38BDF8';
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(pk.x, py, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '900 9px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(pk.kind === 'medkit' ? '+' : pk.kind === 'fuse' ? 'F' : 'R', pk.x, py + 3);
  }

  // Hide Spots: Cars & Cupboards
  for (const hs of sim.hideSpots || []) {
    if (!visible(hs.x - 60, 120)) continue;
    const occupied = sim.hidingIn?.id === hs.id;
    if (hs.kind === 'car') {
      ctx.fillStyle = occupied ? '#1E3A5F' : '#1E293B';
      ctx.strokeStyle = occupied ? '#38BDF8' : '#64748B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(hs.x - hs.w / 2, hs.y - hs.h + 10, hs.w, hs.h - 10, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(hs.x - hs.w * 0.3, hs.y - hs.h, hs.w * 0.6, 14);
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(hs.x - hs.w * 0.3, hs.y, 10, 0, Math.PI * 2);
      ctx.arc(hs.x + hs.w * 0.3, hs.y, 10, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = occupied ? '#1E3A5F' : '#3F2A1D';
      ctx.strokeStyle = occupied ? '#38BDF8' : '#B45309';
      ctx.lineWidth = 2;
      ctx.fillRect(hs.x - hs.w / 2, hs.y - hs.h, hs.w, hs.h);
      ctx.strokeRect(hs.x - hs.w / 2, hs.y - hs.h, hs.w, hs.h);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(hs.x - 2, hs.y - hs.h + 4, 4, hs.h - 8);
    }
    ctx.font = '800 9px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = occupied ? '#7DD3FC' : '#CBD5E1';
    ctx.fillText(occupied ? 'HIDDEN' : hs.label, hs.x, hs.y - hs.h - 6);
  }

  // Falling debris
  for (const d of sim.debrisZones) {
    if (d.state === 'idle' || !visible(d.x - 30, 60)) continue;
    ctx.fillStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.beginPath();
    ctx.ellipse(d.x, level.floorY, 22, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (d.state === 'fall') {
      ctx.fillStyle = theme.rockTop;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Scorch marks
  for (const sc of sim.scorchMarks) {
    ctx.fillStyle = `rgba(10,10,12,${sc.alpha})`;
    ctx.beginPath();
    ctx.ellipse(sc.x, sc.y + 1, sc.r, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Zombies (no warning circle — body wind-up animation only; small HP bar when damaged)
  for (const z of sim.zombies) {
    if (!visible(z.x - 50, 100)) continue;
    const renderState = z.state === 'lunge' ? 'attack' : z.state === 'recover' ? 'walk' : z.state;
    drawLayeredHorrorZombie(
      ctx,
      {
        type: z.type,
        x: z.x,
        y: z.y,
        facing: z.facing,
        renderH: z.renderH,
        tint: null, // Original image colours only!
        animOffset: z.stridePhase * 0.16,
        state: renderState,
        riseOffset: z.riseOffset,
        hitFlashSec: z.hitFlashSec,
        deathProgress: z.deathProgress,
        showEyeGlow: false, // Original image colours only!
      },
      z.stridePhase * 0.16
    );
    // Small HP bar above damaged zombies (e.g. Brute surviving 1 bomb at 75/175, or Boss)
    if (z.state !== 'death' && z.maxHp > 0 && z.hp < z.maxHp) {
      const bw = z.role === 'boss' ? 54 : 30;
      const bh = z.role === 'boss' ? 5 : 4;
      const bx = z.x - bw / 2;
      const by = z.y - z.renderH - 8;
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = z.role === 'boss' ? '#DC2626' : '#EF4444';
      ctx.fillRect(bx + 1, by + 1, Math.max(0, (bw - 2) * (z.hp / z.maxHp)), bh - 2);
    }
    if (z.sleeping) {
      ctx.font = '900 10px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#93C5FD';
      ctx.fillText('Zzz', z.x, z.y - z.renderH - 6 - Math.sin(tSec * 3) * 3);
    }
    if (z.behindFence) {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 3;
      for (let fx = z.minX - 20; fx <= z.maxX + 20; fx += 22) {
        ctx.beginPath();
        ctx.moveTo(fx, level.floorY - 82);
        ctx.lineTo(fx, level.floorY);
        ctx.stroke();
      }
    }
  }

  // Level 3 S6 Chase Runner
  if (sim.chase?.active && visible(sim.chase.runnerX - 60, 120)) {
    drawLayeredHorrorZombie(
      ctx,
      {
        type: 'lvl2',
        x: sim.chase.runnerX,
        y: level.floorY,
        facing: 1,
        renderH: 72,
        animOffset: tSec * 1.4,
        state: 'walk',
        showEyeGlow: true,
      },
      tSec * 1.4
    );
  }

  // Hero (hidden inside car/cupboard when sim.hidingIn is active)
  if (!sim.hidingIn) {
    drawHorrorHero(ctx, hero, tSec);
  }

  // Bomb aim: ONLY the thin dotted path line (no landing circle or extra markers!)
  if (sim.aimMode) {
    const pred = predictBombTrajectoryV2(sim);
    ctx.save();
    ctx.fillStyle = 'rgba(254, 240, 138, 0.88)';
    for (const pt of pred.points) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Active bomb (1.75s fuse)
  if (sim.activeBomb) {
    const b = sim.activeBomb;
    const bombImg = getHorrorImage('bomb.png');
    ctx.save();
    ctx.translate(b.x, b.y);
    if (Math.sin(tSec * (b.fuseLeft < 0.7 ? 28 : 12)) > 0) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.rotate(b.rot);
    if (bombImg) ctx.drawImage(bombImg, -13, -13, 26, 26);
    ctx.restore();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, b.fuseLeft / b.maxFuse));
    ctx.stroke();
    // Visible countdown timer directly on the bomb
    ctx.font = '900 10px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#070B1E';
    ctx.fillText(Math.max(0, b.fuseLeft).toFixed(1), 1, -19);
    ctx.fillStyle = b.fuseLeft < 0.6 ? '#F87171' : '#FEF08A';
    ctx.fillText(Math.max(0, b.fuseLeft).toFixed(1), 0, -20);
    ctx.restore();
  }

  // 14-frame blast animation (plays once)
  if (sim.blastFx) {
    const idx = Math.min(13, Math.floor((sim.blastFx.frameTime / sim.blastFx.duration) * 14));
    const blastImg = getHorrorImage(`blast/blast_${String(idx).padStart(2, '0')}.png`);
    if (blastImg) {
      const sz = Math.max(120, sim.blastFx.radius * 1.45);
      ctx.drawImage(blastImg, sim.blastFx.x - sz / 2, sim.blastFx.y - sz * 0.62, sz, sz);
    }
  }

  // Floating text
  ctx.font = '900 12px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  for (const ft of sim.floatingTexts) {
    ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
    ctx.fillStyle = '#070B1E';
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;

  // Blackout hall (Level 3 S4) or periodic blackout flash (Level 13)
  const flashDark = level.blackoutFlash && Math.sin(tSec * 1.4) > 0.35;
  if (flashDark || (level.blackoutZone && hero.x >= level.blackoutZone.x1 - 120 && hero.x <= level.blackoutZone.x2 + 120)) {
    const bg = ctx.createRadialGradient(hero.x, hero.y - 28, 38, hero.x, hero.y - 28, 170);
    bg.addColorStop(0, 'rgba(0,0,0,0.02)');
    bg.addColorStop(1, 'rgba(3,5,10,0.88)');
    ctx.fillStyle = bg;
    ctx.fillRect(camX - 20, -40, viewWidth + 40, V2_VIEW_H + 80);
  }

  ctx.restore();

  // Rain
  if (sim.rainDrops.length > 0) {
    ctx.strokeStyle = theme.ashColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const r of sim.rainDrops) {
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - r.len * 0.14, r.y + r.len);
    }
    ctx.stroke();
  }

  drawFog(ctx, viewWidth, tSec, theme.fogColor, -18, V2_VIEW_H - 18, 42);

  if (sim.lightningAlpha > 0.02) {
    ctx.fillStyle = theme.lightningColor;
    ctx.globalAlpha = sim.lightningAlpha;
    ctx.fillRect(0, 0, viewWidth, V2_VIEW_H);
    ctx.globalAlpha = 1;
  }
  if (sim.flashAlpha > 0.02) {
    ctx.fillStyle = '#FFF3D1';
    ctx.globalAlpha = sim.flashAlpha;
    ctx.fillRect(0, 0, viewWidth, V2_VIEW_H);
    ctx.globalAlpha = 1;
  }

  // Vignette + heartbeat edge below 30% HP
  const lowHp = hero.hp / hero.maxHp < 0.3 ? 0.22 + 0.16 * Math.sin(tSec * 7.5) : 0;
  const redA = Math.max(sim.redEdgeAlpha * 0.42, lowHp);
  const vig = ctx.createRadialGradient(viewWidth / 2, V2_VIEW_H / 2, V2_VIEW_H * 0.28, viewWidth / 2, V2_VIEW_H / 2, viewWidth * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, redA > 0.02 ? `rgba(220,38,38,${redA.toFixed(2)})` : 'rgba(4,6,12,0.56)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewWidth, V2_VIEW_H);
}
