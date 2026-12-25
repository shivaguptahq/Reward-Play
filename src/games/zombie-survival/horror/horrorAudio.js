// Phase 2 Audio Manager:
// - Cleaned .mp3 copies (reliable MIME across Chrome, Safari, Telegram WebView)
// - bg_music.mp3 loops seamlessly at 0.25 without restarting on retry/level change
// - SFX play at 0.6..0.9 once per event, overlapping cleanly
// - Subtle procedural Web Audio horror ambience (wind + occasional distant groan)
// - Persistent Music and SFX toggles saved in localStorage

import { getHorrorAudioUrl } from './horrorAssets.js';

const STORAGE_KEY = 'rp_zs_horror_audio_v1';

class HorrorAudioManager {
  constructor() {
    this.ctx = null;
    this.musicEl = null;
    this.sfxBuffers = new Map();
    this.loading = false;
    this.ambienceNode = null;
    this.ambienceGain = null;
    this.groanTimer = null;
    this.isPaused = false;
    this.settings = this.loadSettings();
  }

  loadSettings() {
    try {
      if (typeof localStorage === 'undefined') return { music: true, sfx: true };
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { music: true, sfx: true };
      const parsed = JSON.parse(raw);
      return {
        music: parsed?.music !== false,
        sfx: parsed?.sfx !== false,
      };
    } catch {
      return { music: true, sfx: true };
    }
  }

  saveSettings() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      }
    } catch {
      // ignore
    }
  }

  setMusicEnabled(enabled) {
    this.settings.music = Boolean(enabled);
    this.saveSettings();
    if (!this.settings.music) {
      this.pauseMusic();
      this.stopAmbience();
    } else if (!this.isPaused) {
      this.startMusic();
      this.startAmbience();
    }
  }

  setSfxEnabled(enabled) {
    this.settings.sfx = Boolean(enabled);
    this.saveSettings();
  }

  unlock() {
    if (typeof window === 'undefined') return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx && !this.ctx) this.ctx = new Ctx();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.preloadSfx();
  }

  preloadSfx() {
    if (this.loading || !this.ctx || typeof fetch !== 'function') return;
    this.loading = true;
    const sfxFiles = [
      'btn_click.mp3',
      'double_jump.mp3',
      'explosion.mp3',
      'powerup.mp3',
      'zombie_damage.mp3',
    ];
    for (const file of sfxFiles) {
      const url = getHorrorAudioUrl(file);
      if (!url) continue;
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) this.sfxBuffers.set(file, decoded);
        })
        .catch(() => {});
    }
  }

  startMusic() {
    this.isPaused = false;
    if (!this.settings.music || typeof Audio === 'undefined') return;
    const url = getHorrorAudioUrl('bg_music.mp3');
    if (!url) return;
    if (!this.musicEl) {
      this.musicEl = new Audio(url);
      this.musicEl.loop = true;
      this.musicEl.volume = 0.25;
      this.musicEl.preload = 'auto';
    }
    if (this.musicEl.paused) {
      this.musicEl.play().catch(() => {});
    }
    this.startAmbience();
  }

  pauseMusic() {
    this.isPaused = true;
    if (this.musicEl && !this.musicEl.paused) {
      this.musicEl.pause();
    }
    this.stopAmbience();
  }

  startAmbience() {
    if (!this.settings.music || !this.ctx || this.ambienceNode) return;
    try {
      const bufferSize = this.ctx.sampleRate * 3;
      const noiseBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.2;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 260;
      filter.Q.value = 0.7;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.045;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();

      this.ambienceNode = src;
      this.ambienceGain = gain;

      // Occasional distant horror groan
      if (!this.groanTimer) {
        this.groanTimer = setInterval(() => {
          if (this.isPaused || !this.settings.music || !this.ctx || this.ctx.state !== 'running') return;
          if (Math.random() < 0.45) this.playDistantGroan();
        }, 11500);
      }
    } catch {
      // ignore WebAudio failures
    }
  }

  stopAmbience() {
    if (this.ambienceNode) {
      try {
        this.ambienceNode.stop();
        this.ambienceNode.disconnect();
      } catch {
        // ignore
      }
      this.ambienceNode = null;
      this.ambienceGain = null;
    }
    if (this.groanTimer) {
      clearInterval(this.groanTimer);
      this.groanTimer = null;
    }
  }

  playDistantGroan() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(92 + Math.random() * 18, now);
      osc.frequency.exponentialRampToValueAtTime(54, now + 1.45);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.022, now + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 1.6);
    } catch {
      // ignore
    }
  }

  playSfx(fileName, volume = 0.75) {
    if (!this.settings.sfx || !this.ctx || this.ctx.state !== 'running') return false;
    const buf = this.sfxBuffers.get(fileName);
    if (!buf) return false;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.value = Math.max(0.6, Math.min(0.9, volume));
      src.connect(g);
      g.connect(this.ctx.destination);
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  playAttackSwing() {
    if (!this.settings.sfx || !this.ctx || this.ctx.state !== 'running') return false;
    try {
      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.14);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980, now);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.14);
      filter.Q.value = 1.4;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.01, now + 0.14);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.ctx.destination);
      src.start(now);
      return true;
    } catch {
      return false;
    }
  }

  playClick() {
    return this.playSfx('btn_click.mp3', 0.65);
  }
  playDoubleJump() {
    return this.playSfx('double_jump.mp3', 0.78);
  }
  playExplosion() {
    return this.playSfx('explosion.mp3', 0.9);
  }
  playPowerup() {
    return this.playSfx('powerup.mp3', 0.78);
  }
  playZombieDamage() {
    return this.playSfx('zombie_damage.mp3', 0.88);
  }

  dispose() {
    this.pauseMusic();
    if (this.musicEl) {
      this.musicEl.src = '';
      this.musicEl = null;
    }
  }
}

export const horrorAudio = new HorrorAudioManager();
