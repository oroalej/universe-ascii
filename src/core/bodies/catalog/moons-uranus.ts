import type { BodyDefinition, IauRotation } from '@/core/bodies/types.ts';
import { URANUS_ANGLES } from '@/core/bodies/catalog/angles.ts';
import { ellipsoid, periodic, SOURCE, sphere } from '@/core/bodies/catalog/helpers.ts';

const SOURCES = [SOURCE.gm, SOURCE.satellitePhysical, SOURCE.rotation, SOURCE.albedo] as const;

/** All five spin backwards like Uranus itself, hence the negative rates. */
const rotation = (
  poleDec: number,
  w0: number,
  degreesPerDay: number,
  amplitudes: Parameters<typeof periodic>[1],
): IauRotation => ({
  model: 'iau',
  poleRa: [257.43, 0],
  poleDec: [poleDec, 0],
  w: [w0, degreesPerDay, 0],
  periodic: periodic(URANUS_ANGLES, amplitudes),
});

export const uranusMoons: readonly BodyDefinition[] = [
  {
    id: 'miranda',
    naifId: 705,
    name: 'Miranda',
    kind: 'moon',
    parent: 'uranus',
    gm: 4.3195168992321,
    radius: ellipsoid(240.4, 234.2, 232.9, 235.8),
    rotation: rotation(-15.08, 30.7, -254.6906892, {
      ra: [4.41, 0, 0, 0, 0, 0, -0.04],
      dec: [4.25, 0, 0, 0, 0, 0, -0.02],
      w: [1.15, -1.27, 0, 0, 0, 0, -0.09, 0.15],
    }),
    albedo: 0.32,
    temperatureK: null,
    summary: 'Miranda has a patchwork surface with Verona Rupes, a cliff many kilometres high.',
    appearance: { color: [0.64, 0.64, 0.64], texture: 'miranda.webp' },
    sources: [...SOURCES, SOURCE.satelliteShape],
  },
  {
    id: 'ariel',
    naifId: 701,
    name: 'Ariel',
    kind: 'moon',
    parent: 'uranus',
    gm: 83.46344431770477,
    radius: ellipsoid(581.1, 577.9, 577.7, 578.9),
    rotation: rotation(-15.1, 156.22, -142.8356681, {
      ra: [0, 0, 0.29],
      dec: [0, 0, 0.28],
      w: [0, 0.05, 0.08],
    }),
    albedo: 0.39,
    temperatureK: null,
    summary: 'The brightest of the large moons of Uranus, cut by long rift valleys.',
    appearance: { color: [0.68, 0.66, 0.64], texture: 'ariel.webp' },
    sources: [...SOURCES, SOURCE.satelliteShape],
  },
  {
    id: 'umbriel',
    naifId: 702,
    name: 'Umbriel',
    kind: 'moon',
    parent: 'uranus',
    gm: 85.09338094489388,
    radius: sphere(584.7),
    rotation: rotation(-15.1, 108.05, -86.8688923, {
      ra: [0, 0, 0, 0.21],
      dec: [0, 0, 0, 0.2],
      w: [0, -0.09, 0, 0.06],
    }),
    albedo: 0.21,
    temperatureK: null,
    summary:
      'The darkest of the large moons of Uranus, with an unexplained bright ring on the floor of Wunda crater.',
    appearance: { color: [0.42, 0.42, 0.42], texture: 'umbriel.webp' },
    sources: SOURCES,
  },
  {
    id: 'titania',
    naifId: 703,
    name: 'Titania',
    kind: 'moon',
    parent: 'uranus',
    gm: 226.9437003741248,
    radius: sphere(788.9),
    rotation: rotation(-15.1, 77.74, -41.3514316, {
      ra: [0, 0, 0, 0, 0.29],
      dec: [0, 0, 0, 0, 0.28],
      w: [0, 0, 0, 0, 0.08],
    }),
    albedo: 0.27,
    temperatureK: null,
    summary:
      'The largest moon of Uranus, crossed by canyons that opened as its interior froze and expanded.',
    appearance: { color: [0.57, 0.54, 0.51], texture: 'titania.webp' },
    sources: SOURCES,
  },
  {
    id: 'oberon',
    naifId: 704,
    name: 'Oberon',
    kind: 'moon',
    parent: 'uranus',
    gm: 205.3234302535623,
    radius: sphere(761.4),
    rotation: rotation(-15.1, 6.77, -26.7394932, {
      ra: [0, 0, 0, 0, 0, 0.16],
      dec: [0, 0, 0, 0, 0, 0.16],
      w: [0, 0, 0, 0, 0, 0.04],
    }),
    albedo: 0.23,
    temperatureK: null,
    summary: 'The outermost large moon of Uranus, with dark material on the floors of its craters.',
    appearance: { color: [0.52, 0.48, 0.45], texture: 'oberon.webp' },
    sources: SOURCES,
  },
];
