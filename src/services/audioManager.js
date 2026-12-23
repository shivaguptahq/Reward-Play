/**
 * Shared Procedural Audio & Haptics Manager for Reward Play.
 * Uses pure Web Audio API synthesis (100% original audio, zero external commercial files).
 * Respects separate Music, Effects, and Vibration switches saved per user,
 * automatically stops/mutes during ads and background tab visibility changes,
 * ducks background music during important effects, and varies pitch slightly.
 */

const PREF_STORAGE_KEY = 'rp_audio_prefs_v1';

export const SOUND_ASSET_CREDITS = [
  { id: 'shared_ui', name: 'UI Tap / Back / Modal / Error', source: 'RewardPlay Procedural Web Audio Synth', licence: 'Original / Proprietary' },
  { id: 'shared_rewards', name: 'Stars / Diamond Collect & Fly / Victory / Defeat / Record / Achievement / Countdown', source: 'RewardPlay Procedural Web Audio Synth', licence: 'Original / Proprietary' },
  { id: 'brain_battle', name: 'Quiz Chime / Tick / Wrong Tone / Drumroll / Applause / Quiz Loop', source: 'RewardPlay Procedural Web Audio Synth', licence: 'Original / Proprietary' },
  { id: 'territory_wars', name: 'Move Pulse / Capture Whoosh / Powerup Sparkle / Elim Pop / Danger Heartbeat / Arcade Loop', source: 'RewardPlay Procedural Web Audio Synth', licence: 'Original / Proprietary' },
  { id: 'pizza_empire', name: 'Doorbell / Dough Slap / Sauce / Sprinkle / Oven Ding / Burn / Slicer / Cheer / Rush Loop', source: 'RewardPlay Procedural Web Audio Synth', licence: 'Original / Proprietary' },
  { id: 'tiny_kingdom', name: 'Bow / Cannon / Ice / Flame / Zap / Build Hammer / Wave Horn / Boss & TD Loop', source: 'RewardPlay Procedural Web Audio Synth', licence: 'Original / Proprietary' },
  { id: 'maze_escape', name: 'Footsteps / Groan / Heartbeat / Key Jingle / Door Creak / Alert / Stealth & Chase Loop', source: 'RewardPlay Procedural Web Audio Synth', licence: 'Original / Proprietary' },
];

function readPrefs() {
  try {
    const raw = localStorage.getItem(PREF_STORAGE_KEY);
    if (!raw) return { music: true, effects: true, vibration: true };
    const parsed = JSON.parse(raw);
    return {
      music: parsed.music !== false,
      effects: parsed.effects !== false,
      vibration: parsed.vibration !== false,
    };
  } catch {
    return { music: true, effects: true, vibration: true };
  }
}

