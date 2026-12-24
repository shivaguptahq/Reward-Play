// Deterministic AABB collision & platformer movement solver for Zombie Survival.
// Supports smooth moving platform riding, crumbling planks, coyote time, jump buffering, and double jump with backflip.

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
    if (p.kind === 'crumble') {
      if (p.crumbleState === 'gone' || (p.fallOffset || 0) > 12) continue;
      solids.push({
        id: p.id,
        x: p.x,
        y: p.y + (p.fallOffset || 0),
        w: p.w,
        h: p.h,
        solid: true,
        kind: p.kind,
      });
    } else if (p.kind === 'sink') {
      solids.push({
        id: p.id,
        x: p.x,
        y: p.y + (p.sinkOffset || 0),
        w: p.w,
        h: p.h,
        solid: true,
        kind: p.kind,
      });
    } else {
      solids.push({
        id: p.id,
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        solid: true,
        kind: p.kind,
      });
    }
  }
  for (const g of level.gates || []) {
    const effectiveH = Math.max(0, g.h - (g.openOffset || 0));
    if (effectiveH > 4) {
      solids.push({
        id: g.id,
        x: g.x,
        y: g.y,
        w: g.w,
        h: effectiveH,
        solid: true,
        kind: 'gate',
      });
    }
  }
  for (const c of level.crates || []) {
    solids.push({
      id: c.id || 'crate',
      x: c.x,
      y: c.y,
      w: c.w,
      h: c.h,
      solid: true,
      kind: 'crate',
    });
  }
  return solids;
}

export function stepDynamicPlatforms(level, player, elapsedSec, dt) {
  const events = { crumbled: false };
  const byId = new Map();

  for (const p of level.platforms || []) {
    if (p.kind === 'moving') {
      const prevX = p.x;
      const prevY = p.y;
      if (p.requiresSwitch && !p.activated) {
        p.dx = 0;
        p.dy = 0;
        byId.set(p.id, p);
        continue;
      }
      if (p.requiresSwitch) {
        p.activeTime = (p.activeTime || 0) + dt;
      }
      const t = p.requiresSwitch ? p.activeTime || 0 : elapsedSec;
      const phase = (p.phase || 0) + t * (p.speed || 1);
      if (p.axis === 'x') {
        p.x = p.baseX + Math.sin(phase) * (p.rangeX || 0);
      }
      if (p.axis === 'y') {
        p.y = p.baseY + Math.sin(phase) * (p.rangeY || 0);
      }
      p.dx = p.x - prevX;
      p.dy = p.y - prevY;
      byId.set(p.id, p);
    } else if (p.kind === 'sink') {
      const prevSink = p.sinkOffset || 0;
      if (player.grounded && player.groundedOnId === p.id) {
        p.sinkOffset = Math.min(p.maxSink || 26, prevSink + (p.sinkSpeed || 24) * dt);
      } else {
        p.sinkOffset = Math.max(0, prevSink - 18 * dt);
      }
      p.dx = 0;
      p.dy = p.sinkOffset - prevSink;
      byId.set(p.id, p);
    } else if (p.kind === 'crumble') {
      if (p.crumbleState === 'shaking') {
        p.shakeTimer += dt;
        if (p.shakeTimer >= (p.shakeDuration || 0.65)) {
          p.crumbleState = 'falling';
          p.fallVy = 260;
          events.crumbled = true;
        }
      } else if (p.crumbleState === 'falling') {
        p.fallVy = Math.min(680, (p.fallVy || 260) + 950 * dt);
        p.fallOffset = (p.fallOffset || 0) + p.fallVy * dt;
        if (p.fallOffset > 140) {
          p.crumbleState = 'gone';
          p.respawnTimer = 0;
        }
      } else if (p.crumbleState === 'gone') {
        p.respawnTimer += dt;
        if (p.respawnTimer >= (p.respawnDuration || 3.2)) {
          p.crumbleState = 'solid';
          p.shakeTimer = 0;
          p.fallOffset = 0;
          p.fallVy = 0;
        }
      }
    }
  }

  if (player.grounded && player.groundedOnId) {
    const plat = byId.get(player.groundedOnId);
    if (plat) {
      player.x += plat.dx || 0;
      player.y = plat.y + (plat.sinkOffset || 0);
    }
  }

  return events;
}

