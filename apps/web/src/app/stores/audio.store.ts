import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type Sfx = 'tap' | 'reveal' | 'correct' | 'wrong' | 'coin' | 'chest' | 'unlock' | 'fanfare' | 'whoosh' | 'drum' | 'suspense' | 'sting';

type Note = [freq: number, start: number, dur: number, type?: OscillatorType, gain?: number];

/** Synthesized sound effects (Web Audio). Music tracks (the final) are files under /assets/audio. */
const SFX: Record<Sfx, Note[]> = {
  tap: [[660, 0, 0.06, 'triangle', 0.15]],
  reveal: [[523, 0, 0.1, 'triangle'], [784, 0.08, 0.18, 'triangle']],
  correct: [[659, 0, 0.12, 'square', 0.12], [880, 0.1, 0.12, 'square', 0.12], [1319, 0.2, 0.25, 'triangle']],
  wrong: [[196, 0, 0.22, 'sawtooth', 0.1], [147, 0.15, 0.3, 'sawtooth', 0.1]],
  coin: [[988, 0, 0.07, 'square', 0.1], [1319, 0.06, 0.18, 'square', 0.1]],
  chest: [[262, 0, 0.12, 'triangle'], [330, 0.1, 0.12, 'triangle'], [392, 0.2, 0.12, 'triangle'], [523, 0.3, 0.4, 'triangle']],
  unlock: [[784, 0, 0.08, 'triangle'], [1047, 0.07, 0.08, 'triangle'], [1568, 0.14, 0.2, 'sine']],
  fanfare: [[523, 0, 0.15, 'square', 0.1], [659, 0.15, 0.15, 'square', 0.1], [784, 0.3, 0.15, 'square', 0.1], [1047, 0.45, 0.5, 'triangle', 0.18]],
  whoosh: [[220, 0, 0.35, 'sine', 0.08], [440, 0.05, 0.3, 'sine', 0.05]],
  drum: [[110, 0, 0.18, 'sine', 0.35], [70, 0.01, 0.22, 'triangle', 0.25]],
  suspense: [[98, 0, 1.2, 'sawtooth', 0.05], [103.8, 0, 1.2, 'sawtooth', 0.05], [146.8, 0.6, 1.2, 'triangle', 0.06]],
  sting: [[196, 0, 0.25, 'square', 0.08], [233, 0.2, 0.25, 'square', 0.08], [294, 0.4, 0.6, 'triangle', 0.14]],
};

const F3 = 174.61, G3 = 196.0, A3 = 220.0, B3 = 246.94;
const C4 = 261.63, D4 = 293.66, E4 = 329.63, F4 = 349.23, G4 = 392.0, A4 = 440.0, B4 = 493.88, C5 = 523.25, D5 = 587.33, E5 = 659.25;
/** 8 bars: C – G – Am – F, twice, with a simple original melody (0 = rest). */
const MUSIC_BARS: { chord: number[]; melody: number[] }[] = [
  { chord: [C4, E4, G4], melody: [E5, D5, C5, G4] },
  { chord: [G3, B3, D4], melody: [D5, 0, B4, G4] },
  { chord: [A3, C4, E4], melody: [C5, E5, D5, C5] },
  { chord: [F3, A3, C4], melody: [A4, 0, C5, 0] },
  { chord: [C4, E4, G4], melody: [G4, C5, E5, C5] },
  { chord: [G3, B3, D4], melody: [D5, B4, G4, 0] },
  { chord: [F3, A3, C4], melody: [A4, C5, A4, F4] },
  { chord: [G3, B3, D4], melody: [G4, B4, D5, 0] },
];

@Injectable({ providedIn: 'root' })
export class AudioStore {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private ctx: AudioContext | null = null;
  readonly muted = signal(false);

  private track: HTMLAudioElement | null = null;

  toggleMute(): void {
    this.muted.update((m) => !m);
    if (this.muted()) {
      this.stopTrack();
      this.pauseMusic();
    } else this.resumeMusic();
  }

  // ------------------------------------------------------------ background music
  // An original, cheerful loop synthesized on the fly (no audio file): arpeggios over C–G–Am–F,
  // a soft bass and a plucked melody. Big screen only; paused while the final plays its own music.
  private bgm: { gain: GainNode; timer: ReturnType<typeof setInterval>; next: number; step: number } | null = null;
  private bgmWanted = false;
  private bgmHeld = false;

