import type { SimulationClock } from '@/app/SimulationClock.ts';

/** What the clock of the solar system did before a story borrowed it to show other dates. */
export class ClockLoan {
  private before: { tdb: number; rate: number; playing: boolean } | null = null;

  /** What the clock showed then. Null while nothing is lent. */
  get date(): number | null {
    return this.before?.tdb ?? null;
  }

  /** Changes the date to go back to, for a link that was opened in the middle of the story. */
  goBackTo(tdb: number): void {
    if (this.before) this.before.tdb = tdb;
  }

  /** Keeps what the clock shows when the story opens. */
  take({ tdb, rate, playing }: SimulationClock): void {
    this.before ??= { tdb, rate, playing };
  }

  /**
   * Once the story is left, the clock goes on where it was, unless it was just set to another date.
   * @param shown the last date that the story set
   */
  giveBack(clock: SimulationClock, shown: number): void {
    if (!this.before) return;
    if (clock.tdb === shown) clock.set(this.before.tdb);
    clock.setRate(this.before.rate);
    clock.playing = this.before.playing;
    this.before = null;
  }
}
