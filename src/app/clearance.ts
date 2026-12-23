import type { Simulation } from '@/app/Simulation.ts';
import { bodies, bodyById, isSatellite } from '@/core/bodies/index.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import { addScaled, distance, sub, type Vec3 } from '@/core/math/vec3.ts';

/** The camera stays this many radii away from the centre of every body it passes. */
const CLEARANCE = 1.08;
/** Next to a satellite, which itself flies only a few percent above the ground. */
const LOW_CLEARANCE = 1.004;

/** Flights cut straight across, so this steps around anything solid that is in the way. */
export function stepAround(simulation: Simulation): void {
  const { rig, life, moonTime, tides, earth, starViews, sizeViews, views } = simulation;
  if (life.active || moonTime.active || tides.active || earth.active) return;
  const { position } = rig;
  const keepAway = (center: Readonly<Vec3>, closest: number) => {
    const gap = distance(position, center);
    if (gap >= closest || gap === 0) return;
    addScaled(position, center, sub([0, 0, 0], position, center), closest / gap);
  };
  for (const { position: center, radius } of starViews.current?.bodies ?? []) {
    keepAway(center, radius * CLEARANCE);
  }
  if (sizeViews.active) {
    for (const { entry, position: center } of sizeViews.list) {
      if (entry.kind !== 'orbits') keepAway(center, entry.radius * CLEARANCE);
    }
  }
  const focus = bodyById(rig.focusId);
  const below = focus && isSatellite(focus) ? focus.parent : null;
  for (const { id, radius } of bodies) {
    const view = views.get(id);
    if (!view?.available) continue;
    keepAway(view.position, longestRadius(radius) * (id === below ? LOW_CLEARANCE : CLEARANCE));
  }
}
