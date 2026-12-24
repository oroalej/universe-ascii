import { releaseClock } from '@/app/reach.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { leaveTrip } from '@/app/trip.ts';

/** Before a story takes the clock over, whichever story still has it gives it back. */
export function freeClock(simulation: Simulation): void {
  const { birthday, apophis, visitors, collision, mission, clock, voyage } = simulation;
  mission.release(clock);
  birthday.giveClockBack(clock);
  leaveTrip(simulation);
  apophis.giveClockBack(clock);
  visitors.giveClockBack(clock);
  collision.giveClockBack(clock);
  voyage.giveClockBack(clock);
  releaseClock(simulation);
}
