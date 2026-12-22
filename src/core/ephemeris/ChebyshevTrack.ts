import { SECONDS_PER_DAY } from '@/core/constants.ts';
import type { StateVector, TrajectorySource } from '@/core/ephemeris/types.ts';

/**
 * Piecewise Chebyshev polynomials, the representation JPL uses for its own ephemerides.
 * `breaks` holds S + 1 increasing dates; `coefficients` holds S * 3 * N values in km.
 */
export class ChebyshevTrack implements TrajectorySource {
  private readonly breaks: Float64Array;
  private readonly coefficients: Float64Array;
  private readonly terms: number;
  private lastSegment = 0;

  constructor(breaks: Float64Array, coefficients: Float64Array, terms: number) {
    if (coefficients.length !== (breaks.length - 1) * 3 * terms) {
      throw new Error('Chebyshev track has the wrong number of coefficients');
    }
    this.breaks = breaks;
    this.coefficients = coefficients;
    this.terms = terms;
  }

  get start(): number {
    return this.breaks[0];
  }

  get end(): number {
    return this.breaks[this.breaks.length - 1];
  }

  stateAt(tdb: number, out: StateVector): boolean {
    // The negated form also rejects NaN.
    if (!(tdb >= this.start && tdb <= this.end)) return false;
    const segment = this.findSegment(tdb);
    const from = this.breaks[segment];
    const length = this.breaks[segment + 1] - from;
    const x = (2 * (tdb - from)) / length - 1;
    // d/dt = d/dx * dx/dt, converted from per day to per second.
    const rate = 2 / (length * SECONDS_PER_DAY);

    const n = this.terms;
    for (let axis = 0; axis < 3; axis++) {
      const base = (segment * 3 + axis) * n;
      // Clenshaw recurrence for the series and, at the same time, its derivative.
      let b1 = 0;
      let b2 = 0;
      let d1 = 0;
      let d2 = 0;
      for (let k = n - 1; k > 0; k--) {
        const d0 = 2 * x * d1 - d2 + 2 * b1;
        d2 = d1;
        d1 = d0;
        const b0 = 2 * x * b1 - b2 + this.coefficients[base + k];
        b2 = b1;
        b1 = b0;
      }
      out.position[axis] = x * b1 - b2 + this.coefficients[base];
      out.velocity[axis] = (x * d1 - d2 + b1) * rate;
    }
    return true;
  }

  /** Dates along the whole track, closer together where it bends. */
  sampleTimes(perSegment: number): number[] {
    const times: number[] = [];
    for (let segment = 0; segment < this.breaks.length - 1; segment++) {
      const from = this.breaks[segment];
      const step = (this.breaks[segment + 1] - from) / perSegment;
      for (let i = 0; i < perSegment; i++) times.push(from + i * step);
    }
    times.push(this.end);
    return times;
  }

  /** Dates move smoothly, so the previous segment or a neighbour is nearly always right. */
  private findSegment(tdb: number): number {
    const { breaks } = this;
    const last = breaks.length - 2;
    const guess = this.lastSegment;
    if (tdb >= breaks[guess] && tdb < breaks[guess + 1]) return guess;

    let low = 0;
    let high = last;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (breaks[middle] <= tdb) low = middle;
      else high = middle - 1;
    }
    this.lastSegment = low;
    return low;
  }
}
