import { orbitalAxes } from '@/app/orbits.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { cross, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';

/** Any direction does, as long as it is never close to the plane where the Sun is. */
const ASIDE: Readonly<Vec3> = [0.31, 0.12, 0.94];

/**
 * Typical attitude of a spacecraft, as the columns of a matrix on ecliptic axes. Seen from a probe
 * far out, the Earth and the Sun lie in almost the same direction, so its dish may as well face the
 * Sun. Nobody publishes where a telescope points in a form the app could use, so those lie across
 * the direction to the Sun, which they must avoid.
 */
export function attitudeOf(simulation: Simulation, body: BodyDefinition): Mat3 | null {
  const points = body.spacecraft?.points;
  if (points === 'earth') return orbitalAxes(simulation, body);
  const own = simulation.views.get(body.id);
  const sun = simulation.views.get('sun');
  if (!own?.available || !sun?.available) return null;
  const toSun = sub([0, 0, 0], sun.position, own.position);
  normalize(toSun, toSun);
  const side = normalize([0, 0, 0], cross([0, 0, 0], toSun, ASIDE));
  const third = cross([0, 0, 0], toSun, side);
  const [x, z] = points === 'sun' ? [toSun, third] : [side, toSun];
  const y = cross([0, 0, 0], z, x);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
