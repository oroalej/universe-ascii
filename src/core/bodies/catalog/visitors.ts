import { ellipsoid, fixedPole, fromPeriodHours } from '@/core/bodies/catalog/helpers.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { visitorSources } from '@/core/visitors/sources.ts';

const DOT =
  'No telescope has seen the body itself as more than a dot. Its bumps and pits are made up';
/** What the drawing of each one rests on. */
const NOTES = {
  oumuamua: `${DOT}. The disc and the direction that it tumbles around are from one study (Mashchenko 2019), the beat of 7.34 hours from Meech et al. 2017. How far it leans is an example, for which its light swings as much as it did.`,
  borisov: `${DOT}. How it turns is not known, so it does not turn here.`,
  atlas: `${DOT}, and so is the direction of its axis. If only its turning changes its light, it is at least twice as long as wide.`,
};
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
    // Both long axes count as equal here. The tilt is an example, for which its light swings as much as it did.
    rotation: {
      model: 'tumbling',
      inertia: [0.5141, 0.5141, 1],
      momentum: [92.39, -40.42],
      angles: [91, 74, 0],
      epoch: 6508.81317,
      hours: 7.34,
    },
    albedo: null,
    temperatureK: null,
    summary: 'The first object from another star that anyone has seen pass the Sun, in 2017.',
    appearance: {
      color: [0.52, 0.4, 0.32],
      pattern: 'cratered',
      shape: { file: 'oumuamua.bin', step: 1e-5 },
      note: NOTES.oumuamua,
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
      shape: { file: 'borisov.bin', step: 5e-5 },
      note: NOTES.borisov,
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
    albedo: 0.05,
    temperatureK: null,
    summary: 'The third known object from another star, a comet that passed the Sun in 2025.',
    appearance: {
      color: [0.32, 0.27, 0.22],
      pattern: 'cratered',
      shape: { file: 'atlas-3i.bin', step: 1e-4 },
      note: NOTES.atlas,
    },
    sources: [...visitorSources['atlas-3i'], TAILS],
  },
];
