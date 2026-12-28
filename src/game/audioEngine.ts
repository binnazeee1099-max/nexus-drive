/**
 * Zero-dependency Web Audio procedural environmental & vehicle sound engine.
 * Synthesizes V10 engine harmonics, turbo whine, tire slip screech, wind rush,
 * dynamic rain ambience, rolling thunder, and collision impacts.
 */
export class NexusAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engOsc1: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;

  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  private rainGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private started = false;

  start() {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for wind, rain, tire screech, and thunder
      const bufSize = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Twin-oscillator sculpted sports engine synth
      this.engFilter = this.ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 340;
      this.engFilter.Q.value = 3.2;

      this.engGain = this.ctx.createGain();
      this.engGain.gain.value = 0.08;

      this.engOsc1 = this.ctx.createOscillator();
      this.engOsc1.type = 'sawtooth';
      this.engOsc1.frequency.value = 64;

      this.engOsc2 = this.ctx.createOscillator();
      this.engOsc2.type = 'triangle';
      this.engOsc2.frequency.value = 128;

      this.engOsc1.connect(this.engFilter);
      this.engOsc2.connect(this.engFilter);
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.masterGain);
      this.engOsc1.start();
      this.engOsc2.start();

      // Speed-modulated wind rush
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 420;
      this.windFilter.Q.value = 0.8;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();

      // Dynamic rain ambience
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1400;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      // Tire screech on slip/drift
      const tireSrc = this.ctx.createBufferSource();
      tireSrc.buffer = this.noiseBuffer;
      tireSrc.loop = true;
      this.tireFilter = this.ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 1350;
      this.tireFilter.Q.value = 6.5;
      this.tireGain = this.ctx.createGain();
      this.tireGain.gain.value = 0;
      tireSrc.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.masterGain);
      tireSrc.start();

      this.started = true;
    } catch {
      // Audio unavailable
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.08);
    }
  }

  update(params: {
    rpm: number;
    throttle: number;
    speedKmh: number;
    slip: number;
    rainIntensity: number;
    inTunnel: boolean;
    active: boolean;
  }) {
    if (!this.started || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const rpmNorm = Math.max(0.08, Math.min(1, params.rpm / 8500));
    const baseFreq = 46 + rpmNorm * 165;
    this.engOsc1?.frequency.setTargetAtTime(baseFreq, t, 0.04);
    this.engOsc2?.frequency.setTargetAtTime(baseFreq * 1.98, t, 0.04);

    // Subtle muffled resonance boost inside the underground tunnel
    const filterFreq = params.inTunnel
      ? 240 + rpmNorm * 880
      : 280 + rpmNorm * 1450 + params.throttle * 400;
    this.engFilter?.frequency.setTargetAtTime(filterFreq, t, 0.06);

    const engLevel = params.active
      ? (0.09 + params.throttle * 0.14 + rpmNorm * 0.12) * (params.inTunnel ? 1.25 : 1)
      : 0.03;
    this.engGain?.gain.setTargetAtTime(engLevel, t, 0.07);

    // Wind rush scales smoothly with speed
    const speedNorm = Math.min(1, params.speedKmh / 290);
    this.windFilter?.frequency.setTargetAtTime(280 + speedNorm * 1200, t, 0.12);
    this.windGain?.gain.setTargetAtTime(params.active ? speedNorm * 0.12 : 0.01, t, 0.15);

    // Rain intensity (slightly muted inside tunnel)
    const rainTarget = params.rainIntensity * (params.inTunnel ? 0.03 : 0.14);
    this.rainGain?.gain.setTargetAtTime(rainTarget, t, 0.25);

    // Tire screech
    const slipAmt = Math.max(0, Math.min(1, params.slip));
    this.tireGain?.gain.setTargetAtTime(params.active ? slipAmt * 0.11 : 0, t, 0.05);
  }

  playImpact(strength: number) {
    if (!this.started || !this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.45, Math.max(0.08, strength * 0.35));

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320 + strength * 400, t);
    filter.frequency.exponentialRampToValueAtTime(60, t + 0.28);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.32);
  }

  playThunder() {
    if (!this.started || !this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, t);
    filter.frequency.exponentialRampToValueAtTime(42, t + 2.2);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.28, t + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 2.6);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
    src.stop(t + 2.7);
  }

  playHorn() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    for (const freq of [392, 494]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.03);
      gain.gain.setValueAtTime(0.1, t + 0.24);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    }
  }

  playCheckpointChime() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const start = t + idx * 0.07;
      osc.frequency.setValueAtTime(f, start);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.28);
    });
  }

  playMissionFanfare() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const start = t + idx * 0.09;
      osc.frequency.setValueAtTime(f, start);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  }

  dispose() {
    try {
      this.engOsc1?.stop();
      this.engOsc2?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.started = false;
  }
}
