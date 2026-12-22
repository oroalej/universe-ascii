import type { Simulation } from '@/app/Simulation.ts';
import { bodies, gmOf, systemGm } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM } from '@/core/constants.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { length, sub } from '@/core/math/vec3.ts';
import { osculatingOrbit, type OsculatingOrbit } from '@/core/physics/orbit.ts';
import { rotationPeriodDays } from '@/core/physics/spin.ts';

/**
 * Beyond Jupiter, bodies circle the solar system's centre of mass. Measured from the Sun, which
 * Jupiter swings around, their orbits would seem to change size every few years.
 */
const BARYCENTRIC_BEYOND_KM = 6 * AU_KM;
const PLANETS_GM = bodies
  .filter((body) => body.kind === 'planet')
  .reduce((sum, planet) => sum + systemGm(planet.id), 0);

/**
 * The ellipse a body follows at this instant, from its actual position and velocity.
 * Planets use their system's centre of mass, which does not wobble with every orbit of a moon.
 */
export function currentOrbit(simulation: Simulation, body: BodyDefinition): OsculatingOrbit | null {
  if (!body.parent) return null;
  const { snapshot, system } = simulation;
  const center = snapshot.get(body.parent);
  const own = createState();
  if (!center) return null;

  if (body.kind === 'moon') {
    const state = snapshot.get(body.id);
    if (!state) return null;
    relativeTo(center, state, own);
    return osculatingOrbit(own, gmOf(body.parent) + gmOf(body.id));
  }

  const absolute = createState();
  if (!system.barycenterStateAt(body.id, snapshot.tdb, absolute)) return null;
  relativeTo(center, absolute, own);
  if (length(own.position) > BARYCENTRIC_BEYOND_KM) {
    const others = body.kind === 'planet' ? 0 : systemGm(body.id);
    return osculatingOrbit(absolute, gmOf('sun') + PLANETS_GM + others);
  }
  return osculatingOrbit(own, gmOf('sun') + systemGm(body.id));
}

function relativeTo(center: StateVector, state: StateVector, out: StateVector): void {
  sub(out.position, state.position, center.position);
  sub(out.velocity, state.velocity, center.velocity);
}

/**
 * Time for one orbit. A moon that always shows its planet the same face turns once per orbit, and
 * its rotation rate is known far better than a period read off one instant, which ignores the
 * planet's bulge and the pull of the other moons.
 */
export function orbitalPeriodDays(body: BodyDefinition, orbit: OsculatingOrbit): number {
  if (body.kind !== 'moon' || !body.rotation) return orbit.periodDays;
  const rotation = Math.abs(rotationPeriodDays(body.rotation));
  const locked = Math.abs(rotation / orbit.periodDays - 1) < 0.03;
  return locked ? rotation : orbit.periodDays;
}
