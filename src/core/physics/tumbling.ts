import { TAU } from '@/core/constants.ts';
import { apply, applyTranspose, type Mat3, multiply } from '@/core/math/mat3.ts';
import { turnAbout } from '@/core/math/turns.ts';
import { cross, dot, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

/** Moments of inertia about the three axes of a body, compared with each other, from the smallest to the largest. */
export type Inertia = Readonly<Vec3>;

/** How a body is turned, and how it turns. */
export interface Turning {
  /** The axes of the body as columns. */
  axes: Mat3;
  /** Rate about each of those axes, radians per day. */
  rates: Vec3;
}

/** Euler’s equations: how the rates change, with an optional pull on the axes of the body. */
function change([a, b, c]: Inertia, [x, y, z]: Readonly<Vec3>, pull: Readonly<Vec3>): Vec3 {
  return [
    ((b - c) * y * z + pull[0]) / a,
    ((c - a) * z * x + pull[1]) / b,
    ((a - b) * x * y + pull[2]) / c,
  ];
}

/** The torque on the axes of a body, per unit of its inertia, radians per day squared. */
export type Pull = (axes: Readonly<Mat3>, days: number) => Vec3;
const NONE: Pull = () => [0, 0, 0];

/** Moves on by a short time. Midpoints of fourth order for the rates, and the turn that they add up to. */
export function step(
  inertia: Inertia,
  { axes, rates }: Turning,
  days: number,
  length_: number,
  pull: Pull = NONE,
): Turning {
  const half = length_ / 2;
  const ahead = (from: Readonly<Vec3>, by: Readonly<Vec3>, share: number): Vec3 => [
    from[0] + by[0] * share,
    from[1] + by[1] * share,
    from[2] + by[2] * share,
  ];
  const turned = (by: Readonly<Vec3>, share: number): Mat3 => {
    const size = length(by);
    if (size === 0) return axes;
    return multiply(axes, turnAbout(scale([0, 0, 0], by, 1 / size), size * share));
  };
  const k1 = change(inertia, rates, pull(axes, days));
  const second = ahead(rates, k1, half);
  const middle = pull(turned(ahead(rates, k1, half / 2), half), days + half);
  const k2 = change(inertia, second, middle);
  const third = ahead(rates, k2, half);
  const k3 = change(inertia, third, middle);
  const fourth = ahead(rates, k3, length_);
  const k4 = change(inertia, fourth, pull(turned(third, length_), days + length_));
  const next: Vec3 = [0, 1, 2].map(
    (i) => rates[i] + (length_ / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]),
  ) as Vec3;
  // Magnus expansion, fourth order: the mean rate, and what comes from its direction changing on the way.
  const mean: Vec3 = [0, 1, 2].map((i) => (rates[i] + 4 * third[i] + next[i]) / 6) as Vec3;
  const swing = cross([0, 0, 0], rates, next);
  return { axes: turned(ahead(mean, swing, length_ / 12), length_), rates: next };
}

/** The angular momentum in space, per unit of the inertia. It stays the same while nothing pulls. */
export function momentumOf(inertia: Inertia, { axes, rates }: Turning): Vec3 {
  return apply([0, 0, 0], axes, [
    inertia[0] * rates[0],
    inertia[1] * rates[1],
    inertia[2] * rates[2],
  ]);
}

/** Positions kept for each cycle, and steps between two of them. */
const STEPS = 720;
const PARTS = 2;

/**
 * A body that nothing pulls on, and that turns about more than one axis. After each turn about its own axis it moves
 * in the same way again, only turned further about its angular momentum, so that one such cycle tells all of them.
 */
export class FreeTumble {
  /** Days that the body takes to turn once about its own axis, as seen by somebody riding along with that. */
  readonly spinDays: number;
  /** Mean number of days in which the axis itself goes around once. */
  readonly swingDays: number;
  /** The direction that stays, a unit vector. */
  readonly pole: Vec3;
  private readonly cycle: readonly Turning[];
  /** The turn about the pole that comes on top with every cycle, radians. */
  private readonly further: number;

  /** @param swingDays if given, all of it is run faster or slower, so that the axis takes this long to go around */
  constructor(
    readonly inertia: Inertia,
    start: Turning,
    readonly epoch: number,
    swingDays?: number,
  ) {
    this.pole = normalize([0, 0, 0], momentumOf(inertia, start));
    const spinDays = cycleDays(inertia, start.rates);
    const cycle = [start];
    const each = spinDays / STEPS;
    let way = 0;
    let last = this.bearing(start.axes);
    for (let i = 0; i < STEPS; i++) {
      let next = cycle[i];
      for (let part = 0; part < PARTS; part++) next = step(inertia, next, 0, each / PARTS);
      const bearing = this.bearing(next.axes);
      const turn = bearing - last;
      way += Math.atan2(Math.sin(turn), Math.cos(turn));
      last = bearing;
      cycle.push(next);
    }
    this.further = way;
    const swing = (spinDays * TAU) / Math.abs(way);
    // Twice the momentum turns it twice as fast, in every way.
    const faster = swingDays ? swing / swingDays : 1;
    this.spinDays = spinDays / faster;
    this.swingDays = swing / faster;
    this.cycle = cycle.map(({ axes, rates }) => ({ axes, rates: scale([0, 0, 0], rates, faster) }));
  }

