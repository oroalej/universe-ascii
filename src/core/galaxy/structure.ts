import { DEG } from '@/core/constants.ts';
import starFormingData from '@/core/galaxy/starForming.json';
import { direction } from '@/core/math/frames.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';

/**
 * What the Milky Way is made of and where: kpc on galactic axes, with the centre at the origin, the
 * Sun on the negative x axis, y along the rotation and z to the north galactic pole.
 */

/** From Galactic longitude and latitude [degrees] and distance from the Sun [kpc]. */
function fromSun([x, y, z]: Readonly<Vec3>, distance: number): Vec3 {
  return [x * distance - SUN_GALACTIC_RADIUS_KPC, y * distance, z * distance];
}

/**
 * Regions where massive stars form now, with distances from radio parallaxes: Reid et al. 2019, ApJ
 * 885, 131, table 1. Longitude and latitude [degrees], parallax [milliarcseconds].
 */
export const starFormingRegions: readonly Vec3[] = starFormingData.map(
  ([longitude, latitude, parallax]) => fromSun(direction(longitude, latitude), 1 / parallax),
);

/** The best known of them, by the names in the same table: longitude, latitude and parallax. */
const NAMED_REGIONS: readonly (readonly [name: string, ...sky: Vec3])[] = [
  ['W49', 43.166, 0.011, 0.09],
  ['W51', 49.489, -0.388, 0.185],
  ['W43', 31.281, 0.062, 0.21],
  ['Cygnus X', 81.752, 0.591, 0.666],
  ['NGC 7538', 111.542, 0.777, 0.378],
  ['W3', 133.947, 1.064, 0.512],
  ['W33', 12.814, -0.197, 0.343],
];
export const namedRegions = NAMED_REGIONS.map(([name, longitude, latitude, parallax]) => ({
  name,
  place: fromSun(direction(longitude, latitude), 1 / parallax),
}));

export interface Arm {
  id: string;
  name: string;
  /** Range of measured azimuths: 0 towards the Sun, growing with the rotation, degrees. */
  from: number;
  to: number;
  kink: number;
  /** Distance from the centre at the kink, kpc. */
  radius: number;
  /** Pitch angles before and after the kink, degrees. */
  pitch: readonly [number, number];
  width: number;
  /** Pitch angles of its continuation outwards and inwards; null where it ends. */
  goesOn: readonly [outwards: number | null, inwards: number | null];
  /** Where the continuations end, kpc, if another arm takes over there. */
  until?: readonly [outwards: number | null, inwards: number | null];
  /** By how much it gets thinner per kpc inwards from its kink. */
  thins?: number;
  /** Share of older stars: two of the arms have clearly more of them. */
  old: number;
}

/**
 * Fits of Reid et al. 2019, table 2, to the regions above. Dust hides most of the far side, so the
 * arms go on there as spirals that meet what is known: the Outer Arm is taken to be the Norma Arm one
 * lap further out, which needs 9.5 degrees, and Scutum-Centaurus the long arm of gas behind the centre
 * that Sun et al. 2024, arXiv 2411.11220, table 1, followed from 14 to 20 kpc away: that takes 11 degrees.
 * Which arms hold more old stars: Churchwell et al. 2009, PASP 121, 213.
 */
const MEASURED_ARMS: readonly Arm[] = [
  {
    ...{ id: 'norma', name: 'Norma Arm', from: 5, to: 54, kink: 18, radius: 4.46 },
    ...{ pitch: [-1, 19.5], width: 0.14, goesOn: [9.52, 10], until: [4.78, null], old: 0.35 },
  },
  {
    ...{ id: 'outer', name: 'Outer Arm', from: -16, to: 71, kink: 18, radius: 12.24, thins: 0.065 },
    ...{ pitch: [3, 9.4], width: 0.65, goesOn: [3, 9.52], until: [null, 4.442], old: 0.35 },
  },
  {
    ...{ id: 'scutum', name: 'Scutum-Centaurus Arm', from: 0, to: 104, kink: 23, radius: 4.91 },
    ...{ pitch: [14.1, 12.1], width: 0.23, goesOn: [11, 10], old: 1 },
  },
  {
    ...{ id: 'sagittarius', name: 'Sagittarius-Carina Arm', from: 2, to: 97, kink: 24 },
    ...{ radius: 6.04, pitch: [17.1, 1], width: 0.27, goesOn: [11, 10], old: 0.35 },
  },
  {
    ...{ id: 'local', name: 'Local Arm', from: -8, to: 34, kink: 9, radius: 8.26 },
    ...{ pitch: [11.4, 11.4], width: 0.31, goesOn: [null, null], old: 0.2 },
  },
  {
    ...{ id: 'perseus', name: 'Perseus Arm', from: -23, to: 115, kink: 40, radius: 8.87 },
    ...{ pitch: [10.3, 8.7], width: 0.35, goesOn: [9.5, 9.5], old: 1 },
  },
];
/** The fits put the Sun this far from the centre, kpc. */
const FIT_SUN_RADIUS = 8.15;

