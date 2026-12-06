class MahjongSound {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  public muted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockHandler = () => {
        this.unlock();
        if (this.unlocked) {
          window.removeEventListener('touchstart', unlockHandler, true);
          window.removeEventListener('pointerdown', unlockHandler, true);
          window.removeEventListener('click', unlockHandler, true);
        }
      };
      window.addEventListener('touchstart', unlockHandler, true);
      window.addEventListener('pointerdown', unlockHandler, true);
      window.addEventListener('click', unlockHandler, true);
    }
  }

  private getOrCreateContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    return this.ctx;
  }

  /**
   * Unlocks iOS Safari Web Audio by resuming AudioContext and playing a 1-sample silent buffer
   * inside a direct user gesture (touchstart / pointerdown / click).
   */
  unlock(): void {
    const ctx = this.getOrCreateContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      if (ctx.state === 'running') {
        this.unlocked = true;
      }
    } catch {
      // Ignore unlock errors
    }
  }

  private runWithContext(fn: (ctx: AudioContext) => void): void {
    if (this.muted) return;
    const ctx = this.getOrCreateContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          this.unlocked = true;
          fn(ctx);
        })
        .catch(() => {});
    } else {
      fn(ctx);
    }
  }

  /** Soft tap when selecting a tile */
  playSelectTap(): void {
    this.runWithContext((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(900, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.025);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
    });
  }

  /** Crisp mahjong tile discard clack (ivory impact + short percussive click) */
  playTileClack(): void {
    this.runWithContext((ctx) => {
      const now = ctx.currentTime;

      // 1. Woody/ivory body resonance
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.055);
      oscGain.gain.setValueAtTime(0.45, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);

      // 2. Short crisp click transient (filtered noise burst)
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.028);
      const noiseBuf = ctx.createBuffer(1, length, sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.Q.setValueAtTime(1.4, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.55, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
    });
  }

  /** Call chime for Pong / Chow / Kong */
  playCallChime(): void {
    this.runWithContext((ctx) => {
      const now = ctx.currentTime;
      [587.33, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = now + i * 0.07;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.28, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.22);
      });
    });
  }

  /** Celebratory chord for Win (食糊) */
  playWinFanfare(): void {
    this.runWithContext((ctx) => {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = now + i * 0.09;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.32, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.46);
      });
    });
  }
}

export const soundFX = new MahjongSound();
