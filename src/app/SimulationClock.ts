import { TimeControl } from '@/app/TimeControl.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

/** Simulation time, kept in TDB days since J2000. Its rate is simulated seconds per real second. */
export class SimulationClock extends TimeControl {
  tdb = utcMsToTdb(Date.now());
  private readonly start: number;
  private readonly end: number;

  constructor(start: number, end: number) {
    super(true, 1);
    this.start = start;
    this.end = end;
  }

  advance(realSeconds: number): void {
    if (this.playing) this.set(this.tdb + (realSeconds * this.rate) / SECONDS_PER_DAY);
  }

  /** Dates outside the ephemeris are clamped to its first or last day. */
  set(tdb: number): void {
    if (Number.isFinite(tdb)) this.tdb = Math.min(this.end, Math.max(this.start, tdb));
  }

  now(): void {
    this.set(utcMsToTdb(Date.now()));
  }

  get atLimit(): boolean {
    return this.tdb <= this.start || this.tdb >= this.end;
  }
}
