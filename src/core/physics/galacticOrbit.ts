import { DEG, TAU } from '@/core/constants.ts';
import gravity from '@/core/galaxy/gravity.json';
import type { Vec3 } from '@/core/math/vec3.ts';
import { motionFrames } from '@/core/physics/solarMotion.ts';

/**
 * The Sun's orbit around the Milky Way, in kiloparsecs and millions of years.
 *
 * Axes are galactic: x from the Sun towards the galactic centre, y along the rotation, z to the
 * north galactic pole, with the galactic centre at the origin.
 *
 * The gravity is the model of Khalil et al. 2025 (A&A, arXiv 2411.12800): discs, bulge and dark halo,
 * and on top of them a turning bar and spiral arms, fitted to the motions of stars that Gaia measured.
 */

/** Distance to the galactic centre. GRAVITY Collaboration 2021, as used in the model. */
export const SUN_GALACTIC_RADIUS_KPC = 8.275;
/** Height above the middle of the disc. Bennett & Bovy 2019, MNRAS 482, 1417. */
const SUN_HEIGHT_KPC = 0.0208;
/** IAU 2015 Resolution B2: a parsec is 648000/pi au. */
export const KPC_KM = 3.085677581491367e16;
const SECONDS_PER_MYR = 1e6 * 365.25 * 86_400;
/** km/s to kpc per million years, and km/s per kpc to radians per million years. */
export const KMS = SECONDS_PER_MYR / KPC_KM;
/** kpc (km/s)^2 per solar mass. */
export const G = 4.30091e-6;

