import { GALAXY_CENTER, galaxyPlace } from '@/app/galaxy.ts';
import { hostView, kilonovaView } from '@/app/kilonova.ts';
import { meetingStrength } from '@/app/MeetingTime.ts';
import { mergerView } from '@/app/merger.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import { distance, length } from '@/core/math/vec3.ts';

/** How strongly each part of the universe is drawn from where the camera is, 0 to 1. */
export interface CosmosParts {
  /** The map of nebulae and star clusters around the Sun. */
  nebulae: number;
  /** The path of the Sun and the names inside the Milky Way. */
  milkyWay: number;
  /** Single stars of the Milky Way, which would run into one bright spot from afar. */
  stars: number;
  /** Other galaxies. */
  galaxies: number;
  /** Superclusters, and what lies beyond them. */
  web: number;
  /** The oldest light, all around. */
  edge: number;
}

const PC_KM = MPC_KM / 1e6;
const KPC_KM = MPC_KM / 1e3;
const NEBULAE = { near: [50 * PC_KM, 200 * PC_KM], far: [9 * KPC_KM, 20 * KPC_KM] };
const MILKY_WAY = [70 * KPC_KM, 130 * KPC_KM];
const STARS = [45 * KPC_KM, 300 * KPC_KM];
const GALAXIES = [14 * KPC_KM, 40 * KPC_KM];
const WEB = [70 * MPC_KM, 250 * MPC_KM];
const EDGE = [1500 * MPC_KM, 9000 * MPC_KM];

const NOTHING: CosmosParts = {
  ...{ nebulae: 0, milkyWay: 0, stars: 0 },
  ...{ galaxies: 0, web: 0, edge: 0 },
};

export function cosmosParts(simulation: Simulation): CosmosParts {
  const { rig, life, moonTime, tides, earth, fallPicture } = simulation;
  if (life.active || moonTime.active || tides.active || earth.active) return NOTHING;
  if (fallPicture?.strength === 1) return NOTHING;
  const fromSun = length(rig.position);
  const away = distance(rig.position, galaxyPlace(simulation));
  // Around the centre the Galaxy turns, while these are only known where they are today.
  const map = rig.focusId === GALAXY_CENTER || simulation.voyage.years !== 0 ? 0 : 1;
  // Whatever collides far outside has a sky of its own, and the galaxies that meet are drawn by themselves.
  const story = 1 - meetingStrength(simulation);
  const own = [mergerView, kilonovaView, hostView].map((view) => view(simulation)?.strength ?? 0);
  const open = story * (1 - Math.max(...own));
  return {
    nebulae: map * ramp(fromSun, NEBULAE.near) * (1 - ramp(fromSun, NEBULAE.far)),
    milkyWay: story * (1 - ramp(away, MILKY_WAY)),
    stars: story * (1 - ramp(away, STARS)),
    galaxies: open * ramp(away, GALAXIES),
    web: open * ramp(away, WEB),
    edge: open * ramp(away, EDGE),
  };
}

/** What the view of the Milky Way becomes when you zoom out of it. */
export type CosmicScale = 'milky-way' | 'local-group' | 'galaxies' | 'superclusters' | 'universe';
const SCALES: readonly (readonly [upTo: number, scale: CosmicScale])[] = [
  [0.17 * MPC_KM, 'milky-way'],
  [5 * MPC_KM, 'local-group'],
  [130 * MPC_KM, 'galaxies'],
  [2200 * MPC_KM, 'superclusters'],
  [Infinity, 'universe'],
];
export const scaleAt = (distance: number): CosmicScale =>
  SCALES.find(([upTo]) => distance < upTo)![1];
export const scaleOf = ({ rig }: Simulation): CosmicScale => scaleAt(rig.distance);

/** How much larger galaxies are drawn between which distances: at true size they would be specks. */
const MAGNIFIED = { by: 2.2, between: [0.35 * MPC_KM, 1.2 * MPC_KM] };

/** How many times larger than they are galaxies are drawn, in the view of our group of galaxies. */
export const magnification = ({ rig, cosmos, voyage }: Simulation): number =>
  cosmos.place(rig.focusId)
    ? 1
    : 1 + (MAGNIFIED.by - 1) * ramp(rig.distance, MAGNIFIED.between) * (1 - voyage.share);
