import type { NozzleId } from './types';

export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private sprayFilter: BiquadFilterNode | null = null;
  private sprayGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private started = false;
  private activeNozzle: NozzleId = 'wide40';
  private spraying = false;

  public unlock(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.muted ? 0 : 0.7;
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // Synthesize 2-second loopable pink-tinted noise buffer for water jet hiss.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.24) * 1.4));
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.85;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.start();

    this.noiseSource = source;
    this.sprayFilter = filter;
    this.sprayGain = gain;
    this.started = true;
    this.updateSprayEnvelope();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.7, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setSprayState(spraying: boolean, nozzle: NozzleId): void {
    if (this.spraying === spraying && this.activeNozzle === nozzle) return;
    this.spraying = spraying;
    this.activeNozzle = nozzle;
    this.updateSprayEnvelope();
  }

  private updateSprayEnvelope(): void {
    if (!this.ctx || !this.sprayGain || !this.sprayFilter) return;
    const now = this.ctx.currentTime;

    if (!this.spraying) {
      this.sprayGain.gain.setTargetAtTime(0, now, 0.035);
      return;
    }

    if (this.activeNozzle === 'fan15') {
      this.sprayFilter.frequency.setTargetAtTime(2600, now, 0.05);
      this.sprayFilter.Q.setTargetAtTime(1.15, now, 0.05);
      this.sprayGain.gain.setTargetAtTime(0.18, now, 0.025);
    } else if (this.activeNozzle === 'wide40') {
      this.sprayFilter.frequency.setTargetAtTime(1550, now, 0.05);
      this.sprayFilter.Q.setTargetAtTime(0.75, now, 0.05);
      this.sprayGain.gain.setTargetAtTime(0.16, now, 0.025);
    } else {
      this.sprayFilter.frequency.setTargetAtTime(920, now, 0.06);
      this.sprayFilter.Q.setTargetAtTime(0.55, now, 0.06);
      this.sprayGain.gain.setTargetAtTime(0.14, now, 0.03);
    }
  }

  public playSparkle(isBig: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isBig ? 'triangle' : 'sine';
    const base = isBig ? 987.77 : 783.99;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.33, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isBig ? 0.14 : 0.09, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playNozzleClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.045);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playRevealFanfare(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + idx * 0.095;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.72);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.76);
    });
  }

  public dispose(): void {
    if (this.noiseSource) {
      try {
        this.noiseSource.stop();
      } catch {
        // Ignore if already stopped.
      }
      this.noiseSource.disconnect();
    }
    this.sprayFilter?.disconnect();
    this.sprayGain?.disconnect();
    this.masterGain?.disconnect();
    if (this.ctx) {
      void this.ctx.close();
    }
    this.ctx = null;
    this.started = false;
  }
}
