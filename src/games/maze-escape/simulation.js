import { MAZE_ITEMS } from './mazeLevels.js';

export class MazeEscapeSimulation {
  constructor({ levelCfg, pregameItem = null }) {
    this.cfg = levelCfg;
    this.size = levelCfg.size;
    this.grid = levelCfg.grid;

    this.player = {
      x: levelCfg.start.x + 0.5,
      z: levelCfg.start.z + 0.5,
      yaw: 0,
      stamina: 100,
      sprinting: false,
      sprintDistAccum: 0,
      carriedItem: pregameItem || null, // single carried item slot
      hasMedkit: pregameItem === 'medkit',
      smokeUntil: 0,
      shoesUntil: 0,
      batteryUntil: 0,
      scrollRevealed: pregameItem === 'scroll',
    };

    this.checkpoint = levelCfg.checkpoint
      ? { x: levelCfg.checkpoint.x + 0.5, z: levelCfg.checkpoint.z + 0.5, reached: false }
      : { x: levelCfg.start.x + 0.5, z: levelCfg.start.z + 0.5, reached: true };

    this.keys = levelCfg.keys.map((k) => ({ ...k }));
    this.switches = levelCfg.switches.map((s) => ({ ...s }));
    this.files = levelCfg.files.map((f) => ({ ...f }));
    this.items = levelCfg.items.map((it) => ({ ...it }));
    this.spikes = levelCfg.spikes.map((sp) => ({ ...sp, active: false }));

    this.enemies = levelCfg.enemies.map((e) => ({
      ...e,
      x: e.x + 0.5,
      z: e.z + 0.5,
      homeX: e.x + 0.5,
      homeZ: e.z + 0.5,
      yaw: Math.random() * Math.PI * 2,
      state: e.type === 'sleeper' ? 'sleep' : 'patrol', // patrol | suspicious | chase | search | return | sleep
      stateTimer: 0,
      frozenUntil: 0,
      targetX: e.x + 0.5,
      targetZ: e.z + 0.5,
      baseSpeed:
        e.type === 'runner'
          ? 2.8
          : e.type === 'chaser'
          ? 2.15
          : e.type === 'warden'
          ? 2.05
          : levelCfg.guided
          ? 1.15
          : 1.55,
    }));

    this.inputVec = { x: 0, z: 0 };
    this.elapsedSec = 0;
    this.spottedCount = 0;
    this.revivesUsed = 0;
    this.status = 'playing'; // playing | caught | escaped
    this.noiseLure = null; // { x, z, until }
    this.events = [];
    this.footstepTimer = 0;
    this.hbTimer = 0;
  }

  _isWallAt(wx, wz, radius = 0.24) {
    const checks = [
      [wx - radius, wz - radius],
      [wx + radius, wz - radius],
      [wx - radius, wz + radius],
      [wx + radius, wz + radius],
    ];
    for (const [cx, cz] of checks) {
      const gx = Math.floor(cx);
      const gz = Math.floor(cz);
      if (gx < 0 || gx >= this.size || gz < 0 || gz >= this.size) return true;
      if (this.grid[gz * this.size + gx] === 1) return true;
    }
    return false;
  }

