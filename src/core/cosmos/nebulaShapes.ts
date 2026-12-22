import { TAU } from '@/core/constants.ts';
import { clouds, createRandom, randomDirection, threads } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * Shapes of nebulae in three dimensions, from the papers named in `nebulae.ts`. Lengths are in parsecs
 * from the middle: x to the east on our sky, y to the north and z towards us. Sizes, tilts and the order
 * of the layers are measured or fitted. The small clouds and threads on them are an example.
 */

/** What a place in a nebula holds, on a scale from 0 to about 1. */
export interface Glow {
  /** Light of hydrogen and nitrogen, which is red. */
  red: number;
  /** Light of oxygen that lacks two electrons, which is blue-green. It needs hotter stars. */
  green: number;
  /** Starlight on dust, or light of fast electrons in a magnetic field, which are blue. */
  blue: number;
  /** Dust, which hides what is behind it. */
  dust: number;
}

export interface NebulaStar {
  position: Vec3;
  color: Readonly<Vec3>;
  /** Width in samples of the picture. */
  size: number;
}

export interface NebulaShape {
  /** The box around it goes this far from the middle to each side, parsecs. */
  reach: number;
  /** The stars that make it shine, or what is left of one. */
  stars: readonly NebulaStar[];
  /** Example stars of a young cluster in it: how many, and how far they spread, parsecs. */
  cluster?: { count: number; radius: number; middle?: Vec3 };
  fill: (x: number, y: number, z: number, out: Glow) => void;
}

const HOT: Readonly<Vec3> = [0.62, 0.8, 1.25];
const WHITE: Readonly<Vec3> = [1.1, 1.1, 1.2];
const ORANGE: Readonly<Vec3> = [1.3, 0.8, 0.45];
const star = (position: Vec3, size = 5, color = HOT): NebulaStar => ({ position, color, size });

/** A layer with its middle at 0. */
const bell = (off: number): number => Math.exp(-0.5 * off * off);
/** From 0 to 1 between two values, in either order. */
const step = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

type Turned = (x: number, y: number, z: number) => Vec3;

/**
 * Axes of something that points away from the plane of the sky: along it, across it, and the rest.
 * The position angle goes from north to east, `lean` from the sky towards us, in degrees.
 */
function along(positionAngle: number, lean: number): Turned {
  const [p, l] = [positionAngle, lean].map((angle) => (angle / 360) * TAU);
  const [sinP, cosP, sinL, cosL] = [Math.sin(p), Math.cos(p), Math.sin(l), Math.cos(l)];
  return (x, y, z) => {
    const flat = x * sinP + y * cosP;
    return [flat * cosL + z * sinL, x * cosP - y * sinP, z * cosL - flat * sinL];
  };
}

/** A place in a hollow cloud around hot stars, which its gas was blown out of. */
interface Bubble {
  /** Where the gas begins and ends, parsecs. */
  inner: number;
  outer: number;
  /** Size of the clumps, and how ragged the edges are. */
  clump: number;
  ragged: number;
}

/** Fills in gas around the origin that hot stars light from the inside. */
function glowAround(
  { inner, outer, clump, ragged }: Bubble,
  x: number,
  y: number,
  z: number,
  out: Glow,
): number {
  const n = clouds(x / clump, y / clump, z / clump);
  const r = Math.hypot(x, y, z) * (1 + ragged * (n - 0.5) * 2);
  const wall = step(inner * 0.55, inner, r) * step(outer, inner * 1.05, r);
  const thread = threads(x / clump + 7, y / clump, z / clump);
  const gas = wall * (0.15 + 1.5 * Math.max(0, n - 0.32) + 0.6 * thread);
  out.red += gas * step(inner * 0.5, inner * 1.5, r) * (inner / Math.max(r, inner)) ** 1.1;
  out.green += 0.75 * gas * step(outer * 0.75, inner * 0.6, r) + 0.05 * step(outer * 0.5, 0, r);
  return n;
}

const none = (): Glow => ({ red: 0, green: 0, blue: 0, dust: 0 });

/** The Orion Nebula: a hollow in the front of a dark cloud, lit by a star just in front of it. */
function orion(): NebulaShape {
  return {
    reach: 4.6,
    stars: [
      star([0, 0, 0], 7),
      star([-0.025, 0.012, -0.02], 4),
      star([0.02, 0.022, 0.03], 4),
      star([-0.02, -0.018, 0.02], 4),
      star([0.2, -0.17, 0.05], 5),
      star([0.35, 0.95, 0.1], 5),
    ],
    cluster: { count: 260, radius: 0.8, middle: [0, 0, 0] },
    fill: (x, y, z, out) => {
      const n = clouds(x * 0.9, y * 0.9, z * 0.9);
      const flat = Math.hypot(x + 0.35, y + 0.55);
      // The wall is 0.2 parsecs behind the star and comes towards us further out, most of all at the
      // Bright Bar in the south-east.
      const bar = 0.28 * step(0.12, 0.3, (x - y) * 0.7071) * step(1.6, 0.4, flat);
      const wall = -0.22 + 0.13 * flat ** 1.7 + bar + 1.1 * (n - 0.5) * Math.min(1, 0.3 + flat);
      const front = z - wall;
      const away = Math.hypot(x, y, z);
      const lit = 1 / (0.35 + away * away * 0.55);
      const skin = front > 0 ? Math.exp(-front / (0.1 + 0.13 * away)) : 0;
      const edge = step(4.4, 3, away);
      const thread = threads(x * 1.4, y * 1.4, z * 1.4);
      const gas = skin * lit * edge * (0.35 + 0.9 * n + 0.8 * thread);
      out.red = 1.05 * gas * step(0.05, 0.6, away);
      out.green = 0.95 * gas * step(1.9, 0.1, away);
      // M43 has a star of its own.
      const north = Math.hypot(x - 0.35, y - 0.95, z + 0.05);
      out.red += 0.5 * step(0.42, 0.2, north) * (0.4 + n);
      const cloud = step(0, -0.35, front) * step(4.6, 3.4, Math.hypot(x, y) + 0.4 * Math.abs(z));
      out.dust = 0.55 * cloud * step(0.25, 0.6, n) * step(-3.2, -0.6, z);
      // The dark bay that comes in from the north-east.
      const bay = Math.hypot(
        (x - 0.55) * 0.9 + (y - 0.45) * 0.5,
        (y - 0.42) * 1.6,
        (z - 0.45) * 0.7,
      );
      out.dust += 0.9 * step(0.42, 0.12, bay + 0.4 * (n - 0.5));
      out.blue = 0.07 * step(3.8, 0.6, away) * step(0.55, 0.85, n) * (front > 0 ? 1 : 0);
    },
  };
}

