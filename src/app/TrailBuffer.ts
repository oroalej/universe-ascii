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
const NOWHERE: Readonly<Vec3> = [0, 0, 0];

/** What a sample holds: nothing yet, a position, or the fact that no data covers its date. */
const PENDING = 0;
const KNOWN = 1;
const MISSING = 2;
/** Samples between two looks at the time. */
const BATCH = 16;
/** Samples that the clock may add in one frame. After a larger jump they are worked out bit by bit. */
const MOST_ADDED = 128;
/** Dates this close, in steps, count as the same. */
const SAME_DATE = 1e-6;

/** Positions at fixed steps in time. Sample i was taken i - 1 steps before `head`. */
class Samples {
  readonly places: Float64Array;
  readonly carried: Float64Array;
  private readonly state: Uint8Array;
  private readonly scratch: Vec3 = [0, 0, 0];
  private head: number;
  /** Everything before this one has been worked out. */
  private next = 1;

  constructor(
    readonly length: number,
    readonly step: number,
    tdb: number,
    private readonly sample: SamplePosition,
    private readonly carrier: SamplePosition | null,
  ) {
    this.places = new Float64Array(length * 3);
    this.carried = new Float64Array(carrier ? length * 3 : 3);
    this.state = new Uint8Array(length);
    this.head = Math.floor(tdb / step);
  }

  get complete(): boolean {
    return this.next >= this.length;
  }

  timeOf(index: number): number {
    return (this.head - index + 1) * this.step;
  }

  /** Follows the clock. If this adds only a few samples in front, they are worked out at once. */
  follow(tdb: number): void {
    const head = Math.floor(tdb / this.step);
    const shift = head - this.head;
    this.head = head;
    if (!(Math.abs(shift) < this.length - 1)) {
      this.state.fill(PENDING);
      this.next = 1;
    } else if (shift > 0) {
      this.move(shift);
      if (shift > MOST_ADDED) {
        this.state.fill(PENDING, 1, 1 + shift);
        this.next = 1;
      } else {
        this.next = Math.min(this.length, this.next + shift);
        for (let i = 1; i <= shift; i++) this.write(i, this.timeOf(i));
      }
    } else if (shift < 0) {
      this.move(shift);
      // When the clock runs backwards, older ones are added at the far end.
      this.state.fill(PENDING, this.length + shift);
      this.next = Math.max(1, Math.min(this.next, this.length) + shift);
    }
    this.write(0, tdb);
  }

  /** Makes room for `shift` newer samples, or drops that many when the clock runs backwards. */
  private move(shift: number): void {
    const from = Math.max(1, 1 - shift);
    const to = Math.max(1, 1 + shift);
    const end = this.length - Math.max(0, shift);
    this.state.copyWithin(to, from, end);
    this.places.copyWithin(to * 3, from * 3, end * 3);
    if (this.carrier) this.carried.copyWithin(to * 3, from * 3, end * 3);
  }

  /** New data may cover the dates that had none. What is known stays as it is. */
  retry(): void {
    const first = this.state.indexOf(MISSING, 1);
    if (first < 0) return;
    for (let i = first; i < this.length; i++)
      if (this.state[i] === MISSING) this.state[i] = PENDING;
    this.next = Math.min(this.next, first);
  }

  /** Takes over the samples that another set of steps has for the same dates. */
  reuse(other: Samples): void {
    for (let i = 1; i < this.length; i++) {
      const at = this.timeOf(i) / other.step;
      const j = other.head + 1 - Math.round(at);
      if (Math.abs(at - Math.round(at)) > SAME_DATE) continue;
      if (j < 1 || j >= other.length || other.state[j] !== KNOWN) continue;
      this.state[i] = KNOWN;
      this.places.set(other.places.subarray(j * 3, j * 3 + 3), i * 3);
      if (this.carrier) this.carried.set(other.carried.subarray(j * 3, j * 3 + 3), i * 3);
    }
  }

