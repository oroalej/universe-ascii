import { StoryTime } from '@/app/TimeControl.ts';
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

/** The gas bubbles are young: at the speed above they would be gone long before the Galaxy has turned. */
export const galaxyPace = (view: string | null): number =>
  view === 'bubbles' ? 1e6 : GALAXY.usualRate;

/**
 * One turn of the gas around the centre in 26 seconds. Clouds there last for one to four
 * million years: Jeffreson et al. 2018, MNRAS 478, 3380.
 */
const CORE: Range = { usualRate: 1e5, limit: 3e6, near: 1e3 };

/**
 * The gas next to the black hole takes 45,000 to 76,000 years for its orbits, which are only known well
 * enough for a few laps.
 */
const SPIRAL: Range = { usualRate: 2000, limit: 2e5, near: 50 };

/** Share of the way back to today that is left after a second, once the view is left. */
const LEFT_AFTER_SECOND = 0.002;

/**
 * The time in views where nothing moves visibly before the clock ends in 2200: years from the date
 * on the clock. Once such a view is left, everything returns to where it is today.
 */
export class FarTime extends StoryTime {
  years = 0;
  /** Years per second when the view opens. */
  usualRate: number;
  private readonly range: Range;

  private constructor(playing: boolean, range: Range) {
    super(playing, range.usualRate);
    this.range = range;
    this.usualRate = range.usualRate;
  }

  /** For the map of nearby stars. */
  static nearbyStars = (playing: boolean): FarTime => new FarTime(playing, NEARBY_STARS);
  /** For the Milky Way from outside. */
  static galaxy = (playing: boolean): FarTime => new FarTime(playing, GALAXY);
  /** For the gas around the centre of the Milky Way. */
  static core = (playing: boolean): FarTime => new FarTime(playing, CORE);
  /** For the gas next to its black hole. */
  static spiral = (playing: boolean): FarTime => new FarTime(playing, SPIRAL);

  advance(realSeconds: number): void {
    const { limit, near } = this.range;
    if (!this.active) {
      this.rate = this.usualRate;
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

  now(): void {
    this.years = 0;
  }
}
