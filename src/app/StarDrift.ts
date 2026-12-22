import type { TimeControl } from '@/app/SimulationClock.ts';
import { DRIFT_LIMIT } from '@/core/stars/drift.ts';

/** Fast enough to see the stars move, slow enough to follow one with your eyes. Years per second. */
const USUAL_RATE = 1000;
/** Share of the way back to today that is left after a second, once the map is out of view. */
const LEFT_AFTER_SECOND = 0.002;

/**
 * The time on the map of nearby stars, in years from the date on the clock. The clock itself ends in
 * 2200, long before a star has moved visibly.
 */
export class StarDrift implements TimeControl {
  years = 0;
  rate = USUAL_RATE;
  playing: boolean;
  /** Whether the map is in view. Otherwise everything returns to where it is today. */
  active = false;

  constructor(playing: boolean) {
    this.playing = playing;
  }

  advance(realSeconds: number): void {
    if (!this.active) {
      this.rate = USUAL_RATE;
      this.years *= LEFT_AFTER_SECOND ** realSeconds;
      if (Math.abs(this.years) < 20) this.years = 0;
      return;
    }
    if (!this.playing) return;
    this.years += this.rate * realSeconds;
    if (Math.abs(this.years) < DRIFT_LIMIT) return;
    // At the end of what is known, turn around.
    this.years = Math.sign(this.years) * DRIFT_LIMIT;
    this.rate = -Math.sign(this.years) * Math.abs(this.rate);
  }

  set(years: number): void {
    this.years = Math.min(DRIFT_LIMIT, Math.max(-DRIFT_LIMIT, years));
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

  now(): void {
    this.years = 0;
  }
}