  /** Works from the newest to the oldest until the time is up. */
  work(until: number): void {
    for (let done = 0; this.next < this.length; this.next++) {
      if (this.state[this.next] !== PENDING) continue;
      if (done > 0 && done % BATCH === 0 && performance.now() > until) return;
      this.write(this.next, this.timeOf(this.next));
      done++;
    }
  }

  /** Samples up to the first one that is missing. */
  count(): number {
    for (let i = 0; i < this.length; i++) if (this.state[i] !== KNOWN) return i;
    return this.length;
  }

  private write(index: number, tdb: number): void {
    let known = this.sample(tdb, this.scratch);
    this.places.set(this.scratch, index * 3);
    if (this.carrier) {
      known = this.carrier(tdb, this.scratch) && known;
      this.carried.set(this.scratch, index * 3);
    }
    this.state[index] = known ? KNOWN : MISSING;
  }
}

/**
 * Past positions of one body at fixed steps in time. As the clock moves, only the new samples are
 * computed, so long trails stay cheap. A trail with other steps is worked out over several frames,
 * and the last one stays in view until it is ready.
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
  private shown: Samples | null = null;
  private coming: Samples | null = null;
  private revision = -1;
  private readonly sample: SamplePosition;
  private readonly carrier: SamplePosition | null;

  /**
   * @param sample position within the system
   * @param carrier position of the system itself; leave out for the solar system as a whole
   */
  constructor(length: number, sample: SamplePosition, carrier: SamplePosition | null = null) {
    this.length = length;
    this.sample = sample;
    this.carrier = carrier;
    this.positions = new Float32Array(length * 3);
    this.ages = new Float32Array(length);
  }

  /** Days between the points in view. */
  get step(): number {
    return this.shown?.step ?? 0;
  }

  /**
   * @param revision changes when new ephemeris data arrives, which may complete a trail
   * @param camera subtracted from every point
   * @param until when to stop working on older samples and go on in the next frame, on the clock of
   *   `performance.now()`
   */
  update(
    tdb: number,
    step: number,
    revision: number,
    camera: Readonly<Vec3>,
    { drift, shortening }: TrailMotion = AT_REST,
    until = Infinity,
  ): void {
    this.prepare(tdb, step, until);
    const shown = this.shown!;
    if (revision !== this.revision) {
      this.revision = revision;
      shown.retry();
      this.coming?.retry();
    }
    shown.work(until);

    this.count = shown.count();
    const { places, carried } = shown;
    // `carried` starts with the system's position now.
    const [baseX, baseY, baseZ] = carried;
    for (let i = 0; i < this.count; i++) {
      const age = i === 0 ? 0 : tdb - shown.timeOf(i);
      this.ages[i] = age;
      const k = i * 3;
      const [x, y, z] = this.carrier
        ? [carried[k] - baseX, carried[k + 1] - baseY, carried[k + 2] - baseZ]
        : NOWHERE;
      this.positions[k] = places[k] + baseX + (x - drift[0] * age) * shortening - camera[0];
      this.positions[k + 1] = places[k + 1] + baseY + (y - drift[1] * age) * shortening - camera[1];
      this.positions[k + 2] = places[k + 2] + baseZ + (z - drift[2] * age) * shortening - camera[2];
    }
  }

  /** Brings the samples in view up to date, and changes over to other steps once those are ready. */
  private prepare(tdb: number, step: number, until: number): void {
    const { shown, coming } = this;
    shown?.follow(tdb);
    if (shown?.step === step) {
      this.coming = null;
      return;
    }
    if (coming?.step === step) coming.follow(tdb);
    else {
      this.coming = new Samples(this.length, step, tdb, this.sample, this.carrier);
      if (shown) this.coming.reuse(shown);
      this.coming.follow(tdb);
    }
    this.coming!.work(until);
    if (shown && !this.coming!.complete) return;
    this.shown = this.coming;
    this.coming = null;
  }
}
