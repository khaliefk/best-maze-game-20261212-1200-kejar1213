// All sound is synthesized with WebAudio: soft garden blips, no audio files.
// The context starts on the first user gesture, as browsers require.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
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
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, seconds, { type = 'sine', delay = 0, volume = 0.22, slideTo = null } = {}) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  star() { this.tone(1180, 0.14, { type: 'triangle' }); this.tone(1760, 0.2, { type: 'triangle', delay: 0.07 }); }
  key() { [660, 880, 1100, 1460].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', delay: i * 0.09 })); }
  portal() { this.tone(420, 0.35, { type: 'sine', slideTo: 1240, volume: 0.18 }); }
  hurt() { this.tone(240, 0.28, { type: 'sawtooth', slideTo: 110, volume: 0.16 }); }
  gateFlip() { this.tone(520, 0.16, { type: 'square', volume: 0.07 }); this.tone(390, 0.2, { type: 'square', delay: 0.1, volume: 0.07 }); }
  locked() { this.tone(180, 0.16, { type: 'square', volume: 0.12 }); this.tone(180, 0.16, { type: 'square', delay: 0.18, volume: 0.12 }); }
  clear() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, { type: 'triangle', delay: i * 0.13, volume: 0.24 })); }
  over() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', delay: i * 0.2, volume: 0.22 })); }
  start() { this.tone(587, 0.16, { type: 'triangle' }); this.tone(880, 0.24, { type: 'triangle', delay: 0.1 }); }
}
