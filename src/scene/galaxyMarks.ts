import { GALAXY_POSITION, HEIGHT_FACTOR, locateInGalaxy } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { DEG } from '@/core/constants.ts';
import { phaseAt, placeOnOrbit, sStars } from '@/core/galaxy/sagittariusA.ts';
import { ClusterOrbits, globularClusters } from '@/core/galaxy/globularClusters.ts';
import { TURNING } from '@/core/galaxy/rotation.ts';
import { armRadius, arms, placeAt, warpAt } from '@/core/galaxy/structure.ts';
import { add, lerp, type Vec3 } from '@/core/math/vec3.ts';
import {
  SUN_GALACTIC_RADIUS_KPC,
  sunGalacticPath,
  turningPoints,
} from '@/core/physics/galacticOrbit.ts';
import { useSettings } from '@/state/settings.ts';

/** How far the Sun's path is known, each way, and how much of it shows behind the Sun. */
export const SUN_PATH_MYR = 450;
const POINTS = 1801;
/** The last two laps, newest first. */
export const sunPath = sunGalacticPath(-SUN_PATH_MYR, POINTS);
/** The same and the next two laps, oldest first. */
export const wholeSunPath = [
  ...sunPath.toReversed(),
  ...sunGalacticPath(SUN_PATH_MYR, POINTS).slice(1),
];

/** Where the Sun is in the Galaxy, kpc, at a time in millions of years from today. */
export function sunPlaceAt(myr: number): Vec3 {
  const at = ((myr + SUN_PATH_MYR) / SUN_PATH_MYR) * (POINTS - 1);
  const i = Math.min(wholeSunPath.length - 2, Math.max(0, Math.floor(at)));
  return lerp([0, 0, 0], wholeSunPath[i].position, wholeSunPath[i + 1].position, at - i);
}
/** Whether the Sun has been somewhere within the time that its trail shows. */
const onTrail = (then: number, now: number): boolean => then <= now && then >= now - SUN_PATH_MYR;

const LIGHT_YEARS_PER_KPC = 3261.56;
export const lightYears = (kpc: number): string =>
  (Math.round((kpc * LIGHT_YEARS_PER_KPC) / 100) * 100).toLocaleString('en-US');

/** What is shown: the date on the clock, and millions of years from there. */
export interface GalaxyMoment {
  tdb: number;
  myr: number;
  /** Heights on the Sun's path are drawn this many times larger. */
  height: number;
}

export const galaxyMoment = ({ snapshot, galaxyTime }: Simulation): GalaxyMoment => ({
  tdb: snapshot.tdb,
  myr: galaxyTime.years / 1e6,
  height: useSettings.getState().trueLength ? 1 : HEIGHT_FACTOR,
});

export interface GalaxyMark {
  id: string;
  label: string;
  /** A name that depends on the time shown. */
  labelAt?: (myr: number) => string;
  part: 'disc' | 'stars';
  /** Only helps when seen from above, or from the side. */
  only?: 'above' | 'side';
  /** Km from where the Sun is today, on ecliptic axes. Null while there is nothing to name. */
  position: (moment: GalaxyMoment) => Vec3 | null;
}

const { near, far } = turningPoints(wholeSunPath);
/** Turning points get a name once the Sun is clear of them, and lose it as the trail fades. */
const NAMED_FOR = { from: 20, to: 330 };
const named = [...near, ...far].filter(({ myr }) => myr + NAMED_FOR.from < SUN_PATH_MYR);
/** Where the Sun is closest to the centre and furthest from it, once it has been there. */
const turns: readonly GalaxyMark[] = named.map(({ myr: then, radius }) => {
  const [x, y, z] = sunPlaceAt(then);
  const labelAt = (myr: number) => {
    // Tens are enough while the time runs, and easier to read.
    const since = Math.abs(myr) < 1 ? Math.round(-then) : Math.round((myr - then) / 10) * 10;
    const when = Math.abs(myr) < 1 ? 'ago' : 'earlier';
    return `${since} million years ${when}: ${lightYears(radius)} light-years out`;
  };
  return {
    ...{ id: `galaxy-turn${Math.round(then)}`, part: 'disc', only: 'above' },
    ...{ label: labelAt(0), labelAt },
    position: ({ myr, height }) => {
      const since = myr - then;
      return since > NAMED_FOR.from && since < NAMED_FOR.to
        ? locateInGalaxy([x, y, z * height])
        : null;
    },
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
    const position = ({ myr }: GalaxyMoment) => {
      const azimuth = NAMED_AT[arm.id] * DEG + TURNING.arms * myr;
      const height = warpAt(radius, azimuth, TURNING.warp * myr);
      return locateInGalaxy([...placeAt(radius, azimuth), height]);
    };
    return { id: `galaxy-arm-${arm.id}`, label: arm.name, part: 'disc', only: 'above', position };
  });

/** The highest point of the path, where the up and down can be named. */
const crest = sunPath.reduce((a, b) => (b.position[2] > a.position[2] ? b : a));

/** Star clusters that can be seen with binoculars or by eye. */
const NAMED_CLUSTERS = ['Omega Cen', '47 Tuc', 'M 13', 'M 3', 'M 5', 'M 15', 'M 2', 'M 92'];
const namedClusters = globularClusters.filter(({ name }) => NAMED_CLUSTERS.includes(name));
const clusterOrbits = new ClusterOrbits(namedClusters);
const clusterPlaces = new Float32Array(namedClusters.length * 3);
const clusterMarks = namedClusters.map(({ name }, i): GalaxyMark => {
  const label = `${name.replace('Cen', 'Centauri').replace('Tuc', 'Tucanae')}, star cluster`;
  return {
    id: `galaxy-cluster-${name.replace(/\W/g, '')}`,
    label,
    part: 'disc',
    only: 'side',
    position: ({ myr }) => {
      clusterOrbits.moveTo(myr, clusterPlaces);
      const [x, y, z] = clusterPlaces.subarray(i * 3);
      return locateInGalaxy([x, y, z]);
    },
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
    position: ({ myr, height }) => {
      const [x, y, z] = crest.position;
      return onTrail(crest.myr, myr) ? locateInGalaxy([x, y, z * height]) : null;
    },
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
      position: ({ tdb }) =>
        add([0, 0, 0], GALAXY_POSITION, placeOnOrbit(star, phaseAt(star, tdb))),
    })),
];