function eagle(): NebulaShape {
  const gas: Bubble = { inner: 3.6, outer: 15, clump: 4.2, ragged: 0.55 };
  return {
    reach: 14,
    stars: [star([-0.6, 0.9, 0], 6), star([-1.1, 1.5, 0.4], 5), star([0.1, 1.8, -0.5], 5)],
    cluster: { count: 420, radius: 2.4, middle: [-0.6, 1.2, 0] },
    fill: (x, y, z, out) => {
      const n = glowAround(gas, x * 1.15, y * 0.95, z, out);
      out.green *= 0.4;
      out.dust = 0.5 * step(0.62, 0.78, n) * step(3, 6, Math.hypot(x, y, z));
    },
  };
}

/**
 * Columns of dust and gas in the Eagle, from the tip to the foot, with their radius. Where they lie on the
 * sky is from the picture. The eastern one is behind the star cluster, with its tip towards us; the others
 * are in front of it, with their tips away from us. How far apart they are is an estimate.
 */
const PILLARS: readonly (readonly [...Vec3, radius: number])[][] = [
  [
    [-0.5, 0.7, -0.25, 0.11],
    [-0.24, 0.6, -0.3, 0.1],
    [0, 0.34, -0.38, 0.09],
    [0.16, 0.08, -0.45, 0.17],
    [0, -0.36, -0.55, 0.16],
  ],
  [
    [-0.68, 0.2, 0.15, 0.06],
    [-0.38, -0.04, 0.27, 0.09],
    [-0.08, -0.36, 0.42, 0.12],
  ],
  [
    [-0.69, -0.21, 0.3, 0.03],
    [-0.54, -0.38, 0.38, 0.035],
    [-0.46, -0.58, 0.46, 0.05],
  ],
  [
    [0.54, -0.33, 0.35, 0.04],
    [0.5, -0.5, 0.4, 0.09],
    [0.45, -0.85, 0.5, 0.25],
  ],
];

function pillars(): NebulaShape {
  return {
    reach: 1.35,
    stars: [],
    fill: (x, y, z, out) => {
      const n = clouds(x * 3.4, y * 3.4, z * 3.4);
      let deepest = 9;
      for (const pillar of PILLARS) {
        for (let i = 1; i < pillar.length; i++) {
          const [a, b] = [pillar[i - 1], pillar[i]];
          const side = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const off = (x - a[0]) * side[0] + (y - a[1]) * side[1] + (z - a[2]) * side[2];
          const t = Math.min(1, Math.max(0, off / (side[0] ** 2 + side[1] ** 2 + side[2] ** 2)));
          const gap = Math.hypot(
            x - a[0] - side[0] * t,
            y - a[1] - side[1] * t,
            z - a[2] - side[2] * t,
          );
          deepest = Math.min(deepest, gap / (a[3] + (b[3] - a[3]) * t) + 0.9 * (n - 0.5));
        }
      }
      out.dust = 2.2 * step(1.1, 0.7, deepest);
      out.red = 0.8 * bell((deepest - 1.1) / 0.2);
      // The glowing wall of the hollow is far behind them.
      out.red += 0.16 * bell((z + 0.8) / 0.22) * (0.4 + n);
    },
  };
}

function lagoon(): NebulaShape {
  const gas: Bubble = { inner: 2.8, outer: 17, clump: 4.5, ragged: 0.5 };
  return {
    reach: 17,
    stars: [star([-1.6, 0.2, 0], 6), star([-1.9, -0.1, 0.2], 5), star([2.6, 0.2, -0.3], 5)],
    cluster: { count: 380, radius: 2.2, middle: [2.6, 0, -0.5] },
    fill: (x, y, z, out) => {
      // Twice as long from east to west as from north to south.
      const n = glowAround(gas, x * 0.98, y * 1.95, z * 1.4, out);
      const lane = (x - 0.6 + 0.55 * y + 3.2 * (n - 0.5)) / 0.85;
      out.dust =
        1.7 * bell(lane) * step(-1.5, 1.5, z) * step(9, 4, Math.abs(z)) * step(5, 3, Math.abs(y)) +
        0.45 * step(0.64, 0.8, n) * step(2, 5, Math.hypot(x, 2 * y));
      const core = Math.hypot(x + 1.6, y - 0.1, z);
      out.red += 1.1 * Math.exp(-core / 0.9);
      out.green += 0.7 * Math.exp(-core / 1.3);
    },
  };
}

