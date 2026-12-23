import { TOWER_DEFS, ZOMBIE_DEFS } from './levelsData.js';

export class TinyKingdomSimulation {
  constructor({ levelCfg, totalStars = 0, pregameBpBoost = false, difficultyOverrides = null }) {
    this.cfg = levelCfg;
    this.totalStars = totalStars;
    this.overrides = difficultyOverrides || {};
    const hpMult = (totalStars >= 28 ? 1.25 : totalStars >= 2 ? 1.15 : 1.0);
    const bpBonus = (totalStars >= 5 ? 25 : 0);

    this.maxTownHp = Math.round(levelCfg.townMaxHp * hpMult);
    this.townHp = this.maxTownHp;
    const rawBp = levelCfg.startingBp + bpBonus;
    this.bp = Math.round(rawBp * (pregameBpBoost ? 1.2 : 1));
    this.dmgMult = totalStars >= 10 ? 1.12 : 1.0;
    this.rangeMult = totalStars >= 18 ? 1.1 : 1.0;

    this.towers = [];
    this.zombies = [];
    this.projectiles = [];
    this.effects = [];
    this.events = [];

    this.waveIndex = -1; // -1 = initial prep phase before wave 1
    this.waveActive = false;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.waveCooldown = levelCfg.guided ? 999 : 6;
    this.elapsedSec = 0;
    this.nextId = 1;

    this.ordinaryKills = 0;
    this.specialKills = 0;
    this.bossKills = 0;
    this.earlyWaveCalls = 0;
    this.revivedOnce = false;
    this.townRepairUsed = totalStars < 28;
    this.status = 'playing'; // playing | victory | defeat
    this.bossSpawned = false;
    this.alarmPlayed = false;
  }

  _dist(ax, az, bx, bz) {
    return Math.hypot(ax - bx, az - bz);
  }

  placeTower(padId, towerType) {
    if (this.status !== 'playing') return { ok: false, reason: 'Round ended' };
    const pad = this.cfg.pads.find((p) => p.id === padId);
    if (!pad) return { ok: false, reason: 'Invalid pad' };
    if (this.towers.some((t) => t.padId === padId)) return { ok: false, reason: 'Pad occupied' };
    const def = TOWER_DEFS[towerType];
    if (!def) return { ok: false, reason: 'Unknown tower' };
    const cost = def.levels[0].cost;
    if (this.bp < cost) return { ok: false, reason: `Need ${cost} Build Points` };

    this.bp -= cost;
    const tower = {
      id: this.nextId++,
      padId,
      type: towerType,
      level: 1,
      x: pad.x,
      z: pad.z,
      yaw: 0,
      cooldown: 0,
      stunUntil: 0,
      toxicSlowUntil: 0,
      targeting: 'first', // first | last | strongest | closest
      investedBp: cost,
    };
    this.towers.push(tower);
    this.effects.push({ type: 'dust', x: pad.x, z: pad.z, life: 0.5 });
    this.events.push({ type: 'build' });

    // On guided Level 1, start wave right after placing first tower if still in initial prep
    if (this.cfg.guided && this.waveIndex === -1) {
      this.startNextWave(false);
    }
    return { ok: true, tower };
  }

  upgradeTower(towerId) {
    const t = this.towers.find((x) => x.id === towerId);
    if (!t || t.level >= 3) return { ok: false, reason: 'Max tier reached' };
    const def = TOWER_DEFS[t.type];
    const nextSpec = def.levels[t.level];
    if (this.bp < nextSpec.cost) return { ok: false, reason: `Need ${nextSpec.cost} Build Points` };
    this.bp -= nextSpec.cost;
    t.level += 1;
    t.investedBp += nextSpec.cost;
    this.effects.push({ type: 'dust', x: t.x, z: t.z, life: 0.65 });
    this.events.push({ type: 'upgrade' });
    return { ok: true, tower: t };
  }

