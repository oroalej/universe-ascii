import type { SimulationClock } from '@/app/SimulationClock.ts';
import { StagedTime } from '@/app/TimeControl.ts';

/** What the clock of the solar system did before a story borrowed it. */
interface Borrowed {
  tdb: number;
  rate: number;
  playing: boolean;
}

/** A story that plays in the real solar system: it sets the clock. */
export abstract class DatedTime extends StagedTime {
  private borrowed: Borrowed | null = null;

  /** What the clock shows, TDB days since J2000. */
  abstract get tdb(): number;

  /** Simulated seconds per second at the moment. */
  abstract get clockRate(): number;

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

  now(): void {
    this.seek(0);
  }
}
