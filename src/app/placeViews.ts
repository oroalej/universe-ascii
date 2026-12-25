import {
  focusBody,
  followPaths,
  showNebulaMap,
  showOverview,
  showSizes,
  showStarMap,
  visitBelts,
  visitApophis,
  visitBirthday,
  visitCollision,
  visitCosmicView,
  visitEruptions,
  visitFall,
  visitField,
  visitGalaxy,
  visitKilonova,
  visitLanding,
  visitLife,
  visitMeeting,
  visitMerger,
  visitMission,
  visitPlumes,
  visitMoonStory,
  visitPoints,
  visitReach,
  visitShield,
  visitSpiral,
  visitTails,
  visitTide,
  visitTrip,
  visitVisitors,
  visitVoyage,
  visitEarthPast,
  visitWeather,
} from '@/app/actions.ts';
import type { GalaxyViewId } from '@/app/visits/cosmos.ts';
import { hasPoints } from '@/app/lagrange.ts';
import { outerMoon } from '@/app/paths.ts';
import { isActiveMoon } from '@/app/plumes.ts';
import { hasBelts } from '@/app/radiation.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { weatherOf } from '@/app/weather.ts';
import { CLOSE_UP, type StepId } from '@/app/whereabouts.ts';
import { isShielded } from '@/app/winds.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { outcomes } from '@/core/galaxy/meeting.ts';
import { landingsOn } from '@/core/landings/index.ts';
import { isComet } from '@/core/physics/cometTails.ts';
import { isBare } from '@/core/physics/planetFields.ts';
import { FIRST } from '@/core/trip/choice.ts';
import { isVisitor, visits } from '@/core/visitors/index.ts';

/** One way to look at a place. The card of the place has a button for each. */
export interface PlaceView {
  /** The card also opens the chapter with this id. */
  id: string;
  label: string;
  /** The heading of a row of its own that it is in. */
  group?: string;
  go: (simulation: Simulation) => void;
}

export const SOLAR_SYSTEM_VIEWS: readonly PlaceView[] = [
  { id: 'paths', label: 'Paths in space', go: (simulation) => followPaths(simulation, 'planets') },
  { id: 'inner', label: 'Inner planets', go: (simulation) => showOverview(simulation, 'inner') },
  { id: 'outer', label: 'Outer planets', go: (simulation) => showOverview(simulation, 'outer') },
  {
    id: 'heliosphere',
    label: 'Heliosphere',
    go: (simulation) => showOverview(simulation, 'heliosphere'),
  },
];

const galaxyView = (group: string, id: GalaxyViewId, label: string): PlaceView => ({
  ...{ id, label, group },
  go: (simulation) => visitGalaxy(simulation, id),
});
const WHOLE = 'The whole Galaxy';
const CENTER = 'Into its centre';
/** The first one is also what the menu opens. */
export const MILKY_WAY_VIEWS: readonly PlaceView[] = [
  galaxyView(WHOLE, 'above', 'From above'),
  galaxyView(WHOLE, 'side', 'From the side'),
  galaxyView(WHOLE, 'bubbles', 'Gas bubbles'),
  galaxyView(WHOLE, 'streams', 'Star streams'),
  { id: 'voyage', label: 'Moving through space', group: WHOLE, go: (s) => visitVoyage(s) },
  { id: 'nebulae', label: 'Nebulae', group: WHOLE, go: showNebulaMap },
  galaxyView(CENTER, 'core', 'Ring of gas'),
  galaxyView(CENTER, 'mini-spiral', 'Mini spiral'),
  galaxyView(CENTER, 'stars', 'Central stars'),
  galaxyView(CENTER, 'hole', 'Black hole'),
];

export const GALAXY_VIEWS: readonly PlaceView[] = [
  {
    id: 'local-group',
    label: 'Local Group',
    go: (simulation) => visitCosmicView(simulation, 'local-group'),
  },
  {
    id: 'galaxies',
    label: 'Nearby galaxies',
    go: (simulation) => visitCosmicView(simulation, 'galaxies'),
  },
];

export const UNIVERSE_VIEWS: readonly PlaceView[] = [
  {
    id: 'superclusters',
    label: 'Superclusters',
    go: (simulation) => visitCosmicView(simulation, 'superclusters'),
  },
  {
    id: 'universe',
    label: 'Observable universe',
    go: (simulation) => visitCosmicView(simulation, 'universe'),
  },
];

