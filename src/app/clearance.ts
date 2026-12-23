import type { Simulation } from '@/app/Simulation.ts';
import { bodies, bodyById, isSatellite } from '@/core/bodies/index.ts';
import { longestRadius, semiAxes } from '@/core/bodies/shape.ts';
import { apply, applyTranspose } from '@/core/math/mat3.ts';
import { add, addScaled, distance, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';

/** The camera stays this many radii away from the centre of every body it passes. */
const CLEARANCE = 1.08;
/** Next to a satellite, which itself flies only a few percent above the ground. */
const LOW_CLEARANCE = 1.004;

/** Height above the ground of a body on which something lands, km. */
const LEAST_HEIGHT = 0.003;

/** Flights cut straight across, so this steps around anything solid that is in the way. */
export function stepAround(simulation: Simulation): void {
  const { rig, life, tides, mission, starViews, sizeViews, views } = simulation;
  if (life.active || tides.active) return;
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
    // Those who land or launch need the camera close to the ground.
    if (mission.active && id === mission.stage.center) {
      stayAbove(simulation, id);
      continue;
    }
    keepAway(view.position, longestRadius(radius) * (id === below ? LOW_CLEARANCE : CLEARANCE));
  }
}

/** Lifts the camera out of the ground, whatever the shape of the body. */
function stayAbove({ rig, views, snapshot }: Simulation, id: string): void {
  const view = views.get(id);
  if (!view || view.body.appearance.shape) return;
  const { position } = rig;
  const axes = bodyAxes(view.body, snapshot.tdb);
  const place = applyTranspose([0, 0, 0], axes, sub([0, 0, 0], position, view.position));
  const radii = semiAxes(view.body.radius);
  const height = Math.hypot(...place.map((value, i) => value / (radii[i] + LEAST_HEIGHT)));
  if (height >= 1 || height === 0) return;
  add(position, apply(place, axes, scale(place, place, 1 / height)), view.position);
}
