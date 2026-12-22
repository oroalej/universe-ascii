/**
 * Conversion of equinoctial elements to a rectangular state.
 *
 * Port of elliptic_to_rectangular.c, "heavily inspired by the TASS17 and GUST86
 * theories" (ftp.imcce.fr/pub/ephem/satel). The same algorithm appears as ELEM2PV
 * in the Fortran sources of L1.2.
 *
 * Copyright (c) 2005 Johannes Gajdosik
 *
 * Permission is hereby granted, free of charge, to any person obtaining a
 * copy of this software and associated documentation files (the "Software"),
 * to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense,
 * and/or sell copies of the Software, and to permit persons to whom the
 * Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included
 * in all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import { TAU } from '@/core/constants.ts';
import type { StateVector } from '@/core/ephemeris/types.ts';
import { set } from '@/core/math/vec3.ts';

/**
 * Equinoctial elements stay regular for circular and equatorial orbits, where the
 * classical angles are undefined. With w = longitude of pericentre, O = node:
 *   lambda = mean longitude, k = e cos w, h = e sin w,
 *   q = sin(i/2) cos O,      p = sin(i/2) sin O
 */
export interface EquinoctialElements {
  lambda: number;
  k: number;
  h: number;
  q: number;
  p: number;
}

const KEPLER_TOLERANCE = 1e-14;
/** Newton converges in 3 to 5 steps; the cap only guards against rounding ping-pong. */
const KEPLER_MAX_STEPS = 20;

/** Solves lambda = F - k sin F + h cos F for the eccentric longitude F. */
function eccentricLongitude(lambda: number, k: number, h: number): number {
  const l = lambda % TAU;
  let f = l + k * Math.sin(l) - h * Math.cos(l);
  for (let step = 0; step < KEPLER_MAX_STEPS; step++) {
    const c = Math.cos(f);
    const s = Math.sin(f);
    const delta = (l - f + k * s - h * c) / (1 - k * c - h * s);
    f += delta;
    if (Math.abs(delta) <= KEPLER_TOLERANCE) break;
  }
  return f;
}

/**
 * Writes the two-body state for semi-major axis `a` and mean motion `n`.
 * Lengths come out in the unit of `a`, speeds in that unit per time unit of `n`.
 */
export function equinoctialToState(
  out: StateVector,
  a: number,
  n: number,
  el: Readonly<EquinoctialElements>,
): StateVector {
  const { k, h, q, p } = el;
  const f = eccentricLongitude(el.lambda, k, h);
  const c = Math.cos(f);
  const s = Math.sin(f);

  // State in the orbital plane, x axis at the origin of longitudes.
  const psi = 1 / (1 + Math.sqrt(1 - k * k - h * h));
  const centre = h * c - k * s;
  const x = a * (c - k - psi * centre * h);
  const y = a * (s - h + psi * centre * k);
  const radial = -k * c - h * s;
  const speed = (a * n) / (1 + radial);
  const vx = speed * (-s - psi * radial * h);
  const vy = speed * (c + psi * radial * k);

  // Tilt into the reference plane of the theory.
  const cosHalf2 = 2 * Math.sqrt(1 - q * q - p * p);
  const xx = 1 - 2 * p * p;
  const yy = 1 - 2 * q * q;
  const xy = 2 * p * q;
  set(out.position, x * xx + y * xy, x * xy + y * yy, (y * q - x * p) * cosHalf2);
  set(out.velocity, vx * xx + vy * xy, vx * xy + vy * yy, (vy * q - vx * p) * cosHalf2);
  return out;
}
