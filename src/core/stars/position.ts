import { AU_KM, DAYS_PER_JULIAN_YEAR, DEG, SPEED_OF_LIGHT_KMS, TAU } from '@/core/constants.ts';
import { direction, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import { addScaled, cross, length, normalize, type Vec3 } from '@/core/math/vec3.ts';
import type { Exoplanet, NearbyStar, StarPlace, VisualOrbit } from '@/core/stars/catalogue.ts';

/** 648,000 / pi astronomical units: IAU 2015 Resolution B2. */
export const PARSEC_KM = (AU_KM * 648_000) / Math.PI;
export const LIGHT_YEAR_KM = SPEED_OF_LIGHT_KMS * 86_400 * DAYS_PER_JULIAN_YEAR;
/** Nominal radius of the Sun: IAU 2015 Resolution B3. */
export const SUN_RADIUS_KM = 695_700;
/** Nominal equatorial radius of the Earth, the unit of the list of planets: the same resolution. */
export const EARTH_RADIUS_KM = 6378.1;

/** Half of all orbits that are tilted at random are closer to edge-on than this, degrees. */
export const USUAL_INCLINATION = 60;

const MILLIARCSECOND = DEG / 3.6e6;
const toEcliptic = (icrf: Readonly<Vec3>): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, icrf);

export const starDistanceKm = (star: NearbyStar): number => (PARSEC_KM * 1000) / star.parallax;

/** Away from the Sun, and east and north on the sky at a star, on ecliptic axes. */
export function skyAxes({ ra, dec }: NearbyStar): { away: Vec3; east: Vec3; north: Vec3 } {
  const icrfAway = direction(ra, dec);
  const icrfEast: Vec3 = [-Math.sin(ra * DEG), Math.cos(ra * DEG), 0];
  const icrfNorth = cross([0, 0, 0], icrfAway, icrfEast);
  return {
    away: toEcliptic(icrfAway),
    east: toEcliptic(icrfEast),
    north: toEcliptic(icrfNorth),
  };
}

/**
 * Where a star is, km from the Sun on ecliptic axes. It moves in a straight line across the sky. Its
 * motion towards or away from us is left out: over two centuries it changes the distance of even
 * the fastest of these stars by less than 2 percent. `drift.ts` has it, for longer times.
 */
export function starPosition(star: NearbyStar, tdb: number): Vec3 {
  const { away, east, north } = skyAxes(star);
  const distance = starDistanceKm(star);
  const years = tdb / DAYS_PER_JULIAN_YEAR;
  const place: Vec3 = away.map((value) => value * distance) as Vec3;
  addScaled(place, place, east, distance * star.motion[0] * MILLIARCSECOND * years);
  return addScaled(place, place, north, distance * star.motion[1] * MILLIARCSECOND * years);
}

/** An ellipse in space: place = major * (cos E - e) + minor * sin E, relative to the focus. */
export interface Ellipse {
  /** From the centre to the closest point, and at right angles to it to the edge, km. */
  major: Vec3;
  minor: Vec3;
  eccentricity: number;
}

interface Tilt {
  /** km */
  axis: number;
  eccentricity: number;
  /** Degrees, in the convention for double stars: from north through east, node moving away. */
  inclination: number;
  node: number;
  periapsis: number;
}

function ellipse(star: NearbyStar, orbit: Tilt): Ellipse {
  const { away, east, north } = skyAxes(star);
  const [i, node, w] = [orbit.inclination, orbit.node, orbit.periapsis].map((a) => a * DEG);
  // Along the line of nodes, and at right angles to it in the plane of the orbit.
  const onNode = combine([Math.cos(node), Math.sin(node), 0], north, east, away);
  const offNode = combine(
    [-Math.sin(node) * Math.cos(i), Math.cos(node) * Math.cos(i), Math.sin(i)],
    ...[north, east, away],
  );
  const minorAxis = orbit.axis * Math.sqrt(1 - orbit.eccentricity ** 2);
  return {
    major: combine([orbit.axis * Math.cos(w), orbit.axis * Math.sin(w), 0], onNode, offNode, away),
    minor: combine([-minorAxis * Math.sin(w), minorAxis * Math.cos(w), 0], onNode, offNode, away),
    eccentricity: orbit.eccentricity,
  };
}

const combine = ([x, y, z]: Readonly<Vec3>, ...axes: Vec3[]): Vec3 =>
  [0, 1, 2].map((k) => x * axes[0][k] + y * axes[1][k] + z * axes[2][k]) as Vec3;

