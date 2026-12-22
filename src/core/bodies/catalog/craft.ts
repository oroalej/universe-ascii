import type { BodyDefinition, SpacecraftDetails, SpacecraftRole } from '@/core/bodies/types.ts';
import { sphere } from '@/core/bodies/catalog/helpers.ts';

const ROLE_COLOR: Readonly<Record<SpacecraftRole, readonly [number, number, number]>> = {
  station: [1, 0.93, 0.74],
  telescope: [0.72, 0.62, 1],
  probe: [1, 0.86, 0.36],
  'earth-science': [0.45, 0.95, 0.58],
  weather: [0.42, 0.85, 1],
  navigation: [1, 0.72, 0.3],
  communications: [1, 0.5, 0.62],
};

/** Drawn width of satellites without a published size, metres. */
const TYPICAL_SIZE = 10;
const LIKE_THE_REAL_ONE: ReadonlySet<string> = new Set(['hubble', 'webb', 'voyager', 'parker']);

export interface Craft extends SpacecraftDetails {
  id: string;
  /** Number in JPL Horizons. */
  horizons: number;
  name: string;
  summary: string;
  sources: readonly string[];
}

/** @param orbitSource where its path comes from */
export function craft(
  { id, horizons, name, summary, sources, ...spacecraft }: Craft,
  orbitSource: string,
): BodyDefinition {
  const { role, model, size, realm } = spacecraft;
  const simplified = role === 'station' || LIKE_THE_REAL_ONE.has(model);
  const notes = [
    size === null && `No public size was found, so it is drawn ${TYPICAL_SIZE} m wide.`,
    simplified
      ? 'A simplified model with the main parts in place.'
      : 'Drawn as a simple shape, not as its real design.',
  ];
  return {
    id,
    naifId: horizons,
    name,
    kind: 'spacecraft',
    parent: realm === 'earth' || realm === 'near-earth' ? 'earth' : 'sun',
    gm: null,
    // Half its largest dimension, in km.
    radius: sphere((size?.[0] ?? TYPICAL_SIZE) / 2000),
    rotation: null,
    albedo: null,
    temperatureK: null,
    summary,
    appearance: {
      color: ROLE_COLOR[role],
      pattern: 'smooth',
      note: notes.filter(Boolean).join(' '),
    },
    spacecraft,
    sources: [orbitSource, ...sources],
  };
}
