import type { CameraPose } from '@/app/CameraRig.ts';
import { pairFrame, pivotId, type PointBody, pointSystem, type PointView } from '@/app/lagrange.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visit } from '@/app/visits/visit.ts';
import { bodies } from '@/core/bodies/index.ts';
import { identity } from '@/core/math/mat3.ts';

/** Craft go around L1 and L2 in half a year. JPL plans some of their paths only days ahead. */
const LOOP_DAYS = 200;

/** A date from which all craft that are at L1 or L2 now can be followed for a whole loop. */
function loopStart({ store, clock }: Simulation): number | undefined {
  const ends = bodies.flatMap(({ id, spacecraft }) => {
    const pack = spacecraft?.lagrangePoint && store.spacecraftPack(id);
    return pack && pack.start <= clock.tdb && clock.tdb <= pack.end ? [pack.end] : [];
  });
  const start = Math.min(...ends) - LOOP_DAYS;
  return start < clock.tdb ? start : undefined;
}

/**
 * Lagrange points of a body: all five, those next to it, or one of them. The camera turns with the two
 * bodies, so that the points stay where they are.
 */
export function visitPoints(
  simulation: Simulation,
  id: PointBody,
  view: PointView = pointSystem(id).first,
  pose: Partial<CameraPose> = {},
  instant?: boolean,
): void {
  const { views } = pointSystem(id);
  const { rate, distance, yaw, pitch } = views[view] ?? views.all;
  const axes = (tdb: number) => pairFrame(simulation, id, tdb)?.axes ?? identity();
  const nearEarth = id === 'earth' && ['near', 'L1', 'L2'].includes(view);
  // A link says on which date.
  const date = nearEarth && !instant ? () => loopStart(simulation) : undefined;
  visit(simulation, {
    clock: { date, rate, playing: true },
    needs: nearEarth ? 'satellites' : 'asteroids',
    place: { focusId: id, look: 'points', points: view },
    fly: (navigator) =>
      navigator.flyToPivot(
        pivotId(id, view),
        axes,
        { yaw, pitch, distance: simulation.fitDistance(distance), ...pose },
        instant,
      ),
  });
}
