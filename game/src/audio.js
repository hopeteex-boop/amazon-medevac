// Procedural sound, no assets: a radial-engine putter that follows the
// throttle, wind over the floats, ring chimes, splashes and a small
// clinic-cheer arpeggio. Starts on the first key or click, as browsers
// require, and M mutes everything.
export class MedevacAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.wind = null;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(this.ctx.destination);
    this.startEngine();
    this.startWind();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }

  noiseBuffer() {
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  startEngine() {
    const ctx = this.ctx;
    // Two detuned saws through a lowpass: a lumpy radial idle.
    this.engineOscA = ctx.createOscillator();
    this.engineOscA.type = 'sawtooth';
    this.engineOscB = ctx.createOscillator();
    this.engineOscB.type = 'square';
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    const putter = ctx.createOscillator();
    putter.type = 'sine';
    putter.frequency.value = 23;
    const putterGain = ctx.createGain();
    putterGain.gain.value = 0.35;
    putter.connect(putterGain);
    putterGain.connect(this.engineGain.gain);
    this.engineOscA.connect(this.engineFilter);
    this.engineOscB.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOscA.start();
    this.engineOscB.start();
    putter.start();
  }

  startWind() {
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer();
    source.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 640;
    this.windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    source.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    source.start();
  }

  /** Per-frame: engine note and wind follow throttle, speed and storm. */
  update(world) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const flying = world.phase === 'fly' || world.phase === 'title';
    const throttle = flying ? world.plane.throttle : 0.12;
    const rpm = 52 + throttle * 88;
    this.engineOscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOscB.frequency.setTargetAtTime(rpm * 0.5 + 1.5, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + throttle * 760, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.055 + throttle * 0.075 : 0.02, t, 0.12);
    const windLevel = flying
      ? Math.min(0.16, (world.plane.speed / 70) * 0.11 + (world.stormHere || 0) * 0.09)
      : 0.015;
    this.windGain.gain.setTargetAtTime(windLevel, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(520 + world.plane.speed * 9, t, 0.2);
  }

  tone(freq, start, duration, type = 'sine', volume = 0.16) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  noiseBurst(duration, filterFreq, volume, type = 'lowpass') {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer();
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(t);
    source.stop(t + duration + 0.05);
  }

  /** Play the sound for a world event name. */
  play(event) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    switch (event) {
      case 'ring':
        this.tone(880, t, 0.34, 'sine', 0.15);
        this.tone(1318, t + 0.07, 0.4, 'sine', 0.12);
        break;
      case 'miss':
        this.tone(220, t, 0.3, 'triangle', 0.12);
        this.tone(174, t + 0.12, 0.36, 'triangle', 0.1);
        break;
      case 'drop':
        this.noiseBurst(0.5, 900, 0.1, 'bandpass');
        break;
      case 'bullseye':
      case 'complete': {
        const notes = [523, 659, 784, 1046];
        notes.forEach((freq, i) => this.tone(freq, t + i * 0.11, 0.5, 'triangle', 0.15));
        break;
      }
      case 'dropok':
        this.tone(659, t, 0.35, 'triangle', 0.13);
        this.tone(784, t + 0.1, 0.4, 'triangle', 0.12);
        break;
      case 'splash':
        this.noiseBurst(0.85, 620, 0.24);
        break;
      case 'crash':
        this.noiseBurst(0.7, 240, 0.34);
        this.tone(72, t, 0.6, 'sine', 0.3);
        break;
      case 'takeoff':
        this.noiseBurst(0.6, 1100, 0.08, 'bandpass');
        break;
      case 'warn':
        this.tone(988, t, 0.16, 'square', 0.05);
        this.tone(988, t + 0.22, 0.16, 'square', 0.05);
        break;
      case 'objective':
        this.tone(740, t, 0.28, 'sine', 0.12);
        break;
      case 'start':
        this.tone(392, t, 0.3, 'triangle', 0.12);
        this.tone(587, t + 0.12, 0.4, 'triangle', 0.12);
        break;
      case 'gameover':
        this.tone(196, t, 0.9, 'triangle', 0.16);
        this.tone(147, t + 0.3, 1.2, 'triangle', 0.14);
        break;
      default:
        break;
    }
  }
}