/** A value from gravity.json between its even steps: cubic, so that the slope is smooth too. */
function interpolate(values: readonly number[], radius: number): number {
  const at = (radius - gravity.first) / gravity.step;
  const i = Math.min(values.length - 3, Math.max(1, Math.floor(at)));
  const t = at - i;
  const [a, b, c, d] = [values[i - 1], values[i], values[i + 1], values[i + 2]];
  return b + (t / 2) * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

/** Surface density at the centre [solar masses per kpc^2], scale length and height [kpc]. */
const LAYERS = [
  [1.19e9, 2.4, 0.3],
  [0.07e9, 4.8, 0.13],
] as const;

/** Pull back to the middle of the disc, (km/s)^2 per kpc: the layers of stars and gas, and the halo. */
export function pullDown(radius: number, z: number): number {
  let pull = 4 * Math.PI * G * 4.56e8 * Math.exp(-((radius / 0.65) ** 0.5)) * z;
  for (const [surface, length, height] of LAYERS) {
    const above = surface * Math.exp(-radius / length) * (1 - Math.exp(-Math.abs(z) / height));
    pull += 2 * Math.PI * G * above * Math.sign(z);
  }
  return pull;
}

/** Speed squared of a circular orbit in the disc, (km/s)^2. */
export const circularSpeedSquared = (radius: number): number =>
  interpolate(gravity.speedSquared, radius);

/** How fast the bar turns, km/s per kpc, in the model. */
export const BAR_TURNING = 37;

/** Potential where the model scales its arms and bar, (km/s)^2. */
const HERE = interpolate(gravity.potential, SUN_GALACTIC_RADIUS_KPC);

interface Wave {
  /** Number of arms, or of ends of the bar. */
  count: number;
  /** Direction today, from the Sun along the rotation, radians. */
  phase: number;
  /** km/s per kpc. */
  turning: number;
  /** Strength of the potential, (km/s)^2. */
  strength: (radius: number) => number;
  /** Tangent of the angle between an arm and a circle; the bar is straight. */
  pitch: number;
}

const bar = (count: number, strength: number, rise: number, fall: number): Wave => ({
  ...{ count, phase: 28 * DEG, turning: BAR_TURNING, pitch: Infinity },
  strength: (radius) => {
    const x = radius / 12;
    if (x >= 1) return 0;
    const part = strength * x ** (rise - 1) * (1 - x) ** (fall - 1);
    return part * interpolate(gravity.potential, radius);
  },
});

/** Radial shape of the arms: Cox & Gomez 2002, ApJS 142, 261. */
function arms(
  count: number,
  strength: number,
  [phase, pitch, turning]: readonly [number, number, number],
  [first, last]: readonly [number, number],
): Wave {
  const height = 0.13;
  const sin = Math.sin(pitch * DEG);
  const shape = (r: number): number =>
    (r ** 3 * sin + 0.3 * count * height * r * r) /
    ((r * sin) ** 2 + count * height * r * sin + 0.3 * (count * height) ** 2);
  const scale = (strength * HERE) / shape(SUN_GALACTIC_RADIUS_KPC);
  return {
    ...{ count, phase: phase * DEG, turning, pitch: Math.tan(pitch * DEG) },
    strength: (radius) => (radius > first && radius < last ? scale * shape(radius) : 0),
  };
}

const WAVES: readonly Wave[] = [
  bar(2, 0.25, 1.8, 5.08),
  bar(4, 8.4, 4.08, 10.7),
  bar(6, 210.41, 5.96, 16.06),
  arms(2, 0.0015, [47.8, 8.1, 13.1], [6.6, 26.4]),
  arms(3, 0.0006, [81.7, 13.7, 16.4], [8, 19.6]),
];

export interface GalacticPoint {
  /** Millions of years from now; negative in the past. */
  myr: number;
  position: Vec3;
}

type Phase = [number, number, number, number, number, number];

/** Time derivative of position [kpc] and velocity [km/s], per million years. */
function rate([x, y, z, u, v, w]: Phase, myr: number, waves: readonly Wave[]): Phase {
  const radius = Math.hypot(x, y);
  // From the Sun's direction, along the rotation.
  const angle = Math.atan2(y, -x);
  let outward = -circularSpeedSquared(radius) / radius;
  let along = 0;
  for (const { count, phase, turning, strength, pitch } of waves) {
    const amplitude = strength(radius);
    if (amplitude === 0) continue;
    const step = 0.01;
    const slope = (strength(radius + step) - strength(radius - step)) / (2 * step);
    const wound = Math.log(radius / SUN_GALACTIC_RADIUS_KPC) / pitch;
    const turned = count * (angle - phase - turning * KMS * myr + wound);
    outward -= slope * Math.cos(turned);
    outward += (amplitude * count * Math.sin(turned)) / (radius * pitch);
    along += (amplitude * count * Math.sin(turned)) / radius;
  }
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [
    u * KMS,
    v * KMS,
    w * KMS,
    (-outward * cos + along * sin) * KMS,
    (outward * sin + along * cos) * KMS,
    -pullDown(radius, z) * KMS,
  ];
}

const step = (state: Phase, slope: Phase, h: number): Phase =>
  state.map((value, i) => value + slope[i] * h) as Phase;

export interface PathOptions {
  /** Leaves out the bar and the arms, to see what they do. */
  smooth?: boolean;
  /** Changes to the Sun's velocity, km/s, and distance from the centre, kpc. */
  velocity?: Readonly<Vec3>;
  distance?: number;
}

/**
 * Follows the Sun from today.
 *
 * @param span millions of years to cover; negative goes into the past
 */
export function sunGalacticPath(
  span: number,
  points: number,
  { smooth = false, velocity = [0, 0, 0], distance = 0 }: PathOptions = {},
): GalacticPoint[] {
  const own = motionFrames.find((frame) => frame.id === 'galaxy')!.galacticVelocity;
  const [u, v, w] = own.map((value, i) => value + velocity[i]);
  const waves = smooth ? [] : WAVES;
  let state: Phase = [-SUN_GALACTIC_RADIUS_KPC - distance, 0, SUN_HEIGHT_KPC, u, v, w];
  const h = span / (points - 1);
  const path: GalacticPoint[] = [];
  for (let i = 0; i < points; i++) {
    const now = i * h;
    path.push({ myr: now, position: [state[0], state[1], state[2]] });
    // Classical Runge-Kutta; steps of under a million years are far finer than the orbit needs.
    const a = rate(state, now, waves);
    const b = rate(step(state, a, h / 2), now + h / 2, waves);
    const c = rate(step(state, b, h / 2), now + h / 2, waves);
    const d = rate(step(state, c, h), now + h, waves);
    state = state.map((value, k) => value + (h / 6) * (a[k] + 2 * b[k] + 2 * c[k] + d[k])) as Phase;
  }
  return path;
}

export interface Turn {
  myr: number;
  /** Distance from the galactic centre, kpc. */
  radius: number;
}

/** Where a path was closest to the centre and furthest from it, in the order of the path. */
export function turningPoints(path: readonly GalacticPoint[]): { near: Turn[]; far: Turn[] } {
  const radii = path.map(({ position }) => Math.hypot(position[0], position[1]));
  const turns = { near: [] as Turn[], far: [] as Turn[] };
  for (let i = 1; i < path.length - 1; i++) {
    const turn = { myr: path[i].myr, radius: radii[i] };
    if (radii[i] <= radii[i - 1] && radii[i] < radii[i + 1]) turns.near.push(turn);
    if (radii[i] >= radii[i - 1] && radii[i] > radii[i + 1]) turns.far.push(turn);
  }
  return turns;
}

/** Angle around the centre that a path has covered at each point, laps. */
export function lapsOf(path: readonly GalacticPoint[]): number[] {
  let turned = 0;
  return path.map(({ position: [x, y] }, i) => {
    if (i > 0) {
      const [a, b] = path[i - 1].position;
      turned += Math.abs(Math.atan2(a * y - b * x, a * x + b * y));
    }
    return turned / TAU;
  });
}
