import { AU_KM, DAYS_PER_JULIAN_YEAR, DEG, SPEED_OF_LIGHT_KMS, TAU } from '@/core/constants.ts';
import { GALACTIC_TO_ICRF, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { addScaled, cross, normalize, type Vec3 } from '@/core/math/vec3.ts';

/**
 * Sagittarius A*, the black hole at the centre of the Milky Way, and the stars that orbit it.
 *
 * Mass and distance: GRAVITY Collaboration 2022, A&A 657, L12.
 */
export const BLACK_HOLE = {
  /** Solar masses. */
  mass: 4.297e6,
  /** Parsecs. */
  distance: 8277,
  /**
   * Width of the bright ring that the Event Horizon Telescope saw, millionths of an arcsecond: EHT
   * Collaboration 2022, ApJL 930, L12.
   */
  ring: 51.8,
} as const;

/** Mass of the Sun times the gravitational constant, km^3/s^2: IAU 2015 Resolution B3. */
const SUN_GM = 1.3271244e11;
/** G M / c^2, km. */
export const GRAVITATIONAL_RADIUS_KM = (SUN_GM * BLACK_HOLE.mass) / SPEED_OF_LIGHT_KMS ** 2;
/** G M / c^3, the time that light takes for that distance, seconds. */
export const GRAVITATIONAL_SECONDS = GRAVITATIONAL_RADIUS_KM / SPEED_OF_LIGHT_KMS;
/** Radius of the shadow in gravitational radii for a hole that does not spin: Bardeen 1973. */
export const SHADOW = Math.sqrt(27);

export interface SStar {
  name: string;
  /** Half the length of the orbit as seen from the Earth, arcseconds. */
  axis: number;
  eccentricity: number;
  /** Inclination, position angle of the node and angle from there to the closest point, degrees. */
  inclination: number;
  node: number;
  periapsis: number;
  /** Year of closest approach. */
  closest: number;
}

const star = (
  name: string,
  axis: number,
  eccentricity: number,
  [inclination, node, periapsis]: Vec3,
  closest: number,
): SStar => ({ name, axis, eccentricity, inclination, node, periapsis, closest });

/**
 * Orbits of the stars around Sagittarius A*. S2, S29, S38 and S55: GRAVITY Collaboration 2022, table
 * 1. The others: Gillessen et al. 2017, ApJ 837, 30, as listed in Wikipedia, Sagittarius A* cluster.
 */
export const sStars: readonly SStar[] = [
  star('S2', 0.12495, 0.88441, [134.7, 228.19, 66.25], 2018.3789),
  star('S29', 0.3975, 0.9693, [144.37, 7, 205.79], 2021.4104),
  star('S38', 0.14254, 0.8145, [166.65, 109.45, 27.17], 2022.7044),
  star('S55', 0.1044, 0.7267, [158.52, 314.94, 322.78], 2021.694),
  star('S1', 0.595, 0.556, [119.14, 342.04, 122.3], 2001.8),
  star('S4', 0.357, 0.3905, [80.33, 258.84, 290.8], 1957.4),
  star('S6', 0.6574, 0.84, [87.24, 85.07, 116.23], 2108.61),
  star('S8', 0.4047, 0.8031, [74.37, 315.43, 346.7], 1983.64),
  star('S9', 0.2724, 0.644, [82.41, 156.6, 150.6], 1976.71),
  star('S12', 0.2987, 0.8883, [33.56, 230.1, 317.9], 1995.59),
  star('S13', 0.2641, 0.425, [24.7, 74.5, 245.2], 2004.86),
  star('S14', 0.2863, 0.9761, [100.59, 226.38, 334.59], 2000.12),
  star('S17', 0.3559, 0.397, [96.83, 191.62, 326], 1991.19),
  star('S18', 0.2379, 0.471, [110.67, 49.11, 349.46], 1993.86),
  star('S19', 0.52, 0.75, [71.96, 344.6, 155.2], 2005.39),
  star('S21', 0.219, 0.764, [58.8, 259.64, 166.4], 2027.4),
  star('S22', 1.31, 0.449, [105.76, 291.7, 95], 1996.9),
  star('S23', 0.253, 0.56, [48, 249, 39], 2024.7),
  star('S24', 0.944, 0.897, [103.67, 7.93, 290], 2024.5),
  star('S31', 0.449, 0.5497, [109.03, 137.16, 308], 2018.07),
  star('S33', 0.657, 0.608, [60.5, 100.1, 303.7], 1928),
  star('S39', 0.37, 0.9236, [89.36, 159.03, 23.3], 2000.06),
  star('S42', 0.95, 0.567, [67.16, 196.14, 35.8], 2008.24),
  star('S54', 1.2, 0.893, [62.2, 288.35, 140.8], 2004.46),
  star('S60', 0.3877, 0.7179, [126.87, 170.54, 29.37], 2023.89),
  star('S66', 1.502, 0.128, [128.5, 92.3, 134], 1771),
  star('S67', 1.126, 0.293, [136, 96.5, 213.5], 1705),
  star('S71', 0.973, 0.899, [74, 35.16, 337.8], 1695),
  star('S83', 1.49, 0.365, [127.2, 87.7, 203.6], 2046.8),
  star('S85', 4.6, 0.78, [84.78, 107.36, 156.3], 1930.2),
  star('S87', 2.74, 0.224, [119.54, 106.32, 336.1], 611),
  star('S89', 1.081, 0.639, [87.61, 238.99, 126.4], 1783),
  star('S91', 1.917, 0.303, [114.49, 105.35, 356.4], 1108),
  star('S96', 1.499, 0.174, [126.36, 115.66, 233.6], 1646),
  star('S97', 2.32, 0.35, [113, 113.2, 28], 2132),
  star('S145', 1.12, 0.5, [83.7, 263.92, 185], 1808),
  star('S175', 0.414, 0.9867, [88.53, 326.83, 68.52], 2009.51),
  star('R34', 1.81, 0.641, [136, 330, 57], 1522),
  star('R44', 3.9, 0.27, [131, 80.5, 217], 1963),
];

/** Half the length of the orbit, au. */
export const semiMajorAxis = ({ axis }: SStar): number => axis * BLACK_HOLE.distance;
/** Kepler's third law, years. */
export const periodOf = (orbiting: SStar): number =>
  Math.sqrt(semiMajorAxis(orbiting) ** 3 / BLACK_HOLE.mass);

/** Closest approach to the black hole, km. */
export const closestDistance = (orbiting: SStar): number =>
  semiMajorAxis(orbiting) * (1 - orbiting.eccentricity) * AU_KM;

/** Speed at the closest approach, km/s. */
export function fastestSpeed(orbiting: SStar): number {
  const { eccentricity: e } = orbiting;
  const circular = Math.sqrt((SUN_GM * BLACK_HOLE.mass) / (semiMajorAxis(orbiting) * AU_KM));
  return circular * Math.sqrt((1 + e) / (1 - e));
}

/** Year of the first closest approach after a date. */
export function nextClosest(orbiting: SStar, tdb: number): number {
  const left = (1 - phaseAt(orbiting, tdb)) * periodOf(orbiting);
  return 2000 + tdb / DAYS_PER_JULIAN_YEAR + left;
}

/** Away from the Sun, and east and north on the sky at Sagittarius A*, on ecliptic axes. */
const [AWAY, EAST, NORTH] = (() => {
  const away = apply([0, 0, 0], GALACTIC_TO_ICRF, [1, 0, 0]);
  const east = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], away));
  const north = cross([0, 0, 0], away, east);
  return [away, east, north].map((axis) => apply([0, 0, 0], ICRF_TO_ECLIPTIC, axis));
})();

