// Phase 2 Horror Canvas Renderer:
// - Cover-fit Bg 1..5.jpeg (zero stretching, subtle parallax)
// - Rocky platforms & ground themed to match each background's palette with crisp readable edges
// - Fog, vignette, lightning, rain/ash, glowing zombie eyes, heartbeat edge below 30% HP
// - Full bomb visuals (dotted arc, landing ring, blinking fuse countdown, 14-frame blast, scorch marks)
// - Hero attack slash arc & layered zombie wind-up / lunge / strike animations

import { BG_FILE_MAP, PLATFORM_THEMES } from './horrorConfig.js';
import { getHorrorImage } from './horrorAssets.js';
import { drawHorrorHero, drawLayeredHorrorZombie } from './horrorAnimations.js';
import { predictBombTrajectory } from './horrorEngine.js';
import { HORROR_VIEW_H } from './horrorLevels.js';

function drawCoverBackground(ctx, img, viewW, viewH, scrollX, worldW) {
  if (!img || !img.width || !img.height) {
    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, viewW, viewH);
    return;
  }
  // Slightly wider than viewport so parallax panning never shows black edges
  const targetW = viewW * 1.12;
  const scale = Math.max(targetW / img.width, viewH / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const maxPan = Math.max(0, worldW - viewW);
  const norm = maxPan > 0 ? scrollX / maxPan : 0.5;
  const overflowX = Math.max(0, drawW - viewW);
  const drawX = -overflowX * (0.2 + norm * 0.6);
  const drawY = (viewH - drawH) * 0.48;
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
}

function drawRockyPlatform(ctx, pl, theme) {
  const { x, y, w, h, kind } = pl;
  if (kind === 'ground') {
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, theme.rockTop);
    grad.addColorStop(0.18, theme.rockBody);
    grad.addColorStop(1, theme.rockDeep);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Repeating rocky stone blocks along the ground face
    ctx.strokeStyle = theme.crack;
    ctx.lineWidth = 1.4;
    for (let bx = x; bx < x + w; bx += 46) {
      ctx.fillStyle = bx % 92 === 0 ? theme.rockAccent : theme.rockBody;
      ctx.fillRect(bx + 2, y + 8, 42, 16);
      ctx.strokeRect(bx + 2, y + 8, 42, 16);
      ctx.fillStyle = theme.rockDeep;
      ctx.fillRect(bx + 14, y + 28, 30, 14);
    }
    // Crisp rim-lit top ground edge so feet/zombies always read clearly
    ctx.fillStyle = theme.rockEdge;
    ctx.fillRect(x, y, w, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(x, y + 3, w, 2);
    return;
  }

  // Elevated rocky ledge with beveled stone underside & clear lit top edge
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;

  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, theme.rockTop);
  grad.addColorStop(0.32, theme.rockBody);
  grad.addColorStop(1, theme.rockDeep);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, [5, 5, 7, 7]);
  ctx.fill();
  ctx.restore();

  // Rocky facets & fractures
  ctx.strokeStyle = theme.crack;
  ctx.lineWidth = 1.1;
  for (let fx = x + 22; fx < x + w - 16; fx += 34) {
    ctx.beginPath();
    ctx.moveTo(fx, y + 4);
    ctx.lineTo(fx - 5, y + h - 3);
    ctx.stroke();
  }
  // Crisp outer outline & bright rim top edge
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, [5, 5, 7, 7]);
  ctx.stroke();

  ctx.fillStyle = theme.rockEdge;
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 0.5, w - 4, 3.2, 2);
  ctx.fill();
}

