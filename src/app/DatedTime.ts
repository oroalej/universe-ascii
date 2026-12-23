import { ClockLoan } from '@/app/ClockLoan.ts';
import type { SimulationClock } from '@/app/SimulationClock.ts';
import { StagedTime } from '@/app/TimeControl.ts';

/** A story that plays in the real solar system: it sets the clock, and gives it back once it is left. */
export abstract class DatedTime extends StagedTime {
  private readonly loan = new ClockLoan();

  /** What the clock shows, TDB days since J2000. */
  abstract get tdb(): number;

  /** Simulated seconds per second at the moment. */
  abstract get clockRate(): number;

  /** The date that the clock goes back to, while the story has it. */
  get dateBefore(): number | null {
    return this.loan.date;
  }

  borrowClock(clock: SimulationClock): void {
    this.loan.take(clock);
  }

  giveClockBack(clock: SimulationClock): void {
    this.active = false;
    this.loan.giveBack(clock, this.tdb);
  }

  now(): void {
    this.seek(0);
  }
}
