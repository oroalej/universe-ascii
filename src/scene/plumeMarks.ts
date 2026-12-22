import { groundAxes } from '@/app/landings.ts';
import { type ActiveMoon, plumeStrength, tritonSunLatitude } from '@/app/plumes.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, distance, dot, length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { groundNormal, groundPoint, type SurfacePoint } from '@/core/orientation/index.ts';
import { activePlumes, lokiPatera, plumes } from '@/core/plumes/io.ts';
import { COLUMN_KM, darkPlumes, tritonState } from '@/core/plumes/triton.ts';

const LAKE = { id: 'plume-lake', label: 'Loki Patera, a lake of lava' };
const labelId = (id: string) => `plume-${id}`;

/** Names of volcanoes and geysers. */
export const plumeMarks: readonly { id: string; label: string }[] = [
  ...plumes.map(({ id, name }) => ({ id: labelId(id), label: name })),
  LAKE,
  ...darkPlumes.map(({ id, name }) => ({ id: labelId(id), label: name })),
];

/** Names show closer than this, in radii of the moon. */
const NAMED_WITHIN: Record<ActiveMoon, number> = { io: 9, enceladus: 0, triton: 5 };

interface Named extends SurfacePoint {
  id: string;
  /** Height of the place that the name points at, km. */
  height: number;
}

/** Places of the names that can be seen, relative to the camera, by the id of their label. */
export function locatePlumeMarks(simulation: Simulation, shown: boolean): Map<string, Vec3> {
  const found = new Map<string, Vec3>();
  const { tdb } = simulation.snapshot;
  if (!shown || Number.isNaN(tdb)) return found;
  const locate = (moon: ActiveMoon, list: () => Named[]) => {
    const body = bodyById(moon)!;
    const view = simulation.views.get(moon);
    if (!view || plumeStrength(simulation, moon) < 0.5) return;
    const { mean } = body.radius;
    if (view.cameraDistance > NAMED_WITHIN[moon] * simulation.fitDistance(mean)) return;
    const axes = groundAxes(body, tdb);
    for (const { id, height, ...place } of list()) {
      const ground = groundPoint(body.radius, place);
      const up = groundNormal(body.radius, ground);
      const at = add([0, 0, 0], ground, scale(up, up, height));
      apply(at, axes, at);
      add(at, at, view.local);
      // Out of sight behind the moon.
      const along = dot(view.local, at) / dot(at, at);
      const nearest = scale([0, 0, 0], at, along);
      const hidden = along < 1 && distance(nearest, view.local) < 0.99 * mean;
      if (!hidden && length(at) > 0) found.set(labelId(id), at);
    }
  };
  locate('io', () => [
    ...activePlumes(tdb)
      .filter(({ strength }) => strength > 0.5)
      .map(({ plume, height }) => ({
        ...{ id: plume.id, lat: plume.lat, lon: plume.lon, height: height * 0.6 },
      })),
    { id: 'lake', lat: lokiPatera.lat, lon: lokiPatera.lon, height: 0 },
  ]);
  if (tritonState(tdb, tritonSunLatitude(simulation)) !== 'unlikely') {
    locate('triton', () => darkPlumes.map((plume) => ({ ...plume, height: COLUMN_KM.height })));
  }
  return found;
}
