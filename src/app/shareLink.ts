import type { FallViewId } from '@/app/FallTime.ts';
import { POINT_VIEWS, type PointView } from '@/app/lagrange.ts';
import { weatherById } from '@/app/weather.ts';
import { collisionStories } from '@/core/collisions/index.ts';
import type { CollisionId } from '@/core/collisions/story.ts';
import { type LookId, LOOKS, type ReachId } from '@/state/settings.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { outcomeById, type OutcomeId } from '@/core/galaxy/meeting.ts';
import { landingById } from '@/core/landings/index.ts';
import { type MissionId, missionById } from '@/core/missions/index.ts';
import { motionFrames, type MotionFrameId } from '@/core/physics/solarMotion.ts';
import { FIRST, type TripChoice } from '@/core/trip/choice.ts';
import { isGoal } from '@/core/trip/goals.ts';
import { isMachine } from '@/core/trip/machines.ts';
import { isWatcher } from '@/core/reach/watchers.ts';
import { sizeEntry } from '@/core/sizes/index.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import { lifeById } from '@/core/stars/lives.ts';
import type { LifeId } from '@/core/stars/starLife.ts';
import { earthStory } from '@/core/earth/story.ts';
import { moonStory } from '@/core/moon/story.ts';
import { type TideId, tideStories } from '@/core/tides/index.ts';
import { formatUtc, utcMsToTdb } from '@/core/time/index.ts';
import { visitById, type VisitId } from '@/core/visitors/index.ts';

/** A view that can be written into the page address and read back. */
export interface SharedView {
  tdb: number | null;
  /** A body, another star, a planet of another star, or something in the line-up of sizes. */
  focus: string | null;
  /** A nebula, a galaxy or another place far outside. */
  place: string | null;
  /** A landing site on the body in focus. Yaw and pitch are then on the axes of that body. */
  site: string | null;
  /** A storm that the camera turns with, see app/weather.ts. */
  weather: string | null;
  /** What the menus show as the chosen view. The camera angles say the rest. */
  look: LookId | null;
  /** Which of the Lagrange points of the body in focus. The camera turns with them. */
  points: PointView | null;
  distance: number | null;
  yaw: number | null;
  pitch: number | null;
  motion: MotionFrameId | null;
  /** Whether the way forward is drawn at its real length. */
  trueLength: boolean;
  galaxy: boolean;
  /** The star whose life is told, and its age in years. Null outside such a story. */
  life: { star: LifeId; age: number } | null;
  /** The space mission that is replayed. The date says where in it. */
  mission: MissionId | null;
  /** The part of the story about our light and our radio, and seconds into it. Null outside that. */
  reach: { part: ReachId; seconds: number } | null;
  /** The star from which it looks back at the Earth. */
  seenFrom: string | null;
  /** Your fall into a black hole: from where it is seen, and the second of that story. */
  fall: { view: FallViewId; seconds: number } | null;
  /** Days since the collision, in the story of the Moon. Null outside it. */
  moonStory: number | null;
  /** What is torn apart, and the day in that story. Null outside such a story. */
  tide: { id: TideId; day: number } | null;
  /** Which collision is told, and the second of its story. Null outside such a story. */
  collision: { id: CollisionId; seconds: number } | null;
  /** Years from today in the story of the Earth, or hours since the great impact. Null outside that story. */
  earth: { years: number; hours: number | null } | null;
  /** Seconds into the story of Apophis. Null outside it. */
  apophis: number | null;
  /** Seconds into the story of how we move through space. Null outside it. */
  voyage: number | null;
  /** Whose birthday it is, or null outside its story. Without `born`, the story shows an example. */
  birthday: {
    /** UTC, milliseconds. */
    born: number | null;
    /** The number of the city in GeoNames. */
    city: number | null;
    timeKnown: boolean;
    /** Into the story. */
    seconds: number;
  } | null;
  /** How long a vehicle takes to a place, and seconds into the film. */
  trip: { choice: TripChoice; seconds: number } | null;
  /** Which of the visitors from other stars, and seconds into that part. Null outside their story. */
  visitor: { id: VisitId; seconds: number } | null;
  /** The black holes of the first gravitational wave. */
  merger: boolean;
  /** Two neutron stars that collide. */
  kilonova: boolean;
  /** Seconds before or after either crash. */
  seconds: number | null;
  /** How the Milky Way and Andromeda meet. `years` says when. */
  meeting: OutcomeId | null;
  /** Time on the map of nearby stars, in years from the date. */
  years: number | null;
}