function trifid(): NebulaShape {
  const gas: Bubble = { inner: 1.2, outer: 4.2, clump: 1.6, ragged: 0.4 };
  // Three lanes meet in front of the star; angles from north to east.
  const lanes = [70, 195, 305].map((angle) => (angle / 360) * TAU);
  return {
    reach: 8.6,
    stars: [star([0, 0, 0], 7), star([0.12, -0.05, 0], 4), star([0.8, 2.9, -0.6], 6, WHITE)],
    cluster: { count: 90, radius: 2 },
    fill: (x, y, z, out) => {
      const n = glowAround(gas, x, y, z, out);
      const flat = Math.hypot(x, y);
      const angle = Math.atan2(x, y) + 0.5 * (n - 0.5);
      let dust = 0;
      for (const lane of lanes) {
        const turned = Math.atan2(Math.sin(angle - lane), Math.cos(angle - lane));
        const off = Math.abs(turned) * flat;
        dust += Math.abs(turned) < 1 ? bell(off / (0.22 + 0.12 * flat)) : 0;
      }
      out.dust = 2 * dust * step(0.3, 0.9, flat) * step(1.5, 0.9, flat) * bell((z - 1.3) / 0.8);
      // The part in the north only reflects the light of a cooler star.
      const north = Math.hypot(x, y - 3.8, z + 0.4) * (1 + 0.8 * (n - 0.5));
      out.blue = 0.85 * step(3.4, 0.4, north) * (0.25 + 0.9 * n);
    },
  };
}

function carina(): NebulaShape {
  const gas: Bubble = { inner: 9, outer: 62, clump: 14, ragged: 0.6 };
  return {
    reach: 60,
    stars: [star([0, 0, 0], 8, [1.5, 0.85, 0.45]), star([-4.5, 6, 2], 6), star([-9, 14, -3], 5)],
    cluster: { count: 620, radius: 9, middle: [-5, 7, 0] },
    fill: (x, y, z, out) => {
      const n = glowAround(gas, x, y * 1.05, z * 1.15, out);
      // Two dark lanes meet south of the brightest part, like a V.
      const [a, b] = [x * 0.82 - y * 0.57 + 6, x * 0.75 + y * 0.66 - 4];
      const lane =
        bell((a + 9 * (n - 0.5)) / 2.6) * step(4, -10, y) +
        bell((b + 9 * (n - 0.5)) / 2.4) * step(8, -6, y);
      out.dust = 1.5 * lane * step(-4, 6, z) * step(34, 14, Math.hypot(x, y, z));
      out.dust += 0.5 * step(0.66, 0.8, n) * step(10, 22, Math.hypot(x, y, z));
    },
  };
}

/** The Rosette: a hole of 5 parsecs around the cluster, and a ring of dark cloud tilted by 30 degrees. */
function rosette(): NebulaShape {
  const gas: Bubble = { inner: 6.5, outer: 27, clump: 6, ragged: 0.32 };
  const ring = along(150, 60);
  return {
    reach: 27,
    stars: [star([0.4, 0.3, 0], 6), star([-0.8, 1.1, 0.5], 5), star([0.9, -1.2, 0], 5)],
    cluster: { count: 300, radius: 3 },
    fill: (x, y, z, out) => {
      const n = glowAround(gas, x, y, z, out);
      const r = Math.hypot(x, y, z);
      const [height, u, v] = ring(x, y, z);
      const round = Math.hypot(u, v);
      const speck = threads(x / 3.4, y / 3.4, z / 3.4);
      // The cloud is flat, so that the wind has blown a hole through it.
      const kept = bell(height / 9) * step(3.6, 7.5, round + 3 * (n - 0.5));
      out.red *= kept;
      out.green *= kept;
      out.dust =
        1.1 * bell((round - 13) / 3.5) * bell(height / 2.2) * step(0.45, 0.7, n) +
        0.9 * speck * step(6, 9, r) * step(20, 12, r) * step(0.55, 0.7, n);
    },
  };
}

function northAmerica(): NebulaShape {
  return {
    reach: 19,
    stars: [star([-6.5, -1.5, -2], 6)],
    cluster: { count: 200, radius: 8 },
    fill: (x, y, z, out) => {
      const n = clouds(x / 6, y / 6, z / 6);
      const r = Math.hypot(x, y * 1.05, z * 1.6) * (1 + 0.8 * (n - 0.5));
      const gas = step(17, 9, r) * (0.18 + 1.1 * Math.max(0, n - 0.3));
      const thread = threads(x / 5, y / 5 + 4, z / 5);
      out.red = gas * (0.75 + 0.8 * thread);
      out.green = 0.28 * gas * step(13, 3, Math.hypot(x + 5, y + 1, z));
      // The dark cloud L935 lies in front: the Atlantic and the Gulf of Mexico.
      const coast = x + 5.2 + 0.32 * y + 5 * (n - 0.5);
      const ocean = step(3.4, 1.4, Math.abs(coast)) * step(11, 5, Math.abs(y - 1));
      const gulf = step(5.2, 3.2, Math.hypot(x - 1.4, (y + 5.5) * 1.35) + 4 * (n - 0.5));
      out.dust = 1.5 * Math.max(ocean, gulf) * bell((z - 4.5) / 2.6);
      // The bright wall that looks like Mexico.
      out.red += 0.9 * bell((Math.hypot(x - 1.4, (y + 5.5) * 1.35) - 5.6) / 0.6) * step(-2, -9, y);
    },
  };
}

function tarantula(): NebulaShape {
  // Shells around several groups of stars overlap, which gives it its legs.
  const random = createRandom(2070);
  const shells = Array.from({ length: 13 }, (_, i) => {
    const [x, y, z] = randomDirection(random);
    const far = i === 0 ? 0 : 30 + 95 * random();
    return { middle: [x * far, y * far, z * far * 0.7] as Vec3, radius: 16 + 42 * random() };
  });
  return {
    reach: 165,
    stars: [star([0, 0, 0], 8), star([-32, 20, 4], 5), star([20, -26, 0], 4)],
    cluster: { count: 900, radius: 11 },
    fill: (x, y, z, out) => {
      const n = clouds(x / 34, y / 34, z / 34);
      const away = Math.hypot(x, y, z);
      let wall = 0;
      for (const { middle, radius } of shells) {
        const r = Math.hypot(x - middle[0], y - middle[1], z - middle[2]);
        wall += bell((r * (1 + 0.5 * (n - 0.5)) - radius) / 4.5);
      }
      const thread = threads(x / 26, y / 26, z / 26);
      const lit = Math.exp(-away / 62) * step(160, 90, away);
      const gas = lit * (1.1 * Math.min(1.4, wall) * (0.3 + n) + 1.1 * thread);
      out.red = 0.95 * gas + 0.05 * lit;
      out.green = 1.15 * gas * Math.exp(-away / 70);
      out.dust = 0.5 * step(0.64, 0.8, n) * step(20, 60, away) * step(150, 90, away);
    },
  };
}

