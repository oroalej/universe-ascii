import type { GoalId } from '@/core/trip/goals.ts';
import type { MachineId } from '@/core/trip/machines.ts';

/** As a real spacecraft coasts, or straight ahead at top speed. */
export type FlightId = 'coast' | 'straight';

/** What the user has picked for a trip. */
export interface TripChoice {
  machine: MachineId;
  goal: GoalId;
  /** What to show where both are possible. */
  flight: FlightId;
}

/** What the story opens with. */
export const FIRST: TripChoice = { machine: 'starship', goal: 'mars', flight: 'coast' };
