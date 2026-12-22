import type { BodyDefinition, IauRotation, PeriodicTerm } from '@/core/bodies/types.ts';

type Radius = BodyDefinition['radius'];

export const sphere = (radius: number): Radius => ({
  equatorial: radius,
  polar: radius,
  mean: radius,
});

/**
 * Radii of a body published as a triaxial ellipsoid. The schema describes a
 * spheroid, so the two equatorial semi-axes are averaged. `mean` is the
 * published volume-equivalent radius, or is computed from the axes.
 */
export const ellipsoid = (
  a: number,
  b: number,
  c: number,
  mean = Math.cbrt(a * b * c),
): Radius => ({ equatorial: (a + b) / 2, polar: c, mean });

/** Phase in degrees, rate per Julian century and optional quadratic part, as in NAIF's NUT_PREC_ANGLES. */
export type Angle = readonly [phase: number, rate: number, acceleration?: number];

/**
 * Pairs a list of angles with the amplitude arrays of one body. The arrays keep
 * the order used in the NAIF kernel, which makes them easy to check against it;
 * missing trailing entries count as zero.
 */
export function periodic(
  angles: readonly Angle[],
  amplitudes: { ra?: readonly number[]; dec?: readonly number[]; w?: readonly number[] },
): PeriodicTerm[] {
  return angles.flatMap(([phase, rate, acceleration], i) => {
    const term: PeriodicTerm = { phase, rate };
    if (acceleration) term.acceleration = acceleration;
    if (amplitudes.ra?.[i]) term.ra = amplitudes.ra[i];
    if (amplitudes.dec?.[i]) term.dec = amplitudes.dec[i];
    if (amplitudes.w?.[i]) term.w = amplitudes.w[i];
    return 'ra' in term || 'dec' in term || 'w' in term ? [term] : [];
  });
}

/** Rotation model with a pole fixed in space and a uniform spin. */
export const fixedPole = (
  ra: number,
  dec: number,
  w0: number,
  degreesPerDay: number,
): IauRotation => ({
  model: 'iau',
  poleRa: [ra, 0],
  poleDec: [dec, 0],
  w: [w0, degreesPerDay, 0],
});

/** Spin rate in degrees per day from a sidereal period in hours. */
export const fromPeriodHours = (hours: number): number => (360 * 24) / hours;

/** Citations shared by many bodies. */
export const SOURCE = {
  gm: 'GM: JPL DE440 and satellite ephemerides (Park et al. 2021; NAIF gm_de440.tpc)',
  planetPhysical: 'Radii, albedo: JPL SSD planetary physical parameters',
  satellitePhysical: 'Mean radius: JPL SSD satellite physical parameters',
  satelliteShape: 'Shape: IAU WGCCRE (NAIF pck00010/pck00011)',
  rotation: 'Rotation: IAU WGCCRE 2015, Archinal et al. 2018 (NAIF pck00011)',
  factSheet: 'Temperature: NASA NSSDCA fact sheet',
  albedo: 'Albedo: NASA NSSDCA fact sheet',
  sbdb: 'Size, albedo: JPL Small-Body Database',
} as const;