  _hasLineOfSight(ax, az, bx, bz) {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(dist * 3);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const gx = Math.floor(ax + (bx - ax) * t);
      const gz = Math.floor(az + (bz - az) * t);
      if (gx < 0 || gx >= this.size || gz < 0 || gz >= this.size) return false;
      if (this.grid[gz * this.size + gx] === 1) return false;
    }
    return true;
  }

  setMoveInput(x, z, sprinting = false) {
    const mag = Math.hypot(x, z);
    if (mag > 0.05) {
      const scale = Math.min(1, mag) / mag;
      this.inputVec = { x: x * scale, z: z * scale };
    } else {
      this.inputVec = { x: 0, z: 0 };
    }
    this.player.sprinting = Boolean(sprinting && mag > 0.1 && this.player.stamina > 2);
  }

  useCarriedItem() {
    const item = this.player.carriedItem;
    if (!item || this.status !== 'playing') return false;
    this.player.carriedItem = null;
    if (item === 'battery') {
      this.player.batteryUntil = this.elapsedSec + 10;
    } else if (item === 'shoes') {
      this.player.shoesUntil = this.elapsedSec + 6;
      this.player.stamina = 100;
    } else if (item === 'smoke') {
      this.player.smokeUntil = this.elapsedSec + 5;
      // Drop any current chase cleanly
      this.enemies.forEach((e) => {
        if (e.state === 'chase') {
          e.state = 'search';
          e.stateTimer = 2.0;
        }
      });
    } else if (item === 'noise') {
      this.noiseLure = { x: this.player.x, z: this.player.z, until: this.elapsedSec + 5 };
      this.enemies.forEach((e) => {
        if (Math.hypot(e.x - this.player.x, e.z - this.player.z) <= 8) {
          e.state = 'suspicious';
          e.targetX = this.player.x;
          e.targetZ = this.player.z;
          e.stateTimer = 4.5;
        }
      });
    } else if (item === 'freeze') {
      this.enemies.forEach((e) => {
        if (Math.hypot(e.x - this.player.x, e.z - this.player.z) <= 6) {
          e.frozenUntil = this.elapsedSec + 5;
        }
      });
    } else if (item === 'medkit') {
      this.player.hasMedkit = true;
    } else if (item === 'scroll') {
      this.player.scrollRevealed = true;
    }
    this.events.push({ type: 'item', label: `${MAZE_ITEMS[item]?.label || item} used!` });
    return true;
  }

  interactNearby() {
    for (const sw of this.switches) {
      if (!sw.active && Math.hypot(sw.x + 0.5 - this.player.x, sw.z + 0.5 - this.player.z) <= 1.25) {
        sw.active = true;
        this.events.push({ type: 'doorCreak', label: 'Power Switch Activated!' });
        return true;
      }
    }
    return false;
  }

  reviveAtCheckpoint() {
    if (this.status !== 'caught') return false;
    this.revivesUsed += 1;
    this.player.x = this.checkpoint.x;
    this.player.z = this.checkpoint.z;
    this.player.smokeUntil = this.elapsedSec + 3.0; // safe grace window on revive
    this.enemies.forEach((e) => {
      e.x = e.homeX;
      e.z = e.homeZ;
      e.state = e.type === 'sleeper' ? 'sleep' : 'patrol';
    });
    this.status = 'playing';
    return true;
  }

  allObjectivesReady() {
    return this.keys.every((k) => k.collected) && this.switches.every((s) => s.active);
  }

  step(dtSec) {
    if (this.status !== 'playing') return;
    const dt = Math.min(0.08, Math.max(0, dtSec));
    this.elapsedSec += dt;

    // 1. Player Movement + Wall Sliding + Stamina
    const mag = Math.hypot(this.inputVec.x, this.inputVec.z);
    if (this.player.sprinting && mag > 0.1) {
      this.player.stamina = Math.max(0, this.player.stamina - 32 * dt);
      if (this.player.stamina <= 0) this.player.sprinting = false;
    } else {
      this.player.stamina = Math.min(100, this.player.stamina + 18 * dt);
    }

    const shoesBonus = this.player.shoesUntil > this.elapsedSec ? 1.45 : 1.0;
    const sprintBonus = this.player.sprinting ? 1.65 : 1.0;
    const pSpeed = 3.2 * shoesBonus * sprintBonus;

    if (mag > 0.05) {
      const mx = this.inputVec.x * pSpeed * dt;
      const mz = this.inputVec.z * pSpeed * dt;
      if (!this._isWallAt(this.player.x + mx, this.player.z)) {
        this.player.x += mx;
      }
      if (!this._isWallAt(this.player.x, this.player.z + mz)) {
        this.player.z += mz;
      }
      this.player.yaw = Math.atan2(this.inputVec.x, this.inputVec.z);

      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = this.player.sprinting ? 0.22 : 0.36;
        this.events.push({ type: 'footstep', surface: this.cfg.theme.footstep });
      }
    }

    // 2. Pickups (Keys, Switches, Hidden Files, Items, Checkpoint, Exit)
    for (const k of this.keys) {
      if (!k.collected && Math.hypot(k.x + 0.5 - this.player.x, k.z + 0.5 - this.player.z) <= 0.72) {
        k.collected = true;
        this.events.push({ type: 'key', label: 'Key Collected!' });
      }
    }
    // Auto-trigger switches on close step or via context button
    for (const sw of this.switches) {
      if (!sw.active && Math.hypot(sw.x + 0.5 - this.player.x, sw.z + 0.5 - this.player.z) <= 0.72) {
        sw.active = true;
        this.events.push({ type: 'doorCreak', label: 'Power Switch Activated!' });
      }
    }
    for (const f of this.files) {
      if (!f.collected && Math.hypot(f.x + 0.5 - this.player.x, f.z + 0.5 - this.player.z) <= 0.72) {
        f.collected = true;
        this.events.push({ type: 'key', label: 'Secret File Collected!' });
      }
    }
    for (const it of this.items) {
      if (!it.collected && Math.hypot(it.x + 0.5 - this.player.x, it.z + 0.5 - this.player.z) <= 0.72) {
        it.collected = true;
        if (it.type === 'medkit') this.player.hasMedkit = true;
        else if (it.type === 'scroll') this.player.scrollRevealed = true;
        else this.player.carriedItem = it.type;
        this.events.push({ type: 'item', label: `Picked up ${MAZE_ITEMS[it.type]?.label}!` });
      }
    }
    if (this.cfg.checkpoint && !this.checkpoint.reached) {
      if (Math.hypot(this.checkpoint.x - this.player.x, this.checkpoint.z - this.player.z) <= 0.9) {
        this.checkpoint.reached = true;
        this.events.push({ type: 'item', label: 'Checkpoint Saved!' });
      }
    }

    // Spikes telegraph cycle (2s down, 0.8s warning, 1s deadly)
    for (const sp of this.spikes) {
      const cyc = (this.elapsedSec + sp.phaseOffset) % 3.8;
      sp.warning = cyc >= 2.0 && cyc < 2.8;
      sp.active = cyc >= 2.8;
      if (sp.active && Math.hypot(sp.x + 0.5 - this.player.x, sp.z + 0.5 - this.player.z) <= 0.45) {
        if (this.player.hasMedkit) {
          this.player.hasMedkit = false;
          this.player.smokeUntil = this.elapsedSec + 1.5;
        } else if (this.player.smokeUntil < this.elapsedSec) {
          this.status = 'caught';
          this.events.push({ type: 'caught', reason: 'Caught on floor spikes!' });
          return;
        }
      }
    }

    // Exit check
    if (
      this.allObjectivesReady() &&
      Math.hypot(this.cfg.exit.x + 0.5 - this.player.x, this.cfg.exit.z + 0.5 - this.player.z) <= 0.78
    ) {
      this.status = 'escaped';
      this.events.push({ type: 'escaped' });
      return;
    }

    // 3. Enemy AI States (patrol, suspicious, chase, search, return, sleep)
    let anyChasing = false;
    let closestThreat = Infinity;
    const smokeHidden = this.player.smokeUntil > this.elapsedSec;

    for (const e of this.enemies) {
      if (e.frozenUntil > this.elapsedSec) continue;

      const distToPlayer = Math.hypot(this.player.x - e.x, this.player.z - e.z);
      closestThreat = Math.min(closestThreat, distToPlayer);

      // Sight detection cone (~5.2 units, 100° FOV)
      const angleToPlayer = Math.atan2(this.player.x - e.x, this.player.z - e.z);
      let angleDiff = Math.abs(((angleToPlayer - e.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const canSee =
        !smokeHidden &&
        e.state !== 'sleep' &&
        distToPlayer <= (this.cfg.guided ? 3.8 : 5.4) &&
        angleDiff <= 0.95 &&
        this._hasLineOfSight(e.x, e.z, this.player.x, this.player.z);

      const canHear =
        !smokeHidden &&
        ((e.type === 'listener' && this.player.sprinting && distToPlayer <= 6.2) ||
          (e.type === 'sleeper' && distToPlayer <= 2.3));

      if (canSee) {
        if (e.state !== 'chase') {
          this.spottedCount += 1;
          this.events.push({ type: 'alert' });
        }
        e.state = 'chase';
        e.targetX = this.player.x;
        e.targetZ = this.player.z;
        e.stateTimer = 3.5;
      } else if (canHear && e.state !== 'chase') {
        if (e.state === 'sleep') this.events.push({ type: 'alert' });
        e.state = 'suspicious';
        e.targetX = this.player.x;
        e.targetZ = this.player.z;
        e.stateTimer = 3.2;
      }

      if (e.state === 'chase') {
        anyChasing = true;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'search';
          e.stateTimer = 2.6;
        }
      } else if (e.state === 'suspicious' || e.state === 'search') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'return';
          e.targetX = e.homeX;
          e.targetZ = e.homeZ;
        }
      } else if (e.state === 'return') {
        if (Math.hypot(e.homeX - e.x, e.homeZ - e.z) < 0.4) {
          e.state = e.type === 'sleeper' ? 'sleep' : 'patrol';
        }
      } else if (e.state === 'patrol') {
        const dT = Math.hypot(e.targetX - e.x, e.targetZ - e.z);
        if (dT < 0.35 || Math.random() < 0.01) {
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          const pick = dirs[Math.floor(Math.random() * 4)];
          const candX = e.x + pick[0] * 2.5;
          const candZ = e.z + pick[1] * 2.5;
          if (!this._isWallAt(candX, candZ, 0.3)) {
            e.targetX = candX;
            e.targetZ = candZ;
          }
        }
      }

      // Move enemy toward current target
      if (e.state !== 'sleep') {
        const spd =
          e.state === 'chase'
            ? e.baseSpeed * (e.type === 'runner' ? 1.25 : 1.15)
            : e.baseSpeed * 0.78;
        const dx = e.targetX - e.x;
        const dz = e.targetZ - e.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.1) {
          const stepX = (dx / dist) * spd * dt;
          const stepZ = (dz / dist) * spd * dt;
          if (!this._isWallAt(e.x + stepX, e.z, 0.25)) e.x += stepX;
          if (!this._isWallAt(e.x, e.z + stepZ, 0.25)) e.z += stepZ;
          e.yaw = Math.atan2(dx, dz);
        }
      }

      // Catch check
      if (!smokeHidden && Math.hypot(e.x - this.player.x, e.z - this.player.z) <= 0.56) {
        if (this.player.hasMedkit) {
          this.player.hasMedkit = false;
          this.player.smokeUntil = this.elapsedSec + 2.2;
          this.events.push({ type: 'item', label: 'Medkit saved you!' });
        } else {
          this.status = 'caught';
          this.events.push({ type: 'caught', reason: `Caught by ${e.type} zombie!` });
          return;
        }
      }
    }

    this.chasing = anyChasing;
    if (closestThreat < 4.5) {
      this.hbTimer -= dt;
      if (this.hbTimer <= 0) {
        this.hbTimer = anyChasing ? 0.45 : 0.75;
        this.events.push({ type: 'heartbeat' });
      }
    }
  }

  getSummary() {
    const won = this.status === 'escaped';
    const hiddenFilesCollected = this.files.filter((f) => f.collected).length;
    const totalHiddenFiles = this.files.length;
    const secondsUnderTarget = won ? Math.max(0, Math.round(this.cfg.targetTimeSec - this.elapsedSec)) : 0;
    const neverSpotted = won && this.spottedCount === 0;
    let stars = 0;
    if (won) {
      stars = 1;
      if (totalHiddenFiles > 0 && hiddenFilesCollected >= totalHiddenFiles) stars = Math.max(stars, 2);
      if (neverSpotted || secondsUnderTarget > 0) stars = Math.max(stars, 3);
    }
    const score = won
      ? Math.max(0, 1000 + hiddenFilesCollected * 200 + secondsUnderTarget * 10 + (neverSpotted ? 500 : 0) - this.revivesUsed * 100)
      : hiddenFilesCollected * 150;

    return {
      result: won ? 'win' : 'loss',
      won,
      stars,
      score,
      elapsedSec: Math.round(this.elapsedSec),
      hiddenFilesCollected,
      totalHiddenFiles,
      secondsUnderTarget,
      neverSpotted,
      revivesUsed: this.revivesUsed,
    };
  }
}