export const MERGER_VIEWS: readonly PlaceView[] = [
  { id: 'holes', label: 'The holes', go: (simulation) => visitMerger(simulation, 'holes') },
  { id: 'waves', label: 'Their waves', go: (simulation) => visitMerger(simulation, 'waves') },
];

/** The two ways in which the Milky Way and Andromeda may meet. */
export const MEETING_VIEWS: readonly PlaceView[] = Object.values(outcomes).map((outcome) => ({
  id: outcome.id,
  label: outcome.name,
  go: (simulation) => visitMeeting(simulation, outcome),
}));

/** The parts of the story of how far our light and our radio get. */
export const REACH_VIEWS: readonly PlaceView[] = [
  {
    id: 'flash',
    label: 'A flash of light',
    go: (simulation) => visitReach(simulation, 'flash'),
  },
  { id: 'radio', label: 'Our radio', go: (simulation) => visitReach(simulation, 'radio') },
  { id: 'seen', label: 'What they see', go: (simulation) => visitReach(simulation, 'seen') },
];

/** The parts of the story of what came by from other stars. */
export const VISITOR_VIEWS: readonly PlaceView[] = visits.map(({ id, title }) => ({
  ...{ id, label: title },
  go: (simulation) => visitVisitors(simulation, id),
}));

export const KILONOVA_VIEWS: readonly PlaceView[] = [
  {
    id: 'crash',
    label: 'The collision',
    go: (simulation) => visitKilonova(simulation, 'crash'),
  },
  {
    id: 'telescopes',
    label: 'As telescopes saw it',
    go: (simulation) => visitKilonova(simulation, 'telescopes'),
  },
];

/** From where to watch the fall. */
export const FALL_VIEWS: readonly PlaceView[] = [
  { id: 'eyes', label: 'Your own eyes', go: (simulation) => visitFall(simulation, 'eyes') },
  { id: 'tides', label: 'Next to you', go: (simulation) => visitFall(simulation, 'tides') },
  { id: 'far', label: 'From far away', go: (simulation) => visitFall(simulation, 'far') },
];

