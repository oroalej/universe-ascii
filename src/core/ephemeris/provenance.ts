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
  oumuamua: 130,
  borisov: 140,
  'atlas-3i': 140,
};

/**
 * Largest difference from positions in JPL Horizons that were kept out of the paths, km, rounded
 * up; see tests/probes.test.ts.
 */
export const PROBE_ERROR_KM: Readonly<Record<string, number>> = {
  jwst: 160,
  roman: 20,
  euclid: 50,
  tess: 20,
  soho: 10,
  gaia: 330,
  kepler: 3_500,
  spitzer: 26_000,
  herschel: 900,
  planck: 200,
  'solar-orbiter': 400,
  parker: 200,
  'voyager-1': 23_000,
  'voyager-2': 2_500,
  'new-horizons': 800,
  ace: 70,
  wind: 50,
  dscovr: 50,
  imap: 330,
  carruthers: 200,
  lucy: 20,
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
