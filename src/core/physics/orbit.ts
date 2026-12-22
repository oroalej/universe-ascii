import { SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import type { StateVector } from '@/core/ephemeris/types.ts';
import { cross, dot, length, type Vec3 } from '@/core/math/vec3.ts';

/** The Keplerian ellipse that touches a trajectory at one instant. */
export interface OsculatingOrbit {
  /** km */
  semiMajorAxis: number;
  eccentricity: number;
  periodDays: number;
  /** Eccentric anomaly of the body now, radians. */
  eccentricAnomaly: number;
  /** Position = center + major * cos(E) + minor * sin(E), relative to the focus, km. */
  center: Vec3;
  major: Vec3;
  minor: Vec3;
  /** Unit normal of the orbital plane. */
  normal: Vec3;
}

/**
 * Converts a relative state (km, km/s) into an ellipse. Returns null for unbound motion.
 * @param mu GM of both bodies together, km^3/s^2
 */
export function osculatingOrbit(state: Readonly<StateVector>, mu: number): OsculatingOrbit | null {
  const { position: r, velocity: v } = state;
  const distance = length(r);
  const speedSquared = dot(v, v);
  const energy = speedSquared / 2 - mu / distance;
  if (!(energy < 0)) return null;

  const a = -mu / (2 * energy);
  const h = cross([0, 0, 0], r, v);
  const hLength = length(h);
  if (hLength === 0) return null;
  const normal: Vec3 = [h[0] / hLength, h[1] / hLength, h[2] / hLength];

  // e cos E and e sin E are well defined even for circular orbits, unlike the periapsis itself.
  const eCos = 1 - distance / a;
  const eSin = dot(r, v) / Math.sqrt(mu * a);
  const e = Math.hypot(eCos, eSin);
  if (e >= 1) return null;
  const anomaly = e > 1e-12 ? Math.atan2(eSin, eCos) : 0;

  // Rotate the current position back by the true anomaly to find the periapsis direction.
  const flattening = Math.sqrt(1 - e * e);
  const cosE = Math.cos(anomaly);
  const sinE = Math.sin(anomaly);
  const cosV = (a * (cosE - e)) / distance;
  const sinV = (a * flattening * sinE) / distance;
  const u: Vec3 = [r[0] / distance, r[1] / distance, r[2] / distance];
  const w = cross([0, 0, 0], normal, u);
  const p: Vec3 = [0, 0, 0];
  const q: Vec3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    p[i] = u[i] * cosV - w[i] * sinV;
    q[i] = u[i] * sinV + w[i] * cosV;
  }

  const b = a * flattening;
  return {
    semiMajorAxis: a,
    eccentricity: e,
    periodDays: (TAU * Math.sqrt(a ** 3 / mu)) / SECONDS_PER_DAY,
    eccentricAnomaly: anomaly,
    center: [-p[0] * a * e, -p[1] * a * e, -p[2] * a * e],
    major: [p[0] * a, p[1] * a, p[2] * a],
    minor: [q[0] * b, q[1] * b, q[2] * b],
    normal,
  };
}
