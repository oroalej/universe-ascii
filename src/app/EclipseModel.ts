import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import {
  type EclipsePath,
  eclipseAtLunation,
  eclipsePath,
  HALF_CROSSING_DAYS,
  lunationAt,
  moonShadow,
  type ShadowSource,
  type SolarEclipse,
} from '@/core/physics/eclipse.ts';

/** Solar eclipses around the date on the clock. Each is worked out once, when it is needed. */
export class EclipseModel {
  readonly shadow: ShadowSource;
  private found: { lunation: number; eclipse: SolarEclipse | null } | null = null;
  private drawn: { eclipse: SolarEclipse; path: EclipsePath | null } | null = null;

  constructor(system: SolarSystem) {
    this.shadow = moonShadow(system);
  }

  /** The eclipse whose shadow may be on the Earth at this moment. */
  at(tdb: number): SolarEclipse | null {
    const lunation = lunationAt(tdb);
    if (this.found?.lunation !== lunation) {
      const eclipse = eclipseAtLunation(this.shadow, lunation);
      // Not loaded yet: ask again.
      if (eclipse === undefined) return null;
      this.found = { lunation, eclipse };
    }
    const { eclipse } = this.found;
    return eclipse && Math.abs(tdb - eclipse.greatest) < HALF_CROSSING_DAYS ? eclipse : null;
  }

  /** Path of the full shadow, or of the ring; null for a partial eclipse. */
  pathOf(eclipse: SolarEclipse): EclipsePath | null {
    if (this.drawn?.eclipse !== eclipse) {
      const path = eclipse.type === 'partial' ? null : eclipsePath(this.shadow, eclipse);
      this.drawn = { eclipse, path };
    }
    return this.drawn.path;
  }
}
