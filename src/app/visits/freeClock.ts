import { releaseClock } from '@/app/reach.ts';
import type { Simulation } from '@/app/Simulation.ts';

/** Before a story takes the clock over, whichever story still has it gives it back. */
export function freeClock(simulation: Simulation): void {
  const { birthday, apophis, visitors, collision, mission, clock } = simulation;
  mission.release(clock);
  birthday.giveClockBack(clock);
  apophis.giveClockBack(clock);
  visitors.giveClockBack(clock);
  collision.giveClockBack(clock);
  releaseClock(simulation);
}
