import { releaseClock } from '@/app/reach.ts';
import type { Simulation } from '@/app/Simulation.ts';

/** Before a story takes the clock over, whichever story still has it gives it back. */
export function freeClock(simulation: Simulation): void {
  const { birthday, apophis, clock } = simulation;
  birthday.giveClockBack(clock);
  apophis.giveClockBack(clock);
  releaseClock(simulation);
}