  sellTower(towerId) {
    const idx = this.towers.findIndex((x) => x.id === towerId);
    if (idx === -1) return { ok: false };
    const t = this.towers[idx];
    const refund = Math.round(t.investedBp * 0.7); // 70% refund per Section 9.2
    this.bp += refund;
    this.towers.splice(idx, 1);
    this.events.push({ type: 'tap' });
    return { ok: true, refund };
  }

  setTowerTargeting(towerId, mode) {
    const t = this.towers.find((x) => x.id === towerId);
    if (t && ['first', 'last', 'strongest', 'closest'].includes(mode)) {
      t.targeting = mode;
    }
  }

  repairTown() {
    if (this.townRepairUsed || this.status !== 'playing') return false;
    this.townRepairUsed = true;
    this.townHp = Math.min(this.maxTownHp, this.townHp + Math.round(this.maxTownHp * 0.2));
    this.events.push({ type: 'upgrade' });
    return true;
  }

  reviveFromAd() {
    if (this.revivedOnce || this.status !== 'defeat') return false;
    this.revivedOnce = true;
    this.townHp = Math.max(10, Math.round(this.maxTownHp * 0.4)); // 40% town health per Section 5.4
    this.zombies = this.zombies.filter((z) => z.pathProgress < 0.78);
    this.alarmPlayed = false;
    this.status = 'playing';
    this.events.push({ type: 'upgrade' });
    return true;
  }

  startNextWave(early = false) {
    const nextIdx = this.waveIndex + 1;
    if (nextIdx >= this.cfg.waves.length) return false;
    if (early && !this.waveActive && this.waveIndex >= 0) {
      this.earlyWaveCalls += 1;
      this.bp += 20;
    }
    this.waveIndex = nextIdx;
    this.waveActive = true;
    const w = this.cfg.waves[nextIdx];
    this.spawnQueue = [];
    let delay = 0;
    for (const group of w.enemies) {
      for (let i = 0; i < group.count; i++) {
        this.spawnQueue.push({
          type: group.type,
          lane: group.lane % this.cfg.paths.length,
          waitSec: i === 0 ? 0.2 : group.interval,
        });
        delay += group.interval;
      }
    }
    this.spawnTimer = 0.2;
    this.events.push({ type: 'waveHorn', wave: nextIdx + 1 });
    return delay > 0;
  }

  _spawnZombie(typeKey, laneIdx, overridePos = null, overrideSeg = 0) {
    const def = ZOMBIE_DEFS[typeKey] || ZOMBIE_DEFS.walker;
    const path = this.cfg.paths[laneIdx % this.cfg.paths.length];
    const hpScale = Number(this.overrides.hpMult || 1);
    const spdScale = Number(this.overrides.speedMult || 1);
    const maxHp = Math.round(def.hp * hpScale);
    const z = {
      id: this.nextId++,
      type: typeKey,
      name: def.name,
      hp: maxHp,
      maxHp,
      speed: def.speed * spdScale,
      armor: def.armor,
      rewardBp: def.rewardBp,
      townDmg: def.townDmg,
      color: def.color,
      scale: def.scale,
      special: Boolean(def.special),
      isBoss: Boolean(def.isBoss),
      ability: def.ability || null,
      laneIdx,
      segIdx: overrideSeg,
      x: overridePos ? overridePos.x : path[0][0],
      z: overridePos ? overridePos.z : path[0][1],
      pathProgress: 0,
      slowFactor: 1,
      slowUntil: 0,
      freezeUntil: 0,
      burnDps: 0,
      burnUntil: 0,
      stealth: def.ability === 'stealth',
      abilityTimer: 4.5,
      healTimer: 2.0,
      armorPhase: 0,
    };
    this.zombies.push(z);
    if (z.isBoss && !this.bossSpawned) {
      this.bossSpawned = true;
      this.events.push({ type: 'bossEntrance', name: z.name });
    } else if (Math.random() < 0.28) {
      this.events.push({ type: 'groan' });
    }
    return z;
  }

