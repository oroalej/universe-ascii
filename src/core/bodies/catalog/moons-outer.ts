import type { BodyDefinition } from '@/core/bodies/types.ts';
import { PROTEUS_ANGLES, TRITON_ANGLES } from '@/core/bodies/catalog/angles.ts';
import { ellipsoid, fixedPole, periodic, SOURCE, sphere } from '@/core/bodies/catalog/helpers.ts';

/** Moons of Neptune and Pluto. */
export const outerMoons: readonly BodyDefinition[] = [
  {
    id: 'proteus',
    naifId: 808,
    name: 'Proteus',
    kind: 'moon',
    parent: 'neptune',
    gm: 2.583422379120727,
    radius: ellipsoid(218, 208, 201, 208),
    rotation: {
      model: 'iau',
      poleRa: [299.27, 0],
      poleDec: [42.91, 0],
      w: [93.38, 320.7654228, 0],
      periodic: periodic(PROTEUS_ANGLES, {
        ra: [0.7, -0.05],
        dec: [-0.51, -0.04],
        w: [-0.48, 0.04],
      }),
    },
    albedo: 0.1,
    temperatureK: null,
    summary:
      'A dark, irregular moon found in Voyager 2 images in 1989, close to the largest a body can be without becoming round.',
    appearance: { color: [0.36, 0.35, 0.34], pattern: 'cratered' },
    sources: [
      SOURCE.gm,
      'GM is uncertain by about 94 percent (JPL SSD)',
      SOURCE.satellitePhysical,
      SOURCE.satelliteShape,
      SOURCE.rotation,
      SOURCE.albedo,
    ],
  },
  {
    id: 'triton',
    naifId: 801,
    name: 'Triton',
    kind: 'moon',
    parent: 'neptune',
    gm: 1428.495462910464,
    radius: sphere(1352.6),
    rotation: {
      model: 'iau',
      poleRa: [299.36, 0],
      poleDec: [41.17, 0],
      w: [296.53, -61.2572637, 0],
      periodic: periodic(TRITON_ANGLES, {
        ra: [-32.35, -6.28, -2.08, -0.74, -0.28, -0.11, -0.07, -0.02, -0.01],
        dec: [22.55, 2.1, 0.55, 0.16, 0.05, 0.02, 0.01],
        w: [22.25, 6.73, 2.05, 0.74, 0.28, 0.11, 0.05, 0.02, 0.01],
      }),
    },
    albedo: 0.72,
    temperatureK: 38,
    summary:
      'Triton orbits Neptune backwards, which suggests it was captured from the Kuiper belt.',
    appearance: { color: [0.8, 0.72, 0.68], texture: 'triton.webp' },
    sources: [
      SOURCE.gm,
      SOURCE.satellitePhysical,
      SOURCE.rotation,
      SOURCE.albedo,
      'Temperature: Voyager 2, 38 K (Conrath et al. 1989)',
      'Geysers: Soderblom et al. 1990, Science 250, 410; Hofgartner et al. 2022, Icarus 375, 114835; Zhang 2024, arXiv 2410.04595',
    ],
  },
  {
    id: 'nereid',
    naifId: 802,
    name: 'Nereid',
    kind: 'moon',
    parent: 'neptune',
    gm: null,
    radius: sphere(170),
    // The period is known (11.594 h) but the direction of the axis is not.
    rotation: null,
    albedo: 0.25,
    temperatureK: null,
    summary:
      'Nereid follows a very stretched orbit that takes it from 1.4 to 9.7 million km from Neptune.',
    appearance: { color: [0.5, 0.5, 0.5], pattern: 'cratered' },
    sources: [
      SOURCE.satellitePhysical,
      'Albedo, rotation period: Kiss et al. 2016 (Kepler K2, Herschel)',
      'Pole and mass not measured',
    ],
  },
  {
    id: 'charon',
    naifId: 901,
    name: 'Charon',
    kind: 'moon',
    parent: 'pluto',
    gm: 105.8799888601881,
    radius: sphere(606),
    rotation: fixedPole(132.993, -6.163, 122.695, 56.3625225),
    albedo: 0.42,
    temperatureK: null,
    summary: 'Charon is half as wide as Pluto, and the two always show each other the same face.',
    appearance: { color: [0.55, 0.52, 0.5], texture: 'charon.webp' },
    sources: [SOURCE.gm, SOURCE.satellitePhysical, SOURCE.rotation, SOURCE.albedo],
  },
];
