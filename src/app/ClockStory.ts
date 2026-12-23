import type { SimulationClock } from '@/app/SimulationClock.ts';
import { StagedTime } from '@/app/TimeControl.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';

/** What the clock of the solar system did before a story borrowed it. */
interface Borrowed {
  tdb: number;
  rate: number;
  playing: boolean;
}

/** A story that takes place in the solar system: it sets the clock, and gives it back when it is left. */
export abstract class ClockStory extends StagedTime {
  private borrowed: Borrowed | null = null;

  /** What the clock shows. */
  abstract get tdb(): number;
  /** Days that the clock moves in a second, while the story plays. */
  abstract get pace(): number;

  /** Simulated seconds per second at the moment. */
  get clockRate(): number {
    return this.playing ? this.pace * SECONDS_PER_DAY : 0;
  }

  /** The date that the clock goes back to, or null while the story does not hold it. */
  get borrowedTdb(): number | null {
    return this.borrowed?.tdb ?? null;
  }

  /** Keeps what the clock showed when the story opened. */
  borrowClock({ tdb, rate, playing }: SimulationClock): void {
    this.borrowed ??= { tdb, rate, playing };
  }

  /** Once the story is left, the clock goes on where it was, unless it was just set to another date. */
  giveClockBack(clock: SimulationClock): void {
    this.active = false;
    if (!this.borrowed) return;
    if (clock.tdb === this.tdb) clock.set(this.borrowed.tdb);
    clock.setRate(this.borrowed.rate);
    clock.playing = this.borrowed.playing;
    this.borrowed = null;
  }
}
