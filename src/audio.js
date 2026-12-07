const MUTE_KEY = 'nvanracer.muted';

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

// Suara dibuat dari kode (WebAudio), tanpa file. Harus dibuka lewat klik pemain.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = readMuted();
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);

      // mesin: gelombang gergaji lewat filter, nada naik sesuai kecepatan
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
      this.engineOsc.start();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  // jeda dan lanjut: hentikan semua suara bersama jam audio
  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // abaikan
    }
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
    return this.muted;
  }

  // ratio 0..1 dari kecepatan maksimal
  setEngine(ratio, active) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(55 + ratio * 150, now, 0.08);
    this.engineGain.gain.setTargetAtTime(active ? 0.05 + ratio * 0.05 : 0, now, 0.1);
  }

  beep(freq, dur = 0.15, type = 'square', vol = 0.12, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.beep(f, 0.25, 'triangle', 0.18, i * 0.14));
  }
}
