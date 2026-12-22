import type { BodyDefinition } from '@/core/bodies/types.ts';
import {
  ellipsoid,
  fixedPole,
  fromPeriodHours,
  SOURCE,
  sphere,
} from '@/core/bodies/catalog/helpers.ts';
import { G_KM3_KG_S2 } from '@/core/constants.ts';

const ARBITRARY_MERIDIAN = 'No prime meridian is defined, so W at J2000.0 is set to 0 arbitrarily';

/**
 * Rotation is given only where a pole has been measured. Where a mass rather
 * than GM is published, GM is computed from it.
 */
export const dwarfPlanets: readonly BodyDefinition[] = [
  {
    id: 'pluto',
    naifId: 999,
    name: 'Pluto',
    kind: 'dwarf-planet',
    parent: 'sun',
    gm: 869.6138177608748,
    radius: sphere(1188.3),
    rotation: fixedPole(132.993, -6.163, 302.695, 56.3625225),
    albedo: 0.52,
    temperatureK: 38,
    summary:
      'Pluto has a heart-shaped plain of nitrogen ice about 1,000 km wide, seen up close by New Horizons in 2015.',
    appearance: {
      color: [0.79, 0.68, 0.56],
      texture: 'pluto.webp',
      note: 'The far south is left plain. It was in its long polar night when New Horizons flew past in 2015, and nobody has seen it up close. The blurred side was only photographed from further away.',
    },
    sources: [
      SOURCE.gm,
      'Radius: JPL SSD planetary physical parameters',
      SOURCE.rotation,
      SOURCE.albedo,
      'Temperature: black-body value of 37.5 K, NASA NSSDCA fact sheet',
    ],
  },
  {
    id: 'ceres',
    naifId: 2000001,
    name: 'Ceres',
    kind: 'dwarf-planet',
    parent: 'sun',
    gm: 62.62888864440993,
    radius: ellipsoid(482.2, 482.1, 445.9, 469.7),
    rotation: fixedPole(291.418, 66.764, 170.65, 952.1532),
    albedo: 0.09,
    temperatureK: null,
    summary:
      'The largest object in the asteroid belt, with bright salt deposits in Occator crater.',
    appearance: { color: [0.44, 0.42, 0.4], texture: 'ceres.webp' },
    sources: [SOURCE.gm, SOURCE.sbdb, SOURCE.rotation],
  },
  {
    id: 'eris',
    naifId: 2136199,
    name: 'Eris',
    kind: 'dwarf-planet',
    parent: 'sun',
    gm: 1099,
    radius: sphere(1163),
    // Rotation is locked to its moon Dysnomia, so the pole and period are those of the orbit.
    rotation: fixedPole(36.17, 44.51, 0, 360 / 15.785899),
    albedo: 0.96,
    temperatureK: null,
    summary:
      'Slightly smaller than Pluto but more massive, Eris prompted the 2006 definition of a planet.',
    appearance: { color: [0.92, 0.91, 0.89], pattern: 'smooth' },
    sources: [
      'GM (includes the moon Dysnomia), Dysnomia orbit pole and period: Holler et al. 2021',
      'Radius, albedo: Sicardy et al. 2011',
      'Synchronous rotation: Szakats et al. 2023; the pole is assumed to match the orbit of Dysnomia',
      ARBITRARY_MERIDIAN,
    ],
  },
  {
    id: 'haumea',
    naifId: 2136108,
    name: 'Haumea',
    kind: 'dwarf-planet',
    parent: 'sun',
    gm: G_KM3_KG_S2 * 4.006e21,
    radius: ellipsoid(1161, 852, 513),
    rotation: fixedPole(285.1, -10.6, 0, fromPeriodHours(3.915341)),
    albedo: 0.51,
    temperatureK: null,
    summary:
      'Haumea spins once every 3.9 hours, which has stretched it into an elongated shape, and it has a ring.',
    appearance: {
      color: [0.85, 0.85, 0.86],
      pattern: 'smooth',
      rings: { innerRadius: 2252, outerRadius: 2322, color: [0.6, 0.6, 0.6], opacity: 0.5 },
    },
    sources: [
      'Mass 4.006e21 kg: Ragozzine & Brown 2009',
      'Shape, pole, period, albedo, ring: Ortiz et al. 2017',
      'Approximation: the real shape is triaxial (1161 x 852 x 513 km), drawn here as a spheroid',
      ARBITRARY_MERIDIAN,
    ],
  },
  {
    id: 'makemake',
    naifId: 2136472,
    name: 'Makemake',
    kind: 'dwarf-planet',
    parent: 'sun',
    gm: G_KM3_KG_S2 * 2.69e21,
    radius: { equatorial: 717, polar: 710, mean: 715 },
    rotation: null,
    albedo: 0.82,
    temperatureK: null,
    summary: 'A bright, reddish world coated in methane ice, with one known small moon.',
    appearance: { color: [0.85, 0.7, 0.58], pattern: 'smooth' },
    sources: [
      'Mass of the system 2.69e21 kg: orbit of the moon, arXiv:2509.05880',
      'Size: Brown 2013',
      'Albedo, period of 22.83 h: Hromakina et al. 2019; the pole is not known',
    ],
  },
  {
    id: 'quaoar',
    naifId: 2050000,
    name: 'Quaoar',
    kind: 'dwarf-planet',
    parent: 'sun',
    gm: G_KM3_KG_S2 * 1.208e21,
    radius: { equatorial: 566.1, polar: 511.2, mean: 547.2 },
    rotation: fixedPole(259.82, 53.45, 0, fromPeriodHours(8.8394)),
    albedo: 0.125,
    temperatureK: null,
    summary:
      'Quaoar has rings well outside the distance where ring material was expected to clump into a moon.',
    appearance: { color: [0.62, 0.49, 0.41], pattern: 'smooth' },
    sources: [
      'Size, albedo, system mass: stellar occultations, arXiv:2607.06450',
      'Pole: that of the rings, Pereira et al. 2023',
      'Period: Ortiz et al. 2003; twice this value is also possible',
      ARBITRARY_MERIDIAN,
    ],
  },
  {
    id: 'sedna',
    naifId: 2090377,
    name: 'Sedna',
    kind: 'dwarf-planet',
    parent: 'sun',
    gm: null,
    radius: sphere(497.5),
    rotation: null,
    albedo: 0.32,
    temperatureK: null,
    summary:
      'Sedna never comes closer to the Sun than about 76 au and takes more than ten thousand years to complete an orbit.',
    appearance: { color: [0.66, 0.38, 0.28], pattern: 'smooth' },
    sources: [
      'Size, albedo: Pal et al. 2012 (Herschel)',
      'Mass and pole not measured; the period is 10.27 h (JPL Small-Body Database)',
    ],
  },
  {
    id: 'gonggong',
    naifId: 2225088,
    name: 'Gonggong',
    kind: 'dwarf-planet',
    parent: 'sun',
    gm: G_KM3_KG_S2 * 1.75e21,
    radius: sphere(615),
    rotation: null,
    albedo: 0.14,
    temperatureK: null,
    summary:
      'One of the reddest large objects known beyond Neptune, with a small moon named Xiangliu.',
    appearance: { color: [0.6, 0.34, 0.27], pattern: 'smooth' },
    sources: [
      'Size, albedo, system mass 1.75e21 kg: Kiss et al. 2019',
      'Pole not measured; the period is about 22.4 h, or twice that',
    ],
  },
];