export interface Story {
  id:
    | 'life'
    | 'missions'
    | 'birthday'
    | 'apophis'
    | 'voyage'
    | 'sizes'
    | 'trip'
    | 'merger'
    | 'meeting'
    | 'kilonova'
    | 'fall'
    | 'reach'
    | 'visitors'
    | 'moon'
    | 'earth'
    | 'torn-star'
    | 'torn-moon'
    | 'crash-comet'
    | 'crash-dart';
  title: string;
  detail: string;
  /** Other words to find it by, in small letters. */
  words: string;
  go: (simulation: Simulation) => void;
}
/** Views that tell something from start to end, most with a bar of their own at the bottom. */
export const STORIES: readonly Story[] = [
  {
    id: 'moon',
    title: 'Story of the Moon',
    detail: 'A collision, a slow drift away, and days that get longer',
    words: 'theia giant impact birth of the moon formation tides day length recession moving away',
    go: (simulation) => visitMoonStory(simulation),
  },
  {
    id: 'life',
    title: 'Life of a star',
    detail: 'A red dwarf, the Sun, 15 Suns or 40 Suns, from birth to end',
    words: 'life story of the sun birth death supernova red giant white dwarf',
    go: (simulation) => visitLife(simulation),
  },
  {
    id: 'missions',
    title: 'Space missions',
    detail: 'Four that flew, and Starship’s planned Moon and Mars bases',
    words:
      'mission replay flight moon landing saturn comet spacecraft history apollo cassini rosetta artemis spacex starship moon base mars base colony upcoming planned future',
    go: (simulation) => visitMission(simulation),
  },
  {
    id: 'birthday',
    title: 'Your birthday in space',
    detail: 'The sky on that day, and how far you have come since',
    words: 'born birth date age day of birth how old distance travelled traveled my birthday',
    go: (simulation) => visitBirthday(simulation),
  },
  {
    id: 'visitors',
    title: 'Visitors from other stars',
    detail: '’Oumuamua, Borisov and 3I/ATLAS on their real paths past the Sun',
    words:
      'interstellar objects oumuamua borisov atlas 3i 2i 1i visitor comet from outside hyperbolic',
    go: VISITOR_VIEWS[0].go,
  },
  {
    id: 'apophis',
    title: 'Apophis passes the Earth',
    detail: 'An asteroid comes closer than TV satellites, 13 April 2029',
    words: 'asteroid flyby 2029 99942 near miss impact scare ramses osiris-apex close approach',
    go: (simulation) => visitApophis(simulation),
  },
  {
    id: 'voyage',
    title: 'Moving through space',
    detail: 'The Milky Way, the Sun and the planets, at true speeds and sizes',
    words:
      'milky way moving forward speed of the galaxy solar system motion helix vortex spiral path through space orbit cosmic microwave background great attractor galactic year how fast are we moving',
    go: (simulation) => visitVoyage(simulation),
  },
  {
    id: 'sizes',
    title: 'Biggest stars and black holes',
    detail: 'From the Sun to TON 618, side by side',
    words: 'largest sizes size comparison compare with the sun',
    go: showSizes,
  },
  {
    id: 'trip',
    title: 'How long would it take?',
    detail: 'Starship to Mars, or any of 13 vehicles to 14 places',
    words:
      'starship spacex travel time how long to get to reach mars moon planets trip journey flight distance speed fastest vehicle spacecraft space size scale how far launch window',
    go: (simulation) => visitTrip(simulation, FIRST, true),
  },
  {
    id: 'merger',
    title: 'Two black holes collide',
    detail: 'The first gravitational wave, 14 September 2015',
    words: 'first gravitational wave gw150914 merger ligo',
    go: (simulation) => visitMerger(simulation, 'holes'),
  },
  {
    id: 'kilonova',
    title: 'Two neutron stars collide',
    detail: 'A kilonova that made gold, 17 August 2017',
    words:
      'kilonova gw170817 at2017gfo neutron star merger gold heavy elements gamma ray burst ligo',
    go: (simulation) => visitKilonova(simulation, 'crash', 0),
  },
  {
    id: 'fall',
    title: 'Fall into a black hole',
    detail: 'Sagittarius A*, through your own eyes and from far away',
    words:
      'falling spaghettification event horizon singularity time dilation gravitational lensing inside sagittarius a* journey plunge',
    go: (simulation) => visitFall(simulation),
  },
  {
    id: 'earth',
    title: 'Earth through time',
    detail: 'From rubble to city lights, in 4.6 billion years',
    words:
      'earth history past ancient continents drift geology dinosaurs evolution hadean origin of the earth',
    go: (simulation) => visitEarthPast(simulation),
  },
  {
    id: 'reach',
    title: 'How far our light gets',
    detail: 'A flash from the Earth, our radio among the stars, and what aliens would see of us',
    words: 'speed of light bubble radio humanity aliens see earth signals broadcast time travel',
    go: REACH_VIEWS[0].go,
  },
  {
    id: 'crash-comet',
    title: 'A comet hits Jupiter',
    detail: 'Shoemaker-Levy 9, torn apart in 1992 and gone in July 1994',
    words:
      'shoemaker-levy 9 sl9 comet crash collision impact jupiter 1994 string of pearls fragment g scar',
    go: (simulation) => visitCollision(simulation, 'comet'),
  },
  {
    id: 'crash-dart',
    title: 'DART hits an asteroid',
    detail: 'The first test of planetary defence, 26 September 2022',
    words:
      'dart dimorphos didymos double asteroid redirection test planetary defense defence kinetic impactor liciacube hera',
    go: (simulation) => visitCollision(simulation, 'dart'),
  },
  {
    id: 'torn-star',
    title: 'A black hole tears a star apart',
    detail: 'AT2019qiz, seen in September 2019',
    words: 'tidal disruption event spaghettification at2019qiz torn star tide',
    go: (simulation) => visitTide(simulation, 'star'),
  },
  {
    id: 'torn-moon',
    title: 'Phobos becomes a ring of Mars',
    detail: 'What is thought to happen in 20 to 40 million years',
    words: 'roche limit moon breaks up breaking torn apart rings tide future of phobos',
    go: (simulation) => visitTide(simulation, 'moon'),
  },
  {
    id: 'meeting',
    title: 'Milky Way meets Andromeda',
    detail: 'The next 10 billion years: a merger, or a miss',
    words: 'andromeda collision galaxies collide merge milkomeda future',
    go: (simulation) => visitMeeting(simulation),
  },
];

