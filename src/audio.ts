import { WorldId } from './types';

interface WorldScale {
  notes: number[];
  waveform: OscillatorType;
  stepMs: number;
}

const WORLD_SCALES: Record<WorldId, WorldScale> = {
  'crystal-vault': {
    notes: [523.25, 659.25, 783.99, 987.77, 783.99, 659.25],
    waveform: 'sine',
    stepMs: 620,
  },
  'tycoon-city': {
    notes: [440, 523.25, 659.25, 739.99, 659.25, 554.37],
    waveform: 'triangle',
    stepMs: 520,
  },
  'pirate-cove': {
    notes: [293.66, 349.23, 440, 523.25, 440, 329.63],
    waveform: 'triangle',
    stepMs: 560,
  },
  'pharaoh-tomb': {
    notes: [293.66, 311.13, 369.99, 440, 369.99, 311.13],
    waveform: 'sine',
    stepMs: 660,
  },
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private currentWorld: WorldId = 'crystal-vault';
  private musicTimer: number | null = null;
  private noteIndex = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
    } else {
      this.startMusic(this.currentWorld);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    this.ensureContext();
  }

  startMusic(world: WorldId): void {
    this.currentWorld = world;
    this.stopMusic();
    if (this.muted || typeof window === 'undefined') return;
    const scale = WORLD_SCALES[world];
    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const freq = scale.notes[this.noteIndex % scale.notes.length];
      this.noteIndex += 1;
      this.playTone(freq, 0.28, 0.025, scale.waveform);
    }, scale.stepMs);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  playTap(): void {
    this.playTone(460, 0.045, 0.085, 'triangle', 760);
    window.setTimeout(() => this.playTone(920, 0.03, 0.03, 'sine'), 14);
  }
  playBlocked(): void {
    this.playTone(170, 0.09, 0.07, 'sine', 135);
    }
  
  playMatch(comboCount: number): void {
    const semitoneBoost = Math.min(comboCount - 1, 10);
    const root = 523.25 * Math.pow(2, semitoneBoost / 12);
    this.playTone(root, 0.14, 0.11, 'triangle');
    window.setTimeout(() => this.playTone(root * 1.25, 0.16, 0.1, 'triangle'), 50);
    window.setTimeout(() => this.playTone(root * 1.5, 0.24, 0.11, 'sine'), 100);
    if (comboCount >= 3) {
      window.setTimeout(() => this.playTone(root * 2, 0.28, 0.09, 'sine'), 145);
    }
  }


  playBooster(): void {
    this.playTone(392, 0.12, 0.1, 'sine', 784);
  }

  playWin(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      window.setTimeout(() => this.playTone(freq, 0.26, 0.12, 'triangle'), idx * 85);
    });
  }

  playLose(): void {
    [330, 293.66, 246.94].forEach((freq, idx) => {
      window.setTimeout(() => this.playTone(freq, 0.25, 0.11, 'sine'), idx * 120);
    });
  }

  private playTone(
    freq: number,
    durationSec: number,
    volume: number,
    type: OscillatorType,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }
}

export const sound = new SoundEngine();
