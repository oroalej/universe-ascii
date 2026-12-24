import { cosmosParts, magnification } from '@/app/cosmosParts.ts';
import { GALAXY_POSITION } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import { LISTED } from '@/core/cosmos/galaxyLooks.ts';
import { idOf } from '@/core/cosmos/galaxies.ts';
import { type CosmicPlace, fixedPlaces } from '@/core/cosmos/places.ts';
import { distance, length, sub, type Vec3 } from '@/core/math/vec3.ts';

/** Radius of the bright part of our own disc: 15 kpc. */
const MILKY_WAY_KM = 0.015 * MPC_KM;

export const MILKY_WAY_LABEL = 'milky-way';
/** For the place in focus, when it has no label of its own. */
export const VISITED_LABEL = 'visited-place';

const NAMED_CLUSTERS = [
  ...['pleiades', 'hyades', 'beehive', 'omega-centauri', '47-tucanae', 'h-persei-cluster'],
  ...['butterfly-cluster', 'wild-duck-cluster', 'jewel-box', 'christmas-tree-cluster'],
];
export const namedClusters: readonly CosmicPlace[] = fixedPlaces.filter(({ id }) =>
  NAMED_CLUSTERS.includes(id),
);
const listedGalaxies = LISTED.flatMap(([, names]) => names.map(idOf));

/** Places with a name on the map. The names of galaxies are filled in once their list is there. */
export const cosmicLabels: readonly string[] = [
  ...fixedPlaces.filter(({ kind }) => kind !== 'star cluster').map(({ id }) => id),
  ...namedClusters.map(({ id }) => id),
  ...listedGalaxies,
];

/** How far away the camera may be for a name to make sense, Mpc, and what is named first. */
interface Naming {
  from: number;
  to: number;
  rank: number;
}
const NAMING: Record<string, Naming> = {
  nebula: { from: 0, to: 0.012, rank: 1 },
  'star cluster': { from: 0, to: 0.009, rank: 2 },
  galaxy: { from: 0, to: 70, rank: 2 },
  'Cluster of galaxies': { from: 5, to: 500, rank: 1 },
  Supercluster: { from: 130, to: 2600, rank: 1 },
  'Empty region': { from: 130, to: 2600, rank: 1 },
  Quasar: { from: 900, to: Infinity, rank: 0 },
  'Early galaxy': { from: 900, to: Infinity, rank: 0 },
  Explosion: { from: 900, to: Infinity, rank: 0 },
};
const namingOf = (place: CosmicPlace): Naming =>
  NAMING[place.kind === 'landmark' ? place.landmark.kind : place.kind];

/** Names at the same time, and how far behind the focus they may be, in distances of the camera. */
const MOST_NAMES = 24;
const NAMED_WITHIN = 2.4;

export interface CosmicMark {
  id: string;
  name: string;
  /** Relative to the camera, km. */
  offset: Vec3;
  /** Its radius over its distance. */
  size: number;
  focus: boolean;
}

const markFor = (place: CosmicPlace, simulation: Simulation): CosmicMark => {
  const { rig } = simulation;
  const offset = sub([0, 0, 0], place.position, rig.position);
  const larger = place.kind === 'galaxy' ? magnification(simulation) : 1;
  const away = distance(place.position, rig.position);
  const size = (larger * place.radius) / Math.max(place.radius, away);
  return { id: place.id, name: place.name, offset, size, focus: place.id === rig.focusId };
};

/** What gets a name from where the camera is, the most important first. */
export function cosmicMarks(simulation: Simulation): CosmicMark[] {
  const { rig, cosmos } = simulation;
  // In the story of how we move through space, everything is where it was then, with names of its own.
  if (simulation.voyage.years !== 0 || simulation.voyage.active) return [];
  const parts = cosmosParts(simulation);
  const marks: (CosmicMark & { rank: number })[] = [];
  const visited = cosmos.place(rig.focusId);
  if (!visited && Math.max(parts.nebulae, parts.galaxies) < 0.5) return marks;
  if (visited && !cosmicLabels.includes(visited.id)) {
    marks.push({ ...markFor(visited, simulation), id: VISITED_LABEL, rank: -1 });
  }
  if (parts.milkyWay < 0.5) {
    const offset = sub([0, 0, 0], GALAXY_POSITION, rig.position);
    const size = (magnification(simulation) * MILKY_WAY_KM) / length(offset);
    marks.push({ id: MILKY_WAY_LABEL, name: 'Milky Way', offset, size, focus: false, rank: 0 });
  }
  for (const id of cosmicLabels) {
    const place = cosmos.place(id);
    if (!place) continue;
    const mark = markFor(place, simulation);
    if (mark.focus) marks.push({ ...mark, rank: -1 });
    else {
      const { from, to, rank } = namingOf(place);
      const km = distance(place.position, rig.position);
      const away = km / MPC_KM;
      const inside = place.kind === 'nebula' || place.kind === 'star cluster';
      // Around the centre of the Galaxy, and from outside, these are not on the map.
      if (inside && !visited && parts.nebulae < 0.5) continue;
      if (away < from || away > to || km > NAMED_WITHIN * rig.distance) continue;
      marks.push({ ...mark, rank: rank + 1 - mark.size });
    }
  }
  return marks.sort((a, b) => a.rank - b.rank).slice(0, MOST_NAMES);
}

type Project = (x: number, y: number, z: number) => { x: number; y: number } | null;
const PICK_RADIUS_PX = 18;

/** The place closest to a point on the screen, out of everything that is drawn there. */
export function pickCosmic(
  simulation: Simulation,
  project: Project,
  x: number,
  y: number,
): string | null {
  const { rig, cosmos } = simulation;
  if (simulation.voyage.active) return null;
  const parts = cosmosParts(simulation);
  const visited = cosmos.place(rig.focusId);
  let best: { id: string; gap: number } | null = null;
  const consider = (place: CosmicPlace, reach: number) => {
    if (place.id === rig.focusId || distance(place.position, rig.position) > reach) return;
    const at = project(...sub([0, 0, 0], place.position, rig.position));
    if (!at) return;
    const gap = Math.hypot(at.x - x, at.y - y);
    if (gap < PICK_RADIUS_PX && (!best || gap < best.gap)) best = { id: place.id, gap };
  };
  for (const place of fixedPlaces) {
    const inside = place.kind === 'nebula' || place.kind === 'star cluster';
    if (inside ? parts.nebulae > 0.5 || visited : parts.web > 0.5) consider(place, Infinity);
  }
  if (parts.galaxies > 0.5) {
    for (const place of cosmos.galaxyPlaces()) consider(place, NAMED_WITHIN * rig.distance);
  }
  return (best as { id: string } | null)?.id ?? null;
}