function finite(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function parseLife(params: URLSearchParams): SharedView['life'] {
  const { id, opening } = lifeById(params.get('star'));
  return { star: id, age: finite(params.get('age')) ?? opening };
}

const REACH_PARTS: readonly ReachId[] = ['flash', 'radio', 'seen'];
function parseReach(params: URLSearchParams): SharedView['reach'] {
  const part = REACH_PARTS.find((id) => id === params.get('part')) ?? 'flash';
  return { part, seconds: Math.max(0, finite(params.get('at')) ?? 0) };
}

const FALL_VIEW = 'fall-';
const FALL_IDS: readonly FallViewId[] = ['eyes', 'tides', 'far'];
function parseFall(params: URLSearchParams): SharedView['fall'] {
  const view = FALL_IDS.find((id) => params.get('view') === FALL_VIEW + id);
  return view ? { view, seconds: finite(params.get('seconds')) ?? 0 } : null;
}

/** An explosion is a matter of days, and a star is torn apart in hours: six digits after the point. */
const fine = (value: number): string => String(Number(value.toFixed(6)));

const TIDE_VIEW = 'torn-';
function parseTide(params: URLSearchParams): SharedView['tide'] {
  const { star, moon } = tideStories;
  const story = [star, moon].find(({ id }) => params.get('view') === TIDE_VIEW + id);
  return story ? { id: story.id, day: finite(params.get('day')) ?? story.momentAt(0) } : null;
}

const COLLISION_VIEW = 'collision-';
function parseCollision(params: URLSearchParams): SharedView['collision'] {
  const story = Object.values(collisionStories).find(
    ({ id }) => params.get('view') === COLLISION_VIEW + id,
  );
  return story ? { id: story.id, seconds: finite(params.get('seconds')) ?? 0 } : null;
}

const EARTH_VIEW = 'earth-story';
const sharedYears = ({ years, hours }: NonNullable<SharedView['earth']>): Record<string, string> =>
  hours === null ? { years: fine(years) } : { hours: fine(hours) };
function parseEarth(params: URLSearchParams): SharedView['earth'] {
  if (params.get('view') !== EARTH_VIEW) return null;
  const hours = finite(params.get('hours'));
  return { years: finite(params.get('years')) ?? earthStory.momentAt(0), hours };
}
/** The positions start in 1800, and nobody is born tomorrow. */
const EARLIEST = Date.UTC(1800, 0, 3);
function parseBirthday(params: URLSearchParams): SharedView['birthday'] {
  if (params.get('view') !== 'birthday') return null;
  const born = Date.parse(params.get('born') ?? '');
  return {
    born: born >= EARLIEST && born <= Date.now() ? born : null,
    city: finite(params.get('city')),
    timeKnown: params.get('time') !== 'unknown',
    seconds: finite(params.get('seconds')) ?? 0,
  };
}

function parseTrip(params: URLSearchParams): SharedView['trip'] {
  if (params.get('view') !== 'trip') return null;
  const [machine, goal, flight] = ['machine', 'goal', 'flight'].map((key) => params.get(key));
  return {
    choice: {
      machine: isMachine(machine) ? machine : FIRST.machine,
      goal: isGoal(goal) ? goal : FIRST.goal,
      flight: flight === 'straight' ? 'straight' : 'coast',
    },
    seconds: Math.max(0, finite(params.get('at')) ?? 0),
  };
}

function tripParams({ choice, seconds }: NonNullable<SharedView['trip']>): Record<string, string> {
  const { machine, goal, flight } = choice;
  const params: Record<string, string> = { view: 'trip', machine, goal };
  if (flight === 'straight') params.flight = flight;
  params.at = seconds.toFixed(1);
  return params;
}

const MOON_STORY = 'moon-story';
const VISITOR_VIEW = 'from-other-stars';
function parseVisitor(params: URLSearchParams): SharedView['visitor'] {
  if (params.get('view') !== VISITOR_VIEW) return null;
  const { id, seconds } = visitById(params.get('part'));
  return { id, seconds: Math.min(seconds, Math.max(0, finite(params.get('at')) ?? 0)) };
}

/** How the ids of places far outside are written. The list of galaxies may not be loaded yet. */
const PLACE = /^[a-z0-9-]+$/;

export function parseView(hash: string): SharedView {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const time = Date.parse(params.get('t') ?? '');
  const site = landingById(params.get('site') ?? '');
  const storm = weatherById(params.get('storm') ?? '');
  const focus = site?.body ?? storm?.body ?? params.get('focus');
  const distance = finite(params.get('d'));
  return {
    tdb: Number.isNaN(time) ? null : utcMsToTdb(time),
    focus: focus && (bodyById(focus) || starPlace(focus) || sizeEntry(focus)) ? focus : null,
    place: PLACE.exec(params.get('place') ?? '')?.[0] ?? null,
    site: site?.id ?? null,
    weather: site ? null : (storm?.id ?? null),
    look: LOOKS.find((look) => look === params.get('look')) ?? null,
    points: POINT_VIEWS.find((view) => view === params.get('points')) ?? null,
    distance: distance !== null && distance > 0 ? distance : null,
    yaw: finite(params.get('yaw')),
    pitch: finite(params.get('pitch')),
    motion: motionFrames.find((frame) => frame.id === params.get('motion'))?.id ?? null,
    trueLength: params.get('length') === 'true',
    galaxy: params.get('view') === 'galaxy',
    life: params.get('view') === 'life' ? parseLife(params) : null,
    mission:
      params.get('view') === 'mission'
        ? (missionById(params.get('mission') ?? '')?.id ?? null)
        : null,
    reach: params.get('view') === 'light' ? parseReach(params) : null,
    seenFrom: focus === 'earth' && isWatcher(params.get('from') ?? '') ? params.get('from') : null,
    fall: parseFall(params),
    moonStory:
      params.get('view') === MOON_STORY
        ? (finite(params.get('day')) ?? moonStory.momentAt(0))
        : null,
    tide: parseTide(params),
    collision: parseCollision(params),
    earth: parseEarth(params),
    apophis: params.get('view') === 'apophis' ? Math.max(0, finite(params.get('at')) ?? 0) : null,
    voyage: params.get('view') === 'voyage' ? Math.max(0, finite(params.get('at')) ?? 0) : null,
    birthday: parseBirthday(params),
    trip: parseTrip(params),
    visitor: parseVisitor(params),
    merger: params.get('view') === 'black-holes',
    kilonova: params.get('view') === 'neutron-stars',
    seconds: finite(params.get('seconds')),
    meeting: params.get('view') === 'andromeda' ? outcomeById(params.get('outcome')).id : null,
    years: finite(params.get('years')),
  };
}

function birthdayParams({
  born,
  city,
  timeKnown,
  seconds,
}: NonNullable<SharedView['birthday']>): Record<string, string> {
  return {
    view: 'birthday',
    ...(born !== null && { born: `${new Date(born).toISOString().slice(0, 16)}Z` }),
    ...(city !== null && { city: String(city) }),
    ...(!timeKnown && { time: 'unknown' }),
    seconds: seconds.toFixed(1),
  };
}

export function formatView(view: {
  tdb: number;
  focus: string;
  place?: string | null;
  site: string | null;
  weather?: string | null;
  look?: LookId | null;
  points?: PointView | null;
  distance: number;
  yaw: number;
  pitch: number;
  motion: MotionFrameId | null;
  trueLength: boolean;
  galaxy: boolean;
  life?: SharedView['life'];
  mission?: SharedView['mission'];
  reach?: SharedView['reach'];
  seenFrom?: string | null;
  fall?: SharedView['fall'];
  moonStory?: SharedView['moonStory'];
  tide?: SharedView['tide'];
  collision?: SharedView['collision'];
  earth?: SharedView['earth'];
  apophis?: SharedView['apophis'];
  voyage?: SharedView['voyage'];
  birthday?: SharedView['birthday'];
  trip?: SharedView['trip'];
  visitor?: SharedView['visitor'];
  /** Seconds before or after two black holes collide, while that is in view. */
  mergerSeconds?: number | null;
  meeting?: OutcomeId | null;
  /** The same for two neutron stars. */
  kilonovaSeconds?: number | null;
  years?: number;
}): string {
  const params = new URLSearchParams({
    t: `${formatUtc(view.tdb).replace(' ', 'T')}Z`,
    ...(view.galaxy
      ? { view: 'galaxy' }
      : view.place
        ? { place: view.place }
        : typeof view.mergerSeconds === 'number'
          ? { view: 'black-holes', seconds: view.mergerSeconds.toFixed(4) }
          : view.meeting
            ? { view: 'andromeda', outcome: view.meeting }
            : typeof view.kilonovaSeconds === 'number'
              ? { view: 'neutron-stars', seconds: String(Number(view.kilonovaSeconds.toFixed(5))) }
              : view.mission
                ? { view: 'mission', mission: view.mission }
                : view.life
                  ? { view: 'life', star: view.life.star, age: fine(view.life.age) }
                  : view.fall
                    ? { view: FALL_VIEW + view.fall.view, seconds: view.fall.seconds.toFixed(2) }
                    : typeof view.moonStory === 'number'
                      ? { view: MOON_STORY, day: fine(view.moonStory) }
                      : view.reach
                        ? {
                            view: 'light',
                            part: view.reach.part,
                            at: view.reach.seconds.toFixed(1),
                          }
                        : view.tide
                          ? { view: TIDE_VIEW + view.tide.id, day: fine(view.tide.day) }
                          : view.earth
                            ? { view: EARTH_VIEW, ...sharedYears(view.earth) }
                            : view.collision
                              ? {
                                  view: COLLISION_VIEW + view.collision.id,
                                  seconds: view.collision.seconds.toFixed(2),
                                }
                              : view.birthday
                                ? birthdayParams(view.birthday)
                                : typeof view.apophis === 'number'
                                  ? { view: 'apophis', at: view.apophis.toFixed(1) }
                                  : typeof view.voyage === 'number'
                                    ? { view: 'voyage', at: view.voyage.toFixed(1) }
                                    : view.trip
                                      ? tripParams(view.trip)
                                      : view.visitor
                                        ? {
                                            view: VISITOR_VIEW,
                                            part: view.visitor.id,
                                            at: view.visitor.seconds.toFixed(1),
                                          }
                                        : view.site
                                          ? { site: view.site }
                                          : view.weather
                                            ? { storm: view.weather }
                                            : { focus: view.focus }),
    d: view.distance.toPrecision(5),
    yaw: view.yaw.toFixed(3),
    pitch: view.pitch.toFixed(3),
  });
  if (view.seenFrom) params.set('from', view.seenFrom);
  if (view.years) params.set('years', view.years.toFixed(0));
  if (view.motion) params.set('motion', view.motion);
  if (view.look) params.set('look', view.look);
  if (view.points) params.set('points', view.points);
  if ((view.motion || view.galaxy) && view.trueLength) params.set('length', 'true');
  return `#${params.toString()}`;
}
