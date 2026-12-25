import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PLAYER_MAX_HP,
  PLAYER_INVULN_SEC,
  PLAYER_ATTACK_DAMAGE,
  BOMB_FUSE_SEC,
  BOMB_AIM_TIME_SCALE,
  BOMB_BLAST_RADIUS_SCREEN_PCT,
  BOMB_KILL_ALL_ON_SCREEN_IF_ANY_HIT,
  BOMB_BOSS_DAMAGE_PCT,
  HORROR_ZOMBIE_TYPES,
  BG_FILE_MAP,
  getZombieMaxHp,
  getZombieHitsToKill,
} from '../src/games/zombie-survival/horror/horrorConfig.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSET_DIR = path.join(ROOT, 'src', 'assets', 'zombie_survival');
const CLEAN_DIR = path.join(ASSET_DIR, 'cleaned');

// 1. Core balance & hit-based zombie HP constants
assert.equal(PLAYER_MAX_HP, 100);
assert.equal(PLAYER_INVULN_SEC, 0.8);
assert.equal(PLAYER_ATTACK_DAMAGE, 25);

assert.equal(BOMB_FUSE_SEC, 1.75);
assert.equal(BOMB_AIM_TIME_SCALE, 0.6);
assert.equal(BOMB_BLAST_RADIUS_SCREEN_PCT, 0.22);
assert.equal(BOMB_KILL_ALL_ON_SCREEN_IF_ANY_HIT, true);
assert.equal(BOMB_BOSS_DAMAGE_PCT, 0.2);

assert.equal(HORROR_ZOMBIE_TYPES.lvl1.baseHpHits, 2);
assert.equal(HORROR_ZOMBIE_TYPES.lvl2.baseHpHits, 4);
assert.equal(HORROR_ZOMBIE_TYPES.lvl3.baseHpHits, 7);

assert.equal(getZombieMaxHp('lvl1'), 50);
assert.equal(getZombieMaxHp('lvl2'), 100);
assert.equal(getZombieMaxHp('lvl3'), 175);

assert.equal(getZombieHitsToKill('lvl1'), 2);
assert.equal(getZombieHitsToKill('lvl2'), 4);
assert.equal(getZombieHitsToKill('lvl3'), 7);

// Scaling multiplier still rounds cleanly into hit counts
assert.equal(getZombieMaxHp('lvl1', 1.5), 75);
assert.equal(getZombieHitsToKill('lvl1', 1.5), 3);

// 2. Verify all 20 cleaned hero frames exist and are non-empty
const states = ['idle', 'walk', 'run', 'jump'];
for (const s of states) {
  for (let i = 0; i < 5; i++) {
    const filePath = path.join(CLEAN_DIR, 'hero', `hero_${s}_${i}.png`);
    assert.ok(fs.existsSync(filePath), `Missing hero frame: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 500, `Hero frame too small: ${filePath}`);
  }
}

// 3. Verify 3 full zombie PNGs + 9 layered PNGs exist
for (const id of ['lvl1', 'lvl2', 'lvl3']) {
  for (const suffix of ['', '_legs', '_body', '_arm']) {
    const filePath = path.join(CLEAN_DIR, 'zombies', `zombie_${id}${suffix}.png`);
    assert.ok(fs.existsSync(filePath), `Missing zombie asset: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 500, `Zombie asset too small: ${filePath}`);
  }
}

// 4. Verify bomb + 14 blast animation frames exist
const bombPath = path.join(CLEAN_DIR, 'bomb.png');
assert.ok(fs.existsSync(bombPath), `Missing bomb asset: ${bombPath}`);
assert.ok(fs.statSync(bombPath).size > 1000, `Bomb asset too small: ${bombPath}`);

for (let i = 0; i < 14; i++) {
  const name = `blast_${String(i).padStart(2, '0')}.png`;
  const filePath = path.join(CLEAN_DIR, 'blast', name);
  assert.ok(fs.existsSync(filePath), `Missing blast frame: ${filePath}`);
  assert.ok(fs.statSync(filePath).size > 500, `Blast frame too small: ${filePath}`);
}

// 5. Verify all 5 original background JPEGs exist
for (const [key, fileName] of Object.entries(BG_FILE_MAP)) {
  const filePath = path.join(ASSET_DIR, fileName);
  assert.ok(fs.existsSync(filePath), `Missing ${key}: ${filePath}`);
  assert.ok(fs.statSync(filePath).size > 10000, `BG too small: ${filePath}`);
}

// 6. Verify all 6 converted .mp3 audio files exist
const expectedMp3 = [
  'bg_music.mp3',
  'btn_click.mp3',
  'double_jump.mp3',
  'explosion.mp3',
  'powerup.mp3',
  'zombie_damage.mp3',
];
for (const fileName of expectedMp3) {
  const filePath = path.join(CLEAN_DIR, 'audio', fileName);
  assert.ok(fs.existsSync(filePath), `Missing mp3: ${filePath}`);
  assert.ok(fs.statSync(filePath).size > 5000, `MP3 too small: ${filePath}`);
}

console.log('PASS zombie-horror-phase1 (config, hit-based HP, 20 hero frames, 12 zombie PNGs, bomb, 14 blast frames, 5 BGs, 6 MP3s)');
