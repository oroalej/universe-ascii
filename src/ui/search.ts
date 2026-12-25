import {
  focusBody,
  visitApophis,
  visitVoyage,
  visitBirthday,
  visitCollision,
  visitVisitors,
  visitCosmos,
  visitFall,
  visitKilonovaStage,
  visitLanding,
  visitLife,
  visitMission,
  visitMeeting,
  visitMoonStory,
  visitReach,
  visitSize,
  visitTide,
  visitTrip,
  visitEarthPast,
  visitEarthYear,
  visitWeather,
} from '@/app/actions.ts';
import {
  FALL_VIEWS,
  GALAXY_VIEWS,
  KILONOVA_VIEWS,
  MILKY_WAY_VIEWS,
  type PlaceView,
  REACH_VIEWS,
  VISITOR_VIEWS,
  SOLAR_SYSTEM_VIEWS,
  STEPS,
  STORIES,
  UNIVERSE_VIEWS,
  viewsOf,
} from '@/app/placeViews.ts';
import type { ActiveMoon } from '@/app/plumes.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { weatherViews } from '@/app/weather.ts';
import { CLOSE_UP } from '@/app/whereabouts.ts';
import { apophisStory } from '@/core/apophis/story.ts';
import { voyageStory } from '@/core/voyage/story.ts';
import { bodies, bodyById } from '@/core/bodies/index.ts';
import { bodyNotes } from '@/core/bodies/stories/index.ts';
import { tellBirthday } from '@/core/birthday/story.ts';
import type { CosmicPlace } from '@/core/cosmos/places.ts';
import { outcomes } from '@/core/galaxy/meeting.ts';
import { kilonovaStory } from '@/core/kilonova/story.ts';
import { landingSites } from '@/core/landings/index.ts';
import { missions } from '@/core/missions/index.ts';
import { theirs, yours } from '@/core/gravity/fallStory.ts';
import { plumes } from '@/core/plumes/io.ts';
import { moonStory } from '@/core/moon/story.ts';
import { darkPlumes } from '@/core/plumes/triton.ts';
import { flash } from '@/core/reach/flash.ts';
import { lookBack } from '@/core/reach/lookBack.ts';
import { tellRadio } from '@/core/reach/radio.ts';
import type { Course } from '@/core/stories/course.ts';
import { sizes } from '@/core/sizes/index.ts';
import { allStarPlaces, starMatches } from '@/core/stars/catalogue.ts';
import { lifeEvents } from '@/core/stars/lifeEvents.ts';
import { lives } from '@/core/stars/lives.ts';
import { earthEvents } from '@/core/earth/events.ts';
import { earthStory } from '@/core/earth/story.ts';
import type { ReachId } from '@/state/settings.ts';
import { tideStories } from '@/core/tides/index.ts';
import { collisionStories } from '@/core/collisions/index.ts';
import { goals } from '@/core/trip/goals.ts';
import { machines } from '@/core/trip/machines.ts';
import { kindText } from '@/ui/bodyKinds.ts';
import { pastEvents, upcomingEvents } from '@/ui/events.ts';
import { visits } from '@/core/visitors/index.ts';
import { capitalised, timeUntil } from '@/ui/format.ts';

export interface Hit {
  title: string;
  /** What it is, or what it belongs to. */
  what: string;
  go: (simulation: Simulation) => void;
}
interface Entry extends Hit {
  id: string;
  /** Comes after what fits about as well: places are asked for more often than dates. */
  late?: boolean;
  /** Everything it can be found by. */
  words: string;
}

