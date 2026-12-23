import { median } from '@/core/math/median.ts';

/** Frames that are judged together: this many, or fewer if they take longer than a second. */
const WINDOW = { most: 40, least: 4, time: 1000 };
/** Time that a new view gets to load its data and shaders before anything counts, milliseconds. */
const SETTLES = 1200;
/** The most that a single frame counts, milliseconds. A tab that was hidden looks like a long one. */
const LONGEST = 250;
/** Above this many milliseconds between two frames, a view is slow: fewer than 45 a second. */
const SLOW = 22;
/** Above this one, a single level is not going to be enough. */
const CRAWLING = 90;
/** Share of the time between two frames from which on the graphics card is what holds them up. */
const BUSY = 0.4;
/** Less detail has to make frames this much shorter, or it is not what they are waiting for. */
const HELPS = 0.9;
/** Smooth time after which more detail gets a try, milliseconds. It doubles each time that fails. */
const PATIENCE = { first: 6000, most: 300_000 };
/** More detail gets no try if the graphics card would need longer than this, milliseconds. */
const ROOM = 14;
/** How much longer it needs for the next finer level, at most. */
const GROWTH = 2.2;

/**
 * Finds out how much detail a computer can keep up with, from the time between frames and, where the
 * browser tells, the time that the graphics card works on each. Level 0 is full detail.
 */
export class Quality {
  level = 0;
  private readonly intervals: number[] = [];
  private readonly works: number[] = [];
  private elapsed = 0;
  private settling = SETTLES;
  private smoothFor = 0;
  private patience = PATIENCE.first;
  /** The level that the last tries with less detail started from, and how long a frame took there. */
  private from: { level: number; interval: number } | null = null;
  /** Set when a try with more detail is under way. */
  private trying = false;
  /** Set when less detail did not help in this view. */
  private pointless = false;

  constructor(private readonly lowest: number) {}

  /** Another view, or another size of the picture: whatever was learned may be wrong now. */
  restart(): void {
    this.forget();
    this.smoothFor = 0;
    this.patience = PATIENCE.first;
    this.from = null;
    this.trying = false;
    this.pointless = false;
  }

  /** Full detail from now on, for somebody who does not want less. */
  reset(): void {
    this.restart();
    this.level = 0;
  }

  /**
   * @param interval milliseconds since the last frame
   * @param work milliseconds that the graphics card took for a recent frame; null if that is unknown
   */
  sample(interval: number, work: number | null): void {
    const time = Math.min(interval, LONGEST);
    if (this.settling > 0) {
      this.settling -= time;
      return;
    }
    this.intervals.push(time);
    this.elapsed += time;
    if (work !== null) this.works.push(work);
    const { length } = this.intervals;
    const enough = length >= WINDOW.least && this.elapsed >= WINDOW.time;
    if (!enough && length < WINDOW.most) return;
    const { elapsed } = this;
    const usual = median(this.intervals);
    const usualWork = this.works.length > 0 ? median(this.works) : null;
    this.clear();
    this.judge(usual, usualWork, elapsed);
  }

  private judge(interval: number, work: number | null, elapsed: number): void {
    const slow = interval > SLOW;
    if (this.from && slow && interval > HELPS * this.from.interval && this.level === this.lowest) {
      this.move(this.from.level);
      this.from = null;
      this.pointless = true;
      return;
    }
    if (slow) {
      this.smoothFor = 0;
      if (this.trying) this.patience = Math.min(PATIENCE.most, 2 * this.patience);
      this.trying = false;
      const guilty = work === null || work > BUSY * interval;
      if (this.pointless || !guilty || this.level === this.lowest) return;
      this.from ??= { level: this.level, interval };
      this.move(Math.min(this.lowest, this.level + (interval > CRAWLING ? 2 : 1)));
      return;
    }
    this.from = null;
    this.smoothFor += elapsed;
    if (this.level === 0 || this.smoothFor < this.patience) return;
    if (work !== null && work * GROWTH > ROOM) return;
    this.smoothFor = 0;
    this.trying = true;
    this.move(this.level - 1);
  }

  private move(level: number): void {
    this.level = level;
    this.forget();
  }

  /** The next frames get used to the change first. */
  private forget(): void {
    this.clear();
    this.settling = SETTLES;
  }

  private clear(): void {
    this.intervals.length = 0;
    this.works.length = 0;
    this.elapsed = 0;
  }
}
