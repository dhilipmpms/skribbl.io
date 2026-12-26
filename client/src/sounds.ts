/**
 * Lightweight original Web Audio API sound effects synthesizer.
 * Zero external audio files required, unlocks smoothly on first user gesture.
 */

export type SoundType =
  | 'tick'
  | 'correct'
  | 'close'
  | 'turn-start'
  | 'turn-end'
  | 'game-over'
  | 'join'
  | 'hint';

class StudioSounds {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.08,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  play(sound: SoundType): void {
    switch (sound) {
      case 'tick':
        this.tone(820, 0.055, 'triangle', 0.045);
        break;
      case 'correct':
        this.tone(523.25, 0.12, 'triangle', 0.09, 0);
        this.tone(659.25, 0.12, 'triangle', 0.09, 0.07);
        this.tone(783.99, 0.22, 'triangle', 0.1, 0.14);
        break;
      case 'close':
        this.tone(380, 0.1, 'sine', 0.07, 0);
        this.tone(440, 0.14, 'sine', 0.07, 0.09);
        break;
      case 'hint':
        this.tone(698.46, 0.09, 'sine', 0.06, 0);
        this.tone(880, 0.12, 'sine', 0.05, 0.07);
        break;
      case 'turn-start':
        this.tone(392, 0.1, 'triangle', 0.07, 0);
        this.tone(523.25, 0.18, 'triangle', 0.08, 0.08);
        break;
      case 'turn-end':
        this.tone(440, 0.14, 'triangle', 0.07, 0);
        this.tone(349.23, 0.22, 'triangle', 0.07, 0.1);
        break;
      case 'game-over':
        this.tone(523.25, 0.14, 'triangle', 0.09, 0);
        this.tone(659.25, 0.14, 'triangle', 0.09, 0.11);
        this.tone(783.99, 0.14, 'triangle', 0.09, 0.22);
        this.tone(1046.5, 0.38, 'triangle', 0.11, 0.33);
        break;
      case 'join':
        this.tone(480, 0.08, 'sine', 0.05, 0, 620);
        break;
    }
  }
}

export const sounds = new StudioSounds();