/** A dark cloud in front of a glowing curtain. The head points west, its neck joins the cloud. */
function horsehead(): NebulaShape {
  return {
    reach: 1.7,
    stars: [star([-0.2, 1.62, -0.4], 4)],
    fill: (x, y, z, out) => {
      const n = clouds(x * 2.6, y * 2.6, z * 2.6);
      const fine = clouds(x * 7, y * 7, z * 7);
      const streak = clouds(x * 0.7, y * 4.5, 3);
      const curtain = bell((z + 0.75) / 0.2) * step(0.9, -0.2, x);
      out.red = curtain * (0.42 + 0.75 * streak);
      const rough = 0.17 * (n - 0.5) + 0.08 * (fine - 0.5);
      // The head is 5 arcminutes high.
      const [u, v] = [x * 2.1 - 0.26, y * 2.1 + 0.05];
      const cloud = 0.5 - u - 0.1 * Math.sin(3 * v) + rough;
      const neck = Math.max(Math.abs(v + 0.02 - 0.12 * u) - (0.17 + 0.1 * u), -u - 0.32) + rough;
      const head = Math.hypot((u + 0.33) * 1.05, (v - 0.03) * 0.95) - 0.22 + rough;
      const nose = Math.hypot((u + 0.22) * 1.5, (v - 0.27) * 0.95) - 0.17 + rough;
      const body = Math.min(cloud, Math.max(neck, u - 0.7), head, nose);
      const depth = bell(z / (body < cloud ? 0.17 : 0.34));
      out.dust = 3 * step(0.03, -0.05, body) * depth;
      out.red += 0.5 * bell((body - 0.03) / 0.03) * depth;
      out.blue = 0.35 * step(0.42, 0.1, Math.hypot(x - 0.62, y + 0.62, z)) * (0.4 + n);
    },
  };
}

/** The Crab: a cage of gas around the wind of the pulsar, squeezed at the plane of its ring. */
function crab(): NebulaShape {
  const turned = along(125, 27);
  return {
    reach: 2.5,
    stars: [star([0, 0, 0], 5, WHITE)],
    fill: (x, y, z, out) => {
      const [axis, u, v] = turned(x, y, z);
      const r = Math.hypot(x, y, z) + 1e-6;
      const flat = Math.hypot(u, v);
      // Longest along the axis of the pulsar, with a waist around the plane of the ring.
      const waist = 1.28 + 0.72 * (Math.abs(axis) / r) ** 1.5 - 0.16 * bell(axis / 0.35);
      const n = clouds(x * 1.7, y * 1.7, z * 1.7);
      const share = (r / waist) * (1 + 0.24 * (n - 0.5));
      const cage = threads((x / waist) * 3.1, (y / waist) * 3.1, (z / waist) * 3.1);
      const shell = step(0.45, 0.72, share) * step(1.05, 0.9, share);
      out.red = 1.6 * shell * cage * (0.4 + 1.2 * n);
      out.green = 0.9 * shell * cage * step(0.7, 0.98, share) + 0.05 * shell;
      out.blue = 0.3 * step(0.95, 0.1, share) * (0.45 + 0.8 * clouds(x * 3, y * 3, z * 3));
      // The ring and the jets of the wind, as X-ray telescopes see them.
      out.blue += 0.8 * bell((flat - 0.34) / 0.07) * bell(axis / 0.07);
      out.blue += 0.6 * bell(flat / 0.06) * step(0.9, 0.2, Math.abs(axis));
      // One narrow jet of gas leaves the cage in the north.
      const chimney = Math.hypot(x - 0.12 * (y - 1.2) - 0.5, z);
      out.green += 0.13 * bell((chimney - 0.21) / 0.05) * step(1, 1.3, y) * step(2.35, 1.95, y);
    },
  };
}

/** The Veil: a thin skin of shocked gas around a sphere 36 parsecs wide that opens in the south. */
function veil(): NebulaShape {
  return {
    reach: 21,
    stars: [],
    fill: (x, y, z, out) => {
      const [sx, sy] = [x, y - 1.5];
      const n = clouds(x / 7, y / 7, z / 7);
      const r = Math.hypot(sx, sy, z);
      const south = step(-6, -17, y);
      const radius = 16.6 + 2.6 * (n - 0.5) + 2.8 * south * step(9, 2, Math.abs(x - 1));
      const skin = bell((r - radius) / 0.5);
      const fold = threads(x / 3.1, y / 3.1, z / 3.1);
      // Bright where the wave runs into clouds: the eastern and the western Veil.
      const angle = Math.atan2(sx, sy);
      const east = bell((angle - 1.35) / 0.55);
      const west = bell((angle + 1.5) / 0.48);
      const triangle = bell((angle + 0.35) / 0.3);
      const hit = 0.1 + 1.2 * east + 1.1 * west + 0.55 * triangle;
      const patch = step(0.35, 0.6, clouds(x / 5 + 40, y / 5, z / 5));
      const gas = skin * hit * patch * (0.15 + 1.5 * fold) * (1 - 0.8 * south);
      out.red = 1.3 * gas * (0.5 + n);
      out.green = 1.35 * bell((r - radius - 0.35) / 0.45) * hit * patch * (0.12 + 1.3 * fold);
      out.blue = 0.012 * step(17, 12, r);
    },
  };
}