const SCALE = SUN_GALACTIC_RADIUS_KPC / FIT_SUN_RADIUS;

export const arms: readonly Arm[] = MEASURED_ARMS.map((arm) => ({
  ...arm,
  radius: arm.radius * SCALE,
}));

/** Distance of an arm from the centre at an azimuth in degrees, which may go around several times. */
export function armRadius(arm: Arm, azimuth: number): number {
  const within = Math.min(arm.to, Math.max(arm.from, azimuth));
  const own = Math.tan(arm.pitch[within <= arm.kink ? 0 : 1] * DEG);
  const beyond = Math.tan((azimuth < arm.from ? arm.goesOn[0] : (arm.goesOn[1] ?? 0))! * DEG || 0);
  return arm.radius * Math.exp(-((within - arm.kink) * own + (azimuth - within) * beyond) * DEG);
}

/** Where the arms begin at the bar and where they fade out, kpc. */
const ARM_ENDS = { inner: 3.4, outer: 15 };

/** Half the width of an arm that far from the centre, kpc. */
export function armWidth({ width, radius, thins = 0 }: Arm, at: number): number {
  // Arms get wider on their way out: Reid et al. 2019, section 4.
  return width + (at - radius) * (at > radius ? 0.036 : thins);
}

/** Range of azimuths in degrees that an arm covers with its continuations. */
export function armSpan(arm: Arm): [from: number, to: number] {
  const [outer, inner] = arm.until ?? [null, null];
  const reach = (ratio: number, pitch: number | null): number =>
    pitch === null ? 0 : Math.max(0, Math.log(ratio)) / Math.tan(pitch * DEG) / DEG;
  return [
    arm.from -
      reach((outer ? outer * SCALE : ARM_ENDS.outer) / armRadius(arm, arm.from), arm.goesOn[0]),
    arm.to +
      reach(armRadius(arm, arm.to) / (inner ? inner * SCALE : ARM_ENDS.inner), arm.goesOn[1]),
  ];
}

/** Place in the plane at a distance from the centre [kpc] and an azimuth from the Sun [radians]. */
export const placeAt = (radius: number, azimuth: number): [x: number, y: number] => [
  -radius * Math.cos(azimuth),
  radius * Math.sin(azimuth),
];

/**
 * Height of the middle of the disc, kpc. It bends up on one side and down on the other: fit to 2,815
 * Cepheids, arXiv 2507.06494. `azimuth` is in radians, and `turned` is how far the bend has moved
 * around since today.
 */
export function warpAt(radius: number, azimuth: number, turned = 0): number {
  const node = (3.87 * radius - 41.79) * DEG + turned;
  return 0.00019 * Math.min(radius, WARP_MEASURED) ** 3.08 * Math.sin(azimuth - node);
}
/** The Cepheids of the fit reach this far. */
const WARP_MEASURED = 18.5;

/**
 * Layers of the disc: scale lengths and heights in kpc. Stars: Bland-Hawthorn & Gerhard 2016, ARA&A
 * 54, 529; the thick disc has 4% of the density of the thin one near the Sun. Dust: Li et al. 2018,
 * ApJ 858, 75.
 */
export const DISC = {
  thin: { length: 2.6, height: 0.3 },
  thick: { length: 2, height: 0.9, local: 0.04 },
  young: { height: 0.08 },
  dust: { length: 3.192, height: 0.103 },
  edge: 16,
} as const;

