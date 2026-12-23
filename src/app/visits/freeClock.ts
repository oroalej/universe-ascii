import { releaseClock } from '@/app/reach.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { leaveTrip } from '@/app/trip.ts';

/** Before a story takes the clock over, whichever story still has it gives it back. */
export function freeClock(simulation: Simulation): void {
  const { birthday, apophis, clock } = simulation;
  birthday.giveClockBack(clock);
  leaveTrip(simulation);
  apophis.giveClockBack(clock);
  releaseClock(simulation);
}
