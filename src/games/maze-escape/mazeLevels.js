export const MAZE_THEMES = [
  { id: 'school', name: 'Old School', wallHex: 0x9a3412, floorHex: 0xfef3c7, bgHex: 0x0f172a, fogHex: 0x0f172a, footstep: 'stone', reward: 0.2 },
  { id: 'hospital', name: 'Hospital Corridors', wallHex: 0xcbd5e1, floorHex: 0xe0f2fe, bgHex: 0x0c192c, fogHex: 0x0c192c, footstep: 'stone', reward: 0.25 },
  { id: 'sewer', name: 'Sewer Tunnels', wallHex: 0x334155, floorHex: 0x1e293b, bgHex: 0x020617, fogHex: 0x051b1f, footstep: 'water', reward: 0.35 },
  { id: 'forest', name: 'Forest Hedge', wallHex: 0x166534, floorHex: 0x14532d, bgHex: 0x05140c, fogHex: 0x071d12, footstep: 'stone', reward: 0.4 },
  { id: 'lab', name: 'Research Lab', wallHex: 0x1d4ed8, floorHex: 0x1e293b, bgHex: 0x090f24, fogHex: 0x0f172a, footstep: 'stone', reward: 0.5 },
];

export const MAZE_ITEMS = {
  battery: { id: 'battery', label: 'Flashlight+', desc: 'Wide bright beam for 10s' },
  shoes: { id: 'shoes', label: 'Speed Shoes', desc: 'Fast dash + full stamina for 6s' },
  smoke: { id: 'smoke', label: 'Smoke Bomb', desc: 'Hides you from zombies for 5s' },
  noise: { id: 'noise', label: 'Noise Maker', desc: 'Lures zombies away from you' },
  freeze: { id: 'freeze', label: 'Freeze Trap', desc: 'Freezes nearby zombies for 5s' },
  medkit: { id: 'medkit', label: 'Medkit', desc: 'Extra hit shield against zombie catch' },
  scroll: { id: 'scroll', label: 'Map Scroll', desc: 'Reveals full exit & key minimap' },
};

const LEVEL_NAMES = {
  1: 'Hallway One Key',
  2: 'Night Patrol',
  3: 'Sprint Corridor',
  4: 'Smoke & Shadow',
  5: 'Power Restoration',
  6: 'The Chaser',
  7: 'Twin Locks',
  8: 'Pressure Plates',
  9: 'Silent Listener',
  10: 'Warden Escape',
  15: 'Rising Tide Tunnel',
  20: 'Hedge Warden',
  25: 'Reactor Blackout',
  30: 'Final Omega Escape',
};

function makeRng(seedStr) {
  let s = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    s ^= seedStr.charCodeAt(i);
    s = Math.imul(s, 16777619);
  }
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Validates that from `start`, the player can collect all keys & switches (which unlock doors)
 * and reach `exit` without getting trapped by walls.
 */
export function validateMazeSolvable(grid, width, height, start, keys, switches, exit) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // Phase 1: check start -> every key/switch + exit treating locked doors as passable once keys exist,
  // using iterative unlock BFS: collect reachable keys/switches, unlock doors, repeat!
  let keysFound = new Set();
  let switchesFound = new Set();
  let unlockedDoors = false;
  let progress = true;
  let exitReached = false;

  while (progress) {
    progress = false;
    const vis = new Uint8Array(width * height);
    const q = [[start.x, start.z]];
    vis[start.z * width + start.x] = 1;

    while (q.length > 0) {
      const [cx, cz] = q.shift();
      if (cx === exit.x && cz === exit.z) exitReached = true;

      for (const k of keys) {
        if (k.x === cx && k.z === cz && !keysFound.has(k.id)) {
          keysFound.add(k.id);
          progress = true;
        }
      }
      for (const sw of switches) {
        if (sw.x === cx && sw.z === cz && !switchesFound.has(sw.id)) {
          switchesFound.add(sw.id);
          progress = true;
        }
      }

      for (const [dx, dz] of dirs) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
        const idx = nz * width + nx;
        if (vis[idx]) continue;
        const cell = grid[idx];
        if (cell === 1) continue; // Solid wall
        if (cell === 2 && keysFound.size < keys.length) continue; // Locked door blocks until keys gathered
        if (cell === 3 && switchesFound.size < switches.length) continue; // Power gate blocks until switches active
        vis[idx] = 1;
        q.push([nx, nz]);
      }
    }

    if (!unlockedDoors && keysFound.size >= keys.length && switchesFound.size >= switches.length) {
      unlockedDoors = true;
      progress = true;
    }
  }

  return exitReached && keysFound.size === keys.length && switchesFound.size === switches.length;
}

