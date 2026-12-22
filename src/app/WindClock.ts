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

  /** @param scale how many times longer than usual the wind needs for everything */
  update({ snapshot }: Simulation, realSeconds: number, scale = 1): void {
    const passed = (snapshot.tdb - this.last) / scale;
    this.last = snapshot.tdb;
    if (Number.isNaN(passed)) return;
    // A jump to another date is no reason for the wind to race.
    const most = this.maxDaysPerSecond * Math.min(realSeconds, 0.1);
    this.days += Math.min(most, Math.max(-most, passed));
  }
}
