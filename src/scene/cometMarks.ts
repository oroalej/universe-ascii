import { cometNow, tailShare } from '@/app/comets.ts';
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
  if (!shown || !view || !isComet(focusId)) return [[], []];
  const comet = cometNow(simulation, focusId);
  if (!comet || comet.now.awake === 0) return [[], []];
  const { gas, dust } = tailPlaces(comet, simulation.snapshot.tdb);
  const { gasTail, dustTail } = comet.now;
  return [gas, dust].map((place, i) => {
    if (!place || length(place) <= SMALLEST * view.cameraDistance) return [];
    const share = tailShare(focusId, view.cameraDistance, i === 0 ? gasTail : dustTail);
    return share > 0.1 ? [add([0, 0, 0], place, view.local)] : [];
  });
}
