/**
 * 《司辰方寸》程序化音效。
 * 全部由 WebAudio 即兴合成：木头落桌、黄铜轻鸣、压力表爆裂和铆钉的回响。
 * 无外部音频文件；首次用户手势后才会真正启动 AudioContext。
 */
export class Sfx {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
  }

  ensure() {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.27;
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 1.1);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = last * 0.55 + white * 0.45;
          data[i] = last;
        }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch {
      return null;
    }
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    if (this.master) this.master.gain.value = this.enabled ? 0.27 : 0;
    if (this.enabled) this.ensure();
  }

  _tone({ freq = 440, endFreq = null, dur = 0.3, gain = 0.15, type = 'sine', attack = 0.008, when = 0, detune = 0 }) {
    const ctx = this.ensure();
    if (!ctx || !this.enabled) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    if (detune) osc.detune.setValueAtTime(detune, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  _noise({ dur = 0.25, gain = 0.2, freq = 900, q = 0.7, type = 'bandpass', when = 0, attack = 0.006, endFreq = null }) {
    const ctx = this.ensure();
    if (!ctx || !this.enabled || !this.noiseBuffer) return;
    const t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    f.Q.value = q;
    if (endFreq != null) f.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  select() {
    this._tone({ freq: 640, endFreq: 520, dur: 0.11, gain: 0.11, type: 'sine' });
    this._tone({ freq: 1280, endFreq: 1050, dur: 0.06, gain: 0.038, type: 'triangle', when: 0.015 });
    this._noise({ dur: 0.05, gain: 0.04, freq: 1800, q: 1.1 });
  }

  hover() {
    this._tone({ freq: 880, endFreq: 820, dur: 0.045, gain: 0.026, type: 'sine' });
  }

  place() {
    this._tone({ freq: 112, endFreq: 53, dur: 0.26, gain: 0.34, type: 'sine' });
    this._tone({ freq: 290, endFreq: 155, dur: 0.1, gain: 0.12, type: 'triangle' });
    this._noise({ dur: 0.18, gain: 0.16, freq: 470, q: 0.7, type: 'lowpass', endFreq: 180 });
    this._tone({ freq: 940, endFreq: 790, dur: 0.18, gain: 0.045, type: 'sine', when: 0.035 });
  }

  turn() {
    this._tone({ freq: 210, endFreq: 170, dur: 0.2, gain: 0.065, type: 'sine' });
    this._noise({ dur: 0.16, gain: 0.04, freq: 650, q: 0.5, type: 'lowpass' });
  }

  shield() {
    [880, 1318, 1760].forEach((f, i) => this._tone({ freq: f, endFreq: f * 0.985, dur: 0.42, gain: 0.075 / (i + 1), type: 'sine', when: i * 0.045 }));
    this._noise({ dur: 0.22, gain: 0.035, freq: 3500, q: 2.0, when: 0.04 });
  }

  steal() {
    this._tone({ freq: 540, endFreq: 1040, dur: 0.26, gain: 0.1, type: 'triangle' });
    this._tone({ freq: 760, endFreq: 380, dur: 0.24, gain: 0.07, type: 'sine', when: 0.1 });
    this._noise({ dur: 0.25, gain: 0.05, freq: 1600, q: 1.4, endFreq: 2400, when: 0.04 });
  }

  rotate() {
    this._noise({ dur: 0.22, gain: 0.12, freq: 2100, q: 2.4, type: 'bandpass' });
    [0, 0.055, 0.11, 0.17].forEach((when, i) => this._tone({ freq: 760 + i * 95, endFreq: 620 + i * 70, dur: 0.055, gain: 0.085, type: 'square', when }));
    this._tone({ freq: 1180, dur: 0.22, gain: 0.035, type: 'triangle', when: 0.16 });
  }

  alarm() {
    for (const when of [0, 0.16, 0.32]) {
      this._tone({ freq: 1040, endFreq: 1220, dur: 0.11, gain: 0.1, type: 'square', when });
      this._tone({ freq: 1280, endFreq: 1440, dur: 0.09, gain: 0.055, type: 'triangle', when: when + 0.06 });
    }
  }

  spark() {
    this._noise({ dur: 0.36, gain: 0.13, freq: 3600, q: 0.9, when: 0 });
    [0, 0.07, 0.14, 0.22].forEach((when, i) => this._tone({ freq: 1750 + Math.random() * 800, dur: 0.07, gain: 0.04, type: 'triangle', when }));
  }

  clamp() {
    this._tone({ freq: 180, endFreq: 98, dur: 0.27, gain: 0.25, type: 'triangle' });
    this._tone({ freq: 1240, endFreq: 910, dur: 0.42, gain: 0.1, type: 'sine', when: 0.03 });
    this._tone({ freq: 1860, dur: 0.3, gain: 0.045, type: 'sine', when: 0.05 });
    this._noise({ dur: 0.14, gain: 0.13, freq: 1100, q: 1.6, when: 0.02 });
  }

  burst() {
    this._noise({ dur: 0.55, gain: 0.33, freq: 1100, q: 0.55, type: 'lowpass', endFreq: 90, attack: 0.004 });
    this._noise({ dur: 0.18, gain: 0.24, freq: 2900, q: 1.2, type: 'bandpass', attack: 0.002 });
    this._tone({ freq: 220, endFreq: 47, dur: 0.62, gain: 0.26, type: 'sawtooth' });
    this._tone({ freq: 1470, endFreq: 640, dur: 0.46, gain: 0.08, type: 'triangle', when: 0.03 });
    this._tone({ freq: 2360, endFreq: 1480, dur: 0.28, gain: 0.04, type: 'sine', when: 0.08 });
  }

  cut() {
    this._noise({ dur: 0.42, gain: 0.16, freq: 2500, q: 0.8, type: 'highpass', endFreq: 5200 });
    this._tone({ freq: 340, endFreq: 120, dur: 0.34, gain: 0.1, type: 'triangle', when: 0.03 });
    this._tone({ freq: 1480, endFreq: 920, dur: 0.6, gain: 0.05, type: 'sine', when: 0.09 });
  }

  weld() {
    this._noise({ dur: 0.48, gain: 0.16, freq: 3900, q: 0.9, when: 0 });
    [0, 0.09, 0.17, 0.26].forEach((when, i) => this._tone({ freq: 2180 - i * 120, endFreq: 1580 - i * 80, dur: 0.11, gain: 0.045, type: 'triangle', when }));
    this._tone({ freq: 157, endFreq: 118, dur: 0.46, gain: 0.13, type: 'sine', when: 0.03 });
  }

  win() {
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone({ freq: f, dur: 1.0, gain: 0.095 / (i * 0.25 + 1), type: 'sine', when: i * 0.11, attack: 0.02 });
      this._tone({ freq: f * 2, dur: 0.6, gain: 0.024, type: 'triangle', when: i * 0.11 + 0.02 });
    });
    this._noise({ dur: 0.5, gain: 0.035, freq: 5000, q: 2, when: 0.35 });
  }

  lose() {
    [261.63, 220, 174.61, 130.81].forEach((f, i) => this._tone({ freq: f, endFreq: f * 0.96, dur: 1.1, gain: 0.095 / (i * 0.4 + 1), type: 'sine', when: i * 0.17, attack: 0.035 }));
    this._tone({ freq: 65.4, endFreq: 55, dur: 1.3, gain: 0.14, type: 'triangle', when: 0.16 });
  }

  draw() {
    [392, 493.88, 587.33].forEach((f, i) => this._tone({ freq: f, dur: 1.1, gain: 0.08, type: 'sine', when: i * 0.14, attack: 0.02 }));
  }

  event(type) {
    switch (type) {
      case 'shield':
      case 'boundary': this.shield(); break;
      case 'inject': this._tone({ freq: 430, endFreq: 720, dur: 0.16, gain: 0.065, type: 'triangle' }); break;
      case 'steal': this.steal(); break;
      case 'rotate': case 'whirl': this.rotate(); break;
      case 'alarm': this.alarm(); break;
      case 'spark': case 'reclaim': this.spark(); break;
      case 'weld': this.weld(); break;
      case 'clamp': this.clamp(); break;
      case 'pepperRight': this._tone({ freq: 520, endFreq: 690, dur: 0.13, gain: 0.07, type: 'triangle' }); break;
      default: break;
    }
  }
}
