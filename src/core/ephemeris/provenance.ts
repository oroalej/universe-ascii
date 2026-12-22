import type { BodyDefinition } from '@/core/bodies/types.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { satelliteModels } from '@/core/ephemeris/satellites/index.ts';

export interface Provenance {
  model: string;
  /** Typical difference from JPL Horizons, km. */
  errorKm: number;
  fromYear: number;
  toYear: number;
}

/**
 * Largest difference from JPL Horizons seen in tests/smallBodies.test.ts, km, rounded up.
 * Bodies not listed were taken directly from a JPL kernel or stay below 100 km.
 */
const SMALL_BODY_ERROR_KM: Readonly<Record<string, number>> = {
  ceres: 300,
  encke: 1_600,
  'churyumov-gerasimenko': 280_000,
};

/** Where a body's position comes from and how far to trust it. */
export function provenanceOf(body: BodyDefinition, store: EphemerisStore): Provenance {
  const moon = satelliteModels[body.id];
  if (moon) {
    return {
      model: moon.model,
      errorKm: moon.typicalErrorKm,
      fromYear: moon.validFrom,
      toYear: moon.validTo,
    };
  }
  const pack = store.smallBodyPack(body.id);
  if (pack) {
    return {
      model: pack.source,
      errorKm: SMALL_BODY_ERROR_KM[body.id] ?? 100,
      fromYear: pack.fromYear,
      toYear: pack.toYear,
    };
  }
  const { source, maxErrorKm } = store.manifest.planets;
  return { model: source, errorKm: maxErrorKm, fromYear: 1800, toYear: 2200 };
}
