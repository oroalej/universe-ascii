import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { addScaled, cross, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

/** The path of something that passes a planet once and never comes back, while only that planet pulls. */
export class Hyperbola {
  /** Above 1. The larger, the straighter. */
  readonly eccentricity: number;
  /** Closest distance, km. */
  readonly closest: number;
  /** Speed far away, km/s. */
  readonly speed: number;
  /** Angle between the ways in and out, radians. */
  readonly bend: number;
  /** Unit vectors: from the planet to the closest point, the way it moves there, and the normal of the path. */
  readonly near: Vec3;
  readonly ahead: Vec3;
  readonly normal: Vec3;
  /** Which way it moves long before, and long after. */
  readonly inwards: Vec3;
  readonly outwards: Vec3;
  /** Half the length between the two ends of the path, km, as a positive number. */
  private readonly axis: number;
  /** Mean anomaly per day. */
  private readonly pace: number;

  /** From where it is and how it moves at its closest, km and km/s. */
  constructor(
    readonly gm: number,
    position: Readonly<Vec3>,
    velocity: Readonly<Vec3>,
  ) {
    this.closest = length(position);
    const excess = length(velocity) ** 2 - (2 * gm) / this.closest;
    if (excess <= 0) throw new Error('This path comes back');
    this.speed = Math.sqrt(excess);
    this.axis = gm / excess;
    this.eccentricity = 1 + this.closest / this.axis;
    this.bend = 2 * Math.asin(1 / this.eccentricity);
    this.pace = Math.sqrt(gm / this.axis ** 3) * SECONDS_PER_DAY;
    this.near = normalize([0, 0, 0], position);
    this.normal = cross([0, 0, 0], position, velocity);
    normalize(this.normal, this.normal);
    this.ahead = cross([0, 0, 0], this.normal, this.near);
    const [sin, cos] = [Math.sin(this.bend / 2), Math.cos(this.bend / 2)];
    this.inwards = addScaled([0, 0, 0], scale([0, 0, 0], this.ahead, cos), this.near, sin);
    this.outwards = addScaled([0, 0, 0], scale([0, 0, 0], this.ahead, cos), this.near, -sin);
  }

  /** From the planet, km, some days after the closest approach. */
  at(days: number, out: Vec3 = [0, 0, 0]): Vec3 {
    const { eccentricity: e, axis, near, ahead } = this;
    const mean = this.pace * days;
    let h = Math.asinh(mean / e);
    for (let i = 0; i < 12; i++) {
      const change = (e * Math.sinh(h) - h - mean) / (e * Math.cosh(h) - 1);
      h -= change;
      if (Math.abs(change) < 1e-13) break;
    }
    const along = axis * (e - Math.cosh(h));
    const across = axis * Math.sqrt(e * e - 1) * Math.sinh(h);
    return addScaled(out, scale(out, near, along), ahead, across);
  }

  /** Days before the closest approach, and after it, at which it is that far away. */
  daysAt(distance: number): number {
    const { eccentricity: e, axis } = this;
    const cosh = (distance / axis + 1) / e;
    if (cosh <= 1) return 0;
    const h = Math.acosh(cosh);
    return (e * Math.sinh(h) - h) / this.pace;
  }

  /** How closely it would pass the middle of the planet without any pull, km. */
  get aim(): number {
    return this.axis * Math.sqrt(this.eccentricity ** 2 - 1);
  }

  /** Where that line passes the planet, as a unit vector. */
  get aside(): Vec3 {
    return cross([0, 0, 0], this.inwards, this.normal);
  }

  /** Something this fast hits a planet of that radius if it is aimed at less than this from its middle, km. */
  capture(radius: number): number {
    return radius * Math.sqrt(1 + (2 * this.gm) / (radius * this.speed ** 2));
  }

  /** How close it gets to the middle of the planet when it is aimed that far beside it, km. */
  closestFor(aim: number): number {
    return Math.sqrt(this.axis ** 2 + aim ** 2) - this.axis;
  }
}
