/**
 * Pure Territory Wars Simulation Engine (strictly decoupled from DOM & Canvas).
 * Designed so real authoritative server multiplayer can replace local ticks cleanly.
 */

export const GRID_SIZE = 80;
export const TOTAL_CELLS = GRID_SIZE * GRID_SIZE;

export const DIRS = [
  { dx: 1, dy: 0 },  // 0: Right
  { dx: 0, dy: 1 },  // 1: Down
  { dx: -1, dy: 0 }, // 2: Left
  { dx: 0, dy: -1 }, // 3: Up
];

export const ARENAS = [
  {
    id: 'neon_city',
    name: 'Neon City',
    starsRequired: 0,
    bg: '#0B1120',
    gridLine: 'rgba(34, 211, 238, 0.12)',
    playerColor: '#22D3EE',
    playerDark: '#0891B2',
  },
  {
    id: 'candy_field',
    name: 'Candy Field',
    starsRequired: 3,
    bg: '#2D1635',
    gridLine: 'rgba(244, 114, 182, 0.16)',
    playerColor: '#F472B6',
    playerDark: '#BE185D',
  },
  {
    id: 'lava_grid',
    name: 'Lava Grid',
    starsRequired: 6,
    bg: '#1F0C0A',
    gridLine: 'rgba(251, 146, 60, 0.16)',
    playerColor: '#FB923C',
    playerDark: '#C2410C',
  },
  {
    id: 'ice_world',
    name: 'Ice World',
    starsRequired: 10,
    bg: '#0C2438',
    gridLine: 'rgba(186, 230, 253, 0.16)',
    playerColor: '#7DD3FC',
    playerDark: '#0284C7',
  },
  {
    id: 'space_station',
    name: 'Space Station',
    starsRequired: 14,
    bg: '#090D1A',
    gridLine: 'rgba(167, 139, 250, 0.16)',
    playerColor: '#A78BFA',
    playerDark: '#6D28D9',
  },
];

export const POWERUP_TYPES = [
  { id: 'speed', label: 'Speed Boost', durationMs: 3000, color: '#FACC15' },
  { id: 'shield', label: 'Shield', durationMs: 4000, color: '#38BDF8' },
  { id: 'trail_guard', label: 'Trail Guard', durationMs: 3000, color: '#34D399' },
  { id: 'dash', label: 'Dash Ready', durationMs: 0, color: '#F472B6' },
  { id: 'bomb', label: 'Territory Bomb', durationMs: 0, color: '#FB923C' },
];

const BOT_DEFINITIONS = [
  { personality: 'passive', label: '[BOT] Sprout', color: '#4ADE80', dark: '#15803D' },
  { personality: 'aggressive', label: '[BOT] Blitz', color: '#FB7185', dark: '#BE123C' },
  { personality: 'hunter', label: '[BOT] Viper', color: '#FBBF24', dark: '#B45309' },
  { personality: 'opportunist', label: '[BOT] Lynx', color: '#C084FC', dark: '#7E22CE' },
  { personality: 'aggressive', label: '[BOT] Blaze', color: '#F97316', dark: '#C2410C' },
  { personality: 'hunter', label: '[BOT] Fang', color: '#E879F9', dark: '#A21CAF' },
];

function oppositeDir(dir) {
  return (dir + 2) % 4;
}

export class TerritorySimulation {
  constructor({ mode = 'classic', arenaId = 'neon_city', startShield = false, seed = 'tw' } = {}) {
    this.mode = mode;
    this.arena = ARENAS.find((a) => a.id === arenaId) || ARENAS[0];
    this.gridTerritory = new Uint8Array(TOTAL_CELLS); // 0 = neutral, playerId (1..N)
    this.gridTrail = new Uint8Array(TOTAL_CELLS);     // 0 = none, playerId (1..N)
    this.players = [];
    this.powerups = [];
    this.ripples = [];
    this.bursts = [];
    this.events = []; // audio / banner signals popped by loop
    this.elapsedMs = 0;
    this.nextBotSpawnMs = 30_000;
    this.nextPowerupMs = 4500;
    this.nextBotIndex = 0;
    this.seedVal = seed.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 17);
    this.durationLimitMs =
      mode === 'classic' ? 180_000 : mode === 'time_challenge' ? 90_000 : 180_000;
    this.finished = false;
    this.winnerId = null;
    this.playerPeakPct = 0;
    this.playerEliminations = 0;

