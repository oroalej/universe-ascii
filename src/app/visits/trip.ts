import { leadOver, TRIP_PLACE } from '@/app/trip.ts';
import { machineInView } from '@/app/tripView.ts';
import { releaseClock } from '@/app/reach.ts';
import type { SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visit } from '@/app/visits/visit.ts';
import { fastest, type MachineId } from '@/core/trip/machines.ts';
import { type TripStageId, startOf } from '@/core/trip/story.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that it is the right one. */
const JUST_PAST = 1e-3;

/** The trip through space, from a stage on. */
export function visitTrip(simulation: Simulation, stage: TripStageId = 'record'): void {
  const { trip } = simulation;
  openTrip(simulation, trip.machine.id);
  usualView(simulation);
  leadOver(simulation);
  trip.seek(startOf(stage) + JUST_PAST);
  trip.filmed = trip.seconds;
  trip.playing = true;
  trip.setRate(1);
  simulation.notify();
}

/** Goes on with another machine from the same place in the film. */
export function tripWith(simulation: Simulation, id: MachineId): void {
  const { trip } = simulation;
  if (!useSettings.getState().trip) {
    trip.seek(0);
    openTrip(simulation, id);
    trip.playing = true;
  } else if (id !== trip.machine.id) changeTo(simulation, id);
  simulation.notify();
}

function changeTo(simulation: Simulation, id: MachineId): void {
  leadOver(simulation, machineInView(simulation.trip));
  simulation.trip.choose(id);
  useSettings.setState({ trip: id });
}

/** The film from a link, from where the link was copied. It waits there. */
export function showTrip(
  simulation: Simulation,
  { machine, seconds }: NonNullable<SharedView['trip']>,
): void {
  const { trip } = simulation;
  const id = machine ?? fastest.id;
  if (useSettings.getState().trip) changeTo(simulation, id);
  else openTrip(simulation, id);
  trip.seek(seconds);
  // The camera is on its way there already.
  if (trip.move) trip.filmed = trip.seconds;
  trip.setRate(1);
  trip.playing = seconds <= JUST_PAST;
}

/** Back to the usual side and distance. */
function usualView({ rig, trip }: Simulation): void {
  if (rig.focusId !== TRIP_PLACE) return;
  rig.rotate(-rig.yaw, -rig.pitch);
  rig.zoom(trip.shot / rig.aim);
}

function openTrip(simulation: Simulation, id: MachineId): void {
  const { trip, clock } = simulation;
  trip.choose(id);
  if (useSettings.getState().trip) return;
  trip.setRate(1);
  // Another story may still hold the clock.
  releaseClock(simulation);
  simulation.birthday.giveClockBack(clock);
  trip.borrowClock(clock);
  trip.active = true;
  // The camera leaves with the first frame of the film.
  visit(simulation, { place: { trip: id }, fly: () => {} });
}