function writePrefs(prefs) {
  try {
    localStorage.setItem(PREF_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

class SharedAudioManager {
  constructor() {
    this.prefs = readPrefs();
    this.ctx = null;
    this.masterGain = null;
    this.effectsGain = null;
    this.musicGain = null;
    this.musicTimer = null;
    this.activeTrack = null;
    this.trackStep = 0;
    this.musicRateMultiplier = 1;
    this.pausedByAd = false;
    this.pausedByBackground = false;
    this.activeVoices = new Map();
    this.duckTimeout = null;
    this.loadedPacks = new Set();
    this.packListenersAttached = false;
  }

  _ensureListeners() {
    if (this.packListenersAttached || typeof document === 'undefined') return;
    this.packListenersAttached = true;

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.pausedByBackground = true;
        this._syncMuteState();
      } else {
        this.pausedByBackground = false;
        this._syncMuteState();
      }
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('blur', () => {
        this.pausedByBackground = true;
        this._syncMuteState();
      });
      window.addEventListener('focus', () => {
        this.pausedByBackground = false;
        this._syncMuteState();
      });
    }
  }

  _ensureContext() {
    this._ensureListeners();
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;

    if (!this.ctx) {
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.effectsGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.effectsGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this._syncMuteState();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlockFromGesture() {
    this._ensureContext();
  }

  getPrefs() {
    return { ...this.prefs };
  }

  setPrefs(partial = {}) {
    this.prefs = {
      music: partial.music !== undefined ? Boolean(partial.music) : this.prefs.music,
      effects: partial.effects !== undefined ? Boolean(partial.effects) : this.prefs.effects,
      vibration: partial.vibration !== undefined ? Boolean(partial.vibration) : this.prefs.vibration,
    };
    writePrefs(this.prefs);
    this._syncMuteState();
    if (!this.prefs.music) {
      this._clearMusicTimer();
    } else if (this.activeTrack && !this.musicTimer) {
      this._startMusicScheduler();
    }
    return this.getPrefs();
  }

  registerGamePack(packId) {
    this.loadedPacks.add(packId);
  }

  releaseGamePack(packId) {
    this.loadedPacks.delete(packId);
    if (this.activeTrack && this.activeTrack.startsWith(packId)) {
      this.stopMusic();
    }
  }

  _syncMuteState() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const blocked = this.pausedByAd || this.pausedByBackground;
    this.masterGain.gain.setTargetAtTime(blocked ? 0 : 1, now, 0.02);
    this.effectsGain.gain.setTargetAtTime(this.prefs.effects ? 0.85 : 0, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.prefs.music ? 0.22 : 0, now, 0.05);
  }

  pauseForAd() {
    this.pausedByAd = true;
    this._syncMuteState();
  }

  resumeFromAd() {
    this.pausedByAd = false;
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this._syncMuteState();
  }

  duckMusic(durationMs = 550) {
    if (!this.ctx || !this.musicGain || !this.prefs.music) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(0.06, now, 0.03);
    if (this.duckTimeout) clearTimeout(this.duckTimeout);
    this.duckTimeout = setTimeout(() => {
      if (this.ctx && this.musicGain && this.prefs.music && !this.pausedByAd && !this.pausedByBackground) {
        this.musicGain.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.12);
      }
    }, durationMs);
  }

  vibrate(pattern = 12) {
    if (!this.prefs.vibration) return;
    try {
      const tgHaptic = typeof window !== 'undefined' ? window.Telegram?.WebApp?.HapticFeedback : null;
      if (tgHaptic) {
        if (Array.isArray(pattern) && pattern.length > 2) {
          tgHaptic.notificationOccurred('success');
        } else if (typeof pattern === 'number' && pattern >= 28) {
          tgHaptic.impactOccurred('medium');
        } else {
          tgHaptic.impactOccurred('light');
        }
        return;
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // ignore haptic failure on unsupported browsers
    }
  }

  _canPlayVoice(key, limit = 3) {
    const count = this.activeVoices.get(key) || 0;
    if (count >= limit) return false;
    this.activeVoices.set(key, count + 1);
    return true;
  }

  _releaseVoice(key, delayMs) {
    setTimeout(() => {
      const current = this.activeVoices.get(key) || 0;
      if (current <= 1) this.activeVoices.delete(key);
      else this.activeVoices.set(key, current - 1);
    }, delayMs);
  }

  _tone({
    freq = 440,
    endFreq = null,
    type = 'sine',
    duration = 0.1,
    delay = 0,
    gain = 0.18,
    dest = 'effects',
    pitchJitter = 0,
    voiceKey = null,
    maxConcurrent = 3,
  }) {
    const blocked = this.pausedByAd || this.pausedByBackground;
    if (blocked) return;
    if (dest === 'effects' && !this.prefs.effects) return;
    if (dest === 'music' && !this.prefs.music) return;

    const ctx = this._ensureContext();
    if (!ctx) return;
    if (voiceKey && !this._canPlayVoice(voiceKey, maxConcurrent)) return;

    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const jitter = pitchJitter ? 1 + (Math.random() * 2 - 1) * pitchJitter : 1;
    const startHz = Math.max(40, freq * jitter);

    osc.type = type;
    osc.frequency.setValueAtTime(startHz, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq * jitter), t0 + duration);
    }

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(g);
    g.connect(dest === 'music' ? this.musicGain : this.effectsGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);

    if (voiceKey) {
      this._releaseVoice(voiceKey, (delay + duration) * 1000 + 30);
    }
  }

  _noise({ duration = 0.08, delay = 0, gain = 0.09, filterHz = 1200, filterType = 'bandpass' }) {
    if (this.pausedByAd || this.pausedByBackground || !this.prefs.effects) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const sampleCount = Math.max(128, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterHz;

    const g = ctx.createGain();
    const t0 = ctx.currentTime + delay;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.effectsGain);
    src.start(t0);
  }

  play(name, opts = {}) {
    const combo = Math.min(10, Math.max(0, Number(opts.combo || 0)));
    const pitchBoost = 1 + combo * 0.05;

    switch (name) {
      case 'tap':
        this._tone({ freq: 520, endFreq: 680, type: 'triangle', duration: 0.055, gain: 0.14, pitchJitter: 0.04, voiceKey: 'tap' });
        break;
      case 'back':
        this._tone({ freq: 420, endFreq: 300, type: 'triangle', duration: 0.075, gain: 0.12, voiceKey: 'back' });
        break;
      case 'popupOpen':
        this._tone({ freq: 380, endFreq: 620, type: 'sine', duration: 0.11, gain: 0.14, voiceKey: 'popup' });
        break;
      case 'popupClose':
        this._tone({ freq: 560, endFreq: 340, type: 'sine', duration: 0.09, gain: 0.12, voiceKey: 'popup' });
        break;
      case 'error':
        this._tone({ freq: 210, endFreq: 150, type: 'sawtooth', duration: 0.18, gain: 0.14, voiceKey: 'error' });
        this.vibrate([25, 40, 25]);
        break;
      case 'countdownTick':
        this._tone({ freq: opts.urgent ? 880 : 620, type: 'sine', duration: 0.075, gain: 0.15, voiceKey: 'tick' });
        break;
      case 'levelStart':
        this.duckMusic(450);
        [440, 554.37, 659.25].forEach((f, idx) =>
          this._tone({ freq: f, type: 'triangle', duration: 0.14, delay: idx * 0.07, gain: 0.16, voiceKey: 'start' })
        );
        break;
      case 'victory':
        this.duckMusic(900);
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
          this._tone({ freq: f, type: 'triangle', duration: 0.22, delay: idx * 0.085, gain: 0.2, voiceKey: 'victory' })
        );
        this.vibrate([18, 35, 25]);
        break;
      case 'defeat':
        this.duckMusic(750);
        [360, 310, 255].forEach((f, idx) =>
          this._tone({ freq: f, type: 'sawtooth', duration: 0.22, delay: idx * 0.12, gain: 0.12, voiceKey: 'defeat' })
        );
        this.vibrate(36);
        break;
      case 'starEarned': {
        const starStep = Math.min(2, Math.max(0, Number(opts.starIndex || 0)));
        const freqs = [587.33, 739.99, 987.77];
        this._tone({ freq: freqs[starStep], endFreq: freqs[starStep] * 1.06, type: 'triangle', duration: 0.18, gain: 0.2, voiceKey: 'star' });
        this.vibrate(14);
        break;
      }
      case 'diamondCollect':
        this._tone({ freq: 880 * pitchBoost, endFreq: 1320 * pitchBoost, type: 'sine', duration: 0.13, gain: 0.18, pitchJitter: 0.03, voiceKey: 'diamond' });
        this.vibrate(10);
        break;
      case 'diamondFly':
        this._tone({ freq: 720, endFreq: 1180, type: 'sine', duration: 0.16, gain: 0.14, voiceKey: 'fly' });
        break;
      case 'achievement':
        this.duckMusic(750);
        [659.25, 880, 1174.66, 1318.51].forEach((f, idx) =>
          this._tone({ freq: f, type: 'sine', duration: 0.18, delay: idx * 0.06, gain: 0.18, voiceKey: 'ach' })
        );
        this.vibrate([15, 25, 30]);
        break;
      case 'newRecord':
        this.duckMusic(800);
        [587.33, 739.99, 880, 1174.66].forEach((f, idx) =>
          this._tone({ freq: f, type: 'triangle', duration: 0.2, delay: idx * 0.07, gain: 0.19, voiceKey: 'record' })
        );
        break;
      // Game-specific cues
      case 'scrollTick':
        this._tone({
          freq: 760,
          endFreq: 520,
          type: 'triangle',
          duration: 0.032,
          gain: 0.09,
          pitchJitter: 0.03,
          voiceKey: 'wtick',
          maxConcurrent: 2,
        });
        break;
      case 'timeUp':
        this._tone({ freq: 420, endFreq: 260, type: 'triangle', duration: 0.12, gain: 0.15, voiceKey: 'tmo' });
        this._tone({ freq: 260, endFreq: 190, type: 'triangle', duration: 0.15, delay: 0.09, gain: 0.13, voiceKey: 'tmo' });
        this.vibrate(28);
        break;
      case 'quizResult':
        [523.25, 659.25, 783.99].forEach((f, idx) =>
          this._tone({ freq: f, type: 'triangle', duration: 0.18, delay: idx * 0.075, gain: 0.17, voiceKey: 'qres' })
        );
        break;
      case 'quizCorrect':
        this._tone({ freq: 620 * pitchBoost, endFreq: 930 * pitchBoost, type: 'triangle', duration: 0.16, gain: 0.19, voiceKey: 'qok' });
        this.vibrate(12);
        break;
      case 'quizWrong':
        this._tone({ freq: 240, endFreq: 185, type: 'sine', duration: 0.22, gain: 0.17, voiceKey: 'qbad' });
        this.vibrate([22, 30, 22]);
        break;
      case 'drumRoll':
        for (let i = 0; i < 6; i++) {
          this._noise({ duration: 0.05, delay: i * 0.055, gain: 0.07 + i * 0.012, filterHz: 950 });
        }
        break;
      case 'applause':
        this._noise({ duration: 0.55, delay: 0.02, gain: 0.12, filterHz: 1800 });
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
          this._tone({ freq: f, type: 'sine', duration: 0.25, delay: idx * 0.05, gain: 0.14 })
        );
        break;
      case 'movePulse':
        this._tone({ freq: 260, type: 'sine', duration: 0.035, gain: 0.05, pitchJitter: 0.08, voiceKey: 'pulse', maxConcurrent: 1 });
        break;
      case 'captureWhoosh': {
        const sizeBoost = Math.min(1.6, 1 + Number(opts.cells || 10) / 140);
        this._tone({ freq: 290 * sizeBoost, endFreq: 680 * sizeBoost, type: 'triangle', duration: 0.19, gain: 0.18, voiceKey: 'capture' });
        this.vibrate(14);
        break;
      }
      case 'powerup':
        [740, 987.77, 1318.51].forEach((f, idx) =>
          this._tone({ freq: f, type: 'sine', duration: 0.11, delay: idx * 0.04, gain: 0.16, voiceKey: 'powerup' })
        );
        break;
      case 'elimPop':
        this._tone({ freq: 480, endFreq: 160, type: 'square', duration: 0.15, gain: 0.15, voiceKey: 'elim' });
        this.vibrate(24);
        break;
      case 'heartbeat':
        this._tone({ freq: 95, endFreq: 65, type: 'sine', duration: 0.11, gain: 0.22, voiceKey: 'hb', maxConcurrent: 1 });
        this._tone({ freq: 88, endFreq: 60, type: 'sine', duration: 0.09, delay: 0.14, gain: 0.16, voiceKey: 'hb', maxConcurrent: 1 });
        break;
      case 'doorBell':
        this._tone({ freq: 987.77, type: 'sine', duration: 0.18, gain: 0.15, voiceKey: 'bell' });
        this._tone({ freq: 783.99, type: 'sine', duration: 0.24, delay: 0.12, gain: 0.14, voiceKey: 'bell' });
        break;
      case 'doughSlap':
        this._noise({ duration: 0.06, gain: 0.12, filterHz: 600, filterType: 'lowpass' });
        this._tone({ freq: 180, endFreq: 110, type: 'sine', duration: 0.07, gain: 0.12, voiceKey: 'dough' });
        break;
      case 'sauceSquish':
        this._noise({ duration: 0.08, gain: 0.09, filterHz: 1400 });
        break;
      case 'sprinkle':
        this._tone({ freq: 1100, endFreq: 1450, type: 'sine', duration: 0.045, gain: 0.1, pitchJitter: 0.14, voiceKey: 'sprinkle' });
        break;
      case 'ovenDing':
        this._tone({ freq: 1318.51, type: 'sine', duration: 0.35, gain: 0.2, voiceKey: 'ding' });
        break;
      case 'burnSizzle':
        this._noise({ duration: 0.25, gain: 0.14, filterHz: 3200, filterType: 'highpass' });
        this._tone({ freq: 165, endFreq: 110, type: 'sawtooth', duration: 0.2, gain: 0.12, voiceKey: 'burn' });
        break;
      case 'slicer':
        this._noise({ duration: 0.05, gain: 0.1, filterHz: 2600 });
        this._tone({ freq: 820, endFreq: 480, type: 'triangle', duration: 0.06, gain: 0.1, voiceKey: 'slice' });
        break;
      case 'customerCheer':
        [523.25, 659.25, 783.99].forEach((f, idx) =>
          this._tone({ freq: f * pitchBoost, type: 'triangle', duration: 0.12, delay: idx * 0.045, gain: 0.15, voiceKey: 'cheer' })
        );
        break;
      case 'customerGrumble':
        this._tone({ freq: 210, endFreq: 145, type: 'sawtooth', duration: 0.19, gain: 0.11, voiceKey: 'grumble' });
        break;
      case 'bow':
        this._tone({ freq: 520, endFreq: 260, type: 'triangle', duration: 0.07, gain: 0.09, pitchJitter: 0.09, voiceKey: 'bow' });
        break;
      case 'cannon':
        this._tone({ freq: 150, endFreq: 55, type: 'sine', duration: 0.22, gain: 0.22, voiceKey: 'cannon' });
        this._noise({ duration: 0.14, gain: 0.14, filterHz: 500, filterType: 'lowpass' });
        break;
      case 'iceChime':
        this._tone({ freq: 1244, endFreq: 1660, type: 'sine', duration: 0.14, gain: 0.1, pitchJitter: 0.06, voiceKey: 'ice' });
        break;
      case 'flameRoar':
        this._noise({ duration: 0.14, gain: 0.09, filterHz: 900, filterType: 'lowpass' });
        break;
      case 'electricZap':
        this._tone({ freq: 920, endFreq: 380, type: 'sawtooth', duration: 0.08, gain: 0.11, pitchJitter: 0.12, voiceKey: 'zap' });
        break;
      case 'zombieGroan':
        this._tone({ freq: 120, endFreq: 86, type: 'sawtooth', duration: 0.28, gain: 0.08, pitchJitter: 0.15, voiceKey: 'groan', maxConcurrent: 2 });
        break;
      case 'buildHammer':
        this._tone({ freq: 340, endFreq: 190, type: 'square', duration: 0.07, gain: 0.14, voiceKey: 'build' });
        this._tone({ freq: 510, type: 'triangle', duration: 0.08, delay: 0.09, gain: 0.14, voiceKey: 'build' });
        break;
      case 'waveHorn':
        this.duckMusic(550);
        this._tone({ freq: 220, endFreq: 277.18, type: 'sawtooth', duration: 0.38, gain: 0.16, voiceKey: 'horn' });
        break;
      case 'alarm':
        this._tone({ freq: 680, endFreq: 520, type: 'square', duration: 0.18, gain: 0.12, voiceKey: 'alarm', maxConcurrent: 1 });
        break;
      case 'footstep':
        this._noise({ duration: 0.03, gain: 0.055, filterHz: opts.surface === 'water' ? 2200 : 720 });
        break;
      case 'keyJingle':
        [1046.5, 1318.51, 1567.98].forEach((f, idx) =>
          this._tone({ freq: f, type: 'sine', duration: 0.1, delay: idx * 0.04, gain: 0.14, voiceKey: 'key' })
        );
        break;
      case 'doorCreak':
        this._tone({ freq: 220, endFreq: 330, type: 'sawtooth', duration: 0.26, gain: 0.11, voiceKey: 'door' });
        break;
      case 'alertSting':
        this._tone({ freq: 740, endFreq: 980, type: 'sawtooth', duration: 0.16, gain: 0.17, voiceKey: 'alert' });
        this.vibrate(25);
        break;
      default:
        this._tone({ freq: 500, duration: 0.05, gain: 0.1, voiceKey: 'default' });
    }
  }

  startMusic(trackName, { rateMultiplier = 1 } = {}) {
    this._ensureContext();
    this.musicRateMultiplier = rateMultiplier;
    if (this.activeTrack === trackName && this.musicTimer) return;
    this.activeTrack = trackName;
    this.trackStep = 0;
    this._startMusicScheduler();
  }

  setMusicTempo(rateMultiplier = 1) {
    this.musicRateMultiplier = Math.max(0.75, Math.min(1.6, rateMultiplier));
    if (this.activeTrack && this.musicTimer) {
      this._startMusicScheduler();
    }
  }

  stopMusic() {
    this.activeTrack = null;
    this._clearMusicTimer();
  }

  _clearMusicTimer() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  _startMusicScheduler() {
    this._clearMusicTimer();
    if (!this.prefs.music || !this.activeTrack) return;

    const PATTERNS = {
      brain_battle: { stepMs: 420, notes: [261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 349.23], type: 'sine' },
      territory_wars: { stepMs: 260, notes: [196, 293.66, 392, 293.66, 220, 329.63, 440, 329.63], type: 'triangle' },
      pizza_empire: { stepMs: 320, notes: [329.63, 392, 440, 392, 293.66, 349.23, 392, 349.23], type: 'triangle' },
      tiny_kingdom: { stepMs: 460, notes: [220, 261.63, 329.63, 293.66, 196, 246.94, 293.66, 261.63], type: 'triangle' },
      tiny_kingdom_boss: { stepMs: 250, notes: [146.83, 174.61, 220, 174.61, 130.81, 164.81, 196, 164.81], type: 'sawtooth' },
      maze_escape: { stepMs: 520, notes: [164.81, 196, 185, 146.83, 164.81, 220, 196, 146.83], type: 'sine' },
      maze_escape_chase: { stepMs: 210, notes: [220, 261.63, 246.94, 220, 293.66, 329.63, 293.66, 246.94], type: 'sawtooth' },
    };

    const pattern = PATTERNS[this.activeTrack] || PATTERNS.brain_battle;
    const intervalMs = Math.round(pattern.stepMs / this.musicRateMultiplier);

    this.musicTimer = setInterval(() => {
      if (!this.prefs.music || this.pausedByAd || this.pausedByBackground || !this.activeTrack) return;
      const p = PATTERNS[this.activeTrack] || PATTERNS.brain_battle;
      const note = p.notes[this.trackStep % p.notes.length];
      this.trackStep += 1;
      this._tone({
        freq: note,
        type: p.type,
        duration: Math.max(0.14, intervalMs / 1000 * 0.78),
        gain: 0.16,
        dest: 'music',
      });
    }, intervalMs);
  }
}

export const audioManager = new SharedAudioManager();
export default audioManager;
