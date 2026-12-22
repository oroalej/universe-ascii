import { AU_KM, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { StateVector, TrajectorySource } from '@/core/ephemeris/types.ts';
import { apply, identity, type Mat3 } from '@/core/math/mat3.ts';
import { scale } from '@/core/math/vec3.ts';
import { equinoctialToState, type EquinoctialElements } from './equinoctial.ts';

/** A trigonometric series: consecutive triples of amplitude, phase (rad), frequency (rad/day). */
export interface TermGroup {
  readonly terms: readonly number[];
  /**
   * Integer multiples of the long-period longitudes of the planet's moons that are
   * added to every argument. TASS 1.7 couples the Saturnian moons this way.
   */
  readonly longitudes?: readonly number[];
}

/** One moon of a semi-analytic theory. Native units: AU, days, radians. */
export interface EquinoctialMoon {
  readonly name: string;
  /** Gravitational parameter of planet plus moon, AU^3/day^2. */
  readonly gm: number;
  /** Which of the two quantities, tied by Kepler's third law, the first series describes. */
  readonly sizeElement: 'semiMajorAxis' | 'meanMotion';
  /** Constant parts of [size, lambda, k, h, q, p]. */
  readonly constants: readonly number[];
  readonly longitudeRate: number;
  readonly longitudeAcceleration: number;
  /** Series for: size (cos), lambda (sin), k + ih, q + ip. */
  readonly series: readonly (readonly TermGroup[])[];
}

/** Rotation from the plane of the theory to ICRF: fixed, or recomputed for each date. */
export type TheoryFrame = Readonly<Mat3> | ((t: number, out: Mat3) => void);

export interface EquinoctialTheoryOptions {
  readonly moons: readonly EquinoctialMoon[];
  /** J2000.0 minus the epoch of the theory, days: t = tdb + epochOffset. */
  readonly epochOffset: number;
  readonly frame: TheoryFrame;
  /** Number of leading moons whose long-period longitudes appear in `longitudes` multiples. */
  readonly coupledMoons?: number;
}

const KM_PER_DAY_TO_KMS = AU_KM / SECONDS_PER_DAY;

/**
 * Evaluates the semi-analytic theories (MarsSat, L1.2, TASS 1.7, GUST86), which all
 * give equinoctial elements as Poisson-free trigonometric series.
 *
 * The evaluation follows marssat.c, tass17.c and gust86.c by Johannes Gajdosik and the L1.2
 * routine of Astronomy Engine by Don Cross, all under the MIT licence. Their copyright and
 * permission notices head the files in ./data.
 *
 * What the moons of one planet share (long-period longitudes, moving frame) is
 * computed once per date, so asking for all of them in a frame costs no extra work.
 */
export class EquinoctialTheory {
  readonly #moons: readonly EquinoctialMoon[];
  readonly #epochOffset: number;
  readonly #frame: TheoryFrame;
  readonly #rotation: Mat3 = identity();
  readonly #longitudes: Float64Array;
  #cachedT = Number.NaN;

  // Scratch space, reused so that evaluation does not allocate.
  readonly #elements: EquinoctialElements = { lambda: 0, k: 0, h: 0, q: 0, p: 0 };
  readonly #sum = { cos: 0, sin: 0 };

  constructor(options: EquinoctialTheoryOptions) {
    this.#moons = options.moons;
    this.#epochOffset = options.epochOffset;
    this.#frame = options.frame;
    this.#longitudes = new Float64Array(options.coupledMoons ?? 0);
    if (typeof this.#frame !== 'function') this.#rotation = [...this.#frame];
  }

  /** One trajectory source per moon, keyed by its name. */
  sources(): Record<string, TrajectorySource> {
    return Object.fromEntries(
      this.#moons.map((moon) => [
        moon.name,
        { stateAt: (tdb: number, out: StateVector) => this.#stateAt(moon, tdb, out) },
      ]),
    );
  }

  #stateAt(moon: EquinoctialMoon, tdb: number, out: StateVector): boolean {
    const t = tdb + this.#epochOffset;
    if (t !== this.#cachedT) this.#updateShared(t);

    const { constants, series, gm } = moon;
    const el = this.#elements;
    const sum = this.#sum;

    this.#evaluate(series[0], t);
    const size = constants[0] + sum.cos;
    this.#evaluate(series[1], t);
    el.lambda = constants[1] + sum.sin + (moon.longitudeRate + moon.longitudeAcceleration * t) * t;
    this.#evaluate(series[2], t);
    el.k = constants[2] + sum.cos;
    el.h = constants[3] + sum.sin;
    this.#evaluate(series[3], t);
    el.q = constants[4] + sum.cos;
    el.p = constants[5] + sum.sin;

    const sizeIsAxis = moon.sizeElement === 'semiMajorAxis';
    const a = sizeIsAxis ? size : Math.cbrt(gm / (size * size));
    const n = sizeIsAxis ? Math.sqrt(gm / (size * size * size)) : size;
    equinoctialToState(out, a, n, el);
    apply(out.position, this.#rotation, out.position);
    apply(out.velocity, this.#rotation, out.velocity);
    scale(out.position, out.position, AU_KM);
    scale(out.velocity, out.velocity, KM_PER_DAY_TO_KMS);
    return true;
  }

  #updateShared(t: number): void {
    this.#cachedT = t;
    if (typeof this.#frame === 'function') this.#frame(t, this.#rotation);
    // The first longitude group of each coupled moon holds its long-period terms and,
    // by construction of the theory, has no `longitudes` dependence of its own.
    for (let i = 0; i < this.#longitudes.length; i++) {
      this.#sum.cos = this.#sum.sin = 0;
      this.#addTerms(this.#moons[i].series[1][0].terms, 0, t);
      this.#longitudes[i] = this.#sum.sin;
    }
  }

  #evaluate(groups: readonly TermGroup[], t: number): void {
    this.#sum.cos = this.#sum.sin = 0;
    for (const { terms, longitudes } of groups) {
      let offset = 0;
      if (longitudes) {
        for (let i = 0; i < longitudes.length; i++) offset += longitudes[i] * this.#longitudes[i];
      }
      this.#addTerms(terms, offset, t);
    }
  }

  #addTerms(terms: readonly number[], offset: number, t: number): void {
    let cos = 0;
    let sin = 0;
    for (let i = 0; i < terms.length; i += 3) {
      const argument = terms[i + 1] + terms[i + 2] * t + offset;
      cos += terms[i] * Math.cos(argument);
      sin += terms[i] * Math.sin(argument);
    }
    this.#sum.cos += cos;
    this.#sum.sin += sin;
  }
}
