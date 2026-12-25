import type { Navigator } from '@/app/Navigator.ts';
import { releaseClock } from '@/app/reach.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { leaveTrip } from '@/app/trip.ts';
import { type Place, type ToggleId, useSettings } from '@/state/settings.ts';

/** Fastest clock that still lets you watch a body turn; overview speeds make it a blur. */
export const CLOSE_UP_RATE = 1800;
/** Slow enough for the Earth to pass below a satellite. */
export const SATELLITE_RATE = 60;
/** Any faster, and Mercury or the turning Sun becomes a blur. */
export const INNER_RATE = 86_400;

/** A trip to a place, and how to look at it. */
export interface Visit {
  /** What changes on the clock. Speeds are in seconds per second. */
  clock?: {
    /** TDB days since J2000. A date that depends on the one on the clock is worked out once no story holds it. */
    date?: number | (() => number | undefined);
    rate?: number;
    /** Slows a faster clock down. A slower one, and the direction of time, stay as they are. */
    atMost?: number;
    /** Starts the clock, if it was paused. */
    playing?: true;
  };
  /** A layer that the view makes no sense without. */
  needs?: ToggleId;
  /** Where that is. Whatever is not in here goes back to how it is at the start. */
  place: Partial<Place>;
  fly: (navigator: Navigator) => void;
}

/** Every view starts here: it sets the clock, then the settings, and sends the camera off. */
export function visit(simulation: Simulation, { clock = {}, needs, place, fly }: Visit): void {
  const { rate, atMost = Infinity, playing } = clock;
  const { clock: own, navigator, mission } = simulation;
  if (!place.mission) mission.release(own);
  if (!place.birthday) simulation.birthday.giveClockBack(own);
  if (!place.trip) leaveTrip(simulation);
  if (!place.visitor) simulation.visitors.giveClockBack(own);
  if (!place.apophis) simulation.apophis.giveClockBack(own);
  if (!place.voyage) simulation.voyage.giveClockBack(own);
  if (!place.collision) simulation.collision.giveClockBack(own);
  // The story about our light holds the clock. No other view should get to see that.
  if (!place.reach) releaseClock(simulation);
  let { date } = clock;
  if (typeof date === 'function') {
    simulation.refresh();
    date = date();
  }
  if (date !== undefined) own.set(date);
  if (rate !== undefined) own.setRate(rate);
  if (Math.abs(own.rate) > atMost) own.setRate(Math.sign(own.rate) * atMost);
  if (playing) own.playing = true;
  const { goTo, setToggle } = useSettings.getState();
  if (needs) setToggle(needs, true);
  goTo(place);
  fly(navigator);
  simulation.notify();
}
