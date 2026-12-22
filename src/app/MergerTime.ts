import type { TimeControl } from '@/app/SimulationClock.ts';
import { FIRST, FIRST_WAVE, TIME_SECONDS } from '@/core/gravity/firstWave.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';

/** Seconds on arrival. The start is as early as the model goes. */
const START = FIRST * TIME_SECONDS;
/** Long enough for the last wave to leave the picture. */
const END = 0.2;
/** Slow enough to follow the last laps by eye. */
const USUAL_RATE = 1 / 50;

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
    this.seconds += this.rate * realSeconds;
    if (this.seconds > END) this.seconds = START;
    if (this.seconds < START) this.seconds = END;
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