    this._initMatch(startShield);
  }

  _rand() {
    this.seedVal = (Math.imul(1664525, this.seedVal) + 1013904223) >>> 0;
    return this.seedVal / 4294967296;
  }

  _idx(x, y) {
    return y * GRID_SIZE + x;
  }

  _inBounds(x, y) {
    return x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
  }

  _spawnSafeBase(cx, cy, playerId) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = Math.min(GRID_SIZE - 1, Math.max(0, cx + dx));
        const ny = Math.min(GRID_SIZE - 1, Math.max(0, cy + dy));
        const idx = this._idx(nx, ny);
        this.gridTerritory[idx] = playerId;
        if (this.gridTrail[idx] === playerId) this.gridTrail[idx] = 0;
      }
    }
  }

  _createActor({ id, isBot, label, personality, color, dark, x, y, dir, shieldMs = 0 }) {
    this._spawnSafeBase(x, y, id);
    return {
      id,
      isBot,
      label,
      personality,
      color,
      dark,
      x,
      y,
      prevX: x,
      prevY: y,
      dir,
      nextDir: dir,
      alive: true,
      speedBoostUntil: 0,
      shieldUntil: shieldMs > 0 ? shieldMs : 0,
      trailGuardUntil: 0,
      dashCooldownUntil: 0,
      dashStepsLeft: 0,
      territoryCount: 25,
      eliminations: 0,
      moveAccum: 0,
      aiTimerMs: 0,
      aiLoopSteps: 0,
      aiTargetLoop: personality === 'passive' ? 5 : personality === 'aggressive' ? 11 : 7,
    };
  }

  _initMatch(startShield) {
    // Human player (id = 1) spawns in safe central zone cleanly
    const human = this._createActor({
      id: 1,
      isBot: false,
      label: 'You',
      personality: 'human',
      color: this.arena.playerColor,
      dark: this.arena.playerDark,
      x: 40,
      y: 40,
      dir: 0,
      shieldMs: startShield ? 5000 : 0,
    });
    this.players.push(human);

    const botSpawns = [
      { x: 12, y: 12, dir: 1 },
      { x: 67, y: 12, dir: 2 },
      { x: 12, y: 67, dir: 0 },
      { x: 67, y: 67, dir: 3 },
      { x: 40, y: 12, dir: 1 },
    ];

    const initialBots =
      this.mode === 'classic'
        ? 5
        : this.mode === 'survival'
        ? 3
        : this.mode === 'time_challenge'
        ? 2
        : 2; // practice

    for (let i = 0; i < initialBots; i++) {
      this._spawnBotAt(botSpawns[i % botSpawns.length], 1 + i);
    }
    this._recomputeTerritoryCounts();
    this.playerPeakPct = this.getPlayerPct(1);
  }

  _spawnBotAt(spot, botNum) {
    const def = BOT_DEFINITIONS[this.nextBotIndex % BOT_DEFINITIONS.length];
    this.nextBotIndex += 1;
    const bot = this._createActor({
      id: botNum + 1,
      isBot: true,
      label: def.label,
      personality: this.mode === 'practice' ? 'passive' : def.personality,
      color: def.color,
      dark: def.dark,
      x: spot.x,
      y: spot.y,
      dir: spot.dir,
    });
    this.players.push(bot);
    return bot;
  }

  setHumanDirection(dir) {
    const human = this.players[0];
    if (!human || !human.alive) return;
    if (dir === oppositeDir(human.dir)) return; // ignore instant 180 turn
    human.nextDir = dir;
  }

  triggerHumanDash() {
    const human = this.players[0];
    if (!human || !human.alive) return false;
    if (this.elapsedMs < human.dashCooldownUntil) return false;
    human.dashStepsLeft = 4;
    human.dashCooldownUntil = this.elapsedMs + 8000;
    this.events.push({ type: 'powerup', label: 'Dash!' });
    return true;
  }

  getPlayerPct(playerId = 1) {
    const p = this.players.find((a) => a.id === playerId);
    if (!p) return 0;
    return Number(((p.territoryCount / TOTAL_CELLS) * 100).toFixed(1));
  }

  _recomputeTerritoryCounts() {
    const counts = new Map();
    for (let i = 0; i < TOTAL_CELLS; i++) {
      const owner = this.gridTerritory[i];
      if (owner > 0) {
        counts.set(owner, (counts.get(owner) || 0) + 1);
      }
    }
    for (const p of this.players) {
      p.territoryCount = counts.get(p.id) || 0;
    }
    const humanPct = this.getPlayerPct(1);
    if (humanPct > this.playerPeakPct) {
      this.playerPeakPct = humanPct;
    }
  }

  /**
   * Captures a player's trail and all enclosed interior regions using virtual border BFS flood fill.
   * Ensures edge & corner enclosures fill accurately without spilling across unowned borders.
   */
  captureTerritory(player) {
    const pid = player.id;
    let newlyOwned = 0;

    // 1. Convert trail cells to player territory
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (this.gridTrail[i] === pid) {
        this.gridTrail[i] = 0;
        if (this.gridTerritory[i] !== pid) {
          this.gridTerritory[i] = pid;
          newlyOwned += 1;
        }
      }
    }

    if (newlyOwned === 0) return 0;

    // 2. Padded (GRID_SIZE + 2) x (GRID_SIZE + 2) BFS starting from exterior (-1, -1) -> index 0
    const P = GRID_SIZE + 2;
    const visited = new Uint8Array(P * P);
    const queue = new Int32Array(P * P);
    let head = 0;
    let tail = 0;

    visited[0] = 1;
    queue[tail++] = 0;

    while (head < tail) {
      const curr = queue[head++];
      const px = curr % P;
      const py = (curr - px) / P;

      const neighbors = [
        [px + 1, py],
        [px - 1, py],
        [px, py + 1],
        [px, py - 1],
      ];

      for (let n = 0; n < 4; n++) {
        const nx = neighbors[n][0];
        const ny = neighbors[n][1];
        if (nx < 0 || nx >= P || ny < 0 || ny >= P) continue;
        const pIdx = ny * P + nx;
        if (visited[pIdx]) continue;

        const gx = nx - 1;
        const gy = ny - 1;
        if (gx >= 0 && gx < GRID_SIZE && gy >= 0 && gy < GRID_SIZE) {
          if (this.gridTerritory[gy * GRID_SIZE + gx] === pid) {
            continue; // Blocked by player's own closed boundary
          }
        }
        visited[pIdx] = 1;
        queue[tail++] = pIdx;
      }
    }

    // 3. Any cell NOT reached from exterior becomes captured territory for player
    let enclosedCount = 0;
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const pIdx = (y + 1) * P + (x + 1);
        if (!visited[pIdx]) {
          const gIdx = y * GRID_SIZE + x;
          if (this.gridTerritory[gIdx] !== pid) {
            this.gridTerritory[gIdx] = pid;
            enclosedCount += 1;
          }
        }
      }
    }

    this._recomputeTerritoryCounts();
    const totalCaptured = newlyOwned + enclosedCount;
    if (totalCaptured > 0) {
      this.ripples.push({
        x: player.x,
        y: player.y,
        color: player.color,
        radius: 1,
        maxRadius: Math.min(18, 4 + Math.sqrt(totalCaptured)),
        alpha: 0.75,
      });
      if (!player.isBot) {
        this.events.push({ type: 'capture', cells: totalCaptured });
      }
    }
    return totalCaptured;
  }

  _eliminateActor(victim, killer = null) {
    if (!victim.alive) return;
    // Shield absorbs 1 lethal hit!
    if (victim.shieldUntil > this.elapsedMs && killer && killer.id !== victim.id) {
      victim.shieldUntil = 0;
      this.events.push({ type: 'shieldBreak', actorId: victim.id });
      return;
    }
    victim.alive = false;
    // Neutralize all territory and trail of eliminated player
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (this.gridTerritory[i] === victim.id) this.gridTerritory[i] = 0;
      if (this.gridTrail[i] === victim.id) this.gridTrail[i] = 0;
    }
    this.bursts.push({ x: victim.x, y: victim.y, color: victim.color, life: 1.0 });

    if (killer && killer.id !== victim.id) {
      killer.eliminations += 1;
      if (!killer.isBot) {
        this.playerEliminations += 1;
        this.events.push({ type: 'elim', label: `Eliminated ${victim.label}!` });
      }
    }

    this._recomputeTerritoryCounts();
    if (!victim.isBot) {
      this.finished = true;
      this.events.push({ type: 'humanEliminated' });
    }
  }

  _maybeSpawnPowerup() {
    if (this.powerups.length >= 2) return;
    const type = POWERUP_TYPES[Math.floor(this._rand() * POWERUP_TYPES.length)];
    const x = 6 + Math.floor(this._rand() * (GRID_SIZE - 12));
    const y = 6 + Math.floor(this._rand() * (GRID_SIZE - 12));
    this.powerups.push({
      id: `${type.id}_${Math.floor(this.elapsedMs)}`,
      type: type.id,
      label: type.label,
      color: type.color,
      durationMs: type.durationMs,
      x,
      y,
    });
    this.events.push({ type: 'powerupSpawn', label: `${type.label} spawned!` });
  }

  _applyPowerup(actor, p) {
    if (p.type === 'speed') actor.speedBoostUntil = this.elapsedMs + p.durationMs;
    else if (p.type === 'shield') actor.shieldUntil = this.elapsedMs + p.durationMs;
    else if (p.type === 'trail_guard') actor.trailGuardUntil = this.elapsedMs + p.durationMs;
    else if (p.type === 'dash') actor.dashCooldownUntil = 0;
    else if (p.type === 'bomb') {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = Math.min(GRID_SIZE - 1, Math.max(0, actor.x + dx));
          const ny = Math.min(GRID_SIZE - 1, Math.max(0, actor.y + dy));
          this.gridTerritory[this._idx(nx, ny)] = actor.id;
        }
      }
      this._recomputeTerritoryCounts();
    }
    if (!actor.isBot) {
      this.events.push({ type: 'powerup', label: `${p.label} active!` });
    }
  }

  _updateBotAI(bot, dtMs) {
    bot.aiTimerMs -= dtMs;
    if (bot.aiTimerMs > 0) return;

    // Human-like reaction delay (slower in practice mode)
    bot.aiTimerMs = this.mode === 'practice' ? 420 : 190 + this._rand() * 140;
    const onOwn = this.gridTerritory[this._idx(bot.x, bot.y)] === bot.id;

    // Compute approximate distance to own territory
    const options = [bot.dir, (bot.dir + 1) % 4, (bot.dir + 3) % 4];
    const safeDirs = options.filter((d) => {
      const vec = DIRS[d];
      const nx = bot.x + vec.dx;
      const ny = bot.y + vec.dy;
      if (!this._inBounds(nx, ny)) return false;
      return this.gridTrail[this._idx(nx, ny)] !== bot.id;
    });

    if (safeDirs.length === 0) return;

    // Hunter / Opportunist seek nearby exposed trail
    if ((bot.personality === 'hunter' || bot.personality === 'opportunist') && onOwn === false) {
      // keep safe unless very close to rival trail
    }
    if (bot.personality === 'hunter' || bot.personality === 'opportunist') {
      for (const d of safeDirs) {
        const nx = bot.x + DIRS[d].dx;
        const ny = bot.y + DIRS[d].dy;
        const tr = this.gridTrail[this._idx(nx, ny)];
        if (tr > 0 && tr !== bot.id) {
          bot.nextDir = d;
          return;
        }
      }
    }

    if (onOwn) {
      bot.aiLoopSteps = 0;
      bot.nextDir = safeDirs[Math.floor(this._rand() * safeDirs.length)];
      return;
    }

    bot.aiLoopSteps += 1;
    // Return home after reaching target loop size
    if (bot.aiLoopSteps >= bot.aiTargetLoop) {
      let bestDir = safeDirs[0];
      let bestDist = Infinity;
      for (const d of safeDirs) {
        const sx = bot.x + DIRS[d].dx;
        const sy = bot.y + DIRS[d].dy;
        // Look up to 14 cells ahead toward own tile
        for (let r = 1; r <= 16; r++) {
          const tx = Math.min(GRID_SIZE - 1, Math.max(0, sx + DIRS[d].dx * r));
          const ty = Math.min(GRID_SIZE - 1, Math.max(0, sy + DIRS[d].dy * r));
          if (this.gridTerritory[this._idx(tx, ty)] === bot.id) {
            if (r < bestDist) {
              bestDist = r;
              bestDir = d;
            }
            break;
          }
        }
      }
      bot.nextDir = bestDir;
      return;
    }

    if (!safeDirs.includes(bot.dir) || this._rand() < 0.25) {
      bot.nextDir = safeDirs[Math.floor(this._rand() * safeDirs.length)];
    }
  }

  _stepActorCell(actor) {
    if (!actor.alive) return;
    actor.prevX = actor.x;
    actor.prevY = actor.y;

    if (actor.nextDir !== oppositeDir(actor.dir)) {
      actor.dir = actor.nextDir;
    }

    const vec = DIRS[actor.dir];
    const nx = actor.x + vec.dx;
    const ny = actor.y + vec.dy;

    // Boundary behavior: hitting arena wall stops movement along the wall and does NOT kill
    if (!this._inBounds(nx, ny)) {
      return;
    }

    actor.x = nx;
    actor.y = ny;
    const cellIdx = this._idx(nx, ny);

    // Check powerup pickup
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pu = this.powerups[i];
      if (Math.abs(pu.x - nx) <= 1 && Math.abs(pu.y - ny) <= 1) {
        this._applyPowerup(actor, pu);
        this.powerups.splice(i, 1);
      }
    }

    // Check trail hits
    const trailOwnerId = this.gridTrail[cellIdx];
    if (trailOwnerId > 0) {
      if (trailOwnerId === actor.id) {
        // Touching own trail eliminates self!
        this._eliminateActor(actor, null);
        return;
      }
      const victim = this.players.find((p) => p.id === trailOwnerId && p.alive);
      if (victim && victim.trailGuardUntil <= this.elapsedMs) {
        this._eliminateActor(victim, actor);
      }
    }

    // Head-on collision with another alive player on the exact same cell
    for (const other of this.players) {
      if (!other.alive || other.id === actor.id) continue;
      if (other.x === nx && other.y === ny) {
        const actorInHome = this.gridTerritory[cellIdx] === actor.id;
        const otherInHome = this.gridTerritory[cellIdx] === other.id;
        if (actorInHome && !otherInHome) {
          this._eliminateActor(other, actor);
        } else if (otherInHome && !actorInHome) {
          this._eliminateActor(actor, other);
          return;
        } else {
          this._eliminateActor(other, actor);
          this._eliminateActor(actor, other);
          return;
        }
      }
    }

    if (!actor.alive) return;

    // Own territory -> capture trail if any; Outside -> extend trail!
    if (this.gridTerritory[cellIdx] === actor.id) {
      this.captureTerritory(actor);
    } else {
      this.gridTrail[cellIdx] = actor.id;
      if (!actor.isBot) {
        this.events.push({ type: 'move' });
      }
    }
  }

  step(dtMs) {
    if (this.finished) return;
    const clampedDt = Math.min(80, Math.max(0, dtMs));
    this.elapsedMs += clampedDt;

    // Survival mode spawns stronger bot every 30s
    if (this.mode === 'survival' && this.elapsedMs >= this.nextBotSpawnMs && this.players.length < 10) {
      this.nextBotSpawnMs += 30_000;
      const spot = {
        x: 10 + Math.floor(this._rand() * (GRID_SIZE - 20)),
        y: 10 + Math.floor(this._rand() * (GRID_SIZE - 20)),
        dir: Math.floor(this._rand() * 4),
      };
      this._spawnBotAt(spot, this.players.length);
      this.events.push({ type: 'powerupSpawn', label: 'A stronger challenger entered!' });
    }

    // Power-up spawning
    if (this.elapsedMs >= this.nextPowerupMs) {
      this.nextPowerupMs = this.elapsedMs + 9500;
      this._maybeSpawnPowerup();
    }

    // Move players at base speed (cells per second) + boosts
    const baseRate = this.mode === 'practice' ? 7.5 : 10.5; // cells/sec
    for (const actor of this.players) {
      if (!actor.alive) continue;
      if (actor.isBot) {
        this._updateBotAI(actor, clampedDt);
      }
      const speedMult =
        actor.dashStepsLeft > 0
          ? 2.2
          : actor.speedBoostUntil > this.elapsedMs
          ? 1.55
          : actor.isBot && this.mode === 'practice'
          ? 0.68
          : 1.0;

      const stepMs = 1000 / (baseRate * speedMult);
      actor.moveAccum += clampedDt;
      while (actor.moveAccum >= stepMs && actor.alive) {
        actor.moveAccum -= stepMs;
        if (actor.dashStepsLeft > 0) actor.dashStepsLeft -= 1;
        this._stepActorCell(actor);
      }
    }

    // Danger heartbeat check: rival near human exposed trail
    const human = this.players[0];
    if (human && human.alive && this.gridTerritory[this._idx(human.x, human.y)] !== human.id) {
      const danger = this.players.some(
        (b) => b.alive && b.isBot && Math.hypot(b.x - human.x, b.y - human.y) < 7
      );
      if (danger) this.events.push({ type: 'danger' });
    }

    // Animate visual ripples/bursts
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += clampedDt * 0.015;
      r.alpha -= clampedDt * 0.0014;
      if (r.alpha <= 0) this.ripples.splice(i, 1);
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= clampedDt * 0.0022;
      if (b.life <= 0) this.bursts.splice(i, 1);
    }

    // End match when timer expires (classic / time_challenge / survival)
    if (this.mode !== 'practice' && this.elapsedMs >= this.durationLimitMs) {
      this.finished = true;
    } else if (this.mode === 'practice' && this.elapsedMs >= 180_000) {
      this.finished = true;
    }

    // End early if human conquered >= 95% or eliminated all rivals in classic/time
    const aliveBots = this.players.filter((p) => p.isBot && p.alive).length;
    if (aliveBots === 0 && this.mode !== 'survival') {
      this.finished = true;
    }
  }

  getRankings() {
    return [...this.players]
      .sort((a, b) => b.territoryCount - a.territoryCount)
      .map((p, idx) => ({
        rank: idx + 1,
        id: p.id,
        label: p.label,
        isBot: p.isBot,
        alive: p.alive,
        color: p.color,
        pct: Number(((p.territoryCount / TOTAL_CELLS) * 100).toFixed(1)),
      }));
  }

  getSummary() {
    const rankings = this.getRankings();
    const myRankRow = rankings.find((r) => r.id === 1);
    const rank = myRankRow?.rank || rankings.length;
    const finalPct = myRankRow?.pct || 0;
    const survivalSec = Math.round(this.elapsedMs / 1000);
    const score = Math.round(
      finalPct * 100 + this.playerEliminations * 500 + survivalSec * 2 + (rank === 1 ? 2000 : 0)
    );
    const stars = rank === 1 ? 3 : finalPct >= 30 ? 2 : finalPct >= 15 ? 1 : 0;
    return {
      result: rank === 1 ? 'win' : 'completed',
      rank,
      finalTerritoryPct: finalPct,
      peakTerritoryPct: this.playerPeakPct,
      eliminations: this.playerEliminations,
      survivalSec,
      score,
      stars,
    };
  }
}