export interface Step {
  id: StepId;
  label: string;
  /** Flies to a view of all of it. */
  go: (simulation: Simulation) => void;
}
export const STEPS: readonly Step[] = [
  { id: 'solar', label: 'Solar system', go: SOLAR_SYSTEM_VIEWS[0].go },
  { id: 'stars', label: 'Stars', go: (simulation) => showStarMap(simulation) },
  { id: 'milky-way', label: 'Milky Way', go: MILKY_WAY_VIEWS[0].go },
  { id: 'galaxies', label: 'Galaxies', go: GALAXY_VIEWS[0].go },
  { id: 'universe', label: 'Universe', go: UNIVERSE_VIEWS[1].go },
];

/** From this many landings on, a card lists them in a chapter. Below, buttons do. */
export const MANY_LANDINGS = 3;
/** Its storms are over, so a card lists them by date. */
export const STORMY = 'mars';

/** The ways to look at a body: none if there is only its close-up. */
export function viewsOf({ id, kind }: BodyDefinition): PlaceView[] {
  const views: PlaceView[] = [];
  if (id === 'sun') views.push({ id: 'eruptions', label: 'Plasma bursts', go: visitEruptions });
  if (id !== STORMY) {
    for (const storm of weatherOf(id)) {
      views.push({
        ...{ id: storm.id, label: storm.name },
        go: (simulation) => visitWeather(simulation, storm),
      });
    }
  }
  if (isVisitor(id)) {
    views.push({
      ...{ id: 'visit', label: 'Its visit' },
      go: (simulation) => visitVisitors(simulation, id),
    });
  }
  if (isComet(id)) {
    views.push({ id: 'tails', label: 'Tails', go: (simulation) => visitTails(simulation, id) });
  }
  if (isActiveMoon(id)) {
    views.push({
      ...{ id: 'plumes', label: id === 'io' ? 'Volcanoes' : 'Geysers' },
      go: (simulation) => visitPlumes(simulation, id),
    });
  }
  if (kind === 'star' || kind === 'planet') {
    views.push({
      ...{ id: 'field', label: 'Magnetic field' },
      go: (simulation) => visitField(simulation, id),
    });
  }
  if (id === 'sun') {
    views.push(
      { id: 'spiral', label: 'Field spiral', go: visitSpiral },
      {
        ...{ id: 'wobble', label: 'Its own loops' },
        go: (simulation) => followPaths(simulation, 'wobble'),
      },
    );
  }
  if (isShielded(id)) {
    views.push({
      ...{ id: 'shield', label: isBare(id) ? 'Bow shock' : 'Magnetic shield' },
      go: (simulation) => visitShield(simulation, id),
    });
  }
  if (hasBelts(id)) {
    views.push({
      ...{ id: 'belts', label: 'Radiation belts' },
      go: (simulation) => visitBelts(simulation, id),
    });
  }
  if (outerMoon(id)) {
    views.push({
      ...{ id: 'paths', label: id === 'earth' ? 'Moon path' : 'Moon paths' },
      go: (simulation) => followPaths(simulation, { system: id }),
    });
  }
  if (id === 'apophis') {
    views.push({
      id: 'flyby',
      label: 'Flyby of 2029',
      go: (simulation) => visitApophis(simulation),
    });
  }
  if (hasPoints(id)) {
    views.push({
      ...{ id: 'points', label: 'Lagrange points' },
      go: (simulation) => visitPoints(simulation, id),
    });
  }
  const landings = landingsOn(id);
  if (landings.length < MANY_LANDINGS) {
    for (const site of landings) {
      views.push({
        ...{ id: site.id, label: `${site.name} landing` },
        go: (simulation) => visitLanding(simulation, site),
      });
    }
  }
  if (views.length === 0) return views;
  return [
    { id: CLOSE_UP, label: 'Close-up', go: (simulation) => focusBody(simulation, id) },
    ...views,
  ];
}
