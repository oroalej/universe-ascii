import { GALAXY_POSITION, locateInGalaxy } from '@/app/galaxy.ts';
import type { GalaxyParts } from '@/app/galaxy.ts';
import { DEG } from '@/core/constants.ts';
import { phaseAt, placeOnOrbit, sStars } from '@/core/galaxy/sagittariusA.ts';
import { armRadius, arms, globularClusters, placeAt, warpAt } from '@/core/galaxy/structure.ts';
import { add, type Vec3 } from '@/core/math/vec3.ts';
import {
  SUN_GALACTIC_RADIUS_KPC,
  sunGalacticPath,
  turningPoints,
} from '@/core/physics/galacticOrbit.ts';

/** The Sun's path over the last two laps, newest first. */
export const SUN_PATH_MYR = 450;
export const sunPath = sunGalacticPath(-SUN_PATH_MYR, 1801);

const LIGHT_YEARS_PER_KPC = 3261.56;
export const lightYears = (kpc: number): string =>
  (Math.round((kpc * LIGHT_YEARS_PER_KPC) / 100) * 100).toLocaleString('en-US');

export interface GalaxyMark {
  id: string;
  label: string;
  part: keyof Omit<GalaxyParts, 'home'>;
  /** Only helps when seen from above, or from the side. */
  only?: 'above' | 'side';
  /** Km from the Sun on ecliptic axes. Heights on the Sun's path are drawn `height` times larger. */
  position: (tdb: number, height: number) => Vec3;
}

const { near, far } = turningPoints(sunPath);
/** Where the Sun was closest to the centre and furthest from it. */
const turns: readonly GalaxyMark[] = [far[0], near[0], far[1], near[1]].map(({ myr, radius }) => {
  const [x, y, z] = sunPath.find((point) => point.myr === myr)!.position;
  return {
    ...{ id: `galaxy-turn${Math.round(myr)}`, part: 'disc', only: 'above' },
    label: `${Math.round(-myr)} million years ago: ${lightYears(radius)} light-years out`,
    position: (_, height) => locateInGalaxy([x, y, z * height]),
  };
});

/** Where each name stands, degrees from the Sun along the rotation: clear of the Sun's own label. */
const NAMED_AT: Record<string, number> = {
  norma: -95,
  scutum: 88,
  sagittarius: -70,
  local: -999,
  perseus: 62,
};
const armMarks: readonly GalaxyMark[] = arms
  .filter(({ id }) => NAMED_AT[id] > -400)
  .map((arm) => {
    const radius = armRadius(arm, NAMED_AT[arm.id]);
    const azimuth = NAMED_AT[arm.id] * DEG;
    const place = locateInGalaxy([...placeAt(radius, azimuth), warpAt(radius, azimuth)]);
    const id = `galaxy-arm-${arm.id}`;
    return { id, label: arm.name, part: 'disc', only: 'above', position: () => place };
  });

/** The highest point of the path, where the up and down can be named. */
const crest = sunPath.reduce((a, b) => (b.position[2] > a.position[2] ? b : a)).position;

/** Star clusters that can be seen with binoculars or by eye. */
const NAMED_CLUSTERS = ['Omega Cen', '47 Tuc', 'M 13', 'M 3', 'M 5', 'M 15', 'M 2', 'M 92'];
const clusterMarks = globularClusters
  .filter(({ name }) => NAMED_CLUSTERS.includes(name))
  .map(({ name, position }): GalaxyMark => {
    const place = locateInGalaxy(position);
    const label = `${name.replace('Cen', 'Centauri').replace('Tuc', 'Tucanae')}, star cluster`;
    return {
      id: `galaxy-cluster-${name.replace(/\W/g, '')}`,
      label,
      part: 'disc',
      only: 'side',
      position: () => place,
    };
  });

/** Stars that are worth a name: the brightest, and those that come closest. */
const NAMED_STARS = ['S2', 'S29', 'S38', 'S55', 'S1', 'S14', 'S24', 'S85'];

/** Names shown in the view of the Galaxy, most important first. */
export const galaxyMarks: readonly GalaxyMark[] = [
  {
    ...{ id: 'galaxy-center', label: 'Sagittarius A*, the black hole', part: 'disc' },
    position: () => [...GALAXY_POSITION],
  },
  ...turns,
  {
    ...{ id: 'galaxy-circle', label: 'A perfect circle, to compare', part: 'disc', only: 'above' },
    position: () => locateInGalaxy([...placeAt(SUN_GALACTIC_RADIUS_KPC, -140 * DEG), 0]),
  },
  {
    ...{ id: 'galaxy-crest', label: 'The Sun’s path goes up and down', part: 'disc', only: 'side' },
    position: (_, height) => locateInGalaxy([crest[0], crest[1], crest[2] * height]),
  },
  ...armMarks,
  ...clusterMarks,
  {
    ...{ id: 'galaxy-center-close', label: 'Sagittarius A*, the black hole', part: 'stars' },
    position: () => [...GALAXY_POSITION],
  },
  ...sStars
    .filter(({ name }) => NAMED_STARS.includes(name))
    .map((star): GalaxyMark => ({
      ...{ id: `galaxy-star-${star.name}`, label: star.name, part: 'stars' },
      position: (tdb) => add([0, 0, 0], GALAXY_POSITION, placeOnOrbit(star, phaseAt(star, tdb))),
    })),
];
