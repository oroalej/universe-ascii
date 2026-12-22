import { cometNow } from '@/app/comets.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { add, length, type Vec3 } from '@/core/math/vec3.ts';
import { isComet } from '@/core/physics/cometTails.ts';
import { tailPlaces } from '@/scene/cometGrains.ts';

/** Names of the two tails. Only the comet in focus has them. */
export const cometMarks = [
  { id: 'comet-gas-tail', label: 'Gas tail' },
  { id: 'comet-dust-tail', label: 'Dust tail' },
] as const;
/** Smallest length of a tail with a name, as a share of its distance. */
const SMALLEST = 0.08;

/** Where the names go, relative to the camera, in the order of `cometMarks`. */
export function locateCometMarks(simulation: Simulation, shown: boolean): Vec3[][] {
  const { focusId } = simulation.rig;
  const view = simulation.views.get(focusId);
  const comet = shown && isComet(focusId) ? cometNow(simulation, focusId) : null;
  if (!comet || !view || comet.now.awake === 0) return [[], []];
  const { gas, dust } = tailPlaces(comet, simulation.snapshot.tdb);
  return [gas, dust].map((place) =>
    place && length(place) > SMALLEST * view.cameraDistance
      ? [add([0, 0, 0], place, view.local)]
      : [],
  );
}
