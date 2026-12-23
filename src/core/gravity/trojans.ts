import { AU_KM, GM_SUN, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** Shape of public/data/trojans/index.json, written by tools/lagrange/build_trojans.py. */
export interface TrojanIndex {
  /** TDB days since J2000, evenly spread to within a day or two. */
  epochs: number[];
  /** One step of each quantity, see `QUANTITIES`. */
  scales: number[];
  groups: TrojanGroup[];
}

export interface TrojanGroup {
  planet: string;
  /** Usual distance of the planet from the Sun, au. */
  a: number;
  /** How many run ahead of the planet, around L4. They come first, the brightest first. */
  ahead: number;
  behind: number;
  /** Brightness of each, as the absolute magnitude. */
  H: number[];
}

/** a, e cos(pi), e sin(pi), sin(i/2) cos(node), sin(i/2) sin(node) and the mean longitude. */
const QUANTITIES = 6;

/** The ellipse that an asteroid follows around a date, on ecliptic axes. */
export interface TrojanOrbit {
  /** au */
  a: number;
  k: number;
  h: number;
  q: number;
  p: number;
  /** Mean longitude, radians. */
  longitude: number;
  /** Radians per day. */
  motion: number;
}

export const createOrbit = (): TrojanOrbit => ({
  ...{ a: 1, k: 0, h: 0, q: 0, p: 0, longitude: 0, motion: 0 },
});

/** Radians per day of something that circles the Sun, by its distance in au. */
export const motionAt = (a: number): number =>
  Math.sqrt(GM_SUN / (a * AU_KM) ** 3) * SECONDS_PER_DAY;

/**
 * Asteroids that share the orbit of a planet. The planet keeps pulling them back and forth, so each has a
 * new ellipse every few years, with smooth changes in between.
 */
export class Trojans {
  readonly groups: readonly (TrojanGroup & { first: number; count: number })[];
  readonly count: number;

  constructor(
    private readonly index: TrojanIndex,
    private readonly values: Int16Array,
  ) {
    let first = 0;
    this.groups = index.groups.map((group) => {
      const count = group.H.length;
      first += count;
      return { ...group, first: first - count, count };
    });
    this.count = first;
    if (values.length !== QUANTITIES * first * index.epochs.length) {
      throw new Error('The orbits of the Trojans are incomplete');
    }
  }

  /** @param which its place in the whole list */
  orbitAt(which: number, tdb: number, out: TrojanOrbit): TrojanOrbit {
    const { epochs, scales } = this.index;
    const { values, count } = this;
    const last = epochs.length - 1;
    const step = (epochs[last] - epochs[0]) / last;
    const at = Math.min(last, Math.max(0, (tdb - epochs[0]) / step));
    const from = Math.min(last - 1, Math.floor(at));
    const t = at - from;
    // A curve through the four dates around this one (Catmull and Rom 1974).
    const weights = [
      ((-t + 2) * t - 1) * t * 0.5,
      ((3 * t - 5) * t * t + 2) * 0.5,
      ((-3 * t + 4) * t + 1) * t * 0.5,
      (t - 1) * t * t * 0.5,
    ];
    const read = (quantity: number): number => {
      const row = (quantity * count + which) * epochs.length;
      let sum = 0;
      for (let i = 0; i < 4; i++) {
        const epoch = Math.min(last, Math.max(0, from + i - 1));
        sum += weights[i] * values[row + epoch];
      }
      return sum * scales[quantity];
    };
    const { a } = this.groupOf(which);
    out.a = a + read(0);
    out.k = read(1);
    out.h = read(2);
    out.q = read(3);
    out.p = read(4);
    out.motion = motionAt(a);
    out.longitude = read(5) + out.motion * tdb;
    return out;
  }

  /** The absolute magnitude of one of them. */
  sizeOf(which: number): number {
    const { first, H } = this.groupOf(which);
    return H[which - first];
  }

  private groupOf(which: number) {
    return this.groups.find(({ first, count }) => which < first + count)!;
  }
}

/**
 * Where an asteroid is on its ellipse, km from the Sun on ecliptic axes.
 * @param later days after the date of the ellipse
 */
export function placeOnOrbit(
  { a, k, h, q, p, longitude, motion }: Readonly<TrojanOrbit>,
  later: number,
  out: Vec3,
): Vec3 {
  const mean = (longitude + motion * later) % TAU;
  // Kepler's equation for the eccentric longitude (Broucke & Cefola 1972).
  let f = mean;
  for (let i = 0; i < 12; i++) {
    const move =
      (f - k * Math.sin(f) + h * Math.cos(f) - mean) / (1 - k * Math.cos(f) - h * Math.sin(f));
    f -= move;
    if (Math.abs(move) < 1e-12) break;
  }
  const beta = 1 / (1 + Math.sqrt(1 - h * h - k * k));
  const [cos, sin] = [Math.cos(f), Math.sin(f)];
  const x = a * AU_KM * ((1 - h * h * beta) * cos + h * k * beta * sin - k);
  const y = a * AU_KM * ((1 - k * k * beta) * sin + h * k * beta * cos - h);
  const half = Math.sqrt(1 - q * q - p * p);
  out[0] = (1 - 2 * p * p) * x + 2 * p * q * y;
  out[1] = 2 * p * q * x + (1 - 2 * q * q) * y;
  out[2] = 2 * half * (q * y - p * x);
  return out;
}
