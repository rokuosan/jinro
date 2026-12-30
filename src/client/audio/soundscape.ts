type SoundEffect =
  | "unlock"
  | "lock"
  | "select"
  | "dawn"
  | "night"
  | "tick"
  | "warn"
  | "verdict"
  | "victory"
  | "countdown";

class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") {
      return null;
    }
    const AudioCtx = window.AudioContext;
    if (AudioCtx === undefined) {
      return null;
    }
    if (this.ctx === null) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    ctx: AudioContext,
    frequency: number,
    startOffset: number,
    duration: number,
    gainPeak: number,
    type: OscillatorType = "sine",
  ): void {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  play(effect: SoundEffect): void {
    const ctx = this.ensureContext();
    if (ctx === null) {
      return;
    }
    switch (effect) {
      case "unlock":
        // すべての役職で完全に同一の和音を鳴らし、音からの役職漏れを防ぐ
        this.tone(ctx, 440, 0, 0.24, 0.07, "triangle");
        this.tone(ctx, 659.25, 0.05, 0.34, 0.05, "sine");
        break;
      case "lock":
        this.tone(ctx, 329.63, 0, 0.14, 0.06, "triangle");
        this.tone(ctx, 261.63, 0.045, 0.18, 0.04, "sine");
        break;
      case "select":
        this.tone(ctx, 523.25, 0, 0.09, 0.04, "sine");
        break;
      case "dawn":
        this.tone(ctx, 261.63, 0, 1.8, 0.08, "sine");
        this.tone(ctx, 392.0, 0.02, 1.5, 0.05, "triangle");
        this.tone(ctx, 523.25, 0.08, 1.2, 0.04, "sine");
        break;
      case "night":
        this.tone(ctx, 196.0, 0, 1.6, 0.06, "sine");
        this.tone(ctx, 233.08, 0.06, 1.4, 0.045, "sine");
        this.tone(ctx, 293.66, 0.12, 1.2, 0.035, "triangle");
        break;
      case "tick":
        this.tone(ctx, 740, 0, 0.06, 0.035, "sine");
        break;
      case "countdown":
        this.tone(ctx, 587.33, 0, 0.16, 0.075, "triangle");
        break;
      case "warn":
        this.tone(ctx, 523.25, 0, 0.18, 0.07, "triangle");
        this.tone(ctx, 523.25, 0.22, 0.26, 0.08, "triangle");
        break;
      case "verdict":
        this.tone(ctx, 146.83, 0, 0.75, 0.12, "triangle");
        this.tone(ctx, 220.0, 0.03, 0.55, 0.06, "sine");
        break;
      case "victory":
        this.tone(ctx, 261.63, 0, 1.1, 0.06, "triangle");
        this.tone(ctx, 329.63, 0.14, 1.1, 0.06, "triangle");
        this.tone(ctx, 392.0, 0.28, 1.2, 0.065, "triangle");
        this.tone(ctx, 523.25, 0.44, 1.6, 0.075, "sine");
        break;
    }
  }
}

export const soundscape = new SoundscapeEngine();
