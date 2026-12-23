import type { VisitorId } from '@/core/visitors/visit.ts';

/** Where the numbers and the stories of each visitor come from. */
export const visitorSources: Readonly<Record<VisitorId, readonly string[]>> = {
  oumuamua: [
    'Path: JPL Small-Body Database and Horizons, solution 16',
    'Discovery and name: IAU announcement ann17045, and NASA/JPL news, October 2017',
    'Light, colour and origin: Meech et al. 2017, Nature 552, 378',
    'Shape and tumbling: Mashchenko 2019, MNRAS 489, 3003',
    'Size: Trilling et al. 2018, AJ 156, 261',
    'Push: Micheli et al. 2018, Nature 559, 223',
    'Last look: NASA/JPL news, June 2018',
    'What it may be: Jewitt & Seligman 2023, Annual Review of Astronomy and Astrophysics 61, 197',
    'Radio: Enriquez et al. 2018, arXiv:1801.02814',
    'Not a spaceship: ’Oumuamua ISSI Team 2019, Nature Astronomy 3, 594',
    'How to catch it: Hibberd, Hein & Eubanks 2020, Acta Astronautica 170, 136',
  ],
  borisov: [
    'Path: JPL Small-Body Database and Horizons, solution 54',
    'Discovery: IAU press release iau1910, and James 2019, Journal of the British Astronomical Association 129, 6',
    'Older pictures: Ye et al. 2020, AJ 159, 77',
    'Nucleus: Jewitt et al. 2020, ApJL 888, L23',
    'Tail: Yale News, 26 November 2019, and Jewitt & Luu 2019, ApJL 886, L29',
    'Water: Xing et al. 2020, ApJL 893, L48',
    'Carbon monoxide: Cordiner et al. 2020, Nature Astronomy 4, 861, and Bodewits et al. 2020, Nature Astronomy 4, 867',
    'Dust: Bagnulo et al. 2021, Nature Communications 12, 1797',
    'Nickel: Guzik & Drahus 2021, Nature 593, 375',
    'March 2020: Drahus et al. 2020, ATel 13549, and Jewitt et al. 2020, ApJL 896, L39',
    'Past: Bailer-Jones et al. 2020, A&A 634, A14',
  ],
  'atlas-3i': [
    'Path: JPL Small-Body Database and Horizons, solution 55',
    'Discovery: CBET 5578, and Seligman et al. 2025, ApJL 989, L36',
    'Older pictures: Feinstein, Noonan & Seligman 2025, arXiv:2507.21967, and the ATLAS team 2025, arXiv:2509.05562',
    'Brightness: arXiv:2511.20810',
    'Dust towards the Sun, and how it became a tail: Jewitt et al. 2025, arXiv:2508.02934, and Jewitt & Luu 2025, arXiv:2510.18769',
    'Gas: Cordiner et al. 2025, ApJL 991, L43',
    'From Mars: ESA, 7 October 2025, and NASA, View interstellar comet 3I/ATLAS through NASA’s multiple lenses',
    'Behind the Sun: Zhang & Battams 2025, arXiv:2510.25035',
    'From Jupiter: Hill sphere, arXiv:2511.16247',
    'Tail and water: ESA and DLR on Juice, 2026, and the Virtual Telescope Project, 11 November 2025',
    'Methanol: Roth et al. 2026, arXiv:2511.20845, and ALMA',
    'Heavy water: Cordiner et al. 2026, Nature, arXiv:2603.06911',
    'Nucleus: Hui et al. 2026, ApJL 999, L37, and Bolin & Delbo 2026, MNRAS 553, stag2142. Smaller, from its push: Forbes & Butler 2026, RNAAS, arXiv:2512.18341',
    'Turning: Santana-Ros et al. 2025, arXiv:2508.00808',
    'Age: Taylor & Seligman 2025, arXiv:2507.08111, Hopkins et al. 2025, ApJL 990, L30, and Cordiner et al. 2026, Nature',
    'Radio: Jacobson-Bell et al. 2025, arXiv:2512.19763',
    'Not a spaceship, and twelve NASA craft and telescopes: NASA, 19 November 2025',
  ],
};

/** How many more there may be. */
export const OTHERS_SOURCES: readonly string[] = [
  'How many there are: Jewitt & Seligman 2023, Annual Review of Astronomy and Astrophysics 61, 197',
  'New finds: Dorsey et al. 2025, arXiv:2502.16741, and Rubin Observatory, 30 June 2026',
  'No fourth one: JPL Small-Body Database, read on 23 December 2026',
];
