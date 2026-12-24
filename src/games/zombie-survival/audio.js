// Hybrid Web Audio API controller combining CC0 Kenney .ogg SFX + double-jump whoosh, medkit heal, hero grunt, zombie groans & night ambience.
// Respects Sound Effects, Music & Vibration toggles cleanly; starts only after user interaction.

import { getSfxUrls } from './sprites.js';

class ZombieAudioEngine {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.loadingBuffers = false;
    this.settings = { soundEffects: true, music: true, vibration: true };
    this.musicTimer = null;
    this.ambienceTimer = null;
    this.musicStep = 0;
    this.isPlayingMusic = false;
  }

  setSettings(next) {
    this.settings = { ...this.settings, ...next };
    if (!this.settings.music) {
      this.stopMusic();
    }
  }

  unlock() {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!this.ctx) {
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.preloadSfxBuffers();
    return this.ctx;
  }

  preloadSfxBuffers() {
    if (this.loadingBuffers || !this.ctx || typeof fetch !== 'function') return;
    this.loadingBuffers = true;
    const urls = getSfxUrls();
    for (const [key, url] of Object.entries(urls)) {
      if (!url) continue;
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) this.buffers.set(key, decoded);
        })
        .catch(() => {});
    }
  }

  playSample(key, gainVal = 0.24, rate = 1.0) {
    if (!this.settings.soundEffects) return false;
    const ctx = this.ctx;
    const buf = this.buffers.get(key);
    if (!ctx || ctx.state !== 'running' || !buf) return false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = gainVal;
      src.connect(g);
      g.connect(ctx.destination);
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  vibrate(ms = 14) {
    if (!this.settings.vibration) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {
      // ignore
    }
  }

  playTone({ freq = 220, freqEnd = 160, duration = 0.1, type = 'triangle', gain = 0.08 } = {}) {
    if (!this.settings.soundEffects) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
      }
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {
      // ignore
    }
  }

  playWhoosh() {
    if (!this.settings.soundEffects) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * 0.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(1400, now + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    } catch {
      this.playTone({ freq: 340, freqEnd: 680, duration: 0.15, type: 'sine', gain: 0.07 });
    }
  }

  playTap() {
    this.unlock();
    if (!this.playSample('select', 0.22, 1.05)) {
      this.playTone({ freq: 520, freqEnd: 620, duration: 0.05, type: 'sine', gain: 0.05 });
    }
  }

  playJump() {
    if (!this.playSample('jump', 0.22, 1.02)) {
      this.playTone({ freq: 240, freqEnd: 460, duration: 0.11, type: 'triangle', gain: 0.075 });
    }
  }

  playDoubleJump() {
    this.vibrate(12);
    this.playWhoosh();
    this.playSample('jump', 0.18, 1.24);
  }

  playLand() {
    if (!this.playSample('bump', 0.14, 0.85)) {
      this.playTone({ freq: 120, freqEnd: 60, duration: 0.06, type: 'sine', gain: 0.055 });
    }
  }

  playFootstep() {
    if (!this.settings.soundEffects) return;
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone({ freq: 105 * jitter, freqEnd: 72, duration: 0.032, type: 'triangle', gain: 0.022 });
  }

  playPickupLantern() {
    if (!this.playSample('coin', 0.24, 1.06)) {
      this.playTone({ freq: 580, freqEnd: 880, duration: 0.1, type: 'sine', gain: 0.06 });
    }
  }

  playMedkit() {
    this.vibrate(16);
    if (!this.playSample('magic', 0.26, 1.18)) {
      this.playTone({ freq: 523.25, freqEnd: 783.99, duration: 0.18, type: 'sine', gain: 0.075 });
    }
  }

  playPickupPower() {
    this.vibrate(18);
    if (!this.playSample('magic', 0.28, 1.0)) {
      this.playTone({ freq: 440, freqEnd: 880, duration: 0.18, type: 'triangle', gain: 0.07 });
    }
  }

  playCrumble() {
    this.vibrate(12);
    if (!this.playSample('disappear', 0.22, 0.9)) {
      this.playTone({ freq: 140, freqEnd: 70, duration: 0.14, type: 'sawtooth', gain: 0.04 });
    }
  }

  playLever() {
    this.vibrate(18);
    if (!this.playSample('select', 0.28, 0.82)) {
      this.playTone({ freq: 380, freqEnd: 590, duration: 0.12, type: 'square', gain: 0.05 });
    }
  }

  playGate() {
    this.vibrate(20);
    if (!this.playSample('bump', 0.26, 0.65)) {
      this.playTone({ freq: 160, freqEnd: 240, duration: 0.22, type: 'sawtooth', gain: 0.045 });
    }
  }

  playShieldBreak() {
    this.vibrate(30);
    if (!this.playSample('bump', 0.26, 1.18)) {
      this.playTone({ freq: 360, freqEnd: 150, duration: 0.16, type: 'triangle', gain: 0.065 });
    }
  }

  playHitGrunt(zombieKind = '') {
    this.vibrate(32);
    if (!this.playSample('hurt', 0.26, 1.02)) {
      this.playTone({ freq: 210, freqEnd: 105, duration: 0.15, type: 'sawtooth', gain: 0.07 });
    }
    // Short hero grunt
    this.playTone({ freq: 155, freqEnd: 92, duration: 0.11, type: 'triangle', gain: 0.06 });
    if (zombieKind) {
      this.playGroan(0.75, zombieKind);
    }
  }

  playGroan(proximity = 0.4, kind = 'walker') {
    if (!this.settings.soundEffects) return;
    const vol = Math.max(0.02, Math.min(0.065, 0.02 + proximity * 0.045));
    const pitchMap = {
      walker: 78,
      crawler: 112,
      runner: 98,
      tall: 62,
      brute: 48,
      leaper: 106,
      spitter: 92,
      screamer: 145,
      armoured: 54,
      stalker: 88,
      giant: 42,
    };
    const base = (pitchMap[kind] || 78) + Math.random() * 14;
    this.playTone({ freq: base, freqEnd: base * 0.72, duration: 0.34, type: 'sawtooth', gain: vol });
  }

  playHeartbeat(proximity = 0.5) {
    if (!this.settings.soundEffects) return;
    const vol = Math.max(0.025, Math.min(0.07, 0.025 + proximity * 0.045));
    this.playTone({ freq: 68, freqEnd: 48, duration: 0.08, type: 'sine', gain: vol });
  }

  playTick() {
    this.playTone({ freq: 700, freqEnd: 660, duration: 0.04, type: 'sine', gain: 0.04 });
  }

  playCaught() {
    this.vibrate(42);
    if (!this.playSample('hurt', 0.3, 0.85)) {
      this.playTone({ freq: 240, freqEnd: 95, duration: 0.28, type: 'sawtooth', gain: 0.075 });
    }
  }

  playWin() {
    this.vibrate(28);
    if (!this.playSample('magic', 0.3, 1.12)) {
      this.playTone({ freq: 523.25, freqEnd: 783.99, duration: 0.22, type: 'triangle', gain: 0.08 });
    }
  }

  startMusic() {
    if (!this.settings.music || this.isPlayingMusic) return;
    const ctx = this.unlock();
    if (!ctx) return;
    this.isPlayingMusic = true;
    const notes = [110.0, 130.81, 123.47, 98.0, 110.0, 146.83, 130.81, 98.0];
    this.musicTimer = setInterval(() => {
      if (!this.settings.music || !this.ctx || this.ctx.state !== 'running') return;
      const f = notes[this.musicStep % notes.length];
      this.musicStep += 1;
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.022, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.44);
      } catch {
        // ignore
      }
    }, 520);

    this.ambienceTimer = setInterval(() => {
      if (!this.settings.music || !this.ctx || this.ctx.state !== 'running') return;
      if (Math.random() > 0.6) return;
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(3400 + Math.random() * 400, now);
        g.gain.setValueAtTime(0.005, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.07);
      } catch {
        // ignore
      }
    }, 1800);
  }

  stopMusic() {
    this.isPlayingMusic = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ambienceTimer) {
      clearInterval(this.ambienceTimer);
      this.ambienceTimer = null;
    }
  }

  stopAll() {
    this.stopMusic();
    try {
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  dispose() {
    this.stopMusic();
    try {
      if (this.ctx) {
        this.ctx.close().catch(() => {});
        this.ctx = null;
      }
    } catch {
      this.ctx = null;
    }
  }
}

export const zombieAudio = new ZombieAudioEngine();
