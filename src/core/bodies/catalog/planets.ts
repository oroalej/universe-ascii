import type { BodyDefinition } from '@/core/bodies/types.ts';
import { fixedPole, periodic, SOURCE } from '@/core/bodies/catalog/helpers.ts';
import {
  JUPITER_POLE_ANGLES,
  MARS_ANGLES,
  MERCURY_ANGLES,
  NEPTUNE_ANGLES,
} from '@/core/bodies/catalog/angles.ts';

const COMMON_SOURCES = [
  SOURCE.gm,
  SOURCE.planetPhysical,
  SOURCE.rotation,
  SOURCE.factSheet,
] as const;

/** `gm` is the planet alone; moons carry their own. */
export const planets: readonly BodyDefinition[] = [
  {
    id: 'mercury',
    naifId: 199,
    name: 'Mercury',
    kind: 'planet',
    parent: 'sun',
    gm: 22031.868551400003,
    radius: { equatorial: 2440.53, polar: 2438.26, mean: 2439.4 },
    rotation: {
      model: 'iau',
      poleRa: [281.0103, -0.0328],
      poleDec: [61.4155, -0.0049],
      w: [329.5988, 6.1385108, 0],
      periodic: periodic(MERCURY_ANGLES, {
        w: [0.01067257, -0.00112309, -0.0001104, -0.00002539, -0.00000571],
      }),
    },
    albedo: 0.106,
    temperatureK: 440,
    summary: 'Mercury turns exactly three times on its axis for every two trips around the Sun.',
    appearance: {
      color: [0.55, 0.52, 0.49],
      texture: 'mercury.webp',
      reliefTexture: 'mercury-relief.webp',
    },
    sources: [
      ...COMMON_SOURCES,
      'Magnetic field: Anderson et al. 2012, JGR 117, E00L12 (MESSENGER)',
      'Its edge and bow shock: Winslow et al. 2013, JGR 118, 2213; Nevsky et al. 2024, Universe 10, 40 (MESSENGER)',
      'Waves on its edge: Sundberg et al. 2012, JGR 117, A04216 (MESSENGER)',
    ],
  },
  {
    id: 'venus',
    naifId: 299,
    name: 'Venus',
    kind: 'planet',
    parent: 'sun',
    gm: 324858.592,
    radius: { equatorial: 6051.8, polar: 6051.8, mean: 6051.8 },
    rotation: fixedPole(272.76, 67.16, 160.2, -1.4813688),
    albedo: 0.65,
    temperatureK: 737,
    summary: 'Venus spins backwards, and one rotation takes longer than its year.',
    appearance: {
      color: [0.91, 0.82, 0.62],
      texture: 'venus.webp',
      note: 'Drawn as radar sees the ground, in false colour. To the eye, Venus is covered in pale clouds.',
      atmosphere: { color: [0.96, 0.87, 0.66], height: 90 },
    },
    sources: [
      ...COMMON_SOURCES,
      'No magnetic field, bow shock: Zhang et al. 2007, Nature 450, 654 (Venus Express)',
      'Bow shock in quiet and active years: Russell et al. 1988, JGR 93, 5461 (Pioneer Venus)',
    ],
  },
  {
    id: 'earth',
    naifId: 399,
    name: 'Earth',
    kind: 'planet',
    parent: 'sun',
    gm: 398600.43550702266,
    radius: { equatorial: 6378.1366, polar: 6356.7519, mean: 6371.0084 },
    rotation: { model: 'earth' },
    albedo: 0.367,
    temperatureK: 288,
    summary:
      'The only world known to have stable liquid water on its surface, and the only one known to host life.',
    appearance: {
      color: [0.27, 0.45, 0.7],
      texture: 'earth.webp',
      reliefTexture: 'earth-relief.webp',
      nightTexture: 'earth-night.webp',
      cloudTexture: 'earth-clouds.webp',
      note: 'The clouds are from one satellite picture, not the weather on this date. The city lights are from NASA’s map of 2016, and are left out before 1882, when the first power stations for street lighting opened.',
      atmosphere: { color: [0.42, 0.65, 1], height: 100 },
    },
    sources: [
      SOURCE.gm,
      SOURCE.planetPhysical,
      'Rotation: IAU 2006 precession, IAU 2000B nutation (largest terms), Earth rotation angle',
      SOURCE.factSheet,
      'Edge of the magnetic field: Shue et al. 1998, JGR 103, 17691',
      'Solar wind hour by hour: OMNI 2, King & Papitashvili 2005, JGR 110, A02104 (NASA)',
      'Waves on that edge: Hasegawa 2012, arXiv 2409.05262, Owen et al. 2004, Ann. Geophys. 22, 971, and Kavosi & Raeder 2015, Nature Communications 6, 7019',
      'Turning with the wind: Sergeev et al. 2008, Ann. Geophys. 26, 2395',
      'Bow shock: Farris & Russell 1994, JGR 99, 17681',
      'Ring of auroras: Starkov 1994, as written out by Sigernes et al. 2011, J. Space Weather Space Clim. 1, A03; reach in storms: NOAA Space Weather Prediction Center',
      'Colours and heights of auroras: US National Park Service, The Colors of the Aurora',
      'Magnetic coordinates: AACGM-v2 (Shepherd 2014, JGR 119, 7501), fields IGRF-14 and gufm1',
      'Magnetic activity Kp: GFZ Potsdam (Matzka et al. 2021, doi 10.1029/2020SW002641), via CelesTrak',
      'Meteor showers: International Meteor Organization, 2027 Meteor Shower Calendar',
      'Orbits of the dust: Jenniskens et al. 2016, Icarus 266, 331; parents: JPL, Meteor Streams',
      'Rise and fall of the rates: Jenniskens 1994, A&A 287, 990; per area: Koschack & Rendtel 1990',
      'Magnetic field: IGRF-14, and gufm1 before 1900 (Jackson et al. 2000, Phil. Trans. 358, 957)',
    ],
  },
  {
    id: 'mars',
    naifId: 499,
    name: 'Mars',
    kind: 'planet',
    parent: 'sun',
    gm: 42828.37362069909,
    radius: { equatorial: 3396.19, polar: 3376.2, mean: 3389.5 },
    rotation: {
      model: 'iau',
      poleRa: [317.269202, -0.10927547],
      poleDec: [54.432516, -0.05827105],
      w: [176.049863, 350.891982443297, 0],
      periodic: [
        ...periodic(MARS_ANGLES.ra, { ra: [0.000068, 0.000238, 0.000052, 0.000009, 0.419057] }),
        ...periodic(MARS_ANGLES.dec, { dec: [0.000051, 0.000141, 0.000031, 0.000005, 1.591274] }),
        ...periodic(MARS_ANGLES.w, {
          w: [0.000145, 0.000157, 0.00004, 0.000001, 0.000001, 0.584542],
        }),
      ],
    },
    albedo: 0.15,
    temperatureK: 214,
    summary:
      'A cold desert planet with the tallest known volcano on any planet, Olympus Mons, about 22 km high.',
    appearance: {
      color: [0.76, 0.42, 0.26],
      texture: 'mars.webp',
      reliefTexture: 'mars-relief.webp',
      atmosphere: { color: [0.85, 0.62, 0.47], height: 60 },
    },
    sources: [
      ...COMMON_SOURCES,
      'Bow shock and barrier: Vignes et al. 2000, GRL 27, 49 (Mars Global Surveyor)',
      'Magnetised ground: Connerney et al. 2001, GRL 28, 4015, and NASA/JPL PIA02819',
    ],
  },
  {
    id: 'jupiter',
    naifId: 599,
    name: 'Jupiter',
    kind: 'planet',
    parent: 'sun',
    gm: 126686531.9003704,
    radius: { equatorial: 71492, polar: 66854, mean: 69911 },
    // System III, the rotation of the magnetic field. Cloud features drift against it.
    rotation: {
      model: 'iau',
      poleRa: [268.056595, -0.006499],
      poleDec: [64.495303, 0.002413],
      w: [284.95, 870.536, 0],
      periodic: periodic(JUPITER_POLE_ANGLES, {
        ra: [0.000117, 0.000938, 0.001432, 0.00003, 0.00215],
        dec: [0.00005, 0.000404, 0.000617, -0.000013, 0.000926],
      }),
    },
    albedo: 0.52,
    temperatureK: 165,
    summary:
      'Jupiter has more than twice the mass of all the other planets combined and turns once in under ten hours.',
    appearance: {
      color: [0.79, 0.69, 0.57],
      texture: 'jupiter.webp',
      atmosphere: { color: [0.86, 0.77, 0.64], height: 300 },
    },
    sources: [
      ...COMMON_SOURCES,
      'Magnetic field: JRM33, Connerney et al. 2022, JGR 127, e2021JE007055 (Juno)',
      'Its edge: Huddleston et al. 1998, JGR 103, 20075; Joy et al. 2002, in Ebert et al. 2014, Frontiers 1, 4',
    ],
  },
  {
    id: 'saturn',
    naifId: 699,
    name: 'Saturn',
    kind: 'planet',
    parent: 'sun',
    gm: 37931206.23436167,
    radius: { equatorial: 60268, polar: 54364, mean: 58232 },
    // System III (Voyager radio period).
    rotation: {
      model: 'iau',
      poleRa: [40.589, -0.036],
      poleDec: [83.537, -0.004],
      w: [38.9, 810.7939024, 0],
    },
    albedo: 0.47,
    temperatureK: 134,
    summary:
      'Saturn is less dense than water on average, and its bright rings are mostly water ice.',
    appearance: {
      color: [0.88, 0.79, 0.6],
      texture: 'saturn.webp',
      // The span of the texture strip, from the C ring's inner part to just beyond the A ring.
      rings: {
        innerRadius: 74_794,
        outerRadius: 137_035,
        texture: 'saturn-rings.webp',
        color: [0.85, 0.77, 0.63],
        opacity: 0.9,
      },
      atmosphere: { color: [0.92, 0.84, 0.66], height: 400 },
    },
    sources: [
      ...COMMON_SOURCES,
      'Ring edges: NASA NSSDCA Saturnian rings fact sheet',
      'Magnetic field: Cassini 11+, Cao et al. 2020, Icarus 344, 113541',
      'Its edge: Kanani et al. 2010, JGR 115, A06207; Clarke et al. 2006, GRL 33, L23104 (Cassini)',
      'Waves on its edge: Masters et al. 2012, PSS 65, 109 (Cassini)',
    ],
  },
  {
    id: 'uranus',
    naifId: 799,
    name: 'Uranus',
    kind: 'planet',
    parent: 'sun',
    gm: 5793951.256527211,
    radius: { equatorial: 25559, polar: 24973, mean: 25362 },
    rotation: fixedPole(257.311, -15.175, 203.81, -501.1600928),
    albedo: 0.51,
    temperatureK: 76,
    summary:
      'Uranus is tipped on its side, so each pole has about 42 years of sunlight followed by 42 years of darkness.',
    appearance: {
      color: [0.67, 0.84, 0.87],
      texture: 'uranus.webp',
      // Only the epsilon ring, the brightest; its width varies from 20 to 96 km.
      rings: { innerRadius: 51_100, outerRadius: 51_200, color: [0.42, 0.42, 0.44], opacity: 0.35 },
      atmosphere: { color: [0.72, 0.89, 0.93], height: 250 },
    },
    sources: [
      ...COMMON_SOURCES,
      'Epsilon ring: NASA NSSDCA Uranian rings fact sheet',
      'Magnetic field: Q3, Connerney et al. 1987, JGR 92, 15329 (Voyager 2)',
      'Its edge: Jasinski et al. 2025, Nature Astronomy 9, 66 (Voyager 2)',
      'Bow shock: Voyager 2, listed in Treumann & Jaroschek 2008, arXiv 0808.1701',
    ],
  },
  {
    id: 'neptune',
    naifId: 899,
    name: 'Neptune',
    kind: 'planet',
    parent: 'sun',
    gm: 6835103.145462294,
    radius: { equatorial: 24764, polar: 24341, mean: 24622 },
    // Period of 15.966 h from cloud tracking (Karkoschka 2011), which WGCCRE 2015
    // adopts in place of the older 16.11 h radio period (System III).
    rotation: {
      model: 'iau',
      poleRa: [299.36, 0],
      poleDec: [43.46, 0],
      w: [249.978, 541.1397757, 0],
      periodic: periodic(NEPTUNE_ANGLES, { ra: [0.7], dec: [-0.51], w: [-0.48] }),
    },
    albedo: 0.41,
    temperatureK: 72,
    summary:
      'Neptune was found in 1846 close to where calculations from the motion of Uranus said it should be.',
    appearance: {
      color: [0.48, 0.66, 0.85],
      texture: 'neptune.webp',
      atmosphere: { color: [0.55, 0.74, 0.95], height: 250 },
    },
    sources: [
      ...COMMON_SOURCES,
      'Magnetic field: O8, Connerney et al. 1991, JGR 96, 19023 (Voyager 2)',
      'Its edge and bow shock: Voyager 2, listed in Treumann & Jaroschek 2008, arXiv 0808.1701; Cairns et al. 1991',
    ],
  },
];
