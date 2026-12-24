// Deterministic AABB collision & platformer movement solver for Zombie Survival.
// Frame-rate independent physics with coyote time and jump buffering.

import { PHYSICS } from './constants.js';

export function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function getPlayerRect(player) {
  const h = player.crouching ? PHYSICS.playerCrouchH : PHYSICS.playerStandH;
  const w = PHYSICS.playerStandW;
  return {
    x: player.x - w / 2,
    y: player.y - h,
    w,
    h,
  };
}

export function getSolidRects(level) {
  const solids = [];
  for (const p of level.platforms || []) {
    solids.push({ x: p.x, y: p.y, w: p.w, h: p.h, solid: true, kind: p.kind });
  }
  for (const g of level.gates || []) {
    const effectiveH = Math.max(0, g.h - (g.openOffset || 0));
    if (effectiveH > 4) {
      solids.push({ x: g.x, y: g.y, w: g.w, h: effectiveH, solid: true, kind: 'gate' });
    }
  }
  for (const c of level.crates || []) {
    solids.push({ x: c.x, y: c.y, w: c.w, h: c.h, solid: true, kind: 'crate' });
  }
  return solids;
}

function canStandUp(player, solids) {
  if (!player.crouching) return true;
  const standRect = {
    x: player.x - PHYSICS.playerStandW / 2 + 1,
    y: player.y - PHYSICS.playerStandH,
    w: PHYSICS.playerStandW - 2,
    h: PHYSICS.playerStandH - 2,
  };
  return !solids.some((s) => rectsOverlap(standRect, s));
}

export function stepPlayerPhysics(player, input, level, dt) {
  const events = { jumped: false, landed: false, footstep: false };
  const solids = getSolidRects(level);

  // Coyote timer & Jump buffer
  if (player.grounded) {
    player.coyoteTimer = PHYSICS.coyoteTimeSec;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (input.jumpPressedBuffer) {
    player.jumpBufferTimer = PHYSICS.jumpBufferSec;
    input.jumpPressedBuffer = false;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  // Crouch state (stay crouched if ceiling blocks standing)
  if (input.crouch && player.grounded) {
    player.crouching = true;
  } else if (canStandUp(player, solids)) {
    player.crouching = false;
  }

  // Horizontal movement
  const moveSpeed = player.crouching ? PHYSICS.crouchSpeed : PHYSICS.runSpeed;
  const targetVx = (input.moveX || 0) * moveSpeed;
  const accel = player.grounded ? 18 : 12;
  player.vx += (targetVx - player.vx) * Math.min(1, accel * dt);
  if (Math.abs(input.moveX || 0) < 0.05 && Math.abs(player.vx) < 4) {
    player.vx = 0;
  }
  if (Math.abs(player.vx) > 8) {
    player.facing = player.vx > 0 ? 1 : -1;
  }

  // Jump execution (coyote + buffered jump)
  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = -PHYSICS.jumpSpeed;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.crouching = false;
    events.jumped = true;
  }

  // Variable jump height when Jump released early while rising
  if (!input.jumpHeld && player.vy < -60) {
    player.vy *= Math.pow(PHYSICS.jumpCutMultiplier, dt * 15);
  }

  // Gravity
  player.vy = Math.min(PHYSICS.maxFallSpeed, player.vy + PHYSICS.gravity * dt);

  // Move X + resolve horizontal collisions
  const curH = player.crouching ? PHYSICS.playerCrouchH : PHYSICS.playerStandH;
  const halfW = PHYSICS.playerStandW / 2;
  player.x = Math.max(halfW + 4, Math.min(level.length + 40, player.x + player.vx * dt));

  let pRect = { x: player.x - halfW, y: player.y - curH, w: PHYSICS.playerStandW, h: curH };
  for (const s of solids) {
    if (rectsOverlap(pRect, s)) {
      if (player.vx > 0) {
        player.x = s.x - halfW;
      } else if (player.vx < 0) {
        player.x = s.x + s.w + halfW;
      }
      player.vx = 0;
      pRect.x = player.x - halfW;
    }
  }

  // Move Y + resolve vertical collisions
  const prevGrounded = player.grounded;
  const prevVy = player.vy;
  player.y += player.vy * dt;
  player.grounded = false;

  pRect = { x: player.x - halfW, y: player.y - curH, w: PHYSICS.playerStandW, h: curH };
  for (const s of solids) {
    if (rectsOverlap(pRect, s)) {
      if (player.vy >= 0) {
        player.y = s.y;
        player.vy = 0;
        player.grounded = true;
      } else {
        player.y = s.y + s.h + curH;
        player.vy = 0;
      }
      pRect.y = player.y - curH;
    }
  }

  if (!prevGrounded && player.grounded && prevVy > 150) {
    events.landed = true;
    player.landSquashTimer = 0.14;
  }

  // Trigger any buffered jump immediately on the landing frame
  if (player.grounded && player.jumpBufferTimer > 0) {
    player.vy = -PHYSICS.jumpSpeed;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.crouching = false;
    events.jumped = true;
  }
  if (player.landSquashTimer > 0) {
    player.landSquashTimer = Math.max(0, player.landSquashTimer - dt);
  }

  // Footstep animation accumulator
  if (player.grounded && Math.abs(player.vx) > 30) {
    player.animTime += dt * (Math.abs(player.vx) / PHYSICS.runSpeed);
    player.stepTimer += dt;
    if (player.stepTimer >= 0.28) {
      player.stepTimer = 0;
      events.footstep = true;
    }
  } else {
    player.stepTimer = 0.18;
  }

  return events;
}
