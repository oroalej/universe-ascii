import type { Vec3 } from '@/core/math/vec3.ts';

export type SamplePosition = (tdb: number, out: Vec3) => boolean;

/** How a trail moves through space as a whole, on top of the body's own motion. */
export interface TrailMotion {
  /** Velocity of the solar system through space, km per day. */
  drift: Readonly<Vec3>;
  /** Length of the way forward as drawn: 1 is true, 0.1 is ten times shorter. */
  shortening: number;
}

const AT_REST: TrailMotion = { drift: [0, 0, 0], shortening: 1 };

/**
 * Past positions of one body at fixed steps in time. As the clock moves, only the new samples are
 * computed, so long trails stay cheap.
 *
 * A position has two parts: where the body is within its system, and how far the whole system has
 * travelled. A moon's system is its planet, which has a curved path of its own (`carrier`). Only
 * the second part is ever shortened, so the shape of the orbit itself is always true.
 *
 * Layout for the GPU: point 0 is the body now, point i is i steps back. `positions` holds x, y, z
 * relative to the camera and `ages` the time since each sample in days. The samples themselves stay
 * in doubles, because 32-bit floats are off by hundreds of kilometres at Pluto's distance.
 */
export class TrailBuffer {
  readonly length: number;
  readonly positions: Float32Array;
  readonly ages: Float32Array;
  /** Points up to the first one without ephemeris data. */
  count = 0;
  private readonly samples: Float64Array;
  private readonly carried: Float64Array;
  private readonly known: Uint8Array;
  private step = 0;
  private head = Number.NaN;
  private revision = -1;
  private readonly sample: SamplePosition;
  private readonly carrier: SamplePosition | null;
  private readonly scratch: Vec3 = [0, 0, 0];

  /**
   * @param sample position within the system
   * @param carrier position of the system itself; leave out for the solar system as a whole
   */
  constructor(length: number, sample: SamplePosition, carrier: SamplePosition | null = null) {
    this.length = length;
    this.sample = sample;
    this.carrier = carrier;
    this.samples = new Float64Array(length * 3);
    this.carried = new Float64Array(carrier ? length * 3 : 3);
    this.positions = new Float32Array(length * 3);
    this.ages = new Float32Array(length);
    this.known = new Uint8Array(length);
  }

  /**
   * @param revision changes when new ephemeris data arrives, which forces a full rebuild
   * @param camera subtracted from every point
   */
  update(
    tdb: number,
    step: number,
    revision: number,
    camera: Readonly<Vec3>,
    { drift, shortening }: TrailMotion = AT_REST,
  ): void {
    const head = Math.floor(tdb / step);
    const shift = head - this.head;
    if (step !== this.step || revision !== this.revision || !(Math.abs(shift) < this.length - 1)) {
      this.step = step;
      this.revision = revision;
      this.head = head;
      this.fill(1, this.length);
    } else if (shift !== 0) {
      this.move(shift);
      this.head = head;
      if (shift > 0) this.fill(1, 1 + shift);
      else this.fill(this.length + shift, this.length);
    }

    this.write(0, tdb);
    for (let i = 0; i < this.length; i++) {
      const age = i === 0 ? 0 : tdb - (this.head - i + 1) * step;
      this.ages[i] = age;
      for (let axis = 0; axis < 3; axis++) {
        const k = i * 3 + axis;
        // `carried` starts with the system's position now.
        const base = this.carried[axis];
        const travelled = (this.carrier ? this.carried[k] - base : 0) - drift[axis] * age;
        this.positions[k] = this.samples[k] + base + travelled * shortening - camera[axis];
      }
    }
    const missing = this.known.indexOf(0);
    this.count = missing === -1 ? this.length : missing;
  }

  /** Makes room for `shift` newer samples, or drops that many when the clock runs backwards. */
  private move(shift: number): void {
    const from = Math.max(1, 1 - shift);
    const to = Math.max(1, 1 + shift);
    const end = this.length - Math.max(0, shift);
    this.known.copyWithin(to, from, end);
    this.samples.copyWithin(to * 3, from * 3, end * 3);
    if (this.carrier) this.carried.copyWithin(to * 3, from * 3, end * 3);
  }

  private fill(from: number, to: number): void {
    for (let i = from; i < to; i++) this.write(i, (this.head - i + 1) * this.step);
  }

  private write(index: number, tdb: number): void {
    let known = this.sample(tdb, this.scratch);
    this.samples.set(this.scratch, index * 3);
    if (this.carrier) {
      known = this.carrier(tdb, this.scratch) && known;
      this.carried.set(this.scratch, index * 3);
    }
    this.known[index] = known ? 1 : 0;
  }
}