/** Cassiopeia A: the main shell is made of about six rings, where bubbles have pushed through it. */
function cassiopeiaA(): NebulaShape {
  const rings = [
    { toward: [0.25, 0.92, 0.3], size: 0.9 },
    { toward: [0.62, -0.6, 0.5], size: 0.5 },
    { toward: [-0.85, 0.1, 0.52], size: 0.62 },
    { toward: [0.85, 0.2, -0.48], size: 0.68 },
    { toward: [-0.3, -0.85, -0.42], size: 0.62 },
    { toward: [-0.1, 0.25, -0.96], size: 0.72 },
  ] as const;
  return {
    reach: 2.7,
    stars: [star([0, 0, 0], 3, WHITE)],
    fill: (x, y, z, out) => {
      const r = Math.hypot(x, y, z) + 1e-6;
      const n = clouds(x * 1.9, y * 1.9, z * 1.9);
      const knots = threads(x * 2.7, y * 2.7, z * 2.7);
      const shell = bell((r * (1 + 0.16 * (n - 0.5)) - 1.8) / 0.12);
      let ring = 0;
      for (const { toward, size } of rings) {
        const size1 = Math.hypot(...toward);
        const cos = (x * toward[0] + y * toward[1] + z * toward[2]) / r / size1;
        ring += bell((Math.acos(Math.min(1, Math.max(-1, cos))) - size) / 0.12);
      }
      const gas = shell * Math.min(1.3, ring) * (0.35 + 1.5 * knots);
      out.red = 1.1 * gas * (0.35 + 1.1 * n);
      out.green = 0.95 * gas * (1.25 - n);
      // A jet of silicon and sulphur in the north-east, and the outer wave in thin blue.
      const jet = along(62, 5)(x, y, z);
      out.red +=
        0.6 *
        bell(Math.hypot(jet[1], jet[2]) / 0.16) *
        step(1.7, 1.9, jet[0]) *
        step(2.65, 2.2, jet[0]);
      out.blue = 0.16 * bell((r - 2.45) / 0.07) * (0.4 + n) + 0.05 * bell((r - 1.6) / 0.35);
    },
  };
}

/** The Ring: an egg of three different widths that we look into from its end. */
function ring(): NebulaShape {
  // Half the size of the main ring, parsecs: 1.1 and 0.76 times 10^18 cm across our view.
  const [long, short, deep] = [0.178, 0.123, 0.26];
  const turn = along(70, 0);
  return {
    reach: 0.44,
    stars: [star([0, 0, 0], 4)],
    fill: (x, y, z, out) => {
      const [a, b, c] = turn(x, y, z);
      const n = clouds(x * 14, y * 14, z * 14);
      const egg = Math.hypot(a / long, b / short, (c - 0.1 * a) / deep) * (1 + 0.16 * (n - 0.5));
      const open = step(1, 0.72, Math.abs(c) / deep);
      const wall = bell((egg - 0.92) / 0.13) * (0.3 + 0.7 * open);
      out.red = 1.15 * bell((egg - 1.04) / 0.09) * (0.35 + 0.65 * open) * (0.5 + n);
      out.green = 0.8 * wall * (0.5 + n) + 0.16 * step(0.95, 0.4, egg);
      out.blue = 0.2 * step(0.75, 0.1, egg);
      // Two faint outer shells, 150 and 230 arcseconds wide.
      const r = Math.hypot(x, y, z);
      const petals = threads(x * 11, y * 11, z * 11);
      out.red += 0.2 * bell((r - 0.28) / 0.03) * (0.2 + petals) + 0.07 * bell((r - 0.42) / 0.02);
      out.dust = 0.5 * step(0.7, 0.9, n) * wall;
    },
  };
}

/** The Helix: two discs at nearly right angles, and thousands of knots with tails. */
function helix(): NebulaShape {
  // Tilted by 28 degrees, the middle of the measured 21 to 37.
  const inner = along(-30, 62);
  const outer = along(65, 37);
  return {
    reach: 0.98,
    stars: [star([0, 0, 0], 5)],
    fill: (x, y, z, out) => {
      const n = clouds(x * 5, y * 5, z * 5);
      const [h, u, v] = inner(x, y, z);
      const round = Math.hypot(u, v) * (1 + 0.16 * (n - 0.5));
      const [h2, u2, v2] = outer(x, y, z);
      const round2 = Math.hypot(u2, v2) * (1 + 0.16 * (n - 0.5));
      // Tails point away from the star: streaks that are long along the way out.
      const angle = Math.atan2(v, u);
      const streak = clouds(angle * 9, h * 22, round * 3);
      const disc = bell((round - 0.24) / 0.062) * bell(h / 0.075);
      const torus = bell((round2 - 0.37) / 0.055) * bell(h2 / 0.07);
      out.red = (1.1 * disc + 0.85 * torus) * (0.12 + 1.7 * Math.max(0, streak - 0.3));
      const r = Math.hypot(x, y, z);
      out.green = 0.5 * bell(round / 0.17) * bell(h / 0.13) * (0.5 + n) + 0.3 * disc;
      out.blue = 0.13 * bell(r / 0.12);
      const far = threads(x * 5, y * 5, z * 5);
      out.red += 0.18 * bell((r - 0.86) / 0.06) * far * step(-0.5, 0.6, x + y);
    },
  };
}

