import { DEG } from '@/core/constants.ts';
import globularClusterData from '@/core/galaxy/globularClusters.json';
import starFormingData from '@/core/galaxy/starForming.json';
import { applyTranspose } from '@/core/math/mat3.ts';
import { direction, GALACTIC_TO_ICRF } from '@/core/math/frames.ts';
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

export interface GlobularCluster {
  name: string;
  position: Vec3;
}

const KPC_PER_KLY = 0.306601;

/**
 * Old star clusters that surround the Galaxy: list by H. Frommert and C. Kronberg (SEDS), after
 * Harris 1996, AJ 112, 1487, edition of 2010. Right ascension and declination [degrees], distance
 * [thousands of light-years].
 */
export const globularClusters: readonly GlobularCluster[] = globularClusterData.map((row) => {
  const [name, ra, dec, distance] = row as [string, number, number, number];
  const toward = applyTranspose([0, 0, 0], GALACTIC_TO_ICRF, direction(ra, dec));
  return { name, position: fromSun(toward, distance * KPC_PER_KLY) };
});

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
  /** Share of older stars: two of the arms have clearly more of them. */
  old: number;
}

/**
 * Fits of Reid et al. 2019, table 2, to the regions above. Dust hides most of the far side, so the
 * arms go on there as spirals that meet what is known: Norma becomes the Outer Arm one lap further
 * out, which takes 9.1 degrees, and Scutum-Centaurus passes through G007.47+00.05, the one region
 * measured on the far side (Sanna et al. 2017, Science 358, 227), which takes 13.6 degrees.
 * Which arms hold more old stars: Churchwell et al. 2009, PASP 121, 213.
 */