/** Eccentric anomaly for a mean anomaly in radians: Newton's method on Kepler's equation. */
export function eccentricAnomaly(mean: number, eccentricity: number): number {
  const m = mean - TAU * Math.round(mean / TAU);
  let anomaly = eccentricity > 0.8 ? Math.PI * Math.sign(m || 1) : m;
  for (let i = 0; i < 40; i++) {
    const change =
      (anomaly - eccentricity * Math.sin(anomaly) - m) / (1 - eccentricity * Math.cos(anomaly));
    anomaly -= change;
    if (Math.abs(change) < 1e-12) break;
  }
  return anomaly;
}

export const onEllipse = ({ major, minor, eccentricity }: Ellipse, anomaly: number): Vec3 =>
  addScaled(
    [0, 0, 0],
    major.map((value) => value * (Math.cos(anomaly) - eccentricity)) as Vec3,
    minor,
    Math.sin(anomaly),
  );

/** The tilt to draw an orbit with: as measured, or else that of a sister planet, or the usual one. */
export function inclinationOf(star: NearbyStar, planet: Exoplanet): number {
  const measured = planet.inclination ?? star.planets?.find((p) => p.inclination)?.inclination;
  return measured ?? USUAL_INCLINATION;
}

export const planetEllipse = (star: NearbyStar, planet: Exoplanet): Ellipse =>
  ellipse(star, {
    axis: planet.axis * AU_KM,
    eccentricity: planet.eccentricity,
    inclination: inclinationOf(star, planet),
    // Nobody can tell yet which way around the line of sight these orbits are turned.
    node: 0,
    periapsis: planet.periapsis,
  });

/** Degrees. Planets with an unknown place are spread around, so that they do not stand in a row. */
function phaseOf(star: NearbyStar, planet: Exoplanet): number {
  const index = star.planets?.indexOf(planet) ?? 0;
  return planet.phase ?? 137.5 * index;
}

export const planetAnomaly = (star: NearbyStar, planet: Exoplanet, tdb: number): number =>
  eccentricAnomaly(
    (phaseOf(star, planet) * DEG + TAU * ((tdb / planet.period) % 1)) % TAU,
    planet.eccentricity,
  );

/** The orbit of a partner around the main star. */
export const partnerEllipse = (star: NearbyStar, orbit: VisualOrbit): Ellipse =>
  // An arcsecond at a distance of one parsec is one astronomical unit.
  ellipse(star, { ...orbit, axis: ((orbit.axis * 1000) / star.parallax) * AU_KM });

export const partnerAnomaly = (orbit: VisualOrbit, tdb: number): number =>
  eccentricAnomaly(
    TAU * (((2000 + tdb / DAYS_PER_JULIAN_YEAR - orbit.closest) / orbit.period) % 1),
    orbit.eccentricity,
  );

/** Where something in a system is, km from the middle of the system on ecliptic axes. */
export function offsetInSystem({ star, planet, partner }: StarPlace, tdb: number): Vec3 {
  if (planet) return onEllipse(planetEllipse(star, planet), planetAnomaly(star, planet, tdb));
  if (!star.double) return [0, 0, 0];
  // Two stars circle their common centre of mass, on opposite sides of it.
  const { orbit, star: other } = star.double;
  const between = onEllipse(partnerEllipse(star, orbit), partnerAnomaly(orbit, tdb));
  const own = star.mass ?? 1;
  const share = partner ? own / (own + other.mass) : -other.mass / (own + other.mass);
  return between.map((value) => value * share) as Vec3;
}

/**
 * Axes to look at a system with, as the columns of a matrix on ecliptic axes: x towards the Sun as
 * far as the plane of the orbits allows, z out of that plane, so that the orbits lie flat.
 */
export function systemAxes(star: NearbyStar): Mat3 | null {
  const path = star.planets
    ? planetEllipse(star, star.planets[0])
    : star.double && partnerEllipse(star, star.double.orbit);
  if (!path) return null;
  const up = normalize([0, 0, 0], cross([0, 0, 0], path.major, path.minor));
  const { away, north } = skyAxes(star);
  const flatten = (v: Vec3, sign: number): Vec3 => {
    const height = v[0] * up[0] + v[1] * up[1] + v[2] * up[2];
    return addScaled([0, 0, 0], v.map((k) => k * sign) as Vec3, up, -height * sign);
  };
  let x = flatten(away, -1);
  if (length(x) < 0.05) x = flatten(north, 1);
  normalize(x, x);
  const y = cross([0, 0, 0], up, x);
  return [x[0], y[0], up[0], x[1], y[1], up[1], x[2], y[2], up[2]];
}
