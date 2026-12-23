import { focusBody, visitCosmos } from '@/app/actions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { StepId } from '@/app/whereabouts.ts';
import { bodies, childrenOf } from '@/core/bodies/index.ts';
import type { BodyDefinition, SpacecraftRole } from '@/core/bodies/types.ts';
import { idOf } from '@/core/cosmos/galaxies.ts';
import { LISTED } from '@/core/cosmos/galaxyLooks.ts';
import type { Landmark } from '@/core/cosmos/landmarks.ts';
import type { Nebula } from '@/core/cosmos/nebulae.ts';
import { type CosmicPlace, fixedPlaces } from '@/core/cosmos/places.ts';
import { length } from '@/core/math/vec3.ts';
import { type NearbyStar, placesOf, type StarPlace, stars } from '@/core/stars/catalogue.ts';
import { isVisitor } from '@/core/visitors/index.ts';
import { LIGHT_YEAR_KM, starDistanceKm } from '@/core/stars/position.ts';
import { namedClusters } from '@/scene/cosmicMarks.ts';
import { drawnStarColor } from '@/scene/starMaterials.ts';
import { large, roughDuration } from '@/ui/format.ts';

export interface PlaceRow {
  id: string;
  name: string;
  sign: string;
  color: string;
  detail?: string;
  /** Moons or planets. They show once the row or one of them is chosen. */
  children: readonly PlaceRow[];
  go: (simulation: Simulation) => void;
}
export interface PlaceGroup {
  title: string;
  rows: readonly PlaceRow[];
}

const rgb = (color: readonly number[]): string =>
  `rgb(${color.map((v) => Math.round(Math.min(1, v) * 255)).join(' ')})`;

const SIGNS: Partial<Record<BodyDefinition['kind'], string>> = {
  star: '@',
  moon: 'o',
  spacecraft: '+',
};

function bodyRow(body: BodyDefinition): PlaceRow {
  const moons = childrenOf(body.id).filter(({ kind }) => kind === 'moon');
  // Dark bodies such as Phobos would vanish against the panel, so lift them to a minimum.
  const { color } = body.appearance;
  const lift = Math.max(1, 0.7 / Math.max(...color));
  return {
    ...{ id: body.id, name: body.name, sign: SIGNS[body.kind] ?? 'O' },
    color: rgb(color.map((v) => v * lift)),
    detail: moons.length > 0 ? `${moons.length} moon${moons.length > 1 ? 's' : ''}` : undefined,
    children: moons.map(bodyRow),
    go: (simulation) => focusBody(simulation, body.id),
  };
}

const ofKind = (title: string, ...kinds: BodyDefinition['kind'][]): PlaceGroup => ({
  title,
  rows: kinds.flatMap((kind) =>
    bodies.filter((body) => body.kind === kind && !isVisitor(body.id)).map(bodyRow),
  ),
});
const craft = (title: string, wanted: (role: SpacecraftRole) => boolean): PlaceGroup => ({
  title,
  rows: bodies.filter(({ spacecraft }) => spacecraft && wanted(spacecraft.role)).map(bodyRow),
});
const SOLAR: readonly PlaceGroup[] = [
  ofKind('Sun and planets', 'star', 'planet'),
  ofKind('Dwarf planets', 'dwarf-planet'),
  ofKind('Asteroids', 'asteroid'),
  ofKind('Comets', 'comet'),
  { title: 'From other stars', rows: bodies.filter(({ id }) => isVisitor(id)).map(bodyRow) },
  craft('Space stations', (role) => role === 'station'),
  craft('Space telescopes', (role) => role === 'telescope'),
  craft('Probes', (role) => role === 'probe'),
  craft('Satellites', (role) => !['station', 'telescope', 'probe'].includes(role)),
];

/** Light-years within which every star is listed, and the faintest of the others by name alone. */
const CLOSEST = 12.5;
const BRIGHT = 3.6;
const lightYearsTo = (star: NearbyStar): number => starDistanceKm(star) / LIGHT_YEAR_KM;
const isBright = ({ magnitude }: NearbyStar): boolean => magnitude !== null && magnitude < BRIGHT;
const further = stars.filter((star) => lightYearsTo(star) >= CLOSEST);

