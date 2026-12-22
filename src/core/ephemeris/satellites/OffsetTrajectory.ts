import { createState, type StateVector, type TrajectorySource } from '@/core/ephemeris/types.ts';
import { addScaled } from '@/core/math/vec3.ts';

/** `base` plus a fixed fraction of `other`: used to move a trajectory to another centre. */
export class OffsetTrajectory implements TrajectorySource {
  readonly #base: TrajectorySource;
  readonly #other: TrajectorySource;
  readonly #fraction: number;
  readonly #scratch = createState();

  constructor(base: TrajectorySource, other: TrajectorySource, fraction: number) {
    this.#base = base;
    this.#other = other;
    this.#fraction = fraction;
  }

  stateAt(tdb: number, out: StateVector): boolean {
    const offset = this.#scratch;
    if (!this.#other.stateAt(tdb, offset) || !this.#base.stateAt(tdb, out)) return false;
    addScaled(out.position, out.position, offset.position, this.#fraction);
    addScaled(out.velocity, out.velocity, offset.velocity, this.#fraction);
    return true;
  }
}