const plain = (text: string): string => text.toLowerCase().replace(/['’]/g, '');
const entry = (id: string, hit: Hit, words = ''): Entry => ({
  ...{ id, title: hit.title, what: hit.what, go: hit.go },
  // "1P/Halley" is found as "halley" too.
  words: plain(`${hit.title} ${hit.title.replaceAll('/', ' ')} ${hit.what} ${words}`),
});

/** Other words that find a moon with plumes. */
const PLUME_WORDS: Record<ActiveMoon, readonly string[]> = {
  io: ['volcanoes', 'lava', 'plumes', 'loki patera', ...plumes.map(({ id }) => id)],
  enceladus: ['geysers', 'plumes', 'tiger stripes'],
  triton: ['geysers', 'plumes', ...darkPlumes.map(({ id }) => id)],
};

/** What people may type around the name of a place or a vehicle. */
const TRIP_WORDS =
  'how long would does will it take to get go fly reach from the earth with by in a trip flight travel journey time';

/** "Golden record" finds Voyager 1. */
const storyWords = (id: string): string =>
  bodyNotes[id]?.stories.map(([title]) => title).join(' ') ?? '';

/** Other words that find a view. */
const VIEW_WORDS: Readonly<Record<string, string>> = {
  belts: 'van allen belt particles protons electrons south atlantic anomaly trapped',
  points: 'l1 l2 l3 l4 l5 trojans halo orbit',
};

const viewEntries = (what: string, views: readonly PlaceView[]): Entry[] =>
  views.map(({ id, label, go }) =>
    entry(`${what} ${id}`, { title: label, what, go }, VIEW_WORDS[id]),
  );

/** Storms and landings are listed by themselves, with more words. */
const LISTED_APART: ReadonlySet<string> = new Set([
  CLOSE_UP,
  ...weatherViews.map(({ id }) => id),
  ...landingSites.map(({ id }) => id),
]);

/** The stages are the same for every birthday. */
const birthdayStages = tellBirthday(0, 365).stages;
/** Every stage of the story about our light and our radio. */
const reachStages: readonly { id: ReachId; what: string; course: Course }[] = [
  { id: 'flash', what: 'A flash of light', course: flash },
  { id: 'radio', what: 'Our radio', course: tellRadio(new Date().getUTCFullYear()) },
  { id: 'seen', what: 'What others see of the Earth', course: lookBack },
];

/** All that does not depend on the date, the most wanted first. */
const FIXED: readonly Entry[] = [
  ...bodies.map((body) =>
    entry(
      body.id,
      {
        title: body.name,
        what: kindText(body),
        go: (simulation) => focusBody(simulation, body.id),
      },
      `${body.id} ${PLUME_WORDS[body.id as ActiveMoon]?.join(' ') ?? ''} ${storyWords(body.id)}`,
    ),
  ),
  ...STEPS.map(({ id, label, go }) => entry(id, { title: label, what: 'All of it', go })),
  ...STORIES.map(({ id, title, words, go }) => entry(id, { title, what: 'Story', go }, words)),
  ...viewEntries('Solar system', SOLAR_SYSTEM_VIEWS),
  ...viewEntries('Milky Way', MILKY_WAY_VIEWS),
  ...viewEntries('Galaxies', GALAXY_VIEWS),
  ...viewEntries('Universe', UNIVERSE_VIEWS),
  ...viewEntries('How far our light gets', REACH_VIEWS),
  ...weatherViews.map((storm) =>
    entry(storm.id, {
      title: storm.name,
      what: `Storm on ${bodyById(storm.body)?.name}`,
      go: (simulation) => visitWeather(simulation, storm),
    }),
  ),
  ...bodies.flatMap((body) =>
    viewEntries(
      body.name,
      viewsOf(body).filter(({ id }) => !LISTED_APART.has(id)),
    ),
  ),
  ...lives.flatMap((life) =>
    lifeEvents[life.id].map((event) =>
      entry(`${life.id} ${event.title}`, {
        title: event.title,
        what: life.title,
        go: (simulation) => visitLife(simulation, life, event.age),
      }),
    ),
  ),
  ...lives.flatMap((life) =>
    life.stages.map((stage) =>
      entry(
        `${life.id} ${stage.id}`,
        {
          title: stage.name,
          what: life.title,
          go: (simulation) => visitLife(simulation, life, stage.start),
        },
        stage.also,
      ),
    ),
  ),
  ...missions.flatMap((story) => [
    ...(story.planned
      ? [
          entry(
            story.name,
            {
              title: story.title,
              what: 'Upcoming, planned',
              go: (simulation) => visitMission(simulation, story),
            },
            `space mission spacex nasa future ${story.name}`,
          ),
        ]
      : []),
    ...story.stages.map((stage) =>
      entry(`${story.id} ${stage.id}`, {
        title: stage.name,
        what: story.planned ? `${story.name}, planned` : story.title,
        go: (simulation) => visitMission(simulation, story, stage.id),
      }),
    ),
  ]),
  ...Object.values(outcomes).flatMap((outcome) =>
    outcome.stages.map((stage) =>
      entry(`meeting ${outcome.id} ${stage.id}`, {
        title: stage.name,
        what: `Milky Way and Andromeda: ${outcome.name.toLowerCase()}`,
        go: (simulation) => visitMeeting(simulation, outcome, stage.start),
      }),
    ),
  ),
  ...moonStory.stages.map((stage, i) =>
    entry(
      `moon ${stage.id}`,
      {
        title: stage.name,
        what: 'Story of the Moon',
        go: (simulation) => visitMoonStory(simulation, moonStory.stageStarts[i]),
      },
      stage.also,
    ),
  ),
  ...kilonovaStory.stages.map((stage, i) =>
    entry(
      `kilonova ${stage.id}`,
      {
        title: stage.name,
        what: kilonovaStory.title,
        go: (simulation) => visitKilonovaStage(simulation, i),
      },
      stage.also,
    ),
  ),
  ...viewEntries(kilonovaStory.title, KILONOVA_VIEWS.slice(1)),
  ...[yours, theirs].flatMap((story) =>
    story.stages.map((stage, i) =>
      entry(
        `fall ${stage.id}`,
        {
          title: stage.name,
          what: 'Fall into a black hole',
          go: (simulation) =>
            visitFall(simulation, story === yours ? 'eyes' : 'far', story.stageStarts[i]),
        },
        stage.also,
      ),
    ),
  ),
  ...Object.values(tideStories).flatMap(({ id, title, stages, stageStarts }) =>
    stages.map((stage, i) =>
      entry(
        `${id} ${stage.id}`,
        {
          title: stage.name,
          what: title,
          go: (simulation) => visitTide(simulation, id, stageStarts[i]),
        },
        stage.also,
      ),
    ),
  ),
  ...Object.values(collisionStories).flatMap(({ id, title, stages, stageStarts }) =>
    stages.map((stage, i) =>
      entry(
        `${id} ${stage.id}`,
        {
          title: stage.name,
          what: title,
          go: (simulation) => visitCollision(simulation, id, stageStarts[i]),
        },
        stage.also,
      ),
    ),
  ),
  ...apophisStory.stages.map(({ id, name, also }) =>
    entry(
      `apophis ${id}`,
      {
        title: name,
        what: 'Apophis passes the Earth',
        go: (simulation) => visitApophis(simulation, id),
      },
      also,
    ),
  ),
  ...voyageStory.stages.map(({ id, name, also }) =>
    entry(
      `voyage ${id}`,
      {
        title: name,
        what: 'Moving through space',
        go: (simulation) => visitVoyage(simulation, id),
      },
      also,
    ),
  ),
  ...birthdayStages.map(({ id, name, also }) =>
    entry(
      `birthday ${id}`,
      {
        title: name,
        what: 'Your birthday in space',
        go: (simulation) => visitBirthday(simulation, id),
      },
      also,
    ),
  ),
  ...goals.map(({ id, inText, also }) =>
    entry(
      `trip to ${id}`,
      {
        title: `How long to ${inText}`,
        what: 'Story',
        go: (simulation) => visitTrip(simulation, { goal: id }, true),
      },
      `${TRIP_WORDS} ${id} ${also}`,
    ),
  ),
  ...machines.map(({ id, name, inText = { name }, title, also }) =>
    entry(
      `trip with ${id}`,
      {
        title: `Trip with ${inText.name}`,
        what: 'How long?',
        go: (simulation) => visitTrip(simulation, { machine: id }, true),
      },
      `${title} ${also}`,
    ),
  ),
  ...viewEntries('Visitors from other stars', VISITOR_VIEWS.slice(1)),
  ...visits.slice(1).flatMap((story) =>
    story.stages.map((stage, i) =>
      entry(`${story.id} ${stage.id}`, {
        title: stage.name,
        what: `Visit of ${story.title}`,
        go: (simulation) => visitVisitors(simulation, story.id, story.stageStarts[i]),
      }),
    ),
  ),
  ...viewEntries('Fall into a black hole', FALL_VIEWS),
  ...earthStory.stages.map((stage, i) =>
    entry(
      `earth ${stage.id}`,
      {
        title: stage.name,
        what: earthStory.title,
        go: (simulation) => visitEarthPast(simulation, earthStory.stageStarts[i]),
      },
      stage.also,
    ),
  ),
  ...earthEvents.map(({ at, title }) =>
    entry(`earth ${title}`, {
      title,
      what: earthStory.title,
      go: (simulation) => visitEarthYear(simulation, at),
    }),
  ),
  ...reachStages.flatMap(({ id, what, course }) =>
    course.stages.map((stage, i) =>
      entry(
        `${id} ${stage.id}`,
        {
          title: stage.name,
          what,
          go: (simulation) => visitReach(simulation, id, course.stageStarts[i]),
        },
        stage.also,
      ),
    ),
  ),
  ...landingSites.map((site) =>
    entry(
      site.id,
      {
        title: site.name,
        what: `Landing on ${site.body === 'moon' ? 'the Moon' : bodyById(site.body)?.name}`,
        go: (simulation) => visitLanding(simulation, site),
      },
      site.also,
    ),
  ),
  // The others are in one of the lists already.
  ...sizes
    .filter(({ id }) => !bodyById(id.replace('size-', '')))
    .map((size) =>
      entry(
        size.id,
        {
          title: size.name,
          what: 'Size comparison',
          go: (simulation) => visitSize(simulation, size),
        },
        size.type,
      ),
    ),
];

const eventEntries = (now: number): Entry[] =>
  [
    ...upcomingEvents(now).map(({ id, title, tdb, go }) =>
      entry(id, { title, what: `Event ${timeUntil(tdb - now)}`, go }),
    ),
    ...pastEvents(now).map(({ id, title, go }) => entry(id, { title, what: 'Past event', go })),
  ].map((event) => ({ ...event, late: true }));

/** "Starship to the Moon": trips for words of which some name a vehicle and others a place. */
function tripEntries(parts: readonly string[]): Entry[] {
  const telling = parts.filter((part) => !` ${TRIP_WORDS} `.includes(` ${part} `));
  if (telling.length < 2) return [];
  const [vehicles, places] = [
    machines.map(({ name, also }) => plain(`${name} ${also}`)),
    goals.map(({ name, also }) => plain(`${name} ${also}`)),
  ];
  return machines.flatMap(({ id: machine, short, inText = { short } }, i) =>
    goals
      .filter((_, k) => {
        const forPlace = telling.filter((part) => places[k].includes(part));
        const others = telling.filter((part) => !places[k].includes(part));
        return (
          forPlace.length > 0 &&
          others.length > 0 &&
          others.every((part) => vehicles[i].includes(part))
        );
      })
      .map((goal) =>
        entry(`${machine} to ${goal.id}`, {
          title: `${capitalised(inText.short)} to ${goal.inText}`,
          what: 'How long?',
          go: (simulation) => visitTrip(simulation, { machine, goal: goal.id }, true),
        }),
      ),
  );
}

const COSMIC_KINDS: Record<CosmicPlace['kind'], string> = {
  nebula: 'Nebula',
  'star cluster': 'Star cluster',
  galaxy: 'Galaxy',
  landmark: 'Far away',
};

/** Left out: "starship to the moon" is to find a Moon base as well. */
const ARTICLES: readonly string[] = ['the', 'a', 'an'];

/** Hits after this many are left out. */
const MOST = 40;

/** How well a name fits, from 0. */
function rank(title: string, words: string, query: string): number {
  const name = plain(title);
  if (name === query) return 0;
  if (name.startsWith(query)) return 1;
  if (` ${words} `.includes(` ${query} `)) return 2;
  if (name.includes(` ${query}`)) return 3;
  return name.includes(query) ? 4 : 5;
}

/** Bodies, views, stories, events, stars and all the rest, the best fit first. */
export function search(simulation: Simulation, text: string, now: number): Hit[] {
  const typed = text.trim().toLowerCase();
  const query = plain(typed);
  if (!query) return [];
  const typedParts = query.split(/\s+/);
  const told = typedParts.filter((part) => !ARTICLES.includes(part));
  const parts = told.length ? told : typedParts;
  const found = [...FIXED, ...eventEntries(now)].filter(({ words }) =>
    parts.every((part) => words.includes(part)),
  );
  found.push(...tripEntries(parts));
  const near = allStarPlaces
    .filter((place) => starMatches(place, typed) || plain(place.name).includes(query))
    .slice(0, MOST)
    .map((place) =>
      entry(place.id, {
        title: place.name,
        what: place.planet ? `Planet of ${place.star.name}` : `Star in ${place.star.constellation}`,
        go: (home) => focusBody(home, place.id),
      }),
    );
  const far = simulation.cosmos.find(query, MOST).map((place) =>
    entry(
      place.id,
      {
        title: place.name,
        what: COSMIC_KINDS[place.kind],
        go: (home) => visitCosmos(home, place),
      },
      place.words,
    ),
  );
  return [...found, ...near, ...far]
    .map((hit) => ({ hit, rank: rank(hit.title, hit.words, query) + (hit.late ? 1.5 : 0) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MOST)
    .map(({ hit }) => hit);
}
