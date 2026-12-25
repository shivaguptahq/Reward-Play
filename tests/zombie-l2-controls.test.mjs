import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildV2Level } from '../src/games/zombie-survival/horror/horrorV2Levels.js';

// 1. All 15 levels build cleanly with valid width, exit, platforms, and NO uncrossable gaps (> 140px)
for (let lv = 1; lv <= 15; lv++) {
  const data = buildV2Level(lv);
  assert.ok(data && data.width > 1000, `L${lv} width valid`);
  assert.ok(data.exitX > 500 && data.exitX <= data.width, `L${lv} exitX valid`);
  assert.ok(Array.isArray(data.platforms) && data.platforms.length >= 2, `L${lv} has platforms`);

  const solids = [
    ...data.platforms.map((p) => ({ id: p.id, x0: p.x, x1: p.x + p.w })),
    ...(data.movingPlatforms || []).map((m) => ({ id: m.id, x0: m.baseX - m.rangeX, x1: m.baseX + m.rangeX + m.w })),
    ...(data.leverRocks || []).map((r) => ({ id: r.id, x0: r.startX ?? r.x ?? 0, x1: (r.endX ?? r.x ?? 0) + (r.w ?? 100) })),
  ].sort((a, b) => a.x0 - b.x0);
  let maxX = solids[0].x1;
  for (let i = 1; i < solids.length; i++) {
    const gap = solids[i].x0 - maxX;
    assert.ok(gap <= 140, `L${lv} uncrossable gap of ${Math.round(gap)}px before ${solids[i].id}`);
    if (solids[i].x1 > maxX) maxX = solids[i].x1;
  }
  assert.ok(data.exitX <= maxX + 80, `L${lv} exit unreachable`);
}

// 2. Verify HorrorSurvivalGame.jsx resets input state & passes enabled=true to useTelegramBackButton
const jsx = fs.readFileSync('src/games/zombie-survival/horror/HorrorSurvivalGame.jsx', 'utf8');
assert.ok(jsx.includes('useTelegramBackButton(true, handleBackButton)'), 'Telegram Back button receives enabled=true');
assert.ok(jsx.includes('joyPidRef.current = null'), 'resetInputState clears stuck joystick pointerId');
assert.ok(jsx.includes('codeLockOpen: false'), 'startLevel resets stale codeLockOpen flag');
assert.ok(jsx.includes("window.addEventListener('pointercancel'"), 'global pointercancel resets input');
assert.ok(jsx.includes("if (phase !== 'playing')") && jsx.includes('resetInputState()'), 'leaving playing phase clears input');

// 3. Verify horrorGame.css has no invisible full-screen overlay blocking HUD/controls
const css = fs.readFileSync('src/games/zombie-survival/horror/horrorGame.css', 'utf8');
for (const sel of ['.hg-hud {', '.hg-wave-banner {', '.hg-tut-pill {']) {
  const idx = css.indexOf(sel);
  assert.ok(idx >= 0, `${sel} exists`);
  const block = css.slice(idx, css.indexOf('}', idx));
  assert.ok(block.includes('pointer-events: none'), `${sel} must have pointer-events: none`);
}
const btnIdx = css.indexOf('.hg-icon-btn {');
assert.ok(css.slice(btnIdx, css.indexOf('}', btnIdx)).includes('pointer-events: auto'), 'Pause button clickable');

console.log('PASS zombie-l2-controls (all 15 levels valid, input reset, Telegram back arg, no blocking overlays)');
