// Lightweight synthesized Web Audio engine for Car Clash (original, zero external assets).
export class CarClashAudio {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.musicEnabled = true;
    this.engineOsc = null;
    this.engineGain = null;
    this.screechGain = null;
    this.screechSrc = null;
    this.musicTimer = 0;
    this.musicStep = 0;
    this.muted = false;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._initContinuous();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _initContinuous() {
    if (!this.ctx) return;
    // Looped engine oscillator
    const eng = this.ctx.createOscillator();
    const engFilter = this.ctx.createBiquadFilter();
    const engGain = this.ctx.createGain();
    eng.type = 'sawtooth';
    eng.frequency.value = 68;
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 260;
    engGain.gain.value = 0;
    eng.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(this.ctx.destination);
    eng.start();
    this.engineOsc = eng;
    this.engineGain = engGain;

    // White noise buffer for tyre screech
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 3.2;
    const sg = this.ctx.createGain();
    sg.gain.value = 0;
    noise.connect(bp);
    bp.connect(sg);
    sg.connect(this.ctx.destination);
    noise.start();
    this.screechSrc = noise;
    this.screechGain = sg;
  }

  setSettings({ sound, music }) {
    this.soundEnabled = sound !== false;
    this.musicEnabled = music !== false;
    if (!this.soundEnabled && this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.screechGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    if (!this.musicEnabled) this.stopMusicLoop();
  }

  updateContinuous({ active, speedRatio = 1, slipAmount = 0 }) {
    if (!this.ctx || !this.engineGain || !this.screechGain) return;
    const t = this.ctx.currentTime;
    if (!active || this.muted || !this.soundEnabled) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.06);
      this.screechGain.gain.setTargetAtTime(0, t, 0.06);
      return;
    }
    const clampedSpeed = Math.max(0.4, Math.min(1.6, speedRatio));
    this.engineOsc.frequency.setTargetAtTime(56 + clampedSpeed * 58, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.035, t, 0.08);

    const sVol = slipAmount > 0.2 ? Math.min(0.055, (slipAmount - 0.18) * 0.08) : 0;
    this.screechGain.gain.setTargetAtTime(sVol, t, 0.05);
  }

  startMusicLoop() {
    if (!this.musicEnabled || this.musicTimer || !this.ctx) return;
    const notes = [110, 110, 130.8, 110, 146.8, 110, 130.8, 98];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.muted || !this.musicEnabled || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = notes[this.musicStep % notes.length];
      g.gain.setValueAtTime(0.018, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
      this.musicStep += 1;
    }, 340);
  }

  stopMusicLoop() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = 0;
    }
  }

  pauseAll() {
    this.muted = true;
    this.stopMusicLoop();
    if (this.ctx && this.engineGain && this.screechGain) {
      const t = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(0, t, 0.03);
      this.screechGain.gain.setTargetAtTime(0, t, 0.03);
    }
  }

  resumeAll() {
    this.muted = false;
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playClick() {
    if (!this.ctx || !this.soundEnabled || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(620, t);
    o.frequency.exponentialRampToValueAtTime(340, t + 0.06);
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.08);
  }

  playDiamondSpawn() {
    if (!this.ctx || !this.soundEnabled || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(740, t);
    o.frequency.exponentialRampToValueAtTime(1120, t + 0.12);
    g.gain.setValueAtTime(0.04, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.2);
  }

  playDiamondPickup() {
    if (!this.ctx || !this.soundEnabled || this.muted) return;
    const t = this.ctx.currentTime;
    [880, 1320].forEach((freq, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t + i * 0.055);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.055 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.055 + 0.2);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t + i * 0.055);
      o.stop(t + i * 0.055 + 0.22);
    });
  }

  playBoostReady() {
    if (!this.ctx || !this.soundEnabled || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(880, t + 0.14);
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.24);
  }

  playBoost() {
    if (!this.ctx || !this.soundEnabled || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(520, t + 0.18);
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.26);
  }

  playCrash(isPlayer) {
    if (!this.ctx || !this.soundEnabled || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(isPlayer ? 140 : 190, t);
    o.frequency.exponentialRampToValueAtTime(36, t + (isPlayer ? 0.35 : 0.18));
    g.gain.setValueAtTime(isPlayer ? 0.14 : 0.04, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (isPlayer ? 0.38 : 0.2));
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t);
    o.stop(t + (isPlayer ? 0.4 : 0.22));
  }

  playGameOver() {
    if (!this.ctx || !this.soundEnabled || this.muted) return;
    const t = this.ctx.currentTime;
    [320, 240, 175].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.07, t + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.14 + 0.22);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t + i * 0.14);
      o.stop(t + i * 0.14 + 0.24);
    });
  }

  dispose() {
    this.stopMusicLoop();
    try { this.engineOsc?.stop(); } catch { /* ignore */ }
    try { this.screechSrc?.stop(); } catch { /* ignore */ }
    try { this.ctx?.close(); } catch { /* ignore */ }
    this.ctx = null;
  }
}
