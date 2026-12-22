import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, identity } from '@/core/math/mat3.ts';
import { add, dot, scale, type Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { coversSun, shadowCenter } from '@/core/physics/eclipse.ts';

/** Smaller than this on screen, the Earth has no room for a name. */
const DETAIL_PIXELS = 12;

/** Name and place, relative to the camera, of the full shadow; null while it is out of sight. */
export function locateEclipse({
  eclipses,
  snapshot,
  views,
}: Simulation): { name: string; at: Vec3 } | null {
  const view = views.get('earth');
  if (!view?.available || view.pixels < DETAIL_PIXELS || !eclipses.at(snapshot.tdb)) return null;
  const shadow = eclipses.shadow(snapshot.tdb);
  const center = shadow && shadowCenter(shadow);
  if (!center) return null;
  const at = apply(
    [0, 0, 0],
    bodyToIcrf(bodyById('earth')!.rotation!, snapshot.tdb, identity()),
    center,
  );
  apply(at, ICRF_TO_ECLIPTIC, at);
  const up: Vec3 = [...at];
  add(at, scale(at, at, view.enlargement), view.local);
  // On the far side of the Earth.
  if (dot(up, at) >= 0) return null;
  return { name: coversSun(shadow, center) ? 'Total eclipse' : 'Annular eclipse', at };
}