/** The Cat's Eye: an egg inside two joined bubbles, with a ring where they meet. */
function catsEye(): NebulaShape {
  // Parsecs per arcsecond at 1.31 kpc.
  const second = 0.00635;
  const axis = along(17, 17);
  const jets = along(32, 26);
  return {
    reach: 0.19,
    stars: [star([0, 0, 0], 5)],
    fill: (px, py, pz, out) => {
      const [x, y, z] = [px / second, py / second, pz / second];
      const n = clouds(x / 3.2, y / 3.2, z / 3.2);
      const [a, u, v] = axis(x, y, z);
      const flat = Math.hypot(u, v);
      const egg = Math.hypot(a / 8.2, flat / 4.4) * (1 + 0.12 * (n - 0.5));
      const bubble = Math.hypot(Math.abs(a) - 6.2, flat) * (1 + 0.14 * (n - 0.5));
      out.green = 1.1 * bell((egg - 1) / 0.1) * (0.5 + n);
      out.blue = 0.22 * step(1, 0.2, egg);
      out.red = 0.75 * bell((bubble - 7.6) / 0.6) * (0.25 + 1.2 * n) * step(1.2, 4, Math.abs(a));
      out.red += 0.9 * bell((flat - 6.6) / 0.55) * bell(a / 0.9);
      out.green += 0.35 * bell((bubble - 7) / 0.7) * (0.4 + n);
      // Thin jets with a bright knot at either end.
      const [along1, s, t] = jets(x, y, z);
      const off = Math.hypot(s, t);
      out.red +=
        1.2 * bell(off / 0.55) * step(9, 12, Math.abs(along1)) * step(19, 15, Math.abs(along1));
      // The faint shells around it left the star earlier, about every 1,500 years.
      const r = Math.hypot(x, y, z);
      const wave = bell((((r / 4.1) % 1) - 0.5) / 0.14);
      out.green += 0.07 * wave * step(28, 18, r) * step(10, 14, r);
    },
  };
}

/** The Butterfly: two wings from east to west, tied together by a ring of dark dust. */
function butterfly(): NebulaShape {
  const turned = along(82, 15);
  return {
    reach: 0.72,
    stars: [star([0, 0, 0], 4)],
    fill: (x, y, z, out) => {
      const [a, u, v] = turned(x, y, z);
      const flat = Math.hypot(u, v);
      const n = clouds(x * 6, y * 6, z * 6);
      const far = Math.abs(a);
      // Each wing opens like a funnel with a ragged end.
      const width = 0.05 + 0.6 * far ** 0.85;
      const share = (flat / width) * (1 + 0.6 * (n - 0.5));
      const end = step(0.72, 0.5, far * (1 + 0.45 * (n - 0.5)));
      const streak = threads((x / (far + 0.2)) * 2.2, (y / (far + 0.2)) * 2.2, z * 5);
      const wall = bell((share - 0.85) / 0.2) * end * (0.12 / (0.12 + far));
      out.red = 1.5 * wall * (0.35 + 1.3 * streak + 0.4 * n);
      out.green = 1.3 * step(1, 0.2, share) * end * (0.05 / (0.05 + far)) * (0.4 + n);
      out.dust = 3 * bell((flat - 0.1) / 0.045) * bell(a / 0.022);
    },
  };
}

/** The Dumbbell: an egg seen from its side, brightest in a band around its middle. */
function dumbbell(): NebulaShape {
  const turned = along(125, 8);
  return {
    reach: 0.62,
    stars: [star([0, 0, 0], 4)],
    fill: (x, y, z, out) => {
      const [a, u, v] = turned(x, y, z);
      const flat = Math.hypot(u, v);
      const n = clouds(x * 7, y * 7, z * 7);
      // Half of 1.44 by 1.01 light-years is 0.44 by 0.31 parsecs.
      const egg = Math.hypot(a / 0.44, flat / 0.31) * (1 + 0.2 * (n - 0.5));
      const band = Math.hypot(a / 0.15, 0) ** 2;
      const inside = step(1, 0.8, egg);
      const thread = threads(x * 6, y * 6, z * 6);
      out.green = inside * (0.16 + 0.4 * n) * (0.35 + 0.65 * Math.exp(-0.4 * band));
      out.red = bell((egg - 0.93) / 0.07) * (0.12 + 0.75 * Math.exp(-0.5 * band)) * (0.4 + n);
      out.red += 0.5 * inside * thread * step(0.35, 0.85, egg) * Math.exp(-0.35 * band);
      out.blue = 0.08 * inside;
    },
  };
}

/**
 * The Omega: we look along a wall that young stars have lit, so its bright bar is a sheet seen from its
 * edge. The dark cloud that it eats into lies in the south-west.
 */
function omega(): NebulaShape {
  return {
    reach: 3.3,
    stars: [star([-0.5, -0.2, 0], 5), star([-0.3, 0.1, 0.4], 4), star([-0.8, 0.1, -0.3], 4)],
    cluster: { count: 260, radius: 0.9, middle: [-0.5, 0, 0] },
    fill: (x, y, z, out) => {
      const n = clouds(x * 0.9, y * 0.9, z * 0.9);
      const thread = threads(x * 1.2, y * 1.2, z * 1.2);
      // Across the bar, towards the open side in the north-east.
      const across = 0.55 * x + 0.84 * y + 0.35 + 0.22 * z * z + 1.1 * (n - 0.5);
      const far = Math.hypot(x, y, 0.8 * z);
      const wall = across > 0 ? Math.exp(-across / 0.7) : Math.exp(across / 0.35);
      const gas = step(3.2, 1.4, far) * (0.3 + 0.9 * n + 0.8 * thread);
      out.red = gas * (1.1 * wall + 0.12);
      out.green = 0.8 * gas * wall * step(-0.3, 0.3, across);
      out.dust = 0.9 * step(0, -0.8, across) * step(3.2, 2, far) * step(0.35, 0.65, n);
    },
  };
}

/** The Flame: a glowing hollow behind a dark lane from north to south, in which a cluster hides. */
function flame(): NebulaShape {
  const gas: Bubble = { inner: 0.45, outer: 2.6, clump: 0.8, ragged: 0.5 };
  return {
    reach: 2.8,
    stars: [star([0, 0, -0.2], 4, ORANGE)],
    cluster: { count: 220, radius: 0.35, middle: [0, 0, -0.2] },
    fill: (x, y, z, out) => {
      const n = glowAround(gas, x * 0.9, y * 1.3, z + 0.2, out);
      out.green *= 0.5;
      const lane = (x + 0.12 * y + 0.5 * (n - 0.5)) / (0.16 + 0.1 * Math.abs(y));
      out.dust = 2 * bell(lane) * bell((z - 0.5) / 0.35) * step(1.7, 0.9, Math.abs(y));
    },
  };
}