const MEASURED_ARMS: readonly Arm[] = [
  {
    ...{ id: 'norma', name: 'Norma Arm', from: 5, to: 54, kink: 18, radius: 4.46 },
    ...{ pitch: [-1, 19.5], width: 0.14, goesOn: [9.1, 10], old: 0.35 },
  },
  {
    ...{ id: 'scutum', name: 'Scutum-Centaurus Arm', from: 0, to: 104, kink: 23, radius: 4.91 },
    ...{ pitch: [14.1, 12.1], width: 0.23, goesOn: [13.6, 10], old: 1 },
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

export const arms: readonly Arm[] = MEASURED_ARMS.map((arm) => ({
  ...arm,
  radius: (arm.radius * SUN_GALACTIC_RADIUS_KPC) / FIT_SUN_RADIUS,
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

/** Range of azimuths in degrees that an arm covers with its continuations. */
export function armSpan(arm: Arm): [from: number, to: number] {
  const reach = (ratio: number, pitch: number | null): number =>
    pitch === null ? 0 : Math.max(0, Math.log(ratio)) / Math.tan(pitch * DEG) / DEG;
  return [
    arm.from - reach(ARM_ENDS.outer / armRadius(arm, arm.from), arm.goesOn[0]),
    arm.to + reach(armRadius(arm, arm.to) / ARM_ENDS.inner, arm.goesOn[1]),
  ];
}

/** Place in the plane at a distance from the centre [kpc] and an azimuth from the Sun [radians]. */
export const placeAt = (radius: number, azimuth: number): [x: number, y: number] => [
  -radius * Math.cos(azimuth),
  radius * Math.sin(azimuth),
];

/**
 * Height of the middle of the disc, kpc. It bends up on one side and down on the other: fit to 2,815
 * Cepheids, arXiv 2507.06494. `azimuth` is in radians.
 */
export function warpAt(radius: number, azimuth: number): number {
  const node = (3.87 * radius - 41.79) * DEG;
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

/** Turns places on galactic axes into places on the axes of the bar. */
export function toBar(x: number, y: number): [along: number, across: number] {
  // The near end points from the centre to the Sun, turned along the rotation.
  const [cos, sin] = [Math.cos(BAR_ANGLE), Math.sin(BAR_ANGLE)];
  return [-x * cos + y * sin, x * sin + y * cos];
}

/** Smooth random hills from 0 to 1 with a size of 1, always the same. */
function hills(x: number, y: number): number {
  const corner = (i: number, j: number): number => {
    let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
  const low = corner(i, j) * (1 - u) + corner(i + 1, j) * u;
  const high = corner(i, j + 1) * (1 - u) + corner(i + 1, j + 1) * u;
  return low * (1 - v) + high * v;
}
/** The same with smaller hills on top. */
const rough = (x: number, y: number): number =>
  0.5 * hills(x, y) +
  0.27 * hills(2.1 * x + 7, 2.1 * y) +
  0.15 * hills(4.3 * x, 4.3 * y + 3) +
  0.08 * hills(8.9 * x + 1, 8.9 * y + 5);

export interface GalaxyMap {
  size: number;
  /** The map goes this far from the centre to each side, kpc. */
  reach: number;
  /** For every place: old stars, young stars, glowing gas and dust. y runs from row to row. */
  values: Float32Array;
}

/**
 * The disc seen from above, row by row, so that the work can be spread over several frames. Lengths,
 * widths and places of the arms are measured. The small clouds in them are an example, because
 * nobody has a map that sharp.
 */
export function* drawGalaxyMap(size: number, reach = 17.5): Generator<void, GalaxyMap, void> {
  // Radius of every arm for each degree, so that a place only has to look it up.
  const tracks = arms.map((arm) => {
    const [from, to] = armSpan(arm);
    const first = Math.floor(from);
    const radii = Array.from({ length: Math.ceil(to) - first + 2 }, (_, i) =>
      armRadius(arm, Math.min(to, Math.max(from, first + i))),
    );
    return { arm, first, radii, last: first + radii.length - 1 };
  });
  const values = new Float32Array(size * size * 4);
  for (let row = 0; row < size; row++) {
    yield;
    for (let column = 0; column < size; column++) {
      const x = ((column + 0.5) / size - 0.5) * 2 * reach;
      const y = ((row + 0.5) / size - 0.5) * 2 * reach;
      const radius = Math.hypot(x, y);
      if (radius > reach) continue;
      const azimuth = Math.atan2(y, -x) / DEG;
      const bend =
        0.55 * (rough(0.8 * x + 40, 0.8 * y) - 0.5) + 0.3 * (rough(2.6 * x, 2.6 * y) - 0.5);
      let [old, young, lane] = [0, 0, 0];
      for (const { arm, first, radii, last } of tracks) {
        for (
          let turn = azimuth + 360 * Math.ceil((first - azimuth) / 360);
          turn < last;
          turn += 360
        ) {
          const i = Math.floor(turn - first);
          const middle = radii[i] + (radii[i + 1] - radii[i]) * (turn - first - i);
          // Arms get wider on their way out: Reid et al. 2019, section 4.
          const width = arm.width + 0.036 * Math.max(0, middle - arm.radius);
          const ends = Math.min(1, (turn - first) / 25, (last - turn) / 25);
          const off = (radius - middle + bend) / width;
          young += ends * Math.exp(-0.5 * (off / 1.15) ** 2) * (0.6 + 0.4 * arm.old);
          old += ends * arm.old * Math.exp(-0.5 * (off / 2.6) ** 2);
          // Gas piles up on the inner side of an arm.
          lane += ends * Math.exp(-0.5 * ((off + 1.5) / 0.75) ** 2);
        }
      }
      const outskirts = 1 - Math.min(1, Math.max(0, (radius - 13) / (DISC.edge - 13))) ** 2;
      const disc = Math.exp(-(radius - SUN_GALACTIC_RADIUS_KPC) / DISC.thin.length) * outskirts;
      // Young stars and gas are rare inside the ends of the bar.
      const hollow = 1 / (1 + Math.exp(-(radius - 3.6) / 0.35));
      const share = Math.exp(-(radius - SUN_GALACTIC_RADIUS_KPC) / 4.6) * outskirts * hollow;
      const clumps = rough(1.7 * x + 11, 1.7 * y + 23);
      const knots = rough(4.2 * x + 3, 4.2 * y + 61);
      const at = (row * size + column) * 4;
      values[at] = disc * (1 + 0.45 * old);
      values[at + 1] = share * (0.04 + young * (0.25 + 2.6 * Math.max(0, clumps - 0.3)));
      values[at + 2] = share * young * Math.max(0, knots - 0.6) * 9;
      values[at + 3] =
        Math.exp(-(radius - SUN_GALACTIC_RADIUS_KPC) / DISC.dust.length) *
        (0.1 + 0.9 * hollow) *
        outskirts *
        (0.45 + 1.5 * lane * (0.35 + 1.3 * clumps) + 0.5 * clumps);
    }
  }
  return { size, reach, values };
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
