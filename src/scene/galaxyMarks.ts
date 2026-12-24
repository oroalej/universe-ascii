import { GALAXY_POSITION, HEIGHT_FACTOR, locateInGalaxy } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { DEG } from '@/core/constants.ts';
import { phaseAt, placeOnOrbit, sStars } from '@/core/galaxy/sagittariusA.ts';
import { ClusterOrbits, globularClusters } from '@/core/galaxy/globularClusters.ts';
import {
  carried,
  coreClouds,
  radioThreads,
  WIND_LOBES,
  youngClusters,
} from '@/core/galaxy/core.ts';
import { CLOUDS_LAST, coldClouds, onStream, risen, starStreams } from '@/core/galaxy/halo.ts';
import { armPaths, GAS_DISC, SHELL } from '@/core/galaxy/miniSpiral.ts';
import { LOCAL_BUBBLE, nearClouds, radcliffeWave } from '@/core/galaxy/nearGas.ts';
import { LIFETIMES, orbitRate, TURNING, turned } from '@/core/galaxy/rotation.ts';
import { armRadius, arms, namedRegions, placeAt, warpAt } from '@/core/galaxy/structure.ts';
import { add, addScaled, cross, lerp, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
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
  /** The same around the centre, where everything goes around faster. */
  coreMyr: number;
  /** Heights on the Sun's path are drawn this many times larger. */
  height: number;
}

export const galaxyMoment = ({ snapshot, galaxyTime, coreTime }: Simulation): GalaxyMoment => ({
  tdb: snapshot.tdb,
  myr: galaxyTime.years / 1e6,
  coreMyr: coreTime.years / 1e6,
  height: useSettings.getState().trueLength ? 1 : HEIGHT_FACTOR,
});

