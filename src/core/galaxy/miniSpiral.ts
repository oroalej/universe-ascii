import { AU_KM, DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { BLACK_HOLE } from '@/core/galaxy/sagittariusA.ts';
import { createRandom } from '@/core/math/noise.ts';
import { cross, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

/**
 * The last 20 light-years before the black hole: parsecs around it on galactic axes, with x away from
 * the Sun, y to larger longitudes and z to the north galactic pole. Times are in years.
 */

/** Direction on the sky in which galactic longitude grows at the black hole, from north to east. */
const LONGITUDE_FROM_NORTH = 31.4 * DEG;
/** From the east, the north and away from us to galactic axes. */
export function fromSky([east, north, away]: Readonly<Vec3>): Vec3 {
  const [sin, cos] = [Math.sin(LONGITUDE_FROM_NORTH), Math.cos(LONGITUDE_FROM_NORTH)];
  return [away, sin * east + cos * north, sin * north - cos * east];
}

const PC_KM = AU_KM * (360 / TAU) * 3600;
const YEAR_SECONDS = 365.25 * SECONDS_PER_DAY;
/** Parsecs per arcsecond on the sky there. */
const PER_ARCSECOND = (BLACK_HOLE.distance * DEG) / 3600;
const AU_PER_PC = (360 / TAU) * 3600;
/** Kepler's third law: years for one orbit with half this length, pc. */
const periodAt = (axis: number): number => Math.sqrt((axis * AU_PER_PC) ** 3 / BLACK_HOLE.mass);
/** A speed of one km/s, pc per year. */
const KMS = YEAR_SECONDS / PC_KM;

/** Gas that streams past the black hole along an orbit. */
interface GasArm {
  name: string;
  /** Half the length of the orbit, arcseconds. */
  axis: number;
  eccentricity: number;
  /** Node, angle from there to the closest point, and inclination as the paper gives them, degrees. */
  angles: Readonly<Vec3>;
  /** Where on the orbit there is gas: angles from the closest point, degrees. */
  between: readonly [from: number, to: number];
}

/** The three arms of the mini spiral: Zhao et al. 2009, ApJ 699, 186, table 5. */
const ARMS: readonly GasArm[] = [
  {
    ...{ name: 'Northern Arm', axis: 25.62, eccentricity: 0.83 },
    ...{ angles: [64, 132, 139], between: [192, 460] },
  },
  {
    ...{ name: 'Eastern Arm', axis: 36.12, eccentricity: 0.82 },
    ...{ angles: [-42, -280, 122], between: [195, 430] },
  },
  {
    ...{ name: 'Western Arc', axis: 29.5, eccentricity: 0.2 },
    ...{ angles: [71, 22, 117], between: [130, 420] },
  },
];

/** Share of the orbit in time from the closest point, for an angle from there. It grows with every turn. */
function shareAt(angle: number, e: number): number {
  const turns = Math.floor(angle / TAU + 0.5);
  const half = (angle - turns * TAU) / 2;
  const eccentric = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(half));
  return turns + (eccentric - e * Math.sin(eccentric)) / TAU;
}
/** The opposite: the angle at the middle of the orbit, for a share in time. */
function eccentricAt(share: number, e: number): number {
  const mean = (share - Math.round(share)) * TAU;
  let angle = mean + e * Math.sin(mean);
  for (let i = 0; i < 12; i++) {
    angle -= (angle - e * Math.sin(angle) - mean) / (1 - e * Math.cos(angle));
  }
  return angle;
}

/** Places along the arms that take the gas equally long, one arm after the other. */
export interface ArmPath {
  name: string;
  places: Vec3[];
  /** Years from the first place to the last. */
  years: number;
  /** Years for a whole lap. */
  period: number;
}
export const ARM_PLACES = 128;

export const armPaths: readonly ArmPath[] = ARMS.map(
  ({ name, axis, eccentricity: e, angles, between }) => {
    const [node, closest, incline] = angles.map((angle) => angle * DEG);
    const [from, to] = between.map((angle) => shareAt(angle * DEG, e));
    const size = axis * PER_ARCSECOND;
    const toNode: Vec3 = [Math.cos(node), Math.sin(node), 0];
    const pole: Vec3 = [
      Math.sin(incline) * Math.sin(node),
      -Math.sin(incline) * Math.cos(node),
      Math.cos(incline),
    ];
    const ahead = cross([0, 0, 0], pole, toNode);
    const place = (share: number): Vec3 => {
      const angle = eccentricAt(share, e);
      const near = size * (Math.cos(angle) - e);
      const side = size * Math.sqrt(1 - e * e) * Math.sin(angle);
      const [cos, sin] = [Math.cos(closest), Math.sin(closest)];
      const [a, b] = [near * cos - side * sin, near * sin + side * cos];
      return fromSky([0, 1, 2].map((i) => a * toNode[i] + b * ahead[i]) as Vec3);
    };
    return {
      ...{ name, years: periodAt(size) * (to - from), period: periodAt(size) },
      places: Array.from({ length: ARM_PLACES }, (_, i) =>
        place(from + ((to - from) * i) / (ARM_PLACES - 1)),
      ),
    };
  },
);

/** The axis of something flat that turns, from how it is seen from the Earth, degrees. */
export function axisOf(inclination: number, node: number): Vec3 {
  const [i, n] = [inclination * DEG, node * DEG];
  return fromSky([Math.sin(i) * Math.cos(n), -Math.sin(i) * Math.sin(n), -Math.cos(i)]);
}

/**
 * The disc of gas and warm dust around the arms, pc: Lau et al. 2013, ApJ 775, 37 for its sharp inner edge.
 * How it lies: Tanaka et al. 2026.
 */
export const GAS_DISC = {
  axis: axisOf(72.7, 27.3),
  ...{ inner: 1.4, outer: 5.5 },
  /** Km/s: it turns at about the same speed at every distance. */
  speed: 110,
} as const;
/** Angle that its bright part goes around in a year, radians. */
export const DISC_TURN = (GAS_DISC.speed * KMS) / 2;

/**
 * Sagittarius A East, the wreck of an exploded star, pc: 3.3 by 2.3 arcminutes in radio waves, Zhao et al. 2016,
 * ApJ 817, 171. Most of it is behind the black hole; how far is a model.
 */
export const SHELL = {
  center: fromSky([49.4 * PER_ARCSECOND, 19.5 * PER_ARCSECOND, 1]),
  axis: fromSky([Math.sin(35 * DEG), Math.cos(35 * DEG), 0]),
  long: 0.5 * 3.3 * 60 * PER_ARCSECOND,
  wide: 0.5 * 2.3 * 60 * PER_ARCSECOND,
  wall: 0.2,
} as const;

/**
 * Example stars of the disc of young stars: Paumard et al. 2006, ApJ 643, 1011 for its size, its axis and
 * its spread.
 */
const DISC_STARS = { count: 110, from: 1, to: 13, axis: axisOf(127, 99), spread: 0.24 };
/** Where the disc of young stars ends, pc. */
export const YOUNG = { outer: DISC_STARS.to * PER_ARCSECOND } as const;
interface YoungStar {
  radius: number;
  /** Where it is today, and a quarter of an orbit later. */
  start: Vec3;
  ahead: Vec3;
  light: number;
}
export const youngDisc: readonly YoungStar[] = (() => {
  const random = createRandom(2006);
  return Array.from({ length: DISC_STARS.count }, () => {
    const radius = PER_ARCSECOND * DISC_STARS.from * (DISC_STARS.to / DISC_STARS.from) ** random();
    const tilt = () => DISC_STARS.spread * (random() + random() - 1);
    const pole = normalize([0, 0, 0], DISC_STARS.axis.map((part) => part + tilt()) as Vec3);
    const side = normalize([0, 0, 0], cross([0, 0, 0], pole, [0, 0, 1]));
    const front = cross([0, 0, 0], pole, side);
    const turn = TAU * random();
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const start = side.map((part, i) => cos * part + sin * front[i]) as Vec3;
    return {
      ...{ radius, start: scale([0, 0, 0], start, radius) },
      ahead: scale([0, 0, 0], cross([0, 0, 0], pole, start), radius),
      light: 0.6 + 0.9 * random() ** 2,
    };
  });
})();

/** Writes where the young stars are after some years, pc. */
export function moveYoungDisc(years: number, out: Float32Array): void {
  youngDisc.forEach(({ radius, start, ahead }, i) => {
    const turn = (TAU * years) / periodAt(radius);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    for (let k = 0; k < 3; k++) out[i * 3 + k] = cos * start[k] + sin * ahead[k];
  });
}

/** Hot gas of the arms in a box: half its side [pc], and cells along it. */
export const ARM_BOX = { reach: 2.9, cells: 112 } as const;
/** Finer strands within an arm: their size next to its orbit, and how bright they are. */
const STRANDS = [
  [0.82, 0.35],
  [0.9, 0.7],
  [0.98, 1],
  [1.06, 0.75],
  [1.16, 0.35],
] as const;

/** Glow of the arms, 0 to 255 for its square root. */
export function* drawArms(): Generator<void, Uint8Array<ArrayBuffer>, void> {
  const { reach, cells } = ARM_BOX;
  const light = new Float32Array(cells ** 3);
  const cell = (2 * reach) / cells;
  for (const { places } of armPaths) {
    for (const [size, bright] of STRANDS) {
      yield;
      for (let i = 1; i < places.length; i++) {
        const [a, b] = [places[i - 1], places[i]];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const steps = Math.ceil(long / cell);
        for (let step = 0; step < steps; step++) {
          const share = step / steps;
          const [x, y, z] = [0, 1, 2].map((k) => size * (a[k] + (b[k] - a[k]) * share));
          const away = Math.hypot(x, y, z);
          const wide = 0.03 + 0.032 * Math.min(1.5, away);
          const span = Math.ceil((2.5 * wide) / cell);
          const [ci, cj, ck] = [x, y, z].map((part) => Math.floor((part + reach) / cell));
          const ends = Math.min(1, 6 * Math.min(i, places.length - i) * (1 / places.length));
          const strength = (bright * ends * (long / steps)) / wide;
          for (let k = Math.max(0, ck - span); k <= Math.min(cells - 1, ck + span); k++) {
            for (let j = Math.max(0, cj - span); j <= Math.min(cells - 1, cj + span); j++) {
              for (let n = Math.max(0, ci - span); n <= Math.min(cells - 1, ci + span); n++) {
                const dx = (n + 0.5) * cell - reach - x;
                const dy = (j + 0.5) * cell - reach - y;
                const dz = (k + 0.5) * cell - reach - z;
                const off = (dx * dx + dy * dy + dz * dz) / (wide * wide);
                light[(k * cells + j) * cells + n] += strength * Math.exp(-0.5 * off);
              }
            }
          }
        }
      }
    }
  }
  yield;
  return Uint8Array.from(light, (value) => 255 * Math.sqrt(1 - Math.exp(-0.42 * value)));
}

/** Clumps in the gas that show how it flows: which arm, how far along it in time, and how far off its middle. */
export function armClumps(count: number) {
  const random = createRandom(2009);
  const along: number[] = [];
  const off: number[] = [];
  const light: number[] = [];
  const bell = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(TAU * random());
  for (let i = 0; i < count; i++) {
    const arm = i % armPaths.length;
    along.push(random(), arm, 1 + 0.07 * bell());
    off.push(0.045 * bell(), 0.045 * bell(), 0.045 * bell());
    light.push(0.25 + 0.9 * random() ** 3);
  }
  return {
    along: new Float32Array(along),
    off: new Float32Array(off),
    light: new Float32Array(light),
  };
}
