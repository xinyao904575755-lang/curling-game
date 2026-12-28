// audio.js — all sound is synthesized with WebAudio; no audio files.
// A slide whoosh, a sweep brush, stone clicks, a whistle and a score chime.

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
    this.slideSource = null;
    this.sweepGain = null;
    this.sweepSource = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    // Slide whoosh: looped white noise through a low-pass filter.
    this.slideGain = this.ctx.createGain(); this.slideGain.gain.value = 0;
    const slideFilter = this.ctx.createBiquadFilter();
    slideFilter.type = 'lowpass'; slideFilter.frequency.value = 900;
    this.slideSource = this.ctx.createBufferSource();
    this.slideSource.buffer = this.noiseBuffer(2);
    this.slideSource.loop = true;
    this.slideSource.connect(slideFilter).connect(this.slideGain).connect(this.ctx.destination);
    this.slideSource.start();
    // Sweep brush: looped noise through a band-pass filter.
    this.sweepGain = this.ctx.createGain(); this.sweepGain.gain.value = 0;
    const sweepFilter = this.ctx.createBiquadFilter();
    sweepFilter.type = 'bandpass'; sweepFilter.frequency.value = 2400; sweepFilter.Q.value = 0.8;
    this.sweepSource = this.ctx.createBufferSource();
    this.sweepSource.buffer = this.noiseBuffer(1);
    this.sweepSource.loop = true;
    this.sweepSource.connect(sweepFilter).connect(this.sweepGain).connect(this.ctx.destination);
    this.sweepSource.start();
  }

  noiseBuffer(seconds) {
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * seconds, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** Slide loudness follows the stone's speed (0..1). */
  setSlide(level) {
    if (!this.ctx || this.muted) return;
    this.slideGain.gain.setTargetAtTime(level * 0.10, this.ctx.currentTime, 0.08);
  }

  setSweep(on) {
    if (!this.ctx || this.muted) return;
    this.sweepGain.gain.setTargetAtTime(on ? 0.09 : 0, this.ctx.currentTime, 0.05);
  }

  /** Short granite knock; `hard` (0..1) scales with impact speed. */
  knock(hard) {
    if (!this.ctx || this.muted || hard < 0.05) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.09);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.35 * hard, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + 0.14);
  }

  /** A soft release "thunk" as the stone leaves the hand. */
  release() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle'; osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.08);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + 0.12);
  }

  /** Two-note whistle: end over, or match over. */
  whistle() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [0, 0.22].forEach((delay, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'square'; osc.frequency.value = i === 0 ? 2100 : 2600;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.05, t + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.18);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t + delay); osc.stop(t + delay + 0.2);
    });
  }

  /** Rising three-note chime when your team scores. */
  chime() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [523, 659, 784].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.22, t + i * 0.12 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.5);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t + i * 0.12); osc.stop(t + i * 0.12 + 0.55);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      this.slideGain.gain.value = 0;
      this.sweepGain.gain.value = 0;
    }
    return this.muted;
  }
}
