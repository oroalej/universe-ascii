import type { TimeControl } from '@/app/SimulationClock.ts';
import { FIRST_WAVE, TIME_SECONDS } from '@/core/gravity/firstWave.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { readTable } from '@/core/math/table.ts';

/** Seconds on arrival: the last few laps, until the last wave has left the picture. */
const START = -0.35;
const END = 0.2;
const USUAL_RATE = 1 / 20;
/**
 * Laps get ten times shorter towards the crash. Time slows down with them, so that the eye can follow,
 * and picks up again for the waves on their way out. Seconds, and the share of the usual rate.
 */
const PACE = [
  [START, 1],
  [-0.1, 0.55],
  [-0.02, 0.2],
  [0, 0.1],
  [0.012, 0.14],
  [0.05, 0.4],
  [0.1, 1],
  [END, 1],
];

/**
 * Time while two black holes fall together, in seconds before and after the crash as it reached the
 * Earth. All of it is over in less than a second, so it runs slowly, and starts again at the end.
 */
export class MergerTime implements TimeControl {
  seconds = START;
  rate = USUAL_RATE;
  playing: boolean;
  /** Whether the view is open. The clock of the solar system goes on without it. */
  active = false;

  constructor(playing: boolean) {
    this.playing = playing;
  }

  advance(realSeconds: number): void {
    if (!this.active || !this.playing) return;
    this.seconds += this.pace * realSeconds;
    if (this.seconds > END) this.seconds = START;
    if (this.seconds < START) this.seconds = END;
  }

  /** Seconds per second right now. Real time stays real time. */
  get pace(): number {
    return Math.abs(this.rate) === 1 ? this.rate : this.rate * readTable(PACE, this.seconds)[0];
  }

  /** Dims the picture at the very end, before it starts over. 1 is full light. */
  get curtain(): number {
    return Math.min(1, 0.1 + (END - this.seconds) / 0.02);
  }

  /** In units of the model in core/gravity/firstWave.ts. */
  get time(): number {
    return this.seconds / TIME_SECONDS;
  }

  /** The moment at which this reached the Earth, TDB days since J2000. */
  get tdb(): number {
    return FIRST_WAVE.arrival + this.seconds / SECONDS_PER_DAY;
  }

  set(seconds: number): void {
    this.seconds = Math.min(END, Math.max(START, seconds));
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  reverse(): void {
    this.rate = -this.rate;
  }

  togglePlaying(): void {
    this.playing = !this.playing;
  }

  /** Starts over. */
  now(): void {
    this.seconds = START;
    this.rate = Math.abs(this.rate);
    this.playing = true;
  }
}
