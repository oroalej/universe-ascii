import { type Mat3, multiply, transpose } from '@/core/math/mat3.ts';
import { cross, dot, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

/** How fast a drawn craft closes in on the way it should point, per second. */
const PACE = 3;
/** It turns no faster than this, and takes a moment to get there, radians per second: half a turn takes 3 seconds. */
const FASTEST = 1.4;
const QUICKENS = 2.2;
/** A larger step than this between two pictures is a new direction, and not the path that bends, radians. */
const NEW_AIM = 0.12;

const unit = (v: Readonly<Vec3>): Vec3 => normalize([0, 0, 0], v);
export const column = (m: Readonly<Mat3>, i: 0 | 1 | 2): Vec3 => [m[i], m[i + 3], m[i + 6]];

/** Axes as columns, from the way ahead and a direction that is about up. */
export function axesAlong(ahead: Readonly<Vec3>, up: Readonly<Vec3>): Mat3 {
  const x = unit(ahead);
  let y = cross([0, 0, 0], up, x);
  if (length(y) < 1e-3 * length(up)) y = cross([0, 0, 0], [0.6, 0.64, 0.48], x);
  normalize(y, y);
  const z = cross([0, 0, 0], x, y);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/** The turn from one attitude to another: the way it goes around, and how far, radians. */
function turnBetween(from: Readonly<Mat3>, to: Readonly<Mat3>): { around: Vec3; angle: number } {
  const m = multiply(to, transpose(from));
  const twice: Vec3 = [m[7] - m[5], m[2] - m[6], m[3] - m[1]];
  const sine = length(twice) / 2;
  const angle = Math.atan2(sine, (m[0] + m[4] + m[8] - 1) / 2);
  // Half a turn has no shortest way. It then goes around its own up.
  return { around: sine > 1e-4 ? unit(twice) : column(from, 2), angle };
}

function turned(axes: Readonly<Mat3>, around: Readonly<Vec3>, angle: number): Mat3 {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const [x, z] = ([0, 2] as const).map((i) => {
    const v = column(axes, i);
    const across = cross([0, 0, 0], around, v);
    const along = dot(around, v) * (1 - c);
    return v.map((value, k) => value * c + across[k] * s + around[k] * along) as Vec3;
  });
  return axesAlong(x, z);
}

/**
 * How a drawn craft is turned. It keeps up with a path that bends, however fast time goes by. When it has to point
 * somewhere else, it turns there as calmly as a heavy craft does.
 */
export class Turning {
  axes: Mat3 | null = null;
  /** Where it should have pointed in the last picture. */
  private aim: Mat3 | null = null;
  private speed = 0;

  /** Forgets how it was, so that it stands right at once. */
  reset(): void {
    this.axes = null;
    this.speed = 0;
  }

  /** For a model that is measured from its other end from now on. */
  swapEnds(): void {
    if (!this.axes) return;
    this.axes = axesAlong(scale([0, 0, 0], column(this.axes, 0), -1), column(this.axes, 2));
  }

  follow(wanted: Mat3, seconds: number): Mat3 {
    const { aim } = this;
    this.aim = wanted;
    if (!this.axes) return (this.axes = wanted);
    if (aim) {
      const bends = turnBetween(aim, wanted);
      if (bends.angle < NEW_AIM) this.axes = turned(this.axes, bends.around, bends.angle);
    }
    const { around, angle } = turnBetween(this.axes, wanted);
    this.speed = Math.min(angle * PACE, FASTEST, this.speed + QUICKENS * seconds);
    this.axes = turned(this.axes, around, Math.min(angle, this.speed * seconds));
    return this.axes;
  }
}