function drawFogLayer(ctx, viewW, viewH, tSec, color, speed, baseY, height) {
  ctx.save();
  ctx.fillStyle = color;
  const count = 5;
  const span = viewW + 220;
  for (let i = 0; i < count; i++) {
    const px = ((i * (span / count) + tSec * speed) % span) - 110;
    const py = baseY + Math.sin(tSec * 0.45 + i * 1.9) * 8;
    const g = ctx.createRadialGradient(px, py, 10, px, py, height * 1.45);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, height * 1.9, height * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPickup(ctx, pk, tSec) {
  const bob = Math.sin(tSec * 4.2 + pk.x * 0.05) * 3.5;
  const py = pk.y + bob;

  ctx.save();
  if (pk.kind === 'medkit') {
    const halo = ctx.createRadialGradient(pk.x, py, 2, pk.x, py, 22);
    halo.addColorStop(0, 'rgba(74, 222, 128, 0.55)');
    halo.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(pk.x, py, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#16A34A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pk.x - 10, py - 9, 20, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(pk.x - 2, py - 5, 4, 10);
    ctx.fillRect(pk.x - 5, py - 2, 10, 4);
  } else if (pk.kind === 'shield') {
    const halo = ctx.createRadialGradient(pk.x, py, 2, pk.x, py, 23);
    halo.addColorStop(0, 'rgba(56, 189, 248, 0.62)');
    halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(pk.x, py, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pk.x, py - 11);
    ctx.lineTo(pk.x + 9, py - 6);
    ctx.lineTo(pk.x + 7, py + 4);
    ctx.lineTo(pk.x, py + 11);
    ctx.lineTo(pk.x - 7, py + 4);
    ctx.lineTo(pk.x - 9, py - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (pk.kind === 'radio') {
    const halo = ctx.createRadialGradient(pk.x, py, 2, pk.x, py, 22);
    halo.addColorStop(0, 'rgba(250, 204, 21, 0.62)');
    halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(pk.x, py, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pk.x - 9, py - 6, 18, 13, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pk.x + 5, py - 6);
    ctx.lineTo(pk.x + 9, py - 15);
    ctx.stroke();
    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.arc(pk.x - 3, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function renderHorrorScene(ctx, sim, viewWidth, nowMs) {
  const tSec = nowMs / 1000;
  const { arena, cfg, hero, camX } = sim;
  const theme = PLATFORM_THEMES[cfg.bgKey] || PLATFORM_THEMES.BG1;
  const bgFile = BG_FILE_MAP[cfg.bgKey] || BG_FILE_MAP.BG1;
  const bgImg = getHorrorImage(`bg/${bgFile}`);

  const shakeX = sim.screenShake > 0.1 ? (Math.random() - 0.5) * sim.screenShake * 2 : 0;
  const shakeY = sim.screenShake > 0.1 ? (Math.random() - 0.5) * sim.screenShake * 1.4 : 0;

  // 1. Cover-fit background image (Bg 1..5.jpeg, zero stretching)
  drawCoverBackground(ctx, bgImg, viewWidth, HORROR_VIEW_H, camX, arena.width);

  // 2. Darker horror colour grade
  ctx.fillStyle = theme.tintOverlay;
  ctx.fillRect(0, 0, viewWidth, HORROR_VIEW_H);

  // 3. Back drifting fog layer
  drawFogLayer(ctx, viewWidth, HORROR_VIEW_H, tSec, theme.fogColor, 14, HORROR_VIEW_H - 96, 68);

  // WORLD SPACE
  ctx.save();
  ctx.translate(-camX + shakeX, shakeY);

  // 4. Restyled rocky platforms & ground
  for (const pl of arena.platforms) {
    if (pl.x + pl.w < camX - 24 || pl.x > camX + viewWidth + 24) continue;
    drawRockyPlatform(ctx, pl, theme);
  }

  // Scorch marks from bomb blasts
  for (const sc of sim.scorchMarks) {
    const g = ctx.createRadialGradient(sc.x, sc.y, 4, sc.x, sc.y, sc.r);
    g.addColorStop(0, `rgba(10, 10, 12, ${sc.alpha})`);
    g.addColorStop(1, 'rgba(10, 10, 12, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(sc.x, sc.y + 1, sc.r, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Objective items (e.g. Level 2 Radio Parts) & Pickups
  for (const it of sim.objectiveItems) {
    if (!it.collected) drawPickup(ctx, it, tSec);
  }
  for (const pk of sim.pickups) {
    drawPickup(ctx, pk, tSec);
  }

  // Falling debris shadows & rocks
  for (const d of sim.debris) {
    const warnPct = d.falling ? 1 : 1 - Math.max(0, d.warnLeft);
    ctx.save();
    ctx.fillStyle = `rgba(239, 68, 68, ${0.22 + warnPct * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(d.x, arena.floorY, 10 + warnPct * 14, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (d.falling) {
      ctx.fillStyle = theme.rockTop;
      ctx.strokeStyle = theme.rockEdge;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5. Layered Zombies with smooth stride, attack telegraph, glowing eyes, & HP pips
  for (const z of sim.zombies) {
    if (z.x + 80 < camX || z.x - 80 > camX + viewWidth) continue;
    const renderState = z.state === 'lunge' ? 'attack' : z.state === 'recover' ? 'walk' : z.state;
    // Wind-up danger ring so player can read & dodge/attack the strike!
    if (z.state === 'windup' || z.state === 'lunge') {
      ctx.save();
      ctx.strokeStyle = z.state === 'windup' ? 'rgba(251, 146, 60, 0.85)' : 'rgba(239, 68, 68, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(z.x, z.y - z.h * 0.48, z.w * 0.72, z.h * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawLayeredHorrorZombie(
      ctx,
      {
        type: z.type,
        x: z.x,
        y: z.y,
        facing: z.facing,
        renderH: z.renderH,
        animOffset: z.stridePhase * 0.16,
        state: renderState,
        riseOffset: z.riseOffset,
        hitFlashSec: z.hitFlashSec,
        deathProgress: z.deathProgress,
        showEyeGlow: true,
      },
      z.stridePhase * 0.16
    );

    // Subtle HP bar above injured zombies
    if (z.state !== 'death' && z.hp < z.maxHp) {
      const bw = 30;
      const bh = 4;
      const bx = z.x - bw / 2;
      const by = z.y - z.renderH - 6;
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(bx + 1, by + 1, Math.max(0, (bw - 2) * (z.hp / z.maxHp)), bh - 2);
    }
  }

  // 6. Hero (foot-aligned 20 frames) + Shield bubble + Attack slash arc
  drawHorrorHero(ctx, hero, tSec);

  if (hero.shieldLeftSec > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 6);
    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.58 + pulse * 0.3})`;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(hero.x, hero.y - 30, 22, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (hero.attackActive) {
    const p = Math.min(1, hero.attackTimer / 0.28);
    ctx.save();
    ctx.translate(hero.x + hero.facing * 20, hero.y - 32);
    ctx.scale(hero.facing, 1);
    ctx.strokeStyle = `rgba(254, 240, 138, ${(1 - p) * 0.92})`;
    ctx.lineWidth = 6 * (1 - p * 0.5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 32, -1.15 + p * 0.45, 0.72 + p * 0.35);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Bomb aim arc preview & landing blast radius ring
  if (sim.aimMode) {
    const pred = predictBombTrajectory(sim);
    ctx.save();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.92)';
    for (let i = 0; i < pred.points.length; i++) {
      const pt = pred.points[i];
      ctx.globalAlpha = 0.95 - (i / pred.points.length) * 0.45;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#FB923C';
    ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(pred.landX, pred.landY - 2, pred.blastRadius, pred.blastRadius * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Active thrown bomb with spinning sprite, blinking red glow, and countdown ring
  if (sim.activeBomb) {
    const b = sim.activeBomb;
    const bombImg = getHorrorImage('bomb.png');
    const blinkFast = Math.sin(tSec * (b.fuseLeft < 0.7 ? 28 : 12)) > 0;
    ctx.save();
    ctx.translate(b.x, b.y);
    if (blinkFast) {
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
      g.addColorStop(0, 'rgba(239, 68, 68, 0.85)');
      g.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.rotate(b.rot);
    if (bombImg) ctx.drawImage(bombImg, -13, -13, 26, 26);
    ctx.restore();

    // Countdown ring around bomb
    const pct = Math.max(0, b.fuseLeft / b.maxFuse);
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
    ctx.stroke();
    ctx.restore();
  }

  // 14-frame blast animation (plays once at detonation)
  if (sim.blastFx) {
    const idx = Math.min(13, Math.floor((sim.blastFx.frameTime / sim.blastFx.duration) * 14));
    const frameKey = `blast/blast_${String(idx).padStart(2, '0')}.png`;
    const blastImg = getHorrorImage(frameKey);
    if (blastImg) {
      const sz = Math.max(120, sim.blastFx.radius * 1.45);
      ctx.drawImage(blastImg, sim.blastFx.x - sz / 2, sim.blastFx.y - sz * 0.62, sz, sz);
    }
  }

  // Particles
  for (const pt of sim.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating text (-25, +35 HP, BOOM! x5, etc.)
  ctx.font = '900 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  for (const ft of sim.floatingTexts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / (ft.maxLife * 0.6)));
    ctx.fillStyle = '#070B1E';
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // 8. Rain / Ash atmosphere
  if (sim.rainDrops.length > 0) {
    ctx.save();
    ctx.strokeStyle = theme.ashColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const r of sim.rainDrops) {
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - r.len * 0.14, r.y + r.len);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Foreground low drifting fog
  drawFogLayer(ctx, viewWidth, HORROR_VIEW_H, tSec, theme.fogColor, -20, HORROR_VIEW_H - 18, 42);

  // Occasional lightning flash
  if (sim.lightningAlpha > 0.02) {
    ctx.fillStyle = theme.lightningColor;
    ctx.globalAlpha = sim.lightningAlpha;
    ctx.fillRect(0, 0, viewWidth, HORROR_VIEW_H);
    ctx.globalAlpha = 1;
  }

  // Bomb blast white flash
  if (sim.flashAlpha > 0.02) {
    ctx.fillStyle = sim.flashColor;
    ctx.globalAlpha = sim.flashAlpha;
    ctx.fillRect(0, 0, viewWidth, HORROR_VIEW_H);
    ctx.globalAlpha = 1;
  }

  // Horror vignette
  const vig = ctx.createRadialGradient(
    viewWidth / 2,
    HORROR_VIEW_H / 2,
    HORROR_VIEW_H * 0.28,
    viewWidth / 2,
    HORROR_VIEW_H / 2,
    viewWidth * 0.62
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4,6,12,0.58)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewWidth, HORROR_VIEW_H);

  // Heartbeat red pulse below 30% HP or damage flash
  const lowHpPulse =
    hero.hp / hero.maxHp < 0.3 && hero.hp > 0 ? 0.24 + 0.18 * Math.sin(tSec * 7.5) : 0;
  const edgeAlpha = Math.max(sim.redEdgeAlpha * 0.45, lowHpPulse);
  if (edgeAlpha > 0.02) {
    const rGrad = ctx.createRadialGradient(
      viewWidth / 2,
      HORROR_VIEW_H / 2,
      HORROR_VIEW_H * 0.25,
      viewWidth / 2,
      HORROR_VIEW_H / 2,
      viewWidth * 0.6
    );
    rGrad.addColorStop(0, 'rgba(220,38,38,0)');
    rGrad.addColorStop(1, `rgba(220,38,38,${edgeAlpha.toFixed(2)})`);
    ctx.fillStyle = rGrad;
    ctx.fillRect(0, 0, viewWidth, HORROR_VIEW_H);
  }

  // Slow-mo aim tint
  if (sim.aimMode) {
    ctx.fillStyle = 'rgba(251, 146, 60, 0.08)';
    ctx.fillRect(0, 0, viewWidth, HORROR_VIEW_H);
  }
}
