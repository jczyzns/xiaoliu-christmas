/* Music playlist + synthesized UI / celebration sounds (Web Audio).
   All tracks are local files; the first click of the experience unlocks playback. */

export class AudioManager {
  constructor(tracks = []) {
    this.tracks = tracks;
    this.index = 0;
    this.started = false;
    this.wantPlaying = false;
    this.lastError = null;
    this.listeners = new Set();
    this.ctx = null;
    this.noiseBuffer = null;

    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.loop = true;
    this.audio.volume = 0.62;
    if (this.tracks.length) this.audio.src = this.tracks[0].src;

    this.audio.addEventListener('play', () => {
      this.started = true;
      this._emit();
    });
    this.audio.addEventListener('playing', () => {
      this.started = true;
      this._emit();
    });
    this.audio.addEventListener('pause', () => this._emit());
    this.audio.addEventListener('error', () => {
      this.lastError = this.audio.error || new Error('music error');
      this._emit();
    });
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    const snap = this.snapshot();
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch (e) {
        /* ignore listener errors */
      }
    }
  }

  snapshot() {
    return {
      index: this.index,
      title: this.tracks[this.index] ? this.tracks[this.index].title : '',
      playing: this.started && !this.audio.paused,
      started: this.started,
      wantPlaying: this.wantPlaying,
    };
  }

  _setTrack(i) {
    if (!this.tracks.length) return;
    const n = ((i % this.tracks.length) + this.tracks.length) % this.tracks.length;
    this.index = n;
    this.audio.src = this.tracks[n].src;
    try {
      this.audio.currentTime = 0;
    } catch (e) {
      /* not loaded yet */
    }
    this.audio.load();
  }

  async _play() {
    this.lastError = null;
    try {
      await this.audio.play();
      this.wantPlaying = true;
    } catch (e) {
      this.lastError = e;
      // If the browser blocked playback for lack of a gesture, keep the intent so the
      // next tap can retry. Other errors (missing file, unsupported codec) shouldn't loop.
      this.wantPlaying = !!(e && e.name === 'NotAllowedError');
    }
    this._emit();
  }

  /** Called inside the first real user gesture (tapping the star). */
  async start(index = 0) {
    this.unlock();
    this.started = true;
    if (index !== this.index || !this.audio.src) this._setTrack(index);
    return this._play();
  }

  async playTrack(i) {
    this.unlock();
    this.started = true;
    this.wantPlaying = true;
    if (this.tracks.length) {
      const n = ((i % this.tracks.length) + this.tracks.length) % this.tracks.length;
      if (n !== this.index) this._setTrack(n);
    }
    return this._play();
  }

  async next() {
    return this.playTrack(this.index + 1);
  }

  async prev() {
    return this.playTrack(this.index - 1);
  }

  async toggle() {
    this.unlock();
    if (this.audio.paused) {
      this.started = true;
      this.wantPlaying = true;
      return this._play();
    }
    this.wantPlaying = false;
    this.audio.pause();
    this._emit();
    return undefined;
  }

  async pause() {
    this.wantPlaying = false;
    this.audio.pause();
    this._emit();
  }

  /** Retry playback on a later gesture if the browser blocked the first attempt. */
  async resumeIfNeeded() {
    if (this.started && this.wantPlaying && this.audio.paused) return this._play();
    return undefined;
  }

  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      try {
        this.ctx = new AC();
      } catch (e) {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /* ---------------- synthesized sound effects ---------------- */

  _tone(freq, { dur = 0.4, type = 'sine', vol = 0.04, delay = 0, slideTo = 0 } = {}) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    } catch (e) {
      /* sound is a bonus, never break the page */
    }
  }

  _getNoise() {
    if (!this.ctx) return null;
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 1.2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  _noise({ dur = 0.5, vol = 0.04, delay = 0, from = 1800, to = 200, q = 0.8 } = {}) {
    if (!this.ctx) return;
    const buf = this._getNoise();
    if (!buf) return;
    try {
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = q;
      filter.frequency.setValueAtTime(from, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.05);
    } catch (e) {
      /* ignore */
    }
  }

  tap() {
    this.unlock();
    this._tone(1175 + Math.random() * 420, { dur: 0.22, type: 'sine', vol: 0.022 });
    this._tone(1760 + Math.random() * 300, { dur: 0.16, type: 'sine', vol: 0.011, delay: 0.025 });
  }

  chime() {
    this.unlock();
    this._tone(1046.5, { dur: 0.55, type: 'sine', vol: 0.035 });
    this._tone(1568, { dur: 0.48, type: 'sine', vol: 0.022, delay: 0.035 });
    this._tone(2093, { dur: 0.42, type: 'sine', vol: 0.015, delay: 0.07 });
    this._tone(2637, { dur: 0.34, type: 'sine', vol: 0.009, delay: 0.11 });
  }

  star() {
    this.unlock();
    this._tone(1318.5, { dur: 0.8, type: 'sine', vol: 0.035 });
    this._tone(987.8, { dur: 1.0, type: 'sine', vol: 0.024, delay: 0.05 });
    this._tone(1975.5, { dur: 0.9, type: 'sine', vol: 0.018, delay: 0.16 });
    this._tone(2637, { dur: 0.8, type: 'sine', vol: 0.011, delay: 0.24 });
    this._noise({ dur: 0.7, vol: 0.012, from: 5200, to: 900 });
  }

  success() {
    this.unlock();
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._tone(f, { dur: 0.65, type: 'triangle', vol: 0.026, delay: i * 0.085 });
      this._tone(f * 2, { dur: 0.5, type: 'sine', vol: 0.012, delay: i * 0.085 + 0.02 });
    });
  }

  error() {
    this.unlock();
    this._tone(196, { dur: 0.24, type: 'triangle', vol: 0.035, slideTo: 146.8 });
    this._tone(146.8, { dur: 0.28, type: 'sine', vol: 0.025, delay: 0.12 });
  }

  click() {
    this.unlock();
    this._tone(880, { dur: 0.12, type: 'sine', vol: 0.018 });
    this._noise({ dur: 0.12, vol: 0.014, from: 3800, to: 1800 });
  }

  whoosh() {
    this.unlock();
    this._noise({ dur: 1.9, vol: 0.05, from: 260, to: 5400, q: 0.7 });
    this._tone(392, { dur: 1.1, type: 'sine', vol: 0.012, slideTo: 783.99 });
  }

  boom() {
    this.unlock();
    this._noise({ dur: 0.75, vol: 0.055, from: 900, to: 80, q: 0.6 });
    this._tone(86, { dur: 0.6, type: 'sine', vol: 0.05, slideTo: 42 });
    this._tone(172, { dur: 0.25, type: 'triangle', vol: 0.018, slideTo: 80 });
  }

  crackle() {
    if (!this.ctx) return;
    this._noise({ dur: 0.22, vol: 0.012, from: 6500, to: 2500, q: 1.2 });
  }

  sealBreak() {
    this.unlock();
    this._noise({ dur: 0.32, vol: 0.035, from: 1500, to: 160, q: 0.9 });
    this._tone(523.25, { dur: 0.55, type: 'sine', vol: 0.02 });
    this._tone(783.99, { dur: 0.8, type: 'sine', vol: 0.018, delay: 0.12 });
  }
}