  /** Starts the background music (call again after a user gesture if the browser blocked it). */
  startMusic(): void {
    this.bgmWanted = true;
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
    this.resumeMusic();
  }

  stopMusic(): void {
    this.bgmWanted = false;
    this.pauseMusic();
  }

  /** Pauses the background music while another soundtrack plays (the Millionaire final). */
  holdMusic(hold: boolean): void {
    this.bgmHeld = hold;
    if (hold) this.pauseMusic();
    else this.resumeMusic();
  }

  private resumeMusic(): void {
    if (!this.browser || this.muted() || this.bgm || !this.bgmWanted || this.bgmHeld) return;
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      const gain = this.ctx.createGain();
      const t = this.ctx.currentTime;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 2);
      gain.connect(this.ctx.destination);
      this.bgm = { gain, next: t + 0.1, step: 0, timer: setInterval(() => this.scheduleMusic(), 60) };
    } catch {
      /* audio unavailable */
    }
  }

  private pauseMusic(): void {
    const b = this.bgm;
    const ctx = this.ctx;
    this.bgm = null;
    if (!b || !ctx) return;
    clearInterval(b.timer);
    const t = ctx.currentTime;
    b.gain.gain.cancelScheduledValues(t);
    b.gain.gain.setValueAtTime(b.gain.gain.value, t);
    b.gain.gain.linearRampToValueAtTime(0, t + 0.8);
    setTimeout(() => b.gain.disconnect(), 1200);
  }

  private scheduleMusic(): void {
    const b = this.bgm;
    const ctx = this.ctx;
    if (!b || !ctx) return;
    const eighth = 60 / 104 / 2;
    if (b.next < ctx.currentTime - 1) b.next = ctx.currentTime + 0.05; // tab was in the background
    while (b.next < ctx.currentTime + 0.3) {
      this.musicStep(ctx, b.gain, b.step, b.next, eighth);
      b.next += eighth;
      b.step = (b.step + 1) % (MUSIC_BARS.length * 8);
    }
  }

  private musicStep(ctx: AudioContext, out: GainNode, step: number, t: number, eighth: number): void {
    const bar = MUSIC_BARS[Math.floor(step / 8)];
    const i = step % 8;
    const voice = (freq: number, dur: number, type: OscillatorType, vol: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    };
    // Arpeggio (chord tones, an octave up on the off-beats)
    const arp = [0, 1, 2, 1, 0, 1, 2, 1][i];
    voice(bar.chord[arp] * (i % 2 ? 2 : 1), eighth * 0.9, 'triangle', 0.35);
    // Bass on beats 1 and 3
    if (i === 0 || i === 4) voice(bar.chord[0] / 2, eighth * 3.5, 'sine', 0.7);
    // Melody on quarter notes
    const m = bar.melody[i >> 1];
    if (i % 2 === 0 && m) voice(m, eighth * 1.8, 'square', 0.12);
  }

  /** Plays a music file, replacing any track already playing; `loop` repeats it until stopTrack(). */
  playTrack(src: string, volume = 0.8, loop = false): void {
    if (!this.browser || this.muted()) return;
    this.stopTrack();
    try {
      const a = new Audio(src);
      a.volume = volume;
      a.loop = loop;
      this.track = a;
      void a.play().catch(() => {
        /* autoplay blocked or file missing — the game goes on silently */
      });
    } catch {
      /* audio unavailable */
    }
  }

  /** Stops the current track (short fade so it doesn't click). */
  stopTrack(): void {
    const a = this.track;
    this.track = null;
    if (!a) return;
    const step = () => {
      if (a.volume > 0.08) {
        a.volume = Math.max(0, a.volume - 0.08);
        setTimeout(step, 30);
      } else a.pause();
    };
    step();
  }

  play(name: Sfx): void {
    if (!this.browser || this.muted()) return;
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      const now = this.ctx.currentTime;
      for (const [freq, start, dur, type = 'sine', gain = 0.16] of SFX[name]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0, now + start);
        g.gain.linearRampToValueAtTime(gain, now + start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(g).connect(this.ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      }
    } catch {
      /* audio unavailable — visual feedback still shows */
    }
  }
}