  _damageZombie(z, rawDmg, kind = 'physical') {
    let dmg = rawDmg;
    if (kind === 'arrow' && z.armor > 0) dmg *= 1 - z.armor;
    if (kind === 'electric' && z.armor > 0) dmg *= 1.65; // Electric counters Armored per Section 9.4
    z.hp -= dmg;

    if (z.ability === 'armor_phases') {
      const pct = z.hp / z.maxHp;
      if (pct < 0.66 && z.armorPhase === 0) {
        z.armorPhase = 1;
        z.armor = 0.35;
      } else if (pct < 0.33 && z.armorPhase === 1) {
        z.armorPhase = 2;
        z.armor = 0.1;
      }
    }
  }

  _pickTarget(tower, range) {
    const candidates = this.zombies.filter((z) => {
      if (z.hp <= 0) return false;
      const d = this._dist(tower.x, tower.z, z.x, z.z);
      if (d > range) return false;
      // Night Stalker stealth is revealed by Ice towers or near the town gate
      if (z.stealth && tower.type !== 'ice') {
        const revealedByIce = this.towers.some(
          (ice) => ice.type === 'ice' && this._dist(ice.x, ice.z, z.x, z.z) <= 5.5
        );
        if (!revealedByIce && z.pathProgress < 0.85) return false;
      }
      return true;
    });
    if (candidates.length === 0) return null;

    if (tower.targeting === 'last') {
      return candidates.reduce((a, b) => (b.pathProgress < a.pathProgress ? b : a));
    }
    if (tower.targeting === 'strongest') {
      return candidates.reduce((a, b) => (b.hp > a.hp ? b : a));
    }
    if (tower.targeting === 'closest') {
      return candidates.reduce((a, b) =>
        this._dist(tower.x, tower.z, b.x, b.z) < this._dist(tower.x, tower.z, a.x, a.z) ? b : a
      );
    }
    return candidates.reduce((a, b) => (b.pathProgress > a.pathProgress ? b : a));
  }

