import type { Simulation } from '@/app/Simulation.ts';

/**
 * Time for a wind, in days. It keeps pace with the simulation until the clock runs so fast that the
 * wind would only flicker, and then goes on at that pace.
 */
export class WindClock {
  days = 0;
  private last = Number.NaN;
  private readonly maxDaysPerSecond: number;

  constructor(maxDaysPerSecond: number) {
    this.maxDaysPerSecond = maxDaysPerSecond;
  }

  update({ snapshot }: Simulation, realSeconds: number): void {
    const passed = snapshot.tdb - this.last;
    this.last = snapshot.tdb;
    if (Number.isNaN(passed)) return;
    // A jump to another date is no reason for the wind to race.
    const most = this.maxDaysPerSecond * Math.min(realSeconds, 0.1);
    this.days += Math.min(most, Math.max(-most, passed));
  }
}