/** Direction from the black hole to the Sun, on ecliptic axes. */
export const TOWARDS_SUN: Readonly<Vec3> = AWAY.map((value) => -value) as Vec3;

/**
 * Tilt of the glowing gas against our line of sight, degrees. Not measured: the Event Horizon
 * Telescope only found that more than 50 is unlikely. Flares go around clockwise as seen from here.
 */
const GAS_TILT = 30;
/** The axis of the gas, which points away from us, turned by the tilt, and a direction in its plane. On ecliptic axes. */
export const [GAS_AXIS, GAS_SIDE]: readonly [Readonly<Vec3>, Readonly<Vec3>] = (() => {
  const side = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], TOWARDS_SUN));
  const up = cross([0, 0, 0], TOWARDS_SUN, side);
  const away = AWAY.map((value) => value * Math.cos(GAS_TILT * DEG)) as Vec3;
  return [addScaled([0, 0, 0], away, up, Math.sin(GAS_TILT * DEG)), side];
})();

/** Share of its orbit that a star has covered since its closest approach, 0 to 1. */
export function phaseAt(orbiting: SStar, tdb: number): number {
  const laps = (2000 + tdb / DAYS_PER_JULIAN_YEAR - orbiting.closest) / periodOf(orbiting);
  return laps - Math.floor(laps);
}

/**
 * Place on an orbit at a phase, relative to the black hole, km on ecliptic axes. The orbits are
 * Kepler ellipses; the slow turn of S2's ellipse by 0.2 degrees per lap is left out.
 */
export function placeOnOrbit(orbiting: SStar, phase: number): Vec3 {
  const { eccentricity: e } = orbiting;
  const mean = TAU * phase;
  let anomaly = e > 0.8 ? Math.PI : mean;
  for (let i = 0; i < 40; i++) {
    const change = (anomaly - e * Math.sin(anomaly) - mean) / (1 - e * Math.cos(anomaly));
    anomaly -= change;
    if (Math.abs(change) < 1e-12) break;
  }
  const size = semiMajorAxis(orbiting) * AU_KM;
  const along = size * (Math.cos(anomaly) - e);
  const across = size * Math.sqrt(1 - e * e) * Math.sin(anomaly);
  const [i, node, w] = [orbiting.inclination, orbiting.node, orbiting.periapsis].map(
    (a) => a * DEG,
  );
  // Distance along the line of nodes, and at right angles to it in the plane of the orbit.
  const onNode = along * Math.cos(w) - across * Math.sin(w);
  const offNode = along * Math.sin(w) + across * Math.cos(w);
  const north = onNode * Math.cos(node) - offNode * Math.sin(node) * Math.cos(i);
  const east = onNode * Math.sin(node) + offNode * Math.cos(node) * Math.cos(i);
  const away = offNode * Math.sin(i);
  return [0, 1, 2].map((k) => north * NORTH[k] + east * EAST[k] + away * AWAY[k]) as Vec3;
}

/** Width of something at the black hole as seen from the Earth, millionths of an arcsecond. */
export const seenFromEarth = (km: number): number => (km / AU_KM / BLACK_HOLE.distance) * 1e6;
