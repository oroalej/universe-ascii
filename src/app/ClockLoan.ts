import type { SimulationClock } from '@/app/SimulationClock.ts';

/** What the clock of the solar system did before a story borrowed it. */
export class ClockLoan {
  private before: { tdb: number; rate: number; playing: boolean } | null = null;

  /** Keeps what the clock shows, unless the story has it already. */
  borrow({ tdb, rate, playing }: SimulationClock): void {
    this.before ??= { tdb, rate, playing };
  }

  /**
   * The clock goes on where it was, unless it was just set to another date.
   * @param shown the date that the story has set it to
   */
  giveBack(clock: SimulationClock, shown: number): void {
    const { before } = this;
    if (!before) return;
    if (clock.tdb === shown) clock.set(before.tdb);
    clock.setRate(before.rate);
    clock.playing = before.playing;
    this.before = null;
  }
}
