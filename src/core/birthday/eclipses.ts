import {
  eclipseAtLunation,
  lunationAt,
  type ShadowSource,
  type SolarEclipse,
} from '@/core/physics/eclipse.ts';

/** At least two solar eclipses come every year, so this many new Moons always hold one. */
const MOST = 8;

export interface EclipsesAround {
  before: SolarEclipse | null;
  after: SolarEclipse | null;
}

/** The solar eclipses closest to a date. Null while the positions for it are not there. */
export function eclipsesAround(shadow: ShadowSource, tdb: number): EclipsesAround | null {
  const around: EclipsesAround = { before: null, after: null };
  const start = lunationAt(tdb);
  for (const side of [-1, 1] as const) {
    for (let i = side; Math.abs(i) <= MOST; i += side) {
      // The new Moon closest to the date may lie on either side of it, so begin one earlier.
      const eclipse = eclipseAtLunation(shadow, start + i - side);
      if (eclipse === undefined) return null;
      if (!eclipse || Math.sign(eclipse.greatest - tdb) === -side) continue;
      around[side < 0 ? 'before' : 'after'] = eclipse;
      break;
    }
  }
  return around;
}