export function buildMazeLevel(levelNum = 1, { mode = 'standard', endlessFloor = 1, seed = '' } = {}) {
  const isEndless = mode === 'endless';
  const effectiveNum = isEndless ? endlessFloor + 5 : Math.min(30, Math.max(1, Math.floor(Number(levelNum || 1))));
  const themeIdx = isEndless ? (endlessFloor - 1) % 5 : Math.min(4, Math.floor((effectiveNum - 1) / 6));
  const theme = MAZE_THEMES[themeIdx];

  // Grid size (always odd dimensions for clean wall/corridor carving)
  const size = effectiveNum === 1 ? 9 : effectiveNum <= 6 ? 11 : effectiveNum <= 18 ? 13 : 15;
  const rng = makeRng(`maze_${effectiveNum}_${mode}_${seed}`);

  // 0 = floor, 1 = wall, 2 = locked door (near exit), 3 = power switch gate
  const grid = new Uint8Array(size * size).fill(1);

  // Carve guaranteed solvable spanning tree + extra loops so stealth routes exist!
  const carve = (x, z) => {
    grid[z * size + x] = 0;
    const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]].sort(() => rng() - 0.5);
    for (const [dx, dz] of dirs) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx > 0 && nx < size - 1 && nz > 0 && nz < size - 1 && grid[nz * size + nx] === 1) {
        grid[(z + dz / 2) * size + (x + dx / 2)] = 0;
        carve(nx, nz);
      }
    }
  };
  carve(1, 1);

  // Open extra shortcut loops (~12% of interior walls) so chasers can be evaded cleanly
  for (let z = 2; z < size - 2; z++) {
    for (let x = 2; x < size - 2; x++) {
      if (grid[z * size + x] === 1 && (x % 2 !== z % 2) && rng() < 0.16) {
        grid[z * size + x] = 0;
      }
    }
  }

  const start = { x: 1, z: 1 };
  const exit = { x: size - 2, z: size - 2 };
  grid[start.z * size + start.x] = 0;
  grid[exit.z * size + exit.x] = 0;

  // Gather all floor cells away from spawn/exit for placing keys, items, files, hazards, enemies
  const floorCells = [];
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) {
      if (grid[z * size + x] === 0 && (x !== start.x || z !== start.z) && (x !== exit.x || z !== exit.z)) {
        floorCells.push({ x, z });
      }
    }
  }
  const pickFreeCell = (minDistFromStart = 2) => {
    const candidates = floorCells.filter(
      (c) => Math.abs(c.x - start.x) + Math.abs(c.z - start.z) >= minDistFromStart
    );
    const list = candidates.length > 0 ? candidates : floorCells;
    const idx = Math.floor(rng() * list.length);
    const cell = list[idx];
    const removeAt = floorCells.indexOf(cell);
    if (removeAt >= 0) floorCells.splice(removeAt, 1);
    return cell;
  };

  const keysNeeded = effectiveNum >= 7 && !isEndless ? 2 : 1;
  const keys = [];
  for (let i = 0; i < keysNeeded; i++) {
    const c = pickFreeCell(3);
    keys.push({ id: `k_${i + 1}`, x: c.x, z: c.z, collected: false });
  }

  const isSpecial = !isEndless && effectiveNum % 5 === 0;
  const switches = [];
  if (effectiveNum === 5 || effectiveNum === 10 || isSpecial) {
    const swCount = effectiveNum >= 15 ? 2 : 1;
    for (let i = 0; i < swCount; i++) {
      const c = pickFreeCell(3);
      switches.push({ id: `sw_${i + 1}`, x: c.x, z: c.z, active: false });
    }
  }

  // Hidden secret files (2 files per level for Star 2)
  const files = [0, 1].map((i) => {
    const c = pickFreeCell(3);
    return { id: `file_${i + 1}`, x: c.x, z: c.z, collected: false };
  });

  // Items along routes
  const itemPool = ['battery', 'shoes', 'smoke', 'noise', 'freeze', 'medkit', 'scroll'];
  const items = [];
  const itemCount = effectiveNum === 1 ? 1 : effectiveNum === 4 ? 2 : 2;
  for (let i = 0; i < itemCount; i++) {
    const c = pickFreeCell(2);
    const type = effectiveNum === 4 && i === 0 ? 'smoke' : effectiveNum === 9 && i === 0 ? 'noise' : itemPool[Math.floor(rng() * itemPool.length)];
    items.push({ id: `it_${i + 1}`, type, x: c.x, z: c.z, collected: false });
  }

  // Hazards: spikes & pressure plates (from level 8+)
  const spikes = [];
  if (effectiveNum >= 8) {
    for (let i = 0; i < Math.min(4, Math.floor(effectiveNum / 4)); i++) {
      const c = pickFreeCell(3);
      spikes.push({ id: `sp_${i + 1}`, x: c.x, z: c.z, phaseOffset: i * 1.3 });
    }
  }

  // Checkpoint for long levels (size >= 13)
  const checkpoint = size >= 13 ? pickFreeCell(Math.floor(size / 2)) : null;

  // Enemies (Section 12F progressive introduction)
  const enemies = [];
  const pushEnemy = (type) => {
    const c = pickFreeCell(4);
    enemies.push({
      id: `en_${enemies.length + 1}`,
      type,
      x: c.x,
      z: c.z,
      homeX: c.x,
      homeZ: c.z,
    });
  };

  if (effectiveNum === 1) {
    pushEnemy('wanderer');
  } else {
    const eCount = Math.min(6, 1 + Math.floor(effectiveNum / 4));
    for (let i = 0; i < eCount; i++) {
      let type = 'wanderer';
      if (effectiveNum >= 6 && i === 0) type = 'chaser';
      else if (effectiveNum >= 9 && i === 1) type = 'listener';
      else if (effectiveNum >= 12 && i === 2) type = 'sleeper';
      else if (effectiveNum >= 16 && i === 3) type = 'runner';
      pushEnemy(type);
    }
    if (effectiveNum % 10 === 0 && !isEndless) {
      pushEnemy('warden');
    }
  }

  // Validate reachability via code BFS (fallback clears blocking interior doors if ever needed)
  const solvable = validateMazeSolvable(grid, size, size, start, keys, switches, exit);
  if (!solvable) {
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] === 2 || grid[i] === 3) grid[i] = 0;
    }
  }

  const targetTimeSec = 35 + size * 3;
  const rewardDiamonds = isEndless ? 0 : theme.reward;

  return {
    level: isEndless ? endlessFloor : effectiveNum,
    mode,
    name: isEndless ? `Endless Floor ${endlessFloor}` : LEVEL_NAMES[effectiveNum] || `${theme.name} ${effectiveNum}`,
    theme,
    size,
    grid,
    start,
    exit,
    keys,
    switches,
    files,
    items,
    spikes,
    checkpoint,
    enemies,
    guided: effectiveNum === 1 && !isEndless,
    isSpecial,
    targetTimeSec,
    rewardDiamonds,
    solvable: validateMazeSolvable(grid, size, size, start, keys, switches, exit),
  };
}