  /** The angle of the body’s own axis around the pole. */
  private bearing(axes: Readonly<Mat3>): number {
    const { pole } = this;
    const across = normalize([0, 0, 0], cross([0, 0, 0], pole, sideOf(pole)));
    const third = cross([0, 0, 0], pole, across);
    const own: Vec3 = [axes[2], axes[5], axes[8]];
    return Math.atan2(dot(own, third), dot(own, across));
  }

  /** @param tdb days, on the same clock as the epoch */
  at(tdb: number): Turning {
    const cycles = (tdb - this.epoch) / this.spinDays;
    const whole = Math.floor(cycles);
    const place = (cycles - whole) * STEPS;
    const i = Math.min(STEPS - 1, Math.floor(place));
    const rest = (place - i) * (this.spinDays / STEPS);
    const near = rest > 0 ? step(this.inertia, this.cycle[i], 0, rest) : this.cycle[i];
    return {
      rates: near.rates,
      axes: multiply(turnAbout(this.pole, (whole * this.further) % TAU), near.axes),
    };
  }
}

const sideOf = ([x, , z]: Readonly<Vec3>): Vec3 =>
  Math.abs(z) < 0.9 || x > 0.9 ? [0, 0, 1] : [1, 0, 0];

/** Days until the rates are back where they were. */
function cycleDays(inertia: Inertia, start: Readonly<Vec3>): number {
  // The rates go around the shortest or the longest axis. Along the other two they make a closed loop.
  const [a, b, c] = inertia;
  if (a > b || b > c) throw new Error('The moments of inertia have to go up');
  const energy = a * start[0] ** 2 + b * start[1] ** 2 + c * start[2] ** 2;
  const spin = (a * start[0]) ** 2 + (b * start[1]) ** 2 + (c * start[2]) ** 2;
  const aboutLast = spin / energy > b;
  const angle = (rates: Readonly<Vec3>) =>
    aboutLast
      ? Math.atan2(Math.sqrt(b * (c - b)) * rates[1], Math.sqrt(a * (c - a)) * rates[0])
      : Math.atan2(Math.sqrt(c * (c - a)) * rates[2], Math.sqrt(b * (b - a)) * rates[1]);
  const each = 0.004 / (Math.sqrt(energy / c) || 1);
  const none: Vec3 = [0, 0, 0];
  let rates: Vec3 = [...start];
  let days = 0;
  let turned = 0;
  let last = angle(rates);
  const next = (from: Vec3, by: number): Vec3 =>
    step(inertia, { axes: [1, 0, 0, 0, 1, 0, 0, 0, 1], rates: from }, 0, by, () => none).rates;
  for (;;) {
    const then = next(rates, each * 20);
    const now = angle(then);
    const turn = Math.atan2(Math.sin(now - last), Math.cos(now - last));
    if (Math.abs(turned + turn) >= TAU) {
      // Within this step: close in on the moment.
      let [low, high] = [0, each * 20];
      for (let i = 0; i < 50; i++) {
        const middle = (low + high) / 2;
        const at = angle(next(rates, middle));
        const part = Math.atan2(Math.sin(at - last), Math.cos(at - last));
        if (Math.abs(turned + part) < TAU) low = middle;
        else high = middle;
      }
      return days + (low + high) / 2;
    }
    [turned, last, rates, days] = [turned + turn, now, then, days + each * 20];
  }
}

/** The pull of a planet that is at `towards`, km, whose gravity is `gm`, km³/s². It turns a long body towards itself. */
export function gravityPull(
  inertia: Inertia,
  gm: number,
  towards: (days: number) => Readonly<Vec3>,
): Pull {
  return (axes, days) => {
    const way = towards(days);
    const away = length(way);
    const inside = applyTranspose([0, 0, 0], axes, way);
    const strength = (3 * gm * 86_400 ** 2) / away ** 5;
    const heavy: Vec3 = [inertia[0] * inside[0], inertia[1] * inside[1], inertia[2] * inside[2]];
    return scale([0, 0, 0], cross([0, 0, 0], inside, heavy), strength);
  };
}
