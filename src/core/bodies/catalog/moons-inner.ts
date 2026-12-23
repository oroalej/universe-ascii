import type { BodyDefinition } from '@/core/bodies/types.ts';
import { DEIMOS_ANGLES, MOON_ANGLES, PHOBOS_ANGLES } from '@/core/bodies/catalog/angles.ts';
import { ellipsoid, periodic, SOURCE, sphere } from '@/core/bodies/catalog/helpers.ts';

const MARS_MOON_SOURCES = [
  SOURCE.gm,
  SOURCE.satellitePhysical,
  SOURCE.satelliteShape,
  SOURCE.rotation,
  SOURCE.albedo,
] as const;

/** Moons of Earth and Mars. */
export const innerMoons: readonly BodyDefinition[] = [
  {
    id: 'moon',
    naifId: 301,
    name: 'Moon',
    kind: 'moon',
    parent: 'earth',
    gm: 4902.80011845755,
    radius: sphere(1737.4),
    // Mean Earth / rotation axis frame, good to about 150 m on the surface.
    rotation: {
      model: 'iau',
      poleRa: [269.9949, 0.0031],
      poleDec: [66.5392, 0.013],
      w: [38.3213, 13.17635815, -1.4e-12],
      periodic: periodic(MOON_ANGLES, {
        ra: [-3.8787, -0.1204, 0.07, -0.0172, 0, 0.0072, 0, 0, 0, -0.0052, 0, 0, 0.0043],
        dec: [1.5419, 0.0239, -0.0278, 0.0068, 0, -0.0029, 0.0009, 0, 0, 0.0008, 0, 0, -0.0009],
        w: [
          3.561, 0.1208, -0.0642, 0.0158, 0.0252, -0.0066, -0.0047, -0.0046, 0.0028, 0.0052, 0.004,
          0.0019, -0.0044,
        ],
      }),
    },
    albedo: 0.12,
    temperatureK: 253,
    summary: 'The Moon keeps one face towards Earth and drifts away by about 3.8 cm each year.',
    appearance: {
      color: [0.57, 0.56, 0.54],
      texture: 'moon.webp',
      reliefTexture: 'moon-relief.webp',
      // Eagle, the lander of Apollo 11, as measured by the Lunar Reconnaissance Orbiter.
      site: { latitude: 0.67416, longitude: 23.47314 },
      hills: 'starship-moon',
    },
    sources: [
      SOURCE.gm,
      SOURCE.satellitePhysical,
      SOURCE.rotation,
      SOURCE.albedo,
      SOURCE.factSheet,
      'Ground at the south pole: a model. Places and widths of its craters: IAU Gazetteer of Planetary Nomenclature; Shackleton: Zuber et al. 2012 (NTRS 20120009640); slopes: Tye et al. 2015 (NTRS 20150006822) and Rosenburg et al. 2011; usual shape and number of craters: Pike 1977 and Gault 1970; height of the ridge: Boazman et al. 2022, Planet. Sci. J. 3, 275. Hills and small craters are made up',
    ],
  },
  {
    id: 'phobos',
    naifId: 401,
    name: 'Phobos',
    kind: 'moon',
    parent: 'mars',
    gm: 7.087546066894452e-4,
    radius: ellipsoid(13, 11.4, 9.1, 11.08),
    rotation: {
      model: 'iau',
      poleRa: [317.67071657, -0.10844326],
      poleDec: [52.88627266, -0.06134706],
      w: [35.1877444, 1128.84475928, 9.536137031212154e-9],
      periodic: periodic(PHOBOS_ANGLES, {
        ra: [-1.78428399, 0.02212824, -0.01028251, -0.00475595],
        dec: [-1.07516537, 0.00668626, -0.0064874, 0.00281576],
        w: [1.42421769, -0.02273783, 0.00410711, 0.00631964, -1.143],
      }),
    },
    albedo: 0.07,
    temperatureK: null,
    summary: 'Phobos circles Mars three times a day and is slowly spiralling inwards.',
    appearance: { color: [0.42, 0.38, 0.35], texture: 'phobos.webp' },
    sources: MARS_MOON_SOURCES,
  },
  {
    id: 'deimos',
    naifId: 402,
    name: 'Deimos',
    kind: 'moon',
    parent: 'mars',
    gm: 9.615569648120313e-5,
    radius: ellipsoid(7.8, 6, 5.1, 6.2),
    rotation: {
      model: 'iau',
      poleRa: [316.65705808, -0.10518014],
      poleDec: [53.50992033, -0.05979094],
      w: [79.39932954, 285.16188899, 0],
      periodic: periodic(DEIMOS_ANGLES, {
        ra: [3.09217726, 0.22980637, 0.06418655, 0.02533537, 0.00778695],
        dec: [1.83936004, 0.1432532, 0.01911409, -0.0148259, 0.0019243],
        w: [-2.73954829, -0.39968606, -0.06563259, -0.0291294, 0.0169916],
      }),
    },
    albedo: 0.08,
    temperatureK: null,
    summary:
      'The smaller moon of Mars, about 12 km across, with craters partly buried under loose dust.',
    appearance: { color: [0.55, 0.49, 0.43], texture: 'deimos.webp' },
    sources: MARS_MOON_SOURCES,
  },
];
