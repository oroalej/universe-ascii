import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * Conventions used everywhere in `core`:
 *  - axes: ICRF (equatorial J2000)
 *  - lengths: km, velocities: km/s
 *  - time argument `tdb`: days of Barycentric Dynamical Time since J2000.0 (JD 2451545.0 TDB)
 */
export interface StateVector {
  position: Vec3;
  velocity: Vec3;
}

export const createState = (): StateVector => ({ position: [0, 0, 0], velocity: [0, 0, 0] });

/**
 * Anything that can produce a trajectory relative to some centre.
 * Implementations: Chebyshev packs (JPL DE440, integrated small bodies),
 * analytic satellite theories, precessing ellipses, Keplerian elements.
 */
export interface TrajectorySource {
  /**
   * Writes the state at `tdb` into `out`.
   * Returns false when the source has no data for that date (not loaded yet, or out of range).
   */
  stateAt(tdb: number, out: StateVector): boolean;
}
