import type { Simulation } from '@/app/Simulation.ts';
import { bodies, bodyById, gmOf, systemGm } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, identity, type Mat3 } from '@/core/math/mat3.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { cross, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { osculatingOrbit, type OsculatingOrbit } from '@/core/physics/orbit.ts';
import { type Passage, passageOf } from '@/core/physics/passage.ts';
import { solarDay } from '@/core/physics/dayLength.ts';
import { axialTilt, rotationPeriodDays } from '@/core/physics/spin.ts';

/**
 * Beyond Jupiter, bodies circle the solar system's centre of mass. Measured from the Sun, which
 * Jupiter swings around, their orbits would seem to change size every few years.
 */
const BARYCENTRIC_BEYOND_KM = 6 * AU_KM;
const PLANETS_GM = bodies
  .filter((body) => body.kind === 'planet')
  .reduce((sum, planet) => sum + systemGm(planet.id), 0);

/** Whether a body circles its parent, and not the Sun together with it as telescopes at L2 do. */
const circlesParent = ({ kind, parent, spacecraft }: BodyDefinition): boolean =>
  kind === 'moon' || (spacecraft !== undefined && parent !== 'sun');

/**
 * The ellipse a body follows at this instant, from its actual position and velocity. Null for
 * probes on their way out of the solar system, and for telescopes that loop around L1 or L2.
 * Planets use their system's centre of mass, which does not wobble with every orbit of a moon.
 */
export function currentOrbit(simulation: Simulation, body: BodyDefinition): OsculatingOrbit | null {
  const own = aroundCenter(simulation, body);
  return own && osculatingOrbit(own.state, own.gm);
}

/** The hyperbola of a body that comes by only once. Null for all others. */
export function currentPassage(simulation: Simulation, body: BodyDefinition): Passage | null {
  const own = body.spacecraft ? null : aroundCenter(simulation, body);
  return own && passageOf(own.state, own.gm);
}

/** Where a body is from what it circles, how it moves there, and GM of both together. */
function aroundCenter(
  simulation: Simulation,
  body: BodyDefinition,
): { state: StateVector; gm: number } | null {
  if (!body.parent || body.spacecraft?.lagrangePoint) return null;
  const { snapshot, system } = simulation;
  const center = snapshot.get(body.parent);
  const own = createState();
  if (!center) return null;

  if (circlesParent(body)) {
    const state = snapshot.get(body.id);
    if (!state) return null;
    relativeTo(center, state, own);
    return { state: own, gm: gmOf(body.parent) + gmOf(body.id) };
  }

  const absolute = createState();
  if (!system.barycenterStateAt(body.id, snapshot.tdb, absolute)) return null;
  relativeTo(center, absolute, own);
  if (length(own.position) > BARYCENTRIC_BEYOND_KM) {
    const others = body.kind === 'planet' ? 0 : systemGm(body.id);
    return { state: absolute, gm: gmOf('sun') + PLANETS_GM + others };
  }
  return { state: own, gm: gmOf('sun') + systemGm(body.id) };
}

/**
 * Axes that ride along an orbit, as the columns of a matrix on ecliptic axes: forward, to the left,
 * and up, away from the planet.
 */
export function orbitalAxes(simulation: Simulation, body: BodyDefinition): Mat3 | null {
  const own = simulation.snapshot.get(body.id);
  const center = body.parent && simulation.snapshot.get(body.parent);
  if (!own || !center) return null;
  const up = unit(toEcliptic(sub([0, 0, 0], own.position, center.position)));
  const velocity = toEcliptic(sub([0, 0, 0], own.velocity, center.velocity));
  const left = unit(cross([0, 0, 0], up, velocity));
  const forward = cross([0, 0, 0], left, up);
  return [forward[0], left[0], up[0], forward[1], left[1], up[1], forward[2], left[2], up[2]];
}

/**
 * Axes for a probe that passes a planet: away from the planet, along the way, and up from the plane
 * in which it passes. The planet is then always behind the probe for a camera on the first axis.
 */
export function passingAxes(simulation: Simulation, probe: string, passed: string) {
  let axes = identity();
  return (): Mat3 => {
    const own = simulation.snapshot.get(probe);
    const center = simulation.snapshot.get(passed);
    // On a date without positions, stay as before.
    if (!own || !center) return axes;
    const away = unit(toEcliptic(sub([0, 0, 0], own.position, center.position)));
    const velocity = toEcliptic(sub([0, 0, 0], own.velocity, center.velocity));
    const normal = unit(cross([0, 0, 0], away, velocity));
    // North stays on top, whichever way round the probe goes.
    const up = normal[2] < 0 ? scale(normal, normal, -1) : normal;
    const side = cross([0, 0, 0], up, away);
    axes = [away[0], side[0], up[0], away[1], side[1], up[1], away[2], side[2], up[2]];
    return axes;
  };
}

const toEcliptic = (icrf: Vec3): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, icrf);
const unit = (v: Vec3): Vec3 => {
  const size = length(v);
  return [v[0] / size, v[1] / size, v[2] / size];
};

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

/** Days from one sunrise to the next at the moment. Null where the spin or the orbit is not known. */
export function currentSolarDay(simulation: Simulation, body: BodyDefinition): number | null {
  const { rotation, kind, parent } = body;
  // A moon goes around the Sun together with its planet.
  const traveller = kind === 'moon' && parent ? bodyById(parent) : body;
  const orbit = traveller && currentOrbit(simulation, traveller);
  if (!rotation || !orbit || traveller.parent !== 'sun') return null;
  const tilt = axialTilt(rotation, simulation.snapshot.tdb, orbit.normal);
  return solarDay(rotationPeriodDays(rotation), orbit.periodDays, tilt);
}
