import type { BodyDefinition } from '@/core/bodies/types.ts';
import { fixedPole, SOURCE, sphere } from '@/core/bodies/catalog/helpers.ts';
import { GM_SUN } from '@/core/constants.ts';

export const sun: BodyDefinition = {
  id: 'sun',
  naifId: 10,
  name: 'Sun',
  kind: 'star',
  parent: null,
  gm: GM_SUN,
  radius: sphere(695_700),
  // Carrington rotation; the gas itself turns faster at the equator than near the poles.
  rotation: fixedPole(286.13, 63.87, 84.176, 14.1844),
  albedo: null,
  temperatureK: 5772,
  summary:
    'A middle-aged yellow dwarf star that holds about 99.86 percent of the mass of the solar system.',
  appearance: {
    color: [1, 0.86, 0.55],
    texture: 'sun.webp',
    note: 'The surface is one snapshot in false colour, not the active regions on this date.',
  },
  sources: [
    SOURCE.gm,
    'Radius, effective temperature: IAU 2015 Resolution B3 nominal values',
    SOURCE.rotation,
  ],
};
