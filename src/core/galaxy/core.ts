import { AU_KM, DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import cloudData from '@/core/galaxy/coreClouds.json';
import threadData from '@/core/galaxy/coreThreads.json';
import { BLACK_HOLE } from '@/core/galaxy/sagittariusA.ts';
import { chanceAt } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * The middle 1,500 light-years of the Milky Way: parsecs from the black hole on galactic axes, with x
 * away from the Sun, y to larger longitudes and z to the north galactic pole.
 */

/** Where the black hole is on the sky, degrees of galactic longitude and latitude. */
export const HOLE_ON_SKY = { longitude: -0.0558, latitude: -0.0462 } as const;

/** From a place on the sky [degrees] and how far it is behind the black hole [pc]. */
export function inCore(longitude: number, latitude: number, behind = 0): Vec3 {
  const away = BLACK_HOLE.distance + behind;
  return [
    behind,
    away * Math.tan((longitude - HOLE_ON_SKY.longitude) * DEG),
    away * Math.tan((latitude - HOLE_ON_SKY.latitude) * DEG),
  ];
}

/**
 * The ring of gas around the centre: an ellipse that goes up and down twice on the way around. Model
 * of Walker et al. 2025, arXiv 2410.17320. Half-axes and height [pc], speed at the ends of the long
 * axis [km/s], and by how much the ring is turned out of the plane of our sky. The paper does not say
 * which end is nearer. We take the one at larger longitudes, as Sawada et al. 2004, arXiv
 * astro-ph/0401286, found, and because the distances of the clouds fit it better (own check).
 */
export const RING = {
  ...{ long: 90, short: 55, height: 12.5, speed: 130 },
  ...{ tilt: -25 * DEG, phase: 0.4 },
} as const;
const RING_AXES = { cos: Math.cos(RING.tilt), sin: Math.sin(RING.tilt) };

const PC_KM = AU_KM * (360 / TAU) * 3600;
const MYR_SECONDS = 1e6 * 365.25 * SECONDS_PER_DAY;

/**
 * Angle that the gas goes around in a million years, radians. A place on an ellipse around the centre
 * moves evenly in this angle. Everything on the ring is carried around together.
 */
export const RING_TURN = (RING.speed * MYR_SECONDS) / PC_KM / RING.short;

/** The same for stars, which go around at about this speed at every distance: parsecs in a million years. */
export const CORE_SPEED = (100 * MYR_SECONDS) / PC_KM;

/** A place as the ring sees it: along it [radians], how far out [1 on the ring], and height over it [pc]. */
export interface OnRing {
  along: number;
  out: number;
  over: number;
}
const midHeight = (along: number): number => RING.height * Math.sin(2 * along + RING.phase);

export function onRing([x, y, z]: Readonly<Vec3>): OnRing {
  const { cos, sin } = RING_AXES;
  const u = (y * cos + x * sin) / RING.long;
  const v = (x * cos - y * sin) / RING.short;
  const along = Math.atan2(v, u);
  return { along, out: Math.hypot(u, v), over: z - midHeight(along) };
}

export function fromRing({ along, out, over }: OnRing): Vec3 {
  const { cos, sin } = RING_AXES;
  const u = RING.long * out * Math.cos(along);
  const v = RING.short * out * Math.sin(along);
  return [u * sin + v * cos, u * cos - v * sin, over + midHeight(along)];
}

/** Where something on the ring is at a time in millions of years from today. */
export function carried(place: Readonly<Vec3>, myr: number): Vec3 {
  const now = onRing(place);
  return fromRing({ ...now, along: now.along + RING_TURN * myr });
}

export interface CoreCloud {
  /** Empty for clouds that only have a number. */
  name: string;
  place: Vec3;
  /** In 10,000 Suns. */
  mass: number;
  /** pc */
  radius: number;
}

/**
 * Clouds of gas around the centre. Places on the sky, masses and radii: Walker et al. 2025, arXiv
 * 2410.17320, table 1; how far in front or behind the black hole: Lipman et al. 2026, arXiv 2603.23327,
 * table 1, give or take 3 to 40 pc.
 */
export const coreClouds: readonly CoreCloud[] = cloudData.map((row) => {
  const [name, longitude, latitude, behind, mass, radius] = row as [string, ...number[]];
  return { name, place: inCore(longitude, latitude, behind), mass, radius };
});

/**
 * The crowd of stars around the black hole, as bells that lie on top of each other: Feldmeier-Krause et
 * al. 2025, table 1. Density in the middle [10,000 Suns per cubic pc], size [pc] and height over width.
 */
export const STAR_LAYERS = [
  { density: 28.43, size: 0.449, flat: 1 },
  { density: 17.59, size: 0.615, flat: 0.383 },
  { density: 15.08, size: 0.895, flat: 1 },
  { density: 1.934, size: 2.483, flat: 0.45 },
  { density: 0.957, size: 3.995, flat: 0.61 },
  { density: 0.0706, size: 11.309, flat: 0.496 },
  { density: 0.0547, size: 58.151, flat: 0.3 },
] as const;

/**
 * Two bubbles that something in the centre blew up a few million years ago, seen in radio light: Heywood
 * et al. 2019, Nature 573, 235. They reach from 1.6 degrees below the plane to 1.3 above it and cross it
 * between longitudes of -0.6 and 0.2 degrees. Heights from the black hole, radius, and where the middle is, pc.
 */
export const WIND_LOBES = {
  north: inCore(0, 1.3)[2],
  south: -inCore(0, -1.6)[2],
  radius: 70,
  middle: inCore(-0.2, 0)[1],
} as const;

/** A cluster of young, heavy stars. */
export interface YoungCluster {
  name: string;
  place: Vec3;
  /** Half of its stars are within this distance from its middle, pc. */
  radius: number;
}

/**
 * Places on our sky: Hosek et al. 2022, ApJ 939, 68, table 6. Their orbits put them in front of the black
 * hole, but how far is not known. Half-light radii: Hosek et al. 2015, arXiv 1509.04716, and Rui et al.
 * 2019, arXiv 1904.02395.
 */
export const youngClusters: readonly YoungCluster[] = [
  { name: 'Arches Cluster', place: inCore(0.123, 0.0175, -10), radius: 0.48 },
  { name: 'Quintuplet Cluster', place: inCore(0.164, -0.0602, -20), radius: 1.05 },
];

/**
 * Gas that hot young stars make glow: place and radius, pc. How deep Sagittarius B1 lies is not known
 * (Simpson et al. 2021, arXiv 2102.07031), so it is put at the distance of the black hole.
 */
export const hotClouds: readonly { name: string; place: Vec3; radius: number }[] = [
  { name: 'Sagittarius B2', place: inCore(0.666, -0.028, -23.4), radius: 6 },
  { name: 'Sagittarius B1', place: inCore(0.506, -0.055), radius: 7 },
  { name: 'Sagittarius C', place: inCore(-0.57, -0.09, -13.6), radius: 5 },
  { name: 'Arched Filaments', place: inCore(0.1, 0.07, -10), radius: 9 },
  { name: 'Sickle', place: inCore(0.18, -0.04, -20), radius: 5 },
];

/** Threads side by side that shine in radio light, as thin as they are straight. */
export interface RadioThreads {
  /** Empty for those that only have a number. */
  name: string;
  /** Their middle. How far each is in front of the black hole or behind it is not known. */
  place: Vec3;
  /** pc; the usual length where none was measured. */
  length: number;
  measured: boolean;
  /** Away from upright on our sky, radians. */
  lean: number;
  count: number;
  /** From the first to the last one, pc. */
  span: number;
}

/** Half of the measured threads are longer than this, pc. */
const USUAL_LENGTH = 7;

/**
 * Threads of electrons that spiral along magnetic fields. Groups, how many are in each and how wide it
 * is: Yusef-Zadeh et al. 2022, MNRAS 515, 3059, table 1; lengths and lean: Nord et al. 2004, AJ 128,
 * 1646, table 7, and Law et al. 2008, ApJS 177, 515. To which side they lean is not in the tables.
 */
export const radioThreads: readonly RadioThreads[] = threadData.map((row, i) => {
  const [name, longitude, latitude, length, lean, count, span] = row as [string, ...number[]];
  return {
    ...{ name, count, span, place: inCore(longitude, latitude) },
    ...{ length: length ?? USUAL_LENGTH, measured: length !== null },
    lean: (lean ?? 15) * DEG * (chanceAt(i, 3) < 0.5 ? -1 : 1),
  };
});
