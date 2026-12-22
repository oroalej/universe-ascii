import type { Vec3 } from '@/core/math/vec3.ts';

export type SamplePosition = (tdb: number, out: Vec3) => boolean;

/**
 * Past positions of one body at fixed steps in time. As the clock moves, only the new samples are
 * computed, so long trails stay cheap.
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
  private readonly known: Uint8Array;
  private step = 0;
  private head = Number.NaN;
  private revision = -1;
  private readonly sample: SamplePosition;
  private readonly scratch: Vec3 = [0, 0, 0];

  constructor(length: number, sample: SamplePosition) {
    this.length = length;
    this.sample = sample;
    this.samples = new Float64Array(length * 3);
    this.positions = new Float32Array(length * 3);
    this.ages = new Float32Array(length);
    this.known = new Uint8Array(length);
  }

  /**
   * @param revision changes when new ephemeris data arrives, which forces a full rebuild
   * @param camera subtracted from every point
   * @param drift extra motion of the whole system per day, applied backwards in time
   */
  update(
    tdb: number,
    step: number,
    revision: number,
    camera: Readonly<Vec3>,
    drift: Readonly<Vec3>,
  ): void {
    const head = Math.floor(tdb / step);
    const shift = head - this.head;
    if (step !== this.step || revision !== this.revision || !(Math.abs(shift) < this.length - 1)) {
      this.step = step;
      this.revision = revision;
      this.head = head;
      this.fill(1, this.length);
    } else if (shift > 0) {
      this.samples.copyWithin((1 + shift) * 3, 3, (this.length - shift) * 3);
      this.known.copyWithin(1 + shift, 1, this.length - shift);
      this.head = head;
      this.fill(1, 1 + shift);
    } else if (shift < 0) {
      this.samples.copyWithin(3, (1 - shift) * 3);
      this.known.copyWithin(1, 1 - shift);
      this.head = head;
      this.fill(this.length + shift, this.length);
    }

    this.write(0, tdb);
    for (let i = 0; i < this.length; i++) {
      const age = i === 0 ? 0 : tdb - (this.head - i + 1) * step;
      this.ages[i] = age;
      for (let axis = 0; axis < 3; axis++) {
        const k = i * 3 + axis;
        this.positions[k] = this.samples[k] - drift[axis] * age - camera[axis];
      }
    }
    const missing = this.known.indexOf(0);
    this.count = missing === -1 ? this.length : missing;
  }

  private fill(from: number, to: number): void {
    for (let i = from; i < to; i++) this.write(i, (this.head - i + 1) * this.step);
  }

  private write(index: number, tdb: number): void {
    this.known[index] = this.sample(tdb, this.scratch) ? 1 : 0;
    this.samples.set(this.scratch, index * 3);
  }
}
