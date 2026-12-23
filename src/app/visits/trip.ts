import type { SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { TRIP_PLACE } from '@/app/trip.ts';
import { freeClock } from '@/app/visits/freeClock.ts';
import { visit } from '@/app/visits/visit.ts';
import type { TripChoice } from '@/core/trip/choice.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that it is the right one. */
const JUST_PAST = 1e-3;

/**
 * Shows how long a vehicle takes to a place. What is not given stays as it was.
 * @param again from the start, even if only the vehicle is another one
 */
export function visitTrip(
  simulation: Simulation,
  change: Partial<TripChoice> = {},
  again = false,
): void {
  const { trip } = simulation;
  const open = useSettings.getState().trip !== null;
  const before = trip.film;
  choose(simulation, { ...trip.choice, ...change });
  trip.setRate(1);
  // The same way with another vehicle goes on where it was. All others are shown from the start.
  if (again || !open || trip.film !== before) {
    trip.seek(0);
    trip.playing = true;
    usualView(simulation);
  }
  simulation.notify();
}

/** Goes to one of the stages of the film that is open. */
export function visitTripStage(simulation: Simulation, stage: number): void {
  const { trip } = simulation;
  if (!trip.film) return;
  trip.seek(trip.film.stageStarts[stage] + JUST_PAST);
  trip.playing = true;
  trip.setRate(1);
  usualView(simulation);
  simulation.notify();
}

/** The film from a link, from where the link was copied. It waits there. */
export function showTrip(
  simulation: Simulation,
  { choice, seconds }: NonNullable<SharedView['trip']>,
): void {
  const { trip } = simulation;
  choose(simulation, choice);
  trip.setRate(1);
  trip.seek(seconds);
  trip.playing = seconds <= JUST_PAST;
}

/** Back to the usual side and distance. */
function usualView({ rig, trip }: Simulation): void {
  if (rig.focusId !== TRIP_PLACE) return;
  rig.face();
  rig.zoom(trip.shot / rig.aim);
}

/** Opens the story, or changes what it is about. */
function choose(simulation: Simulation, choice: TripChoice): void {
  const { trip, clock } = simulation;
  trip.choose(choice);
  if (useSettings.getState().trip) {
    useSettings.setState({ trip: choice });
    return;
  }
  freeClock(simulation);
  trip.renew();
  trip.borrowClock(clock);
  trip.active = true;
  // The camera leaves with the first frame of the film.
  visit(simulation, { place: { trip: choice }, fly: () => {} });
}