export function stepCratesGravity(level, dt) {
  if (!level.crates || level.crates.length === 0) return;
  const staticSolids = getSolidRects(level).filter((s) => s.kind !== 'crate');
  for (const c of level.crates) {
    c.vy = Math.min(480, (c.vy || 0) + 980 * dt);
    c.y += c.vy * dt;
    const cRect = { x: c.x + 2, y: c.y, w: c.w - 4, h: c.h };
    for (const s of staticSolids) {
      if (rectsOverlap(cRect, s) && c.vy >= 0) {
        c.y = s.y - c.h;
        c.vy = 0;
        cRect.y = c.y;
      }
    }
    if (c.y + c.h > level.floorY + 120) {
      c.y = c.spawnY ?? level.floorY - c.h;
      c.x = c.spawnX ?? c.x;
      c.vy = 0;
    }
  }
}

function canStandUp(player, solids) {
  if (!player.crouching) return true;
  const standRect = {
    x: player.x - PHYSICS.playerStandW / 2 + 2,
    y: player.y - PHYSICS.playerStandH,
    w: PHYSICS.playerStandW - 4,
    h: PHYSICS.playerStandH - 2,
  };
  return !solids.some((s) => rectsOverlap(standRect, s));
}

export function stepPlayerPhysics(player, input, level, dt, speedBoostActive = false) {
  const events = { jumped: false, doubleJumped: false, landed: false, footstep: false, hardLand: false };
  const solids = getSolidRects(level);

  // Backflip visual timer
  if (player.flipTimer > 0) {
    player.flipTimer = Math.max(0, player.flipTimer - dt);
  }

  // Coyote timer & Jump buffer
  if (player.grounded) {
    player.coyoteTimer = PHYSICS.coyoteTimeSec;
    player.hasDoubleJump = true;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  const freshJumpTap = Boolean(input.jumpPressedBuffer);
  if (input.jumpPressedBuffer) {
    player.jumpBufferTimer = PHYSICS.jumpBufferSec;
    input.jumpPressedBuffer = false;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  // Crouch state
  if (input.crouch && player.grounded) {
    player.crouching = true;
  } else if (canStandUp(player, solids)) {
    player.crouching = false;
  }

  // Check swamp mud slow
  const footProbe = { x: player.x - 10, y: player.y - 6, w: 20, h: 8 };
  player.inMud = (level.mudZones || []).some((m) => rectsOverlap(footProbe, m));
  const mudMult = player.inMud ? 0.62 : 1.0;

  // Horizontal movement (170 px/s base)
  const baseRun = speedBoostActive ? PHYSICS.boostRunSpeed : PHYSICS.runSpeed;
  const moveSpeed = (player.crouching ? PHYSICS.crouchSpeed : baseRun) * mudMult;
  const rawMove = input.moveX || 0;
  const targetVx = rawMove * moveSpeed;
  const isStopping = Math.abs(rawMove) < 0.05;
  const accelRate = isStopping
    ? (player.grounded ? PHYSICS.runDecel : 8)
    : (player.grounded ? PHYSICS.runAccel : 11);

  player.vx += (targetVx - player.vx) * Math.min(1, accelRate * dt);
  if (isStopping && Math.abs(player.vx) < 6) {
    player.vx = 0;
  }
  if (Math.abs(player.vx) > 8) {
    player.facing = player.vx > 0 ? 1 : -1;
  }

  // Jump execution: ground/coyote jump first, else single mid-air double jump with backflip
  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = -PHYSICS.jumpSpeed;
    player.grounded = false;
    player.groundedOnId = null;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.crouching = false;
    player.flipTimer = 0;
    events.jumped = true;
  } else if (freshJumpTap && !player.grounded && player.coyoteTimer <= 0 && player.hasDoubleJump) {
    player.vy = -PHYSICS.doubleJumpSpeed;
    player.hasDoubleJump = false;
    player.jumpBufferTimer = 0;
    player.crouching = false;
    player.flipTimer = PHYSICS.doubleJumpFlipSec;
    events.doubleJumped = true;
  }

  // Variable jump height when Jump released early while rising
  if (!input.jumpHeld && player.vy < -60) {
    player.vy *= Math.pow(PHYSICS.jumpCutMultiplier, dt * 15);
  }

  // Gravity (1190)
  player.vy = Math.min(PHYSICS.maxFallSpeed, player.vy + PHYSICS.gravity * dt);

  // Move X + resolve horizontal collisions
  const curH = player.crouching ? PHYSICS.playerCrouchH : PHYSICS.playerStandH;
  const halfW = PHYSICS.playerStandW / 2;
  player.x = Math.max(halfW + 4, Math.min(level.length + 40, player.x + player.vx * dt));

  player.pushing = false;
  let pRect = { x: player.x - halfW, y: player.y - curH, w: PHYSICS.playerStandW, h: curH };
  for (const s of solids) {
    if (rectsOverlap(pRect, s)) {
      if (s.kind === 'crate' && player.y > s.y + 6) {
        const crate = (level.crates || []).find((c) => c.id === s.id);
        if (crate) {
          const pushStep = Math.sign(player.vx || rawMove) * Math.min(145 * dt, Math.abs(player.vx) * dt + 30 * dt);
          const minX = crate.minX ?? 0;
          const maxX = crate.maxX ?? level.length - crate.w;
          const candX = Math.max(minX, Math.min(maxX, crate.x + pushStep));
          const candRect = { x: candX, y: crate.y, w: crate.w, h: crate.h - 2 };
          const blocked = solids.some((o) => o.id !== crate.id && rectsOverlap(candRect, o));
          if (!blocked) {
            crate.x = candX;
            s.x = candX;
          }
        }
      }
      if (player.vx > 0) {
        player.x = s.x - halfW;
        if (Math.abs(rawMove) > 0.25) player.pushing = true;
      } else if (player.vx < 0) {
        player.x = s.x + s.w + halfW;
        if (Math.abs(rawMove) > 0.25) player.pushing = true;
      }
      player.vx = s.kind === 'crate' ? player.vx * 0.72 : 0;
      pRect.x = player.x - halfW;
    }
  }

  // Move Y + resolve vertical collisions
  const prevGrounded = player.grounded;
  const prevVy = player.vy;
  player.y += player.vy * dt;
  player.grounded = false;
  player.groundedOnId = null;

  pRect = { x: player.x - halfW, y: player.y - curH, w: PHYSICS.playerStandW, h: curH };
  for (const s of solids) {
    if (rectsOverlap(pRect, s)) {
      if (player.vy >= 0) {
        player.y = s.y;
        player.vy = 0;
        player.grounded = true;
        player.groundedOnId = s.id || null;
      } else {
        player.y = s.y + s.h + curH;
        player.vy = 0;
      }
      pRect.y = player.y - curH;
    }
  }

  // Trigger crumbling plank shake if hero stands on it
  if (player.grounded && player.groundedOnId) {
    const stoodPlat = (level.platforms || []).find((pl) => pl.id === player.groundedOnId);
    if (stoodPlat && stoodPlat.kind === 'crumble' && stoodPlat.crumbleState === 'solid') {
      stoodPlat.crumbleState = 'shaking';
      stoodPlat.shakeTimer = 0;
    }
  }

  if (player.grounded) {
    player.hasDoubleJump = true;
    player.flipTimer = 0;
  }

  if (!prevGrounded && player.grounded && prevVy > 130) {
    events.landed = true;
    events.hardLand = prevVy > 460;
    player.landSquashTimer = 0.14;
  }

  // Buffered landing jump (first jump resets cleanly on touchdown)
  if (player.grounded && player.jumpBufferTimer > 0) {
    player.vy = -PHYSICS.jumpSpeed;
    player.grounded = false;
    player.groundedOnId = null;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.crouching = false;
    player.flipTimer = 0;
    player.hasDoubleJump = true;
    events.jumped = true;
  }

  if (player.landSquashTimer > 0) {
    player.landSquashTimer = Math.max(0, player.landSquashTimer - dt);
  }

  // Resolve visual hero state
  if (!player.grounded) {
    player.animState = player.vy < 0 ? 'jump' : 'fall';
  } else if (player.crouching) {
    player.animState = 'crouch';
  } else if (player.pushing) {
    player.animState = 'push';
  } else if (player.landSquashTimer > 0.03) {
    player.animState = 'land';
  } else if (Math.abs(player.vx) > 22) {
    player.animState = 'run';
  } else {
    player.animState = 'idle';
  }

  if (player.grounded && Math.abs(player.vx) > 26) {
    const speedNorm = Math.abs(player.vx) / PHYSICS.runSpeed;
    player.animTime += dt * speedNorm;
    player.stepTimer += dt * Math.max(0.8, speedNorm);
    if (player.stepTimer >= 0.25) {
      player.stepTimer = 0;
      events.footstep = true;
    }
  } else {
    player.animTime += dt * 0.4;
    player.stepTimer = 0.15;
  }

  return events;
}
