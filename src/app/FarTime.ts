import type { TimeControl } from '@/app/SimulationClock.ts';
import { DRIFT_LIMIT } from '@/core/stars/drift.ts';

interface Range {
  /** Years per second. */
  usualRate: number;
  /** Years from today, each way, over which the motion is known well enough. */
  limit: number;
  /** Closer to today than this, on the way back, it is today. */
  near: number;
}

/** Fast enough to see the stars move, slow enough to follow one with your eyes. */
const NEARBY_STARS: Range = { usualRate: 1000, limit: DRIFT_LIMIT, near: 20 };
/**
 * One turn of the arms in three quarters of a minute. The limit is that of the Sun's path: two laps,
 * after which small errors in today's speeds have grown too large.
 */
const GALAXY: Range = { usualRate: 5e6, limit: 450e6, near: 1e5 };

/** Share of the way back to today that is left after a second, once the view is left. */
const LEFT_AFTER_SECOND = 0.002;

/**
 * The time in views where nothing moves visibly before the clock ends in 2200: years from the date
 * on the clock.
 */
export class FarTime implements TimeControl {
  years = 0;
  rate: number;
  playing: boolean;
  /** Whether such a view is open. Otherwise everything returns to where it is today. */
  active = false;

  private constructor(
    playing: boolean,
    private readonly range: Range,
  ) {
    this.playing = playing;
    this.rate = range.usualRate;
  }

  /** For the map of nearby stars. */
  static nearbyStars = (playing: boolean): FarTime => new FarTime(playing, NEARBY_STARS);
  /** For the Milky Way from outside. */
  static galaxy = (playing: boolean): FarTime => new FarTime(playing, GALAXY);

  advance(realSeconds: number): void {
    const { usualRate, limit, near } = this.range;
    if (!this.active) {
      this.rate = usualRate;
      this.years *= LEFT_AFTER_SECOND ** realSeconds;
      if (Math.abs(this.years) < near) this.years = 0;
      return;
    }
    if (!this.playing) return;
    this.years += this.rate * realSeconds;
    if (Math.abs(this.years) < limit) return;
    // At the end of what is known, turn around.
    this.years = Math.sign(this.years) * limit;
    this.rate = -Math.sign(this.years) * Math.abs(this.rate);
  }

  set(years: number): void {
    const { limit } = this.range;
    this.years = Math.min(limit, Math.max(-limit, years));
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
