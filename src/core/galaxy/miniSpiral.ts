import { AU_KM, DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { BLACK_HOLE } from '@/core/galaxy/sagittariusA.ts';
import youngData from '@/core/galaxy/youngStars.json';
import { createRandom } from '@/core/math/noise.ts';
import { cross, length, scale, type Vec3 } from '@/core/math/vec3.ts';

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
 * How it lies, and its speed in its thickest ring, 2 pc out: Tanaka et al. 2026, arXiv 2602.09251.
 */
export const GAS_DISC = {
  axis: axisOf(72.7, 27.3),
  ...{ inner: 1.4, outer: 5.5 },
  /** Km/s: it turns at about the same speed at every distance. */
  speed: 125,
} as const;
/** Angle that its bright part goes around in a year, radians. */
export const DISC_TURN = (GAS_DISC.speed * KMS) / 2;

/**
 * Sagittarius A East, the wreck of an exploded star, pc: 3.3 by 2.3 arcminutes in radio waves, Zhao et al. 2016,
 * ApJ 817, 171. Its depth is disputed: just behind the black hole, or over 10 pc in front of it, as Mills et al.
 * 2026, arXiv 2603.02211, say.
 */
export const SHELL = {
  center: fromSky([49.4 * PER_ARCSECOND, 19.5 * PER_ARCSECOND, 1]),
  axis: fromSky([Math.sin(35 * DEG), Math.cos(35 * DEG), 0]),
  long: 0.5 * 3.3 * 60 * PER_ARCSECOND,
  wide: 0.5 * 2.3 * 60 * PER_ARCSECOND,
  wall: 0.2,
} as const;

/**
 * The disc in which many of the massive young stars circle: Paumard et al. 2006, ApJ 643, 1011. Its axis,
 * and how far from the black hole it ends, pc.
 */
export const YOUNG = { axis: axisOf(127, 99), outer: 13 * PER_ARCSECOND } as const;

/** A young star next to the black hole, on an ellipse around it. */
export interface YoungStar {
  name: string;
  /** Half the length of the orbit, pc. */
  axis: number;
  eccentricity: number;
  /** Unit vectors from the black hole to the closest point, and to where the star is a quarter later. */
  near: Vec3;
  ahead: Vec3;
  /** Share of the orbit since the closest point today. */
  start: number;
  period: number;
  /** Whether the orbit was measured, and not only the place on our sky. */
  measured: boolean;
}

/** The year that counts as today. */
const TODAY = 2026;
/** Orbits of 18 stars: von Fellenberg et al. 2022, ApJL 932, L6, table 4. Closer ones are too quick to follow. */
const measuredOrbits = youngData.orbits.map((row): YoungStar => {
  const [name, axis, eccentricity, ...rest] = row as [string, ...number[]];
  const [i, node, closest] = rest.map((angle) => angle * DEG);
  const toNode: Vec3 = [Math.sin(node), Math.cos(node), 0];
  const up: Vec3 = [Math.cos(node) * Math.cos(i), -Math.sin(node) * Math.cos(i), Math.sin(i)];
  const [cos, sin] = [Math.cos(closest), Math.sin(closest)];
  const period = periodAt(axis * PER_ARCSECOND);
  return {
    ...{ name, axis: axis * PER_ARCSECOND, eccentricity, period, measured: true },
    near: fromSky(toNode.map((part, k) => cos * part + sin * up[k]) as Vec3),
    ahead: fromSky(toNode.map((part, k) => cos * up[k] - sin * part) as Vec3),
    start: (TODAY - rest[3]) / period,
  };
});
/**
 * 33 more stars that blow off their outer layers, called Wolf-Rayet stars: arXiv 2606.05521, table 1, seconds of arc east and north
 * of the black hole. How far in front or behind they are is not known. They are put on the disc.
 */
const placedOnDisc = youngData.wolfRayet.map((row): YoungStar => {
  const [name, east, north] = row as [string, number, number];
  const place = fromSky([east * PER_ARCSECOND, north * PER_ARCSECOND, 0]);
  place[0] = -(place[1] * YOUNG.axis[1] + place[2] * YOUNG.axis[2]) / YOUNG.axis[0];
  const axis = length(place);
  const near = scale([0, 0, 0], place, 1 / axis);
  return {
    ...{ name, axis, near, ahead: cross([0, 0, 0], YOUNG.axis, near) },
    ...{ eccentricity: 0, start: 0, period: periodAt(axis), measured: false },
  };
});
export const youngDisc: readonly YoungStar[] = [...measuredOrbits, ...placedOnDisc];

/** Writes where the young stars are after some years, pc. */
export function moveYoungDisc(years: number, out: Float32Array): void {
  youngDisc.forEach(({ axis, eccentricity: e, near, ahead, start, period }, i) => {
    const angle = eccentricAt(start + years / period, e);
    const along = axis * (Math.cos(angle) - e);
    const across = axis * Math.sqrt(1 - e * e) * Math.sin(angle);
    for (let k = 0; k < 3; k++) out[i * 3 + k] = along * near[k] + across * ahead[k];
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
