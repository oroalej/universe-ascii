import type { BodyDefinition } from '@/core/bodies/types.ts';
import { JUPITER_ANGLES } from '@/core/bodies/catalog/angles.ts';
import { ellipsoid, periodic, SOURCE, sphere } from '@/core/bodies/catalog/helpers.ts';

const SOURCES = [
  SOURCE.gm,
  SOURCE.satellitePhysical,
  SOURCE.rotation,
  SOURCE.albedo,
  SOURCE.factSheet,
] as const;

export const jupiterMoons: readonly BodyDefinition[] = [
  {
    id: 'io',
    naifId: 501,
    name: 'Io',
    kind: 'moon',
    parent: 'jupiter',
    gm: 5959.915466180539,
    radius: ellipsoid(1829.4, 1819.4, 1815.7, 1821.49),
    rotation: {
      model: 'iau',
      poleRa: [268.05, -0.009],
      poleDec: [64.5, 0.003],
      w: [200.39, 203.4889538, 0],
      periodic: periodic(JUPITER_ANGLES, {
        ra: [0, 0, 0.094, 0.024],
        dec: [0, 0, 0.04, 0.011],
        w: [0, 0, -0.085, -0.022],
      }),
    },
    albedo: 0.62,
    temperatureK: 118,
    summary: 'The most volcanically active body known, heated by tides raised by Jupiter.',
    appearance: {
      color: [0.85, 0.77, 0.42],
      texture: 'io.webp',
      note: 'The map joins pictures from Voyager and Galileo, taken between 1979 and 1999, so the lava is not that of this date. To the eye the colours are paler. Within 5 degrees of the poles the ground was never photographed and is filled in.',
    },
    sources: [
      ...SOURCES,
      SOURCE.satelliteShape,
      'Hot spots: de Kleer et al. 2019, AJ 158, 29',
      'Plumes: McEwen et al. 1998, Icarus 135, 181; Geissler et al. 2004, Icarus 169, 29; Spencer et al. 2007, Science 318, 240',
    ],
  },
  {
    id: 'europa',
    naifId: 502,
    name: 'Europa',
    kind: 'moon',
    parent: 'jupiter',
    gm: 3202.712099607295,
    radius: ellipsoid(1562.6, 1560.3, 1559.5, 1560.8),
    rotation: {
      model: 'iau',
      poleRa: [268.08, -0.009],
      poleDec: [64.51, 0.003],
      w: [36.022, 101.3747235, 0],
      periodic: periodic(JUPITER_ANGLES, {
        ra: [0, 0, 0, 1.086, 0.06, 0.015, 0.009],
        dec: [0, 0, 0, 0.468, 0.026, 0.007, 0.002],
        w: [0, 0, 0, -0.98, -0.054, -0.014, -0.008],
      }),
    },
    albedo: 0.68,
    temperatureK: 103,
    summary: 'Europa has a cracked ice shell that very probably covers a salty ocean.',
    appearance: {
      color: [0.8, 0.74, 0.64],
      texture: 'europa.webp',
      note: 'The map joins pictures from Voyager and Galileo. Where it changes abruptly, one was taken under a lower Sun or from further away. The south pole was never photographed and is left plain.',
    },
    sources: [...SOURCES, SOURCE.satelliteShape],
  },
  {
    id: 'ganymede',
    naifId: 503,
    name: 'Ganymede',
    kind: 'moon',
    parent: 'jupiter',
    gm: 9887.832752719638,
    radius: sphere(2631.2),
    rotation: {
      model: 'iau',
      poleRa: [268.2, -0.009],
      poleDec: [64.57, 0.003],
      w: [44.064, 50.3176081, 0],
      periodic: periodic(JUPITER_ANGLES, {
        ra: [0, 0, 0, -0.037, 0.431, 0.091],
        dec: [0, 0, 0, -0.016, 0.186, 0.039],
        w: [0, 0, 0, 0.033, -0.389, -0.082],
      }),
    },
    albedo: 0.44,
    temperatureK: 113,
    summary:
      'The largest moon in the solar system, wider than Mercury, and the only one known to make its own magnetic field.',
    appearance: { color: [0.58, 0.53, 0.47], texture: 'ganymede.webp' },
    sources: SOURCES,
  },
  {
    id: 'callisto',
    naifId: 504,
    name: 'Callisto',
    kind: 'moon',
    parent: 'jupiter',
    gm: 7179.283402579837,
    radius: sphere(2410.3),
    rotation: {
      model: 'iau',
      poleRa: [268.72, -0.009],
      poleDec: [64.83, 0.003],
      w: [259.51, 21.5710715, 0],
      periodic: periodic(JUPITER_ANGLES, {
        ra: [0, 0, 0, 0, -0.068, 0.59, 0, 0.01],
        dec: [0, 0, 0, 0, -0.029, 0.254, 0, -0.004],
        w: [0, 0, 0, 0, 0.061, -0.533, 0, -0.009],
      }),
    },
    albedo: 0.19,
    temperatureK: 118,
    summary:
      'Callisto is covered almost edge to edge with impact craters, on one of the oldest surfaces known.',
    appearance: { color: [0.41, 0.36, 0.31], texture: 'callisto.webp' },
    sources: SOURCES,
  },
];
