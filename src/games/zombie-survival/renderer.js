// 2D horror-night Canvas renderer for Zombie Survival: parallax night, torch-bearing hero,
// 3 cartoon-horror zombies, interactive glowing objects, and left-edge proximity glow.

import { LOGICAL_HEIGHT, PHYSICS } from './constants.js';

export function renderZombieScene(ctx, sim, viewWidth, nowMs) {
  const { level, player, zombies, camX } = sim;
  const t = nowMs / 1000;

  // 1. Sky + Moon + Drifting Clouds
  const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  sky.addColorStop(0, '#090C20');
  sky.addColorStop(0.58, '#221743');
  sky.addColorStop(1, '#122230');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewWidth, LOGICAL_HEIGHT);

  const moonX = viewWidth * 0.82 - camX * 0.02;
  const moonY = 66;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 16, moonX, moonY, 92);
  moonGlow.addColorStop(0, 'rgba(226, 232, 240, 0.32)');
  moonGlow.addColorStop(1, 'rgba(226, 232, 240, 0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 92, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#F1F5F9';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 27, 0, Math.PI * 2);
  ctx.fill();

  // Drifting clouds
  ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 220 - t * 9 - camX * 0.05) % (viewWidth + 180) + (viewWidth + 180)) % (viewWidth + 180) - 90;
    const cy = 50 + (i % 3) * 28;
    ctx.beginPath();
    ctx.roundRect(cx, cy, 110 + (i % 2) * 34, 20, 10);
    ctx.fill();
  }

  // 2. Distant hills (parallax 0.16)
  ctx.fillStyle = '#151936';
  ctx.beginPath();
  ctx.moveTo(0, LOGICAL_HEIGHT);
  for (let x = -40; x <= viewWidth + 80; x += 40) {
    const worldSample = x + camX * 0.16;
    const hillY = 236 - Math.sin(worldSample * 0.008) * 26 - Math.cos(worldSample * 0.017) * 14;
    ctx.lineTo(x, hillY);
  }
  ctx.lineTo(viewWidth + 80, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // 3. Dead trees & ruined houses silhouette (parallax 0.36)
  ctx.fillStyle = '#12182B';
  for (let idx = 0; idx < 16; idx++) {
    const sx = idx * 240 - camX * 0.36;
    if (sx < -120 || sx > viewWidth + 120) continue;
    if (idx % 3 === 1) {
      // Ruined gable house silhouette
      ctx.fillRect(sx, 232, 64, 68);
      ctx.beginPath();
      ctx.moveTo(sx - 6, 234);
      ctx.lineTo(sx + 32, 202);
      ctx.lineTo(sx + 70, 234);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(251, 146, 60, 0.25)';
      ctx.fillRect(sx + 24, 248, 12, 16);
      ctx.fillStyle = '#12182B';
    } else {
      // Crooked dead tree silhouette
      ctx.fillRect(sx + 18, 224, 10, 74);
      ctx.fillRect(sx + 6, 236, 16, 5);
      ctx.fillRect(sx + 24, 228, 18, 5);
    }
  }

  // 4. Low green-grey fog band
  const fogGrad = ctx.createLinearGradient(0, 250, 0, LOGICAL_HEIGHT);
  fogGrad.addColorStop(0, 'rgba(134, 179, 160, 0)');
  fogGrad.addColorStop(0.6, 'rgba(134, 179, 160, 0.14)');
  fogGrad.addColorStop(1, 'rgba(134, 179, 160, 0.24)');
  ctx.fillStyle = fogGrad;
  ctx.fillRect(0, 250, viewWidth, LOGICAL_HEIGHT - 250);

  // WORLD SPACE LAYER
  ctx.save();
  ctx.translate(-camX, 0);

  // Playable ground & stone ledges (safe ground has a distinct light top edge)
  for (const p of level.platforms) {
    if (p.x + p.w < camX - 40 || p.x > camX + viewWidth + 40) continue;
    ctx.fillStyle = p.kind === 'stone' ? '#334155' : '#1E293B';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = p.kind === 'stone' ? '#CBD5E1' : '#94A3B8';
    ctx.fillRect(p.x, p.y, p.w, 4);
  }

  // Decorative gravestones
  for (const prop of level.props || []) {
    if (prop.x + prop.w < camX - 20 || prop.x > camX + viewWidth + 20) continue;
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(prop.x, prop.y - prop.h, prop.w, prop.h, [10, 10, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(prop.x + 6, prop.y - prop.h + 10, prop.w - 12, 3);
  }

  // Interactive Levers (soft glow before pulled)
  for (const lever of level.levers || []) {
    if (!lever.pulled) {
      const aura = ctx.createRadialGradient(lever.x, lever.y - 22, 4, lever.x, lever.y - 22, 30);
      aura.addColorStop(0, 'rgba(251, 146, 60, 0.48)');
      aura.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(lever.x, lever.y - 22, 30, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#475569';
    ctx.fillRect(lever.x - 14, lever.y - 8, 28, 8);
    ctx.strokeStyle = lever.pulled ? '#4ADE80' : '#FB923C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lever.x, lever.y - 8);
    ctx.lineTo(lever.pulled ? lever.x + 12 : lever.x - 12, lever.y - 34);
    ctx.stroke();
    ctx.fillStyle = lever.pulled ? '#4ADE80' : '#FACC15';
    ctx.beginPath();
    ctx.arc(lever.pulled ? lever.x + 12 : lever.x - 12, lever.y - 34, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gates
  for (const gate of level.gates || []) {
    const visibleH = Math.max(8, gate.h - (gate.openOffset || 0));
    ctx.fillStyle = '#334155';
    ctx.fillRect(gate.x, gate.y, gate.w, visibleH);
    ctx.fillStyle = gate.isOpen ? '#4ADE80' : '#FB923C';
    ctx.fillRect(gate.x + 4, gate.y + 6, gate.w - 8, Math.max(4, visibleH - 12));
  }

  // Finish Gate & Flag
  const fx = level.finishX;
  const fy = level.floorY;
  const finishAura = ctx.createRadialGradient(fx + 14, fy - 48, 8, fx + 14, fy - 48, 64);
  finishAura.addColorStop(0, 'rgba(250, 204, 21, 0.35)');
  finishAura.addColorStop(1, 'rgba(250, 204, 21, 0)');
  ctx.fillStyle = finishAura;
  ctx.beginPath();
  ctx.arc(fx + 14, fy - 48, 64, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(fx, fy - 96, 6, 96);
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.moveTo(fx + 6, fy - 96);
  ctx.lineTo(fx + 44, fy - 82);
  ctx.lineTo(fx + 6, fy - 68);
  ctx.closePath();
  ctx.fill();

  // Pursuing Zombies (3 distinct cartoon-horror styles, no gore)
  for (const z of zombies) {
    const bob = Math.sin(t * 7 + z.animOffset) * 2.5;
    const skin = z.kind === 'tall' ? '#7BB696' : z.kind === 'crawler' ? '#6EE7B7' : '#84A98C';
    const coat = z.kind === 'tall' ? '#334155' : '#3F3F46';

    ctx.save();
    ctx.translate(z.x, z.y + (z.state === 'crawl' ? 2 : bob));

    // Body / coat
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.roundRect(-z.w / 2, -z.h + 14, z.w, z.h - 14, 6);
    ctx.fill();

    // Head
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(2, -z.h + 10, z.kind === 'crawler' ? 9 : 10, 0, Math.PI * 2);
    ctx.fill();

    // Glowing eyes
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(6, -z.h + 9, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Outstretched zombie arm
    ctx.fillStyle = skin;
    ctx.fillRect(4, -z.h + 20, 14, 5);
    ctx.restore();
  }

  // Hero: 2D survivor in hooded orange jacket, backpack, and warm torch
  const heroH = player.crouching ? PHYSICS.playerCrouchH : PHYSICS.playerStandH;
  const runStride = player.grounded && Math.abs(player.vx) > 20 ? Math.sin(player.animTime * 14) * 5 : 0;
  const squashY = player.landSquashTimer > 0 ? 0.88 : 1;

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.scale(player.facing, squashY);

  // Torch radial glow
  const torchX = 16;
  const torchY = -heroH + 18;
  const torchGlow = ctx.createRadialGradient(torchX, torchY, 4, torchX, torchY, 74);
  torchGlow.addColorStop(0, 'rgba(253, 186, 116, 0.38)');
  torchGlow.addColorStop(1, 'rgba(253, 186, 116, 0)');
  ctx.fillStyle = torchGlow;
  ctx.beginPath();
  ctx.arc(torchX, torchY, 74, 0, Math.PI * 2);
  ctx.fill();

  // Backpack
  ctx.fillStyle = '#78350F';
  ctx.beginPath();
  ctx.roundRect(-14, -heroH + 14, 9, heroH - 22, 4);
  ctx.fill();

  // Legs
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-7 + runStride, -14, 6, 14);
  ctx.fillRect(1 - runStride, -14, 6, 14);

  // Hooded orange jacket torso
  ctx.fillStyle = '#FB923C';
  ctx.beginPath();
  ctx.roundRect(-10, -heroH + 12, 20, heroH - 22, 6);
  ctx.fill();

  // Hood / Face
  ctx.fillStyle = '#FDBA74';
  ctx.beginPath();
  ctx.arc(2, -heroH + 9, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(6, -heroH + 8, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Torch handle + flame
  ctx.fillStyle = '#92400E';
  ctx.fillRect(10, torchY, 6, 10);
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(13, torchY - 2, 4 + Math.sin(t * 18) * 0.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();

  // 5. Foreground subtle fence silhouettes (parallax 1.2)
  ctx.fillStyle = 'rgba(7, 10, 22, 0.72)';
  for (let i = 0; i < 16; i++) {
    const fxScreen = ((i * 140 - camX * 1.2) % (viewWidth + 140) + (viewWidth + 140)) % (viewWidth + 140) - 40;
    ctx.fillRect(fxScreen, LOGICAL_HEIGHT - 26, 6, 26);
  }

  // 6. Left-edge red warning glow when zombies are chasing just off-screen left
  if (sim.leftDangerGlow > 0.02) {
    const pulse = 0.75 + Math.sin(t * 8) * 0.25;
    const edge = ctx.createLinearGradient(0, 0, 74, 0);
    edge.addColorStop(0, `rgba(239, 68, 68, ${0.55 * sim.leftDangerGlow * pulse})`);
    edge.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 74, LOGICAL_HEIGHT);
  }
}