/** Angle between the bar and the line from the Sun to the centre. The near end leads. */
export const BAR_ANGLE = 28 * DEG;

/**
 * Density of the bar and the bulge, 10^10 solar masses per cubic kpc, on the axes of the bar: Sormani
 * et al. 2022, MNRAS 514, L1. Seen from the side it has the shape of a peanut. Its long thin part is
 * left out where the fit gives it next to nothing.
 */
export function barDensity(x: number, y: number, z: number): number {
  const [ax, ay, az] = [Math.abs(x), Math.abs(y), Math.abs(z)];
  const sech = (value: number): number => 1 / Math.cosh(Math.min(value, 40));
  const flat = ((ax / 0.49) ** 2.232 + (ay / 0.392) ** 2.232) ** (1.991 / 2.232);
  const a = (flat + (az / 0.229) ** 1.991) ** (1 / 1.991);
  const wing = (side: number): number =>
    Math.exp(-(Math.hypot((ax + side * 1.342 * az) / 0.751, ay / 0.469) ** 1.94));
  const r = Math.hypot(x, y, z);
  const peanut =
    0.316 * sech(a ** 0.873) * (1 + 0.626 * (wing(1) + wing(-1))) * Math.exp(-((r / 4.37) ** 2));

  const out = Math.hypot(ax, ay);
  const long = ((ax / 5.364) ** 0.97 + (ay / 0.959) ** 0.97) ** (1 / 0.97);
  const ends = Math.exp(-((out / 3.19) ** 16.731) - (0.558 / Math.max(out, 1e-3)) ** 3.196);
  return peanut + 0.05 * Math.exp(-(long ** 3.051)) * sech(az / 0.611) ** 2 * ends;
}

/**
 * Dust along the leading sides of the bar, kpc. The lanes are 3 kpc long, hold some 13 million Suns of
 * gas each and seem to end 1.7 and 1.5 degrees from the centre: Su et al. 2025, arXiv 2503.12313, and
 * Sormani & Barnes 2019, MNRAS 484, 1213. How they bow is an example, after the lanes of other barred
 * galaxies.
 */
export const BAR_LANES = {
  long: 3.1,
  /** Off the axis of the bar: next to the centre, at the end, and how far they bow out between. */
  ...{ start: 0.27, end: 0.2, bow: 0.22 },
  ...{ width: 0.075, height: 0.06 },
  /** Optical depth per kpc in green light. */
  dark: 60,
} as const;

/** Turns places on galactic axes into places on the axes of the bar. */
export function toBar(x: number, y: number): [along: number, across: number] {
  // The near end points from the centre to the Sun, turned along the rotation.
  const [cos, sin] = [Math.cos(BAR_ANGLE), Math.sin(BAR_ANGLE)];
  return [-x * cos + y * sin, x * sin + y * cos];
}

/** The way back from the axes of the bar. */
export function fromBar(along: number, across: number): [x: number, y: number] {
  const [cos, sin] = [Math.cos(BAR_ANGLE), Math.sin(BAR_ANGLE)];
  return [-along * cos + across * sin, along * sin + across * cos];
}

export interface BarMap {
  /** Cells along, across and up, for one eighth of the bar; the rest mirrors it. */
  size: readonly [number, number, number];
  /** Kpc that it covers from the centre in each direction. */
  reach: readonly [number, number, number];
  /** Square root of the density, which keeps the faint parts smooth. */
  values: Float32Array;
}

export function* drawBarMap(): Generator<void, BarMap, void> {
  const size = [36, 24, 20] as const;
  const reach = [4.6, 2.8, 2.2] as const;
  const values = new Float32Array(size[0] * size[1] * size[2]);
  let at = 0;
  for (let k = 0; k < size[2]; k++) {
    const z = ((k + 0.5) / size[2]) * reach[2];
    for (let j = 0; j < size[1]; j++) {
      yield;
      const y = ((j + 0.5) / size[1]) * reach[1];
      for (let i = 0; i < size[0]; i++) {
        values[at++] = Math.sqrt(barDensity(((i + 0.5) / size[0]) * reach[0], y, z));
      }
    }
  }
  return { size, reach, values };
}

/** Works a generator off in one go. */
export function finish<T>(work: Generator<void, T, void>): T {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}
