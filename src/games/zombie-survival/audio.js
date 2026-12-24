// Web Audio API sound & music controller for Zombie Survival.
// Zero commercial audio files; starts only after user interaction; stops immediately on pause/hidden/exit.

class ZombieAudioEngine {
  constructor() {
    this.ctx = null;
    this.settings = { soundEffects: true, music: true, vibration: true };
    this.musicTimer = null;
    this.musicStep = 0;
    this.ambienceTimer = null;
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
    return this.ctx;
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
      // ignore WebAudio errors
    }
  }

  playTap() {
    this.unlock();
    this.playTone({ freq: 520, freqEnd: 620, duration: 0.055, type: 'sine', gain: 0.05 });
  }

  playJump() {
    this.playTone({ freq: 240, freqEnd: 460, duration: 0.11, type: 'triangle', gain: 0.075 });
  }

  playLand() {
    this.playTone({ freq: 130, freqEnd: 65, duration: 0.07, type: 'sine', gain: 0.065 });
  }

  playFootstep() {
    this.playTone({ freq: 110, freqEnd: 80, duration: 0.035, type: 'triangle', gain: 0.025 });
  }

  playLever() {
    this.vibrate(18);
    this.playTone({ freq: 380, freqEnd: 590, duration: 0.12, type: 'square', gain: 0.05 });
  }

  playGate() {
    this.vibrate(20);
    this.playTone({ freq: 160, freqEnd: 240, duration: 0.22, type: 'sawtooth', gain: 0.045 });
  }

  playTick() {
    this.playTone({ freq: 680, freqEnd: 640, duration: 0.04, type: 'sine', gain: 0.04 });
  }

  playCaught() {
    this.vibrate(40);
    this.playTone({ freq: 240, freqEnd: 95, duration: 0.28, type: 'sawtooth', gain: 0.075 });
  }

  playWin() {
    this.vibrate(28);
    this.playTone({ freq: 523.25, freqEnd: 783.99, duration: 0.22, type: 'triangle', gain: 0.08 });
  }

  startMusic() {
    if (!this.settings.music || this.isPlayingMusic) return;
    const ctx = this.unlock();
    if (!ctx) return;
    this.isPlayingMusic = true;
    const notes = [146.83, 174.61, 164.81, 130.81, 146.83, 196, 174.61, 130.81];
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
        g.gain.setValueAtTime(0.025, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      } catch {
        // ignore
      }
    }, 460);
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
