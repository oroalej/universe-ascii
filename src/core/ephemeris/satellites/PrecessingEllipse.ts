import { DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { StateVector, TrajectorySource } from '@/core/ephemeris/types.ts';
import { apply, multiply, rotationX, rotationZ, type Mat3 } from '@/core/math/mat3.ts';
import { equinoctialToState, type EquinoctialElements } from './equinoctial.ts';

/**
 * Mean elements at J2000.0 with secular rates. Angles in degrees, rates in degrees per day.
 *
 * The orbit is referred to a plane fixed in space, given by the ICRF direction of its
 * pole. Choosing the plane about whose normal the orbit actually precesses (the Laplace
 * plane) is what makes constant rates a good description.
 */
export interface PrecessingElements {
  readonly poleRa: number;
  readonly poleDec: number;
  readonly semiMajorAxisKm: number;
  readonly eccentricity: number;
  readonly inclination: number;
  /** Node, measured from the ascending node of the reference plane on the ICRF equator. */
  readonly node: number;
  readonly nodeRate: number;
  /** Longitude of pericentre: node + argument of pericentre. */
  readonly pericentreLongitude: number;
  readonly pericentreLongitudeRate: number;
  /** Mean longitude: longitude of pericentre + mean anomaly. */
  readonly meanLongitude: number;
  readonly meanLongitudeRate: number;
  readonly longPeriod?: readonly LongPeriodTerm[];
}

/**
 * A slow forced oscillation of the elements: `[c, s]` adds c cos(x) + s sin(x) with
 * x = phase + rate * tdb. `lambda` is in degrees, the others are dimensionless.
 */
export interface LongPeriodTerm {
  readonly phase: number;
  readonly rate: number;
  readonly lambda: readonly [number, number];
  readonly k: readonly [number, number];
  readonly h: readonly [number, number];
  readonly q: readonly [number, number];
  readonly p: readonly [number, number];
}

/** Rotation from a plane with the given pole (its x axis on the ICRF equator) to ICRF. */
export function planeToIcrf(poleRaDeg: number, poleDecDeg: number): Mat3 {
  return multiply(rotationZ((poleRaDeg + 90) * DEG), rotationX((90 - poleDecDeg) * DEG));
}

function addLongPeriodTerms(
  el: EquinoctialElements,
  terms: readonly LongPeriodTerm[],
  tdb: number,
): void {
  for (const term of terms) {
    const x = (term.phase + term.rate * tdb) * DEG;
    const c = Math.cos(x);
    const s = Math.sin(x);
    el.lambda += (term.lambda[0] * c + term.lambda[1] * s) * DEG;
    el.k += term.k[0] * c + term.k[1] * s;
    el.h += term.h[0] * c + term.h[1] * s;
    el.q += term.q[0] * c + term.q[1] * s;
    el.p += term.p[0] * c + term.p[1] * s;
  }
}

/** A Keplerian ellipse whose node and pericentre turn uniformly, plus optional long-period terms. */
export class PrecessingEllipse implements TrajectorySource {
  readonly #elements: PrecessingElements;
  readonly #rotation: Mat3;
  readonly #sinHalfInclination: number;
  readonly #scratch: EquinoctialElements = { lambda: 0, k: 0, h: 0, q: 0, p: 0 };

  constructor(elements: PrecessingElements) {
    this.#elements = elements;
    this.#rotation = planeToIcrf(elements.poleRa, elements.poleDec);
    this.#sinHalfInclination = Math.sin((elements.inclination * DEG) / 2);
  }

  stateAt(tdb: number, out: StateVector): boolean {
    const e = this.#elements;
    const node = (e.node + e.nodeRate * tdb) * DEG;
    const pericentre = (e.pericentreLongitude + e.pericentreLongitudeRate * tdb) * DEG;
    const el = this.#scratch;
    el.lambda = (e.meanLongitude + e.meanLongitudeRate * tdb) * DEG;
    el.k = e.eccentricity * Math.cos(pericentre);
    el.h = e.eccentricity * Math.sin(pericentre);
    el.q = this.#sinHalfInclination * Math.cos(node);
    el.p = this.#sinHalfInclination * Math.sin(node);
    if (e.longPeriod) addLongPeriodTerms(el, e.longPeriod, tdb);
    // The slow turning of the ellipse itself changes the velocity by less than one part
    // in 10^3 even for Proteus, so the two-body velocity is used.
    const radiansPerSecond = (e.meanLongitudeRate * DEG) / SECONDS_PER_DAY;
    equinoctialToState(out, e.semiMajorAxisKm, radiansPerSecond, el);
    apply(out.position, this.#rotation, out.position);
    apply(out.velocity, this.#rotation, out.velocity);
    return true;
  }
}