function starRow({ id, name, star, partner, planet }: StarPlace, detail?: string): PlaceRow {
  const temperature = partner && star.double ? star.double.star.temperature : star.temperature;
  return {
    ...{ id, name, sign: planet ? 'o' : '*', children: [] },
    color: rgb(planet ? [0.7, 0.75, 0.8] : drawnStarColor(temperature)),
    // The length of its year.
    detail: detail ?? (planet ? roughDuration(planet.period) : undefined),
    go: (simulation) => focusBody(simulation, id),
  };
}
/** A star, with everything around it. */
function systemRow(star: NearbyStar): PlaceRow {
  const [main, ...others] = placesOf(star);
  return {
    ...starRow(main, `${lightYearsTo(star).toFixed(1)} ly`),
    children: others.map((place) => starRow(place)),
  };
}
/** Each star is listed once. The search and the map have the rest. */
const STARS: readonly PlaceGroup[] = [
  { title: 'Closest', rows: stars.filter((star) => lightYearsTo(star) < CLOSEST).map(systemRow) },
  { title: 'Bright', rows: further.filter(isBright).map(systemRow) },
  {
    title: 'With planets',
    rows: further.filter((star) => star.planets && !isBright(star)).map(systemRow),
  },
];

const COSMIC_SIGNS: Record<CosmicPlace['kind'], readonly [sign: string, color: string]> = {
  nebula: ['%', '#ff6f86'],
  'star cluster': [':', '#8fb4ff'],
  galaxy: ['@', '#ffc46b'],
  landmark: ['#', '#9ad8ff'],
};
function cosmicRow(place: CosmicPlace): PlaceRow {
  const [sign, color] = COSMIC_SIGNS[place.kind];
  const away = large(length(place.position) / LIGHT_YEAR_KM, 2);
  return {
    ...{ id: place.id, name: place.name, sign, color, children: [] },
    detail: `${away.replace(' million', ' M').replace(' billion', ' bn')} ly`,
    go: (simulation) => visitCosmos(simulation, place),
  };
}
const cosmicGroup = (title: string, places: readonly CosmicPlace[]): PlaceGroup => ({
  title,
  rows: places.map(cosmicRow),
});

const DYING: Nebula['kind'] = 'Shell of a dying star';
const EXPLODED: Nebula['kind'] = 'Remains of an exploded star';
const nebulae = (title: string, wanted: (kind: Nebula['kind']) => boolean): PlaceGroup =>
  cosmicGroup(
    title,
    fixedPlaces.filter((place) => place.kind === 'nebula' && wanted(place.nebula.kind)),
  );
/** Each one is listed once. The search and the map have the other star clusters. */
const MILKY_WAY: readonly PlaceGroup[] = [
  nebulae('Star nurseries', (kind) => kind !== DYING && kind !== EXPLODED),
  nebulae('Dying stars', (kind) => kind === DYING),
  nebulae('Exploded stars', (kind) => kind === EXPLODED),
  cosmicGroup('Star clusters', namedClusters),
];

const landmarks = (title: string, ...kinds: Landmark['kind'][]): PlaceGroup =>
  cosmicGroup(
    title,
    fixedPlaces.filter((place) => place.kind === 'landmark' && kinds.includes(place.landmark.kind)),
  );
const UNIVERSE: readonly PlaceGroup[] = [
  landmarks('Clusters of galaxies', 'Cluster of galaxies'),
  landmarks('Superclusters', 'Supercluster', 'Empty region'),
  landmarks('Quasars', 'Quasar'),
  landmarks('The first galaxies', 'Early galaxy', 'Explosion'),
];

/** The best known galaxies. The search has all of them. Empty until they are loaded. */
let galaxies: readonly PlaceGroup[] = [];
function galaxyGroups({ cosmos }: Simulation): readonly PlaceGroup[] {
  if (galaxies.length === 0 && cosmos.galaxies.length > 0) {
    galaxies = LISTED.map(([title, names]) =>
      cosmicGroup(
        title,
        names.flatMap((name) => cosmos.place(idOf(name)) ?? []),
      ),
    );
  }
  return galaxies;
}

/** Everything to go to in one step from near to far, in groups. */
export function placesIn(
  step: Exclude<StepId, 'stories'>,
  simulation: Simulation,
): readonly PlaceGroup[] {
  switch (step) {
    case 'solar':
      return SOLAR;
    case 'stars':
      return STARS;
    case 'milky-way':
      return MILKY_WAY;
    case 'galaxies':
      return galaxyGroups(simulation);
    case 'universe':
      return UNIVERSE;
  }
}

/** Whether this is the row of a place, or of the planet or star that it belongs to. */
export const holds = (row: PlaceRow, id: string | null): boolean =>
  id !== null && (row.id === id || row.children.some((child) => child.id === id));
