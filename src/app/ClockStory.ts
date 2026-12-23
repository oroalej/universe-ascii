import { ClockLoan } from '@/app/ClockLoan.ts';
import type { SimulationClock } from '@/app/SimulationClock.ts';
import { StagedTime } from '@/app/TimeControl.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';

/** A story that takes place in the solar system: it sets the clock, and gives it back when it is left. */
export abstract class ClockStory extends StagedTime {
  private readonly loan = new ClockLoan();

  /** What the clock shows. */
  abstract get tdb(): number;
  /** Days that the clock moves in a second, while the story plays. */
  abstract get pace(): number;

  /** Simulated seconds per second at the moment. */
  get clockRate(): number {
    return this.playing ? this.pace * SECONDS_PER_DAY : 0;
  }

  /** The date that the clock goes back to, while the story has it. */
  get dateBefore(): number | null {
    return this.loan.date;
  }

  /** Changes that date, for a link that is opened in the middle of the story. */
  goBackTo(tdb: number): void {
    this.loan.goBackTo(tdb);
  }

  borrowClock(clock: SimulationClock): void {
    this.loan.take(clock);
  }

  giveClockBack(clock: SimulationClock): void {
    this.active = false;
    this.loan.giveBack(clock, this.tdb);
  }
}
