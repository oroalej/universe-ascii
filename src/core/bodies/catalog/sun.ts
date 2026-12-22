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
    'Edges of the heliosphere: crossings by Voyager 1 and 2, Wikipedia, Heliosphere',
    'Shape of the termination shock: McComas et al. 2019, ApJ 884, 145 (Voyager and IBEX)',
    'Distances in other directions: Reisenfeld et al. 2021, ApJS 254, 40 (IBEX)',
    'The same, and ripples: Zirnstein et al. 2022, Nature Astronomy 6, 1398 (IBEX)',
    'How the edges answer to the solar wind: Onubogu et al. 2026, arXiv 2603.14714',
    'Pressure of the solar wind since 1964: OMNI 2, King & Papitashvili 2005, JGR 110, A02104 (NASA)',
    'Its direction and the gas outside: Bzowski et al. 2015, ApJS 220, 28 (IBEX)',
    'No bow shock: McComas et al. 2012, Science 336, 1291 (IBEX)',
    'Flow of both winds: potential flow model, Parker 1961, ApJ 134, 20',
    'Swaps of the magnetic poles: Pishkalo 2019, Solar Physics, arXiv 1909.00055, and Li et al. 2026, arXiv 2606.15259',
    'Strength at the poles: Wilcox Solar Observatory, listed in Wang et al. 2025, arXiv 2512.17359',
    'Tilt of the dividing sheet: Wilcox Solar Observatory, listed in arXiv 1708.05656',
    'Sunspot cycles: SILSO, Royal Observatory of Belgium',
    'Spiral of the field: Parker 1958, ApJ 128, 664',
    'Flares and clouds of May 2024: Hayakawa et al. 2025, ApJ, doi 10.3847/1538-4357/ad9335 (GOES, SOHO/LASCO)',
    'Shapes of those clouds: Soni et al. 2026, arXiv 2603.00335, and Thernisien et al. 2009, Solar Physics 256, 111',
    'Speed on the way out: Vršnak et al. 2013, Solar Physics 285, 295, with the drag of arXiv 2107.06684',
    'How often and how strong: Yashiro et al. 2006, arXiv astro-ph/0609197, Webb & Howard 2012, Living Reviews 9, 3, and the Australian Space Weather Forecasting Centre',
    'How long flares and their loops last: Veronig et al. 2002, A&A 382, 1070, arXiv 1604.01510 and 2007.13377',
    'Prominences: Hao et al. 2015, ApJS 221, 33, Loboda & Bogachev 2015, arXiv 1506.09102, and McCauley et al. 2015, Solar Physics 290, 1703',
    'Loops over sunspots: Reale 2010, Living Reviews 7, 5',
  ],
};
