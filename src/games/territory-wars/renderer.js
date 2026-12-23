import { GRID_SIZE } from './simulation.js';

export class TerritoryRenderer {
  constructor() {
    this.camX = 40;
    this.camY = 40;
    this.cellPx = 18;
  }

  render(ctx, sim, width, height, minimapCtx = null) {
    if (!ctx || !sim) return;
    const human = sim.players[0];
    const arena = sim.arena;

    // Smooth camera follow + slight zoom out as player grows
    const pct = sim.getPlayerPct(1);
    const targetCellPx = Math.max(12, Math.min(20, 19 - pct * 0.12));
    this.cellPx += (targetCellPx - this.cellPx) * 0.08;

    const targetCamX = human ? human.x + 0.5 : 40;
    const targetCamY = human ? human.y + 0.5 : 40;
    this.camX += (targetCamX - this.camX) * 0.14;
    this.camY += (targetCamY - this.camY) * 0.14;

    const cs = this.cellPx;
    const offsetX = width / 2 - this.camX * cs;
    const offsetY = height / 2 - this.camY * cs;

    // Clear outer backdrop
    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, width, height);

    // Arena background
    ctx.fillStyle = arena.bg;
    ctx.fillRect(offsetX, offsetY, GRID_SIZE * cs, GRID_SIZE * cs);

    // Visible cell bounds optimization
    const minX = Math.max(0, Math.floor(-offsetX / cs) - 1);
    const maxX = Math.min(GRID_SIZE - 1, Math.ceil((width - offsetX) / cs) + 1);
    const minY = Math.max(0, Math.floor(-offsetY / cs) - 1);
    const maxY = Math.min(GRID_SIZE - 1, Math.ceil((height - offsetY) / cs) + 1);

    // Grid lines
    ctx.strokeStyle = arena.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = minX; x <= maxX + 1; x++) {
      const gx = offsetX + x * cs;
      ctx.moveTo(gx, offsetY + minY * cs);
      ctx.lineTo(gx, offsetY + (maxY + 1) * cs);
    }
    for (let y = minY; y <= maxY + 1; y++) {
      const gy = offsetY + y * cs;
      ctx.moveTo(offsetX + minX * cs, gy);
      ctx.lineTo(offsetX + (maxX + 1) * cs, gy);
    }
    ctx.stroke();

    const playerById = new Map(sim.players.map((p) => [p.id, p]));

    // Draw owned territory & exposed trails
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const idx = y * GRID_SIZE + x;
        const owner = sim.gridTerritory[idx];
        const rx = offsetX + x * cs;
        const ry = offsetY + y * cs;

        if (owner > 0) {
          const p = playerById.get(owner);
          if (p) {
            ctx.fillStyle = p.dark;
            ctx.fillRect(rx, ry, cs + 0.6, cs + 0.6);
            ctx.fillStyle = p.color;
            ctx.globalAlpha = 0.72;
            ctx.fillRect(rx + 1, ry + 1, Math.max(1, cs - 2), Math.max(1, cs - 2));
            ctx.globalAlpha = 1;
          }
        }

        const trailOwner = sim.gridTrail[idx];
        if (trailOwner > 0) {
          const p = playerById.get(trailOwner);
          if (p) {
            ctx.fillStyle = p.color;
            ctx.globalAlpha = p.trailGuardUntil > sim.elapsedMs ? 0.92 : 0.48;
            ctx.fillRect(rx + cs * 0.16, ry + cs * 0.16, cs * 0.68, cs * 0.68);
            ctx.globalAlpha = 1;
          }
        }
      }
    }

    // Power-ups on grid
    for (const pu of sim.powerups) {
      if (pu.x < minX - 1 || pu.x > maxX + 1 || pu.y < minY - 1 || pu.y > maxY + 1) continue;
      const px = offsetX + (pu.x + 0.5) * cs;
      const py = offsetY + (pu.y + 0.5) * cs;
      ctx.fillStyle = pu.color;
      ctx.beginPath();
      ctx.arc(px, py, cs * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Practice mode guidance arrow back toward safe territory
    if (sim.mode === 'practice' && human && human.alive) {
      const idx = human.y * GRID_SIZE + human.x;
      if (sim.gridTerritory[idx] !== human.id) {
        const hx = offsetX + (human.x + 0.5) * cs;
        const hy = offsetY + (human.y + 0.5) * cs;
        const ang = Math.atan2(40 - human.y, 40 - human.x);
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(ang);
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.moveTo(cs * 1.35, 0);
        ctx.lineTo(cs * 0.65, -cs * 0.35);
        ctx.lineTo(cs * 0.65, cs * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Capture ripples & elimination bursts
    for (const r of sim.ripples) {
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.alpha);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(offsetX + (r.x + 0.5) * cs, offsetY + (r.y + 0.5) * cs, r.radius * cs, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    for (const b of sim.bursts) {
      ctx.fillStyle = b.color;
      ctx.globalAlpha = Math.max(0, b.life);
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI * 2 * i) / 8;
        const dist = (1 - b.life) * cs * 2.4;
        ctx.beginPath();
        ctx.arc(
          offsetX + (b.x + 0.5) * cs + Math.cos(ang) * dist,
          offsetY + (b.y + 0.5) * cs + Math.sin(ang) * dist,
          cs * 0.25,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Arena outer glowing border
    ctx.strokeStyle = arena.playerColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(offsetX, offsetY, GRID_SIZE * cs, GRID_SIZE * cs);

    // Draw players & bot tags
    for (const p of sim.players) {
      if (!p.alive) continue;
      const cx = offsetX + (p.x + 0.5) * cs;
      const cy = offsetY + (p.y + 0.5) * cs;

      if (p.shieldUntil > sim.elapsedMs) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, cs * 0.85, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.roundRect(cx - cs * 0.48, cy - cs * 0.48, cs * 0.96, cs * 0.96, cs * 0.22);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = 'bold 11px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(p.label, cx, cy - cs * 0.72);
    }

    // Optional Minimap render
    if (minimapCtx) {
      const mSize = 80;
      minimapCtx.fillStyle = '#0B1120';
      minimapCtx.fillRect(0, 0, mSize, mSize);
      for (let y = 0; y < GRID_SIZE; y += 2) {
        for (let x = 0; x < GRID_SIZE; x += 2) {
          const owner = sim.gridTerritory[y * GRID_SIZE + x];
          if (owner > 0) {
            const p = playerById.get(owner);
            if (p) {
              minimapCtx.fillStyle = p.color;
              minimapCtx.fillRect(x, y, 2, 2);
            }
          }
        }
      }
      if (human && human.alive) {
        minimapCtx.fillStyle = '#FFFFFF';
        minimapCtx.fillRect(human.x - 1, human.y - 1, 4, 4);
      }
    }
  }
}