  step(dtSec) {
    if (this.status !== 'playing') return;
    const dt = Math.min(0.1, Math.max(0, dtSec));
    this.elapsedSec += dt;

    // 1. Wave Spawning
    if (!this.waveActive) {
      if (this.waveIndex + 1 < this.cfg.waves.length) {
        this.waveCooldown -= dt;
        if (this.waveCooldown <= 0) {
          this.startNextWave(false);
        }
      }
    } else if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const next = this.spawnQueue.shift();
        this._spawnZombie(next.type, next.lane);
        this.spawnTimer = this.spawnQueue[0]?.waitSec ?? 0.5;
      }
    } else if (this.zombies.length === 0) {
      this.waveActive = false;
      this.waveCooldown = 5;
      if (this.waveIndex >= this.cfg.waves.length - 1) {
        this.status = 'victory';
        this.events.push({ type: 'victory' });
        return;
      }
    }

    // 2. Move Zombies + Boss & Healer Abilities
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];

      if (z.burnUntil > this.elapsedSec && z.burnDps > 0) {
        z.hp -= z.burnDps * dt;
      }

      if (z.hp <= 0) {
        this.bp += z.rewardBp;
        if (z.isBoss) this.bossKills += 1;
        else if (z.special) this.specialKills += 1;
        else this.ordinaryKills += 1;
        this.effects.push({ type: 'pop', x: z.x, z: z.z, color: z.color, life: 0.45 });
        this.zombies.splice(i, 1);
        continue;
      }

      // Healer restores nearby zombies
      if (z.type === 'healer') {
        z.healTimer -= dt;
        if (z.healTimer <= 0) {
          z.healTimer = 2.2;
          for (const ally of this.zombies) {
            if (ally.id !== z.id && this._dist(z.x, z.z, ally.x, ally.z) <= 3.2) {
              ally.hp = Math.min(ally.maxHp, ally.hp + 18);
            }
          }
        }
      }

      // Boss special abilities
      if (z.isBoss) {
        z.abilityTimer -= dt;
        if (z.abilityTimer <= 0) {
          z.abilityTimer = z.ability === 'overlord' ? 5.0 : 6.0;
          if (z.ability === 'stun' || (z.ability === 'overlord' && Math.random() < 0.5)) {
            this.towers.forEach((t) => {
              if (this._dist(t.x, t.z, z.x, z.z) <= 5.5) t.stunUntil = this.elapsedSec + 1.8;
            });
            this.effects.push({ type: 'shockwave', x: z.x, z: z.z, life: 0.6, color: '#EF4444' });
          } else if (z.ability === 'toxic') {
            this.towers.forEach((t) => {
              if (this._dist(t.x, t.z, z.x, z.z) <= 5.5) t.toxicSlowUntil = this.elapsedSec + 3.0;
            });
          } else if (z.ability === 'summon' || z.ability === 'overlord') {
            this._spawnZombie('swarm', z.laneIdx, { x: z.x, z: z.z }, z.segIdx);
            this._spawnZombie('swarm', z.laneIdx, { x: z.x, z: z.z }, z.segIdx);
          }
        }
      }

      if (z.freezeUntil > this.elapsedSec) continue;

      const slow = z.slowUntil > this.elapsedSec ? z.slowFactor : 1;
      const moveStep = z.speed * slow * dt;
      const path = this.cfg.paths[z.laneIdx];
      const nextWaypoint = path[Math.min(path.length - 1, z.segIdx + 1)];
      const dx = nextWaypoint[0] - z.x;
      const dz = nextWaypoint[1] - z.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= moveStep) {
        z.x = nextWaypoint[0];
        z.z = nextWaypoint[1];
        if (z.segIdx + 1 >= path.length - 1) {
          // Reached central town gate!
          this.townHp = Math.max(0, this.townHp - z.townDmg);
          this.effects.push({ type: 'townHit', x: 0, z: 0, life: 0.5 });
          this.zombies.splice(i, 1);
          if (this.townHp / this.maxTownHp < 0.3 && !this.alarmPlayed && this.townHp > 0) {
            this.alarmPlayed = true;
            this.events.push({ type: 'alarm' });
          }
          if (this.townHp <= 0) {
            this.status = 'defeat';
            this.events.push({ type: 'defeat' });
            return;
          }
          continue;
        } else {
          z.segIdx += 1;
        }
      } else {
        z.x += (dx / dist) * moveStep;
        z.z += (dz / dist) * moveStep;
      }
      z.pathProgress = (z.segIdx + 1 - Math.min(1, dist / 8)) / (path.length - 1);
    }

    // 3. Towers Attack Automatically
    for (const t of this.towers) {
      if (t.stunUntil > this.elapsedSec) continue;
      const spec = TOWER_DEFS[t.type].levels[t.level - 1];
      const effRate = spec.fireRate * (t.toxicSlowUntil > this.elapsedSec ? 0.65 : 1);
      t.cooldown = Math.max(0, t.cooldown - dt);
      if (t.cooldown > 0) continue;

      const range = spec.range * this.rangeMult;
      const target = this._pickTarget(t, range);
      if (!target) continue;

      t.yaw = Math.atan2(target.x - t.x, target.z - t.z);
      t.cooldown = 1 / effRate;
      const dmg = spec.damage * this.dmgMult;

      if (t.type === 'archer') {
        this.events.push({ type: 'bow' });
        this.projectiles.push({ x: t.x, z: t.z, tx: target.x, tz: target.z, targetId: target.id, color: '#22C55E', speed: 18, dmg, kind: 'arrow', life: 0.5 });
        if (t.level === 3) {
          this.projectiles.push({ x: t.x + 0.2, z: t.z - 0.2, tx: target.x, tz: target.z, targetId: target.id, color: '#86EFAC', speed: 18, dmg: dmg * 0.85, kind: 'arrow', life: 0.5 });
        }
      } else if (t.type === 'cannon') {
        this.events.push({ type: 'cannon' });
        this.projectiles.push({ x: t.x, z: t.z, tx: target.x, tz: target.z, targetId: target.id, color: '#44403C', speed: 12, dmg, splash: spec.splash, shockwave: t.level === 3, kind: 'cannon', life: 0.8 });
      } else if (t.type === 'ice') {
        this.events.push({ type: 'ice' });
        for (const z of this.zombies) {
          if (this._dist(target.x, target.z, z.x, z.z) <= 2.4) {
            this._damageZombie(z, dmg, 'ice');
            z.slowFactor = spec.slow;
            z.slowUntil = this.elapsedSec + 2.5;
            if (spec.freezeSec && Math.random() < 0.35) z.freezeUntil = this.elapsedSec + spec.freezeSec;
          }
        }
        this.effects.push({ type: 'shockwave', x: target.x, z: target.z, life: 0.4, color: '#38BDF8' });
      } else if (t.type === 'flame') {
        this.events.push({ type: 'flame' });
        for (const z of this.zombies) {
          if (this._dist(t.x, t.z, z.x, z.z) <= range) {
            this._damageZombie(z, dmg, 'flame');
            z.burnDps = Math.max(z.burnDps, spec.burnDps);
            z.burnUntil = this.elapsedSec + 3.0;
            if (spec.spreadBurn) {
              this.zombies.forEach((n) => {
                if (this._dist(z.x, z.z, n.x, n.z) <= 2.2) {
                  n.burnDps = Math.max(n.burnDps, spec.burnDps * 0.7);
                  n.burnUntil = this.elapsedSec + 2.5;
                }
              });
            }
          }
        }
        this.effects.push({ type: 'shockwave', x: t.x, z: t.z, life: 0.35, color: '#F97316' });
      } else if (t.type === 'electric') {
        this.events.push({ type: 'zap' });
        const hitIds = new Set();
        let cur = target;
        for (let c = 0; c < spec.chains && cur; c++) {
          hitIds.add(cur.id);
          this._damageZombie(cur, dmg * Math.pow(0.85, c), 'electric');
          this.effects.push({ type: 'lightning', x1: c === 0 ? t.x : cur.x, z1: c === 0 ? t.z : cur.z, x2: cur.x, z2: cur.z, life: 0.2 });
          cur = this.zombies.find((n) => !hitIds.has(n.id) && n.hp > 0 && this._dist(cur.x, cur.z, n.x, n.z) <= 3.8);
        }
      }
    }

    // 4. Advance Projectiles & Visual Effects
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const target = this.zombies.find((z) => z.id === p.targetId);
      const tx = target ? target.x : p.tx;
      const tz = target ? target.z : p.tz;
      const dx = tx - p.x;
      const dz = tz - p.z;
      const d = Math.hypot(dx, dz);
      const step = p.speed * dt;

      if (d <= step || p.life <= 0) {
        if (p.kind === 'cannon') {
          for (const z of this.zombies) {
            if (this._dist(tx, tz, z.x, z.z) <= (p.splash || 2)) {
              this._damageZombie(z, p.dmg, 'cannon');
            }
          }
          this.effects.push({ type: 'shockwave', x: tx, z: tz, life: 0.45, color: p.shockwave ? '#F97316' : '#FACC15' });
        } else if (target) {
          this._damageZombie(target, p.dmg, p.kind);
        }
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
      }
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      this.effects[i].life -= dt;
      if (this.effects[i].life <= 0) this.effects.splice(i, 1);
    }
  }

  getSummary() {
    const won = this.status === 'victory';
    const townHealthPct = Math.round((this.townHp / this.maxTownHp) * 100);
    const stars = !won ? 0 : townHealthPct >= 80 ? 3 : townHealthPct >= 50 ? 2 : 1;
    const score =
      this.ordinaryKills * 10 +
      this.specialKills * 30 +
      this.bossKills * 500 +
      (won ? townHealthPct * 20 : 0) +
      this.earlyWaveCalls * 75;
    return {
      result: won ? 'win' : 'loss',
      won,
      stars,
      score,
      townHealthPct,
      ordinaryKills: this.ordinaryKills,
      specialKills: this.specialKills,
      bossKills: this.bossKills,
      earlyWaveCalls: this.earlyWaveCalls,
      isBoss: this.cfg.isBoss,
    };
  }
}
