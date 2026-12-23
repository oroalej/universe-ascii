import { eruptionView } from '@/app/eruptions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, dot, scale, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import {
  eruptionsBetween,
  flareClass,
  flareLoops,
  towards,
} from '@/core/physics/solarEruptions.ts';

/** Days after which the loops of the strongest flare are gone. */
const LONGEST = 0.6;
/** Loops dimmer than this have no name any more. */
const NAMED = 0.35;

/** Cosine of the angle from the edge of the Sun up to which a flare still counts as seen. */
const BEYOND_EDGE = 0.2;

/** Name and place, relative to the camera, of the strongest flare that can be seen; null for none. */
export function locateFlare(simulation: Simulation): { name: string; at: Vec3 } | null {
  const { tdb } = simulation.snapshot;
  const sun = simulation.views.get('sun');
  if (!sun?.available || eruptionView(simulation, true).flares < 0.5) return null;
  const axes = bodyAxes(sun.body, tdb);
  const seen = eruptionsBetween(tdb - LONGEST, tdb).flatMap(({ flare, place }) => {
    const loops = flare && flareLoops(flare, tdb);
    if (!flare || !loops || loops.light < NAMED) return [];
    const up = apply([0, 0, 0], axes, towards(place));
    const at = scale([0, 0, 0], up, sun.drawRadius + loops.height);
    add(at, at, sun.local);
    // Out of sight behind the Sun. High loops still show over its edge.
    return dot(up, at) < BEYOND_EDGE * sun.cameraDistance
      ? [{ name: `${flareClass(flare.flux)} flare`, at, flux: flare.flux }]
      : [];
  });
  return seen.sort((a, b) => b.flux - a.flux)[0] ?? null;
}