/** The Bubble: a thin skin around the wind of a star, which stands closer to its northern side. */
function bubble(): NebulaShape {
  const middle: Readonly<Vec3> = [-0.14, -0.48, 0];
  return {
    reach: 3,
    stars: [star([0.23, 0.16, 0.2], 6)],
    fill: (x, y, z, out) => {
      const n = clouds(x * 1.3, y * 1.3, z * 1.3);
      const thread = threads(x * 1.6, y * 1.6, z * 1.6);
      const [a, b, c] = [x - middle[0], y - middle[1], z - middle[2]];
      const r = Math.hypot(a, b, c) * (1 + 0.05 * (n - 0.5));
      const skin = bell((r - 1.15) / 0.055);
      const north = 0.5 + 0.5 * (b / Math.max(r, 1e-3));
      out.blue = skin * (0.5 + 1.2 * north) * (0.4 + 0.7 * thread) + 0.05 * step(1.15, 0.9, r);
      out.green = 0.8 * skin * (0.3 + north) * (0.4 + n);
      // The cloud around it is thickest in the north-east.
      const cloud = step(0.4, 2.2, 0.55 * x + 0.85 * y + 1.2 * (n - 0.5)) * step(1.15, 1.35, r);
      const far = step(3, 2, Math.hypot(x, y, 1.2 * z));
      out.red = far * (0.9 * cloud * (0.3 + thread) + 0.1 * n);
      out.dust = 0.7 * far * cloud * step(0.5, 0.75, n);
      // Knots next to the star that its light wears away.
      out.red += 1.4 * bell(Math.hypot(x + 0.25, y - 0.3, z + 0.1) / 0.16) * (0.4 + thread);
    },
  };
}

/** Thor’s Helmet: a shell of 2.4 parsecs around a hot star, with wings where it meets a cloud. */
function thorsHelmet(): NebulaShape {
  const middle: Readonly<Vec3> = [-0.23, 0.54, 0];
  return {
    reach: 5,
    stars: [star([0, 0.65, 0], 6)],
    fill: (x, y, z, out) => {
      const n = clouds(x * 0.7, y * 0.7, z * 0.7);
      const thread = threads(x * 0.9, y * 0.9, z * 0.9);
      const [a, b] = [x - middle[0], y - middle[1]];
      const r = Math.hypot(a, b, z) * (1 + 0.14 * (n - 0.5));
      const skin = bell((r - 2.35) / 0.16) + 0.4 * bell((r - 1.5) / 0.2) * thread;
      const far = step(5, 3.4, Math.hypot(x, y, 1.2 * z));
      out.green = 1.2 * skin * (0.3 + 1.1 * thread) + 0.06 * step(2.35, 1.6, r);
      out.blue = 0.25 * skin;
      // The cloud lies in the east and south.
      const cloud = step(0.3, 2.6, 0.75 * x - 0.8 * y + 1.6 * (n - 0.5)) * step(2.2, 2.6, r);
      out.red = far * cloud * (0.35 + 1.1 * thread) + 0.4 * skin * step(-0.5, 1.5, x - y);
      out.dust = 0.6 * far * cloud * step(0.55, 0.75, n);
    },
  };
}

/**
 * The Southern Ring: a ring that we look into, 25 by 18 arcseconds, and a second one of dust that stands
 * nearly on its edge.
 */
function southernRing(): NebulaShape {
  // Parsecs per arcsecond at 754 pc.
  const second = 0.003656;
  const barrel = along(60, 70);
  const belt = along(150, 12);
  return {
    reach: 0.34,
    stars: [star([0, 0, 0], 5), star([0.006, 0.003, 0], 4, WHITE)],
    fill: (px, py, pz, out) => {
      const [x, y, z] = [px / second, py / second, pz / second];
      const n = clouds(x / 9, y / 9, z / 9);
      const thread = threads(x / 9, y / 9, z / 9);
      const [a, u, v] = barrel(x, y, z);
      // The second axis of the barrel lies in the plane of our sky, along the longer side.
      const round = Math.hypot(u / 25, v / 18) * (1 + 0.16 * (n - 0.5));
      const egg = Math.hypot(round, a / 34);
      const wall = bell((egg - 0.95) / 0.1) * step(1, 0.6, Math.abs(a) / 34);
      out.green = 0.35 * step(0.95, 0.5, egg) + 0.6 * wall;
      out.blue = 0.35 * step(0.9, 0.2, egg);
      out.red = 1.2 * wall * (0.4 + n + 0.6 * thread);
      const [h, s, t] = belt(x, y, z);
      const wide = Math.hypot(s, t);
      out.red += 0.7 * bell((wide - 25) / 3.5) * bell(h / 3.5) * (0.4 + thread);
      const r = Math.hypot(x, y, z);
      out.red += 0.5 * step(24, 34, r) * step(85, 40, r) * thread * (0.3 + n);
    },
  };
}

/** The Ant: three pairs of lobes on one axis, which lies 17 degrees from the plane of our sky. */
function ant(): NebulaShape {
  // Parsecs per arcsecond at 2.4 kpc.
  const second = 0.01164;
  const axis = along(8, 17);
  return {
    reach: 0.76,
    stars: [star([0, 0, 0], 5, WHITE)],
    fill: (px, py, pz, out) => {
      const [x, y, z] = [px / second, py / second, pz / second];
      const n = clouds(x / 7, y / 7, z / 7);
      const [a, u, v] = axis(x, y, z);
      const [far, flat] = [Math.abs(a), Math.hypot(u, v)];
      const rough = 1 + 0.18 * (n - 0.5);
      const inner = Math.hypot((far - 7.5) / 7.8, flat / 6.4) * rough;
      const streak = threads(u / (4 + 0.16 * far), v / (4 + 0.16 * far), a / 34);
      out.red = 1.4 * bell((inner - 0.95) / 0.09) * (0.4 + n);
      out.green = 0.6 * bell((inner - 0.9) / 0.12) + 0.2 * step(0.9, 0.3, inner);
      // The columns are 24 arcseconds wide, and the rays open by 50 degrees.
      const column = bell((flat * rough - 10.5) / 2.2) * step(48, 26, far) * step(6, 14, far);
      const ray = step(1.05, 0.85, flat / (3 + 0.47 * far)) * step(62, 30, far) * step(8, 16, far);
      out.red += 0.8 * column * (0.2 + streak) + 0.7 * ray * streak ** 1.5;
      out.green += 0.4 * ray * streak;
      const [ring, height] = [Math.hypot(u, v), Math.abs(a)];
      out.red += 0.12 * bell((ring - 37) / 7) * bell(height / 3) * (0.3 + n);
    },
  };
}

