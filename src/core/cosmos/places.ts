import {
  galaxyClusters,
  farObjects,
  type Landmark,
  superclusters,
  voids,
} from '@/core/cosmos/landmarks.ts';
import { type Nebula, nebulae } from '@/core/cosmos/nebulae.ts';
import { type Galaxy, idOf } from '@/core/cosmos/galaxies.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import { placeFrom } from '@/core/cosmos/sky.ts';
import starClusterData from '@/core/cosmos/starClusters.json';
import { DEG } from '@/core/constants.ts';
import { scale, type Vec3 } from '@/core/math/vec3.ts';

export interface StarCluster {
  id: string;
  name: string;
  /** Its number in the catalogue. */
  number: string;
  /** Distance and radius, parsecs. */
  distance: number;
  radius: number;
  /** Hundreds of thousands of old stars in a ball, instead of a loose group of young ones. */
  globular: boolean;
}

/** A place outside the solar system that is not one of the nearby stars. */
export type CosmicPlace = {
  id: string;
  name: string;
  /** Names to find it by, in small letters. */
  words: string;
  /** Km from the Sun on ecliptic axes. */
  position: Readonly<Vec3>;
  /** Km from its middle to its edge. */
  radius: number;
} & (
  | { kind: 'nebula'; nebula: Nebula }
  | { kind: 'star cluster'; cluster: StarCluster }
  | { kind: 'galaxy'; galaxy: Galaxy }
  | { kind: 'landmark'; landmark: Landmark }
);

const PC_KM = MPC_KM / 1e6;
const KPC_KM = MPC_KM / 1e3;
const words = (...names: (string | undefined)[]): string =>
  names.join(' ').toLowerCase().replace(/[’']/g, '');

const nebulaPlaces: readonly CosmicPlace[] = nebulae.map((nebula) => ({
  ...{ id: nebula.id, name: nebula.name, kind: 'nebula', nebula },
  words: words(nebula.name, nebula.also),
  position: placeFrom(nebula.ra, nebula.dec, nebula.distance * PC_KM),
  radius: nebula.radius * PC_KM,
}));

type ClusterRow = [string, string, number, number, number, number, number];
/** The width in the catalogue holds the core of a cluster and most of its stars. */
const starClusterPlaces: readonly CosmicPlace[] = (starClusterData as ClusterRow[]).map(
  ([title, number, ra, dec, distance, arcminutes, globular]) => {
    const radius = distance * Math.tan((arcminutes / 120) * DEG);
    const id = idOf(title.split(',')[0]);
    return {
      ...{ id, name: title.split(',').at(-1)!.trim(), kind: 'star cluster' },
      cluster: { id, name: title, number, distance, radius, globular: globular === 1 },
      words: words(title, number, 'star cluster'),
      position: placeFrom(ra, dec, distance * PC_KM),
      radius: radius * PC_KM,
    };
  },
);

const landmarkPlaces: readonly CosmicPlace[] = [
  ...galaxyClusters,
  ...superclusters,
  ...voids,
  ...farObjects,
].map((landmark) => ({
  ...{ id: landmark.id, name: landmark.name, kind: 'landmark', landmark },
  words: words(landmark.name, landmark.also, landmark.kind),
  position: placeFrom(landmark.ra, landmark.dec, landmark.distance * MPC_KM),
  radius: landmark.radius * MPC_KM,
}));

/** Everything that is known without loading the list of galaxies. */
export const fixedPlaces: readonly CosmicPlace[] = [
  ...nebulaPlaces,
  ...starClusterPlaces,
  ...landmarkPlaces,
];

export const galaxyPlace = (galaxy: Galaxy): CosmicPlace => ({
  ...{ id: galaxy.id, name: galaxy.name, kind: 'galaxy', galaxy },
  words: words(galaxy.name, ...galaxy.names, ...galaxy.names.map((name) => name.replace(' ', ''))),
  position: scale([0, 0, 0], galaxy.position, MPC_KM),
  radius: (galaxy.width / 2) * KPC_KM,
});