export interface GalaxyMark {
  id: string;
  label: string;
  /** A name that depends on the time shown. */
  labelAt?: (myr: number) => string;
  part: 'disc' | 'core' | 'inner' | 'stars' | 'bubbles' | 'streams';
  /** Only helps when seen from above, or from the side. */
  only?: 'above' | 'side';
  /** Only named while the camera is closer to the centre than this, kpc. */
  within?: number;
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
  outer: 24,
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

/** Regions where stars form, until they fade. They go around with the stars, faster than the arms. */
const regionMarks = namedRegions.map(({ name, place: [x, y, z] }): GalaxyMark => {
  const rate = orbitRate(Math.hypot(x, y));
  return {
    ...{ id: `galaxy-region-${name.replace(/\W/g, '')}`, label: `${name}, star nursery` },
    ...{ part: 'disc', only: 'above', within: 22 },
    position: ({ myr }) =>
      Math.abs(myr) < LIFETIMES.nebula / 4
        ? locateInGalaxy([...turned(x, y, rate * myr), z])
        : null,
  };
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

/** From parsecs around the black hole to km from the Sun. */
const locateInCore = (place: Readonly<Vec3>): Vec3 =>
  locateInGalaxy(place.map((pc) => pc / 1000) as Vec3);
const coreMark = (label: string, place: Readonly<Vec3>, moves = false): GalaxyMark => ({
  ...{ id: `galaxy-core-${label.replace(/\W/g, '')}`, label, part: 'core' },
  position: ({ coreMyr }) => locateInCore(moves ? carried(place, coreMyr) : place),
});
const threadMark = (name: string, label = name): GalaxyMark => {
  const { place, length, lean } = radioThreads.find((group) => group.name === name)!;
  const [x, y, z] = place;
  const up = 0.4 * length;
  return coreMark(label, [x, y + up * Math.sin(lean), z + up * Math.cos(lean)]);
};
/** What is around the black hole, up to the ring of gas and the bubbles. */
const coreMarks: readonly GalaxyMark[] = [
  ...coreClouds
    .filter(({ name }) => name === 'Sagittarius B2' || name === 'The Brick')
    .map(({ name, place }) => coreMark(`${name}, gas cloud`, place, true)),
  threadMark('Radio Arc', 'Radio Arc, magnetic threads'),
  ...youngClusters.map(({ name, place }) => coreMark(name, place, true)),
  ...coreClouds
    .filter(({ name, mass }) => name.startsWith('Sag') && mass < 100)
    .map(({ name, place }) => coreMark(name, place, true)),
  ...['Harp', 'Snake', 'Pelican'].map((name) => threadMark(name, `The ${name}`)),
  coreMark('Radio bubble', [0, WIND_LOBES.middle, 0.8 * WIND_LOBES.north]),
  ...coreClouds
    .filter(({ name }) => name.endsWith('km/s Cloud'))
    .map(({ name, place }) => coreMark(name, place, true)),
];

/** Along the edge of the disc of gas, away from the galactic plane. */
const discSide = normalize([0, 0, 0], cross([0, 0, 0], GAS_DISC.axis, [0, 1, 0]));
/** What is next to the black hole. */
const innerMark = (label: string, place: Readonly<Vec3>): GalaxyMark => {
  const at = locateInCore(place);
  return {
    id: `galaxy-inner-${label.replace(/\W/g, '')}`,
    label,
    part: 'inner',
    position: () => at,
  };
};
/** How far along its arm each name stands, as a share of the time it takes. */
const ARM_NAMES: Record<string, number> = {
  'Northern Arm': 0.3,
  'Eastern Arm': 0.25,
  'Western Arc': 0.55,
};
const innerMarks: readonly GalaxyMark[] = [
  { ...innerMark('Sagittarius A*, the black hole', [0, 0, 0]), id: 'galaxy-center-inner' },
  ...armPaths.map(({ name, places }) =>
    innerMark(`${name}, hot gas`, places[Math.round(ARM_NAMES[name] * (places.length - 1))]),
  ),
  innerMark('Disc of gas and dust', scale([0, 0, 0], discSide, 3.1)),
  innerMark(
    'Sagittarius A East, wreck of a star',
    addScaled([0, 0, 0], SHELL.center, SHELL.axis, SHELL.long),
  ),
  innerMark('Young stars', [0, 0, 0.35]),
];

/** What is above, below and around the disc, in the views of its own. */
const aroundMark = (
  part: 'bubbles' | 'streams',
  label: string,
  place: Readonly<Vec3>,
): GalaxyMark => {
  const at = locateInGalaxy(place);
  return { id: `galaxy-${part}-${label.replace(/\W/g, '')}`, label, part, position: () => at };
};
/** Of the streams with a well-known name: the name, and how far along the stream it stands. */
const NAMED_STREAMS: readonly (readonly [name: string, label: string, share: number])[] = [
  ['Sagittarius', 'Sagittarius stream', 0.86],
  ['Orphan-Chenab', 'Orphan–Chenab stream', 0.12],
  ['GD-1', 'GD-1 stream', 0.2],
  ['Pal5', 'Palomar 5 stream', 0.1],
  ['Cetus-Palca', 'Cetus–Palca stream', 0.9],
  ['LMS-1', 'LMS-1 stream', 0.1],
  ['NGC5466', 'NGC 5466 stream', 0.05],
  ['Jet', 'Jet stream', 0.5],
  ['AAU-ATLAS', 'ATLAS stream', 0.5],
  ['NGC3201-Gjoll', 'NGC 3201 stream', 0.95],
  ['M68-Fjorm', 'M 68 stream', 0.05],
  ['Hyllus', 'Hyllus stream', 0.5],
  ['Phlegethon', 'Phlegethon stream', 0.9],
];
const aroundMarks: readonly GalaxyMark[] = [
  {
    ...{ id: 'galaxy-bubbles-clouds', label: 'Cold clouds in the wind', part: 'bubbles' },
    position: ({ myr }) =>
      Math.abs(myr) < 0.8 * CLOUDS_LAST ? locateInGalaxy(risen(coldClouds[1], myr)) : null,
  },
  aroundMark('bubbles', 'eROSITA bubble, X-rays', [0, -3.5, 13]),
  aroundMark('bubbles', 'Fermi bubble, gamma rays', [0, -0.6, 7.4]),
  aroundMark('bubbles', 'Southern eROSITA bubble', [0, -2.5, -13]),
  aroundMark('bubbles', 'Southern Fermi bubble', [0, -0.6, -7.4]),
  ...NAMED_STREAMS.map(([name, label, share]) =>
    aroundMark(
      'streams',
      label,
      onStream(
        starStreams.find((s) => s.name === name)!,
        share,
      ),
    ),
  ),
];

/** The clouds around the Sun that most stars there were born from, in pc from the Sun. */
export const nearMarks: readonly { id: string; label: string; place: Readonly<Vec3> }[] = [
  { id: 'near-wave', label: 'Radcliffe Wave', place: radcliffeWave[17] },
  { id: 'near-hollow', label: 'Local Bubble', place: [0, 0, LOCAL_BUBBLE.long] },
  ...['Taurus', 'Ophiuchus', 'Perseus', 'California', 'Vela C', 'W3', 'Serpens', 'Coalsack'].map(
    (name) => ({
      id: `near-${name.replace(' ', '')}`,
      label: `${name}, gas cloud`,
      place: nearClouds.find((cloud) => cloud.name === name)!.place,
    }),
  ),
].map(({ place: [x, y, z], ...mark }) => ({
  ...mark,
  place: locateInGalaxy([x / 1000 - SUN_GALACTIC_RADIUS_KPC, y / 1000, z / 1000]),
}));

/** Names shown in the view of the Galaxy, most important first. */
export const galaxyMarks: readonly GalaxyMark[] = [
  {
    ...{ id: 'galaxy-center', label: 'Sagittarius A*, the black hole', part: 'disc' },
    position: () => [...GALAXY_POSITION],
  },
  ...aroundMarks,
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
  ...regionMarks,
  ...clusterMarks,
  {
    ...{ id: 'galaxy-center-core', label: 'Sagittarius A*, the black hole', part: 'core' },
    position: () => [...GALAXY_POSITION],
  },
  ...coreMarks,
  ...innerMarks,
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