/**
 * The Hourglass: its axis stands 52 degrees out of the plane of our sky, with the south-eastern half
 * towards us. Rings run around both halves like etchings on a glass.
 */
function hourglass(): NebulaShape {
  // Parsecs per arcsecond at 3.2 kpc.
  const second = 0.01551;
  const axis = along(148, 52);
  return {
    reach: 0.25,
    stars: [star([0, 0, 0], 4, WHITE)],
    fill: (px, py, pz, out) => {
      const [x, y, z] = [px / second, py / second, pz / second];
      const n = clouds(x / 2.4, y / 2.4, z / 2.4);
      const [a, u, v] = axis(x, y, z);
      const [far, flat] = [Math.abs(a), Math.hypot(u, v)];
      const width = 0.9 + 3.4 * Math.sin(Math.min(1, far / 9) * 0.5 * Math.PI) ** 0.9;
      const wall = bell((flat * (1 + 0.06 * (n - 0.5)) - width) / 0.38) * step(10.4, 9.4, far);
      const etched = 0.45 + 0.9 * bell((((far * 0.55) % 1) - 0.5) / 0.2);
      out.red = 1.5 * wall * etched * (0.5 + n);
      // The small inner hourglass, seen as an eye.
      const eye = Math.hypot(a / 1.4, flat / 1.1);
      out.green = 1.2 * bell((eye - 1) / 0.25);
      out.blue = 0.4 * bell(eye / 0.7);
    },
  };
}

/** The Saturn: an egg within a rounder shell, and two knots far out on its long axis. */
function saturn(): NebulaShape {
  const axis = along(79, 3);
  return {
    reach: 0.25,
    stars: [star([0, 0, 0], 4, WHITE)],
    fill: (x, y, z, out) => {
      const n = clouds(x * 40, y * 40, z * 40);
      const [a, u, v] = axis(x, y, z);
      const [far, flat] = [Math.abs(a), Math.hypot(u, v)];
      const egg = Math.hypot(a / 0.073, flat / 0.038) * (1 + 0.14 * (n - 0.5));
      const outer = Math.hypot(a, 1.15 * flat) * (1 + 0.1 * (n - 0.5));
      out.green = 1.3 * bell((egg - 0.95) / 0.12) + 0.45 * step(1, 0.4, egg);
      out.green += 0.35 * bell((outer - 0.08) / 0.008) + 0.12 * step(0.085, 0.06, outer);
      const stream = bell(flat / 0.009) * step(0.07, 0.09, far) * step(0.17, 0.15, far);
      const knot = bell(Math.hypot(far - 0.161, flat) / 0.012);
      out.red = 1.6 * knot * (0.5 + n) + 0.35 * stream;
      out.red += 0.5 * bell((outer - 0.082) / 0.009) * step(0.6, 0.75, n);
      out.green += 0.05 * Math.exp(-Math.hypot(x, y, z) / 0.06);
    },
  };
}

export const nebulaShapes = {
  orion,
  eagle,
  pillars,
  lagoon,
  trifid,
  carina,
  rosette,
  'north-america': northAmerica,
  tarantula,
  horsehead,
  crab,
  veil,
  'cassiopeia-a': cassiopeiaA,
  ring,
  helix,
  'cats-eye': catsEye,
  butterfly,
  dumbbell,
  omega,
  flame,
  bubble,
  'thors-helmet': thorsHelmet,
  'southern-ring': southernRing,
  ant,
  hourglass,
  'saturn-nebula': saturn,
} satisfies Record<string, () => NebulaShape>;
export type NebulaId = keyof typeof nebulaShapes;

export interface NebulaVolume {
  shape: NebulaShape;
  size: number;
  /** Square roots of red, green, blue and dust from 0 to 255; x runs fastest, then y, then z. */
  values: Uint8Array<ArrayBuffer>;
}

/** Brightest value that the volume can hold. */
export const FULLEST = 2.2;

/** Works out a nebula layer by layer, so that the work can be spread over several frames. */
export function* drawNebula(id: NebulaId, size: number): Generator<void, NebulaVolume, void> {
  const shape = nebulaShapes[id]();
  const values = new Uint8Array(size ** 3 * 4);
  const at = (cell: number): number => ((cell + 0.5) / size - 0.5) * 2 * shape.reach;
  const pack = (value: number): number =>
    Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, value / FULLEST))));
  const out = none();
  let i = 0;
  for (let k = 0; k < size; k++) {
    for (let j = 0; j < size; j++) {
      if (j % 16 === 0) yield;
      for (let column = 0; column < size; column++) {
        Object.assign(out, { red: 0, green: 0, blue: 0, dust: 0 });
        const [x, y, z] = [at(column), at(j), at(k)];
        // Nothing may touch the walls of the box, or they would show.
        const edge = step(1, 0.86, Math.hypot(x, y, z) / shape.reach);
        if (edge > 0) shape.fill(x, y, z, out);
        values[i++] = pack(out.red * edge);
        values[i++] = pack(out.green * edge);
        values[i++] = pack(out.blue * edge);
        values[i++] = pack(out.dust * edge);
      }
    }
  }
  return { shape, size, values };
}
