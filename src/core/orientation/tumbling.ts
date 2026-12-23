import type { TumblingRotation } from '@/core/bodies/types.ts';
import { DEG } from '@/core/constants.ts';
import { ECLIPTIC_TO_ICRF, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3, multiply, rotationX, rotationY, rotationZ } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { Hyperbola } from '@/core/physics/hyperbola.ts';
import { FreeTumble, gravityPull, step, type Turning } from '@/core/physics/tumbling.ts';

/** Days around a flyby in which the planet turns it. Two days away, it pulls 40,000 times weaker. */
const PULLED = 1.5;
/** Steps in that time, close together where it matters. */
const STEPS = 900;
/** Evenly spread numbers from -1 to 1, as days: a few minutes apart near 0. */
const spread = (share: number): number => PULLED * (0.12 * share + 0.88 * share ** 3);

/** How a body that tumbles is turned on any date, on ecliptic axes. */
export class Tumbling {
  readonly before: FreeTumble;
  /** Null for a body that no planet comes close to. */
  readonly after: FreeTumble | null = null;
  /** On its way past the planet. */
  private readonly passing: { days: number; turning: Turning }[] = [];

  constructor(readonly model: TumblingRotation) {
    const { inertia, momentum, angles, epoch, hours, flyby } = model;
    const [lon, lat] = [momentum[0] * DEG, momentum[1] * DEG];
    const [around, tilt, own] = angles.map((angle) => angle * DEG);
    // Euler angles as in Kaasalainen 2001, A&A 376, 302: z along the angular momentum.
    const frame = multiply(rotationZ(lon), rotationY(Math.PI / 2 - lat));
    const inside = multiply(multiply(rotationZ(around), rotationX(tilt)), rotationZ(own));
    const start = (size: number): Turning => ({
      axes: multiply(frame, inside),
      // The angular momentum on its own axes, divided by the inertia about each.
      rates: [0, 1, 2].map((i) => (size * inside[6 + i]) / inertia[i]) as Vec3,
    });
    // Twice the momentum turns it twice as fast, in every way.
    const trial = new FreeTumble(inertia, start(1), epoch);
    this.before = new FreeTumble(inertia, start((trial.swingDays * 24) / hours), epoch);
    if (!flyby) return;
    const way = (km: Readonly<Vec3>) => apply([0, 0, 0], ICRF_TO_ECLIPTIC, km);
    const path = new Hyperbola(flyby.gm, way(flyby.position), way(flyby.velocity));
    const pull = gravityPull(inertia, flyby.gm, (days) => path.at(days));
    let turning = this.before.at(flyby.closest - PULLED);
    for (let i = 0; i <= STEPS; i++) {
      const days = spread((2 * i) / STEPS - 1);
      this.passing.push({ days, turning });
      if (i === STEPS) break;
      turning = step(inertia, turning, days, spread((2 * (i + 1)) / STEPS - 1) - days, pull);
    }
    this.after = new FreeTumble(inertia, turning, flyby.closest + PULLED);
  }

  at(tdb: number): Turning {
    const { before, after, passing, model } = this;
    const { flyby } = model;
    if (!flyby || !after) return before.at(tdb);
    const days = tdb - flyby.closest;
    if (days <= -PULLED) return before.at(tdb);
    if (days >= PULLED) return after.at(tdb);
    let [low, high] = [0, passing.length - 1];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (passing[middle].days <= days) low = middle;
      else high = middle;
    }
    const from = passing[low];
    // The steps are so short that it makes no difference to leave out the pull within one.
    return step(model.inertia, from.turning, 0, days - from.days);
  }
}

const known = new WeakMap<TumblingRotation, Tumbling>();
/** Worked out once for each body, on first use. */
export function tumblingOf(model: TumblingRotation): Tumbling {
  let tumbling = known.get(model);
  if (!tumbling) known.set(model, (tumbling = new Tumbling(model)));
  return tumbling;
}

export function tumblingBodyToIcrf(model: TumblingRotation, tdb: number, out: Mat3): Mat3 {
  const axes = multiply(ECLIPTIC_TO_ICRF, tumblingOf(model).at(tdb).axes);
  for (let i = 0; i < 9; i++) out[i] = axes[i];
  return out;
}
