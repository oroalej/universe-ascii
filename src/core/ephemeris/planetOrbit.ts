import { bodies, gmOf, systemGm } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM } from '@/core/constants.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { length, sub } from '@/core/math/vec3.ts';
import { osculatingOrbit, type OsculatingOrbit } from '@/core/physics/orbit.ts';

/**
 * Beyond Jupiter, bodies circle the solar system's centre of mass. Measured from the Sun, which
 * Jupiter swings around, their orbits would seem to change size every few years.
 */
const BARYCENTRIC_BEYOND_KM = 6 * AU_KM;
const PLANETS_GM = bodies
  .filter((body) => body.kind === 'planet')
  .reduce((sum, planet) => sum + systemGm(planet.id), 0);

/**
 * The ellipse on which something circles the Sun, from its position and velocity at one instant. Planets use
 * their system's centre of mass, which does not wobble with every orbit of a moon.
 * @param sun where the Sun is at that time
 */
export function orbitAroundSun(
  system: SolarSystem,
  { id, kind }: Pick<BodyDefinition, 'id' | 'kind'>,
  tdb: number,
  sun: Readonly<StateVector>,
): OsculatingOrbit | null {
  const absolute = createState();
  if (!system.barycenterStateAt(id, tdb, absolute)) return null;
  const own = createState();
  sub(own.position, absolute.position, sun.position);
  sub(own.velocity, absolute.velocity, sun.velocity);
  if (length(own.position) > BARYCENTRIC_BEYOND_KM) {
    const others = kind === 'planet' ? 0 : systemGm(id);
    return osculatingOrbit(absolute, gmOf('sun') + PLANETS_GM + others);
  }
  return osculatingOrbit(own, gmOf('sun') + systemGm(id));
}
