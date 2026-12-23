import { ellipsoid, fixedPole, fromPeriodHours } from '@/core/bodies/catalog/helpers.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { visitorSources } from '@/core/visitors/sources.ts';

const MADE_UP =
  'No telescope has seen more than a dot. Bumps and pits are made up, and so is the direction in which it turns.';
const TAILS = 'Tails: see “Tails of comets” in the credits';

/** What came from other stars. They fly by once, so they orbit the Sun only in the loosest sense. */
export const visitors: readonly BodyDefinition[] = [
  {
    id: 'oumuamua',
    naifId: 50788063,
    name: '1I/’Oumuamua',
    kind: 'asteroid',
    parent: 'sun',
    gm: null,
    radius: ellipsoid(0.0575, 0.0555, 0.0095),
    rotation: {
      model: 'tumbling',
      ...{ ra: 91.9, dec: -17, tilt: 74, around: 7.34, turn: -54.8, epoch: 6508.81317 },
    },
    albedo: 0.1,
    temperatureK: null,
    summary: 'The first object from another star that anyone has seen pass the Sun, in 2017.',
    appearance: {
      color: [0.52, 0.4, 0.32],
      pattern: 'cratered',
      shape: 'oumuamua.bin',
      shapeSteps: 100_000,
      note: MADE_UP,
    },
    sources: visitorSources.oumuamua,
  },
  {
    id: 'borisov',
    naifId: 1003639,
    name: '2I/Borisov',
    kind: 'comet',
    parent: 'sun',
    gm: null,
    radius: ellipsoid(0.45, 0.39, 0.345),
    rotation: null,
    albedo: 0.04,
    temperatureK: null,
    summary: 'The first comet from another star, found by an amateur in 2019.',
    appearance: {
      color: [0.3, 0.27, 0.24],
      pattern: 'cratered',
      shape: 'borisov.bin',
      shapeSteps: 20_000,
      note: MADE_UP,
    },
    sources: [...visitorSources.borisov, TAILS],
  },
  {
    id: 'atlas-3i',
    naifId: 1004083,
    name: '3I/ATLAS',
    kind: 'comet',
    parent: 'sun',
    gm: null,
    radius: ellipsoid(2.065, 1.03, 1.03),
    rotation: fixedPole(20, 65, 0, fromPeriodHours(16)),
    albedo: 0.04,
    temperatureK: null,
    summary: 'The third known object from another star, a comet that passed the Sun in 2025.',
    appearance: {
      color: [0.32, 0.27, 0.22],
      pattern: 'cratered',
      shape: 'atlas-3i.bin',
      shapeSteps: 10_000,
      note: MADE_UP,
    },
    sources: [...visitorSources['atlas-3i'], TAILS],
  },
];
