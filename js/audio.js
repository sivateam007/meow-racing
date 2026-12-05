// Procedural WebAudio sound pack - no external assets.
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.engine = null;
    this.siren = null;
    this.ambient = null;
    this.noiseBuffer = null;
    this._stepTimer = 0;
    this._lastSkid = 0;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.55 : 0;
      this.master.connect(this.ctx.destination);
      this._buildNoise();
      this._buildEngine();
      this._buildSiren();
      this._buildAmbient();
    } catch (_e) {
      this.ctx = null;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.55 : 0, this.ctx.currentTime, 0.05);
    }
    return this.enabled;
  }

  _buildNoise() {
    const len = Math.floor(this.ctx.sampleRate * 1.2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  _buildEngine() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 60;
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = 30;
    const o2g = ctx.createGain();
    o2g.gain.value = 0.35;
    o1.connect(filter);
    o2.connect(o2g);
    o2g.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    o1.start();
    o2.start();
    this.engine = { o1, o2, gain, filter };
  }

  _buildSiren() {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 700;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 1.4;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(this.master);
    osc.start();
    lfo.start();
    this.siren = { osc, gain };
  }

  _buildAmbient() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.4;
    const gain = ctx.createGain();
    gain.gain.value = 0.012;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
    this.ambient = { src, gain };
  }

  _burst(duration, freq, type, volume) {
    if (!this.ctx || !this.enabled || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'bandpass';
    filter.frequency.value = freq || 800;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(volume || 0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + duration);
  }

  horn() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const f of [420, 530]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.34);
    }
  }

  gunshot() {
    this._burst(0.16, 1400, 'highpass', 0.22);
  }

  shutter() {
    this._burst(0.06, 3200, 'highpass', 0.09);
    this._burst(0.1, 1800, 'bandpass', 0.06);
  }

  // Short procedural radio station jingle (no external audio assets).
  radioJingle(baseFreq = 330) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [baseFreq, baseFreq * 1.25].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.12);
      g.gain.exponentialRampToValueAtTime(0.08, t + i * 0.12 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.18);
      o.connect(g);
      g.connect(this.master);
      o.start(t + i * 0.12);
      o.stop(t + i * 0.12 + 0.2);
    });
  }

  footstep() {
    this._burst(0.09, 220, 'lowpass', 0.1);
  }

  skid() {
    this._burst(0.22, 2400, 'bandpass', 0.09);
  }

  update(dt, state = {}) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const onFoot = Boolean(state.onFoot);
    const speed = Math.abs(state.speed || 0);
    const throttle = Boolean(state.throttle);
    const wKey = String(state.type || '');
    const isBike = wKey.includes('bike') || wKey.endsWith('_bike');
    const isHeli = wKey.includes('helicopter') || wKey === 'mini_chopper';

    if (this.engine) {
      const base = isHeli ? 110 : isBike ? 75 + (wKey.includes('zx10r') ? 45 : 0) : 55;
      const target = onFoot ? 0 : base + speed * (isBike ? 5.2 : 3.4) + (throttle ? 18 : 0);
      this.engine.o1.frequency.setTargetAtTime(target, t, 0.08);
      this.engine.o2.frequency.setTargetAtTime(target * 0.5, t, 0.08);
      this.engine.filter.frequency.setTargetAtTime(360 + speed * 42, t, 0.1);
      const vol = onFoot ? 0 : Math.min(0.13, 0.025 + speed * 0.004 + (throttle ? 0.02 : 0));
      this.engine.gain.gain.setTargetAtTime(vol, t, 0.1);
    }

    if (this.siren) {
      const wanted = state.wanted || 0;
      this.siren.gain.gain.setTargetAtTime(onFoot && wanted >= 2 ? 0.035 : 0, t, 0.2);
    }

    if (state.drifting && speed > 8 && t - this._lastSkid > 0.28) {
      this._lastSkid = t;
      this.skid();
    }

    if (onFoot && state.moving) {
      this._stepTimer += dt || 0;
      if (this._stepTimer >= (state.running ? 0.26 : 0.38)) {
        this._stepTimer = 0;
        this.footstep();
      }
    } else {
      this._stepTimer = 0;
    }
  }
}
