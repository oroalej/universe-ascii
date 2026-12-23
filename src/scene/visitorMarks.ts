import type { Simulation } from '@/app/Simulation.ts';
import {
  comesFrom,
  datesOn,
  gapWithoutPush,
  goesTo,
  knownPath,
  visitorPlace,
} from '@/app/visitorPaths.ts';
import { visitorInView } from '@/app/visitors.ts';
import { roundWidth } from '@/app/sizes.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import { AU_KM, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import {
  add,
  addScaled,
  cross,
  distance,
  dot,
  length,
  lerp,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { cometActivity, fanReach, fanShare } from '@/core/physics/cometTails.ts';
import { ramp } from '@/core/stories/stages.ts';
import { dateOf, pathEvents, skySigns, type VisitorId, VISITORS } from '@/core/visitors/index.ts';
import { secondSpotAt, southOnSky } from '@/core/visitors/secondSpot.ts';

/** Room for names and rings of each kind. */
export const MOST = { sights: 3, events: 7, dates: 14 };
const upTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
const eventMark = (i: number): string => `visitor-event-${i}`;
const sightMark = (i: number): string => `visitor-sight-${i}`;
const dateMark = (i: number): string => `visitor-date-${i}`;
const skyMark = (i: number): string => `visitor-sky-${i}`;
const speedMark = (id: VisitorId): string => `visitor-speed-${id}`;
const GHOST = 'visitor-ghost';
const RULER = 'visitor-ruler';
const PUSH = 'visitor-push';
const SPOT = 'visitor-spot';
const FAN = 'visitor-fan';

/** Names in the story of the visitors. What they say changes all the time. */
export const visitorMarks: readonly { id: string; label: string }[] = [
  GHOST,
  RULER,
  PUSH,
  SPOT,
  FAN,
  ...VISITORS.map(speedMark),
  ...upTo(MOST.events).map(eventMark),
  ...upTo(MOST.sights).map(sightMark),
  ...upTo(MOST.dates).map(dateMark),
  ...upTo(2).map(skyMark),
].map((id) => ({ id, label: '' }));

export interface VisitorMark {
  id: string;
  text: string;
  /** Relative to the camera, km. */
  at: Vec3;
  /** CSS pixels to the right and down from there. */
  by: readonly [x: number, y: number];
  /** To the right of all of this body, however large it is in view. */
  beside?: VisitorId;
  /** In the middle of its place, instead of to the right. */
  centered?: boolean;
  /** Written even where something else is. */
  needed?: boolean;
}

/** The one that the story follows, or all of them. */
export function visitorsInView(simulation: Simulation): readonly VisitorId[] {
  const alone = visitorInView(simulation);
  return alone ? [alone] : VISITORS;
}

const fromCamera = ({ rig }: Simulation, place: Readonly<Vec3>): Vec3 =>
  sub([0, 0, 0], place, rig.position);

/** Seconds in which a line comes and goes. */
const FADE = 0.7;

/** What a line stands for: light that somebody sees, a length, or a push. */
export type LineKind = 'light' | 'length' | 'push';
export interface Line {
  /** Relative to the camera, km. */
  from: Vec3;
  to: Vec3;
  kind: LineKind;
  text: string;
  /** 0 to 1. */
  shown: number;
}

/** Lines of sight at this second of the story. */
export function sightsInView(simulation: Simulation): Line[] {
  const { visitors, views } = simulation;
  const { story, seconds } = visitors;
  const { sights = [] } = story.stageAt(seconds);
  const since = seconds - story.stageStarts[story.stages.indexOf(story.stageAt(seconds))];
  return sights.flatMap(({ body, visitor = visitorInView(simulation), text, seen, from, to }) => {
    const [own, other] = [visitor && views.get(visitor), views.get(body)];
    const shown = Math.min(ramp(since, from, from + FADE), 1 - ramp(since, to - FADE, to));
    if (!own || !own.available || !other?.available || shown <= 0) return [];
    // Light goes from the visitor to whoever sees it.
    const kind = seen ? 'light' : 'length';
    return [{ from: own.local, to: other.local, text, kind, shown }];
  });
}

/** A visitor that takes up this many marks on the screen gets a ruler, fully so from the second number on. */
const RULED = [5, 9] as const;

/** A length to compare the visitor with, just below it. */
export function rulerInView(simulation: Simulation): Line | null {
  const id = visitorInView(simulation);
  const view = id && simulation.views.get(id);
  if (!view?.available) return null;
  const shown = ramp(view.pixels, ...RULED);
  if (shown === 0) return null;
  const widest = 2 * longestRadius(view.body.radius);
  const long = roundWidth(widest);
  const right = cross([0, 0, 0], view.local, simulation.rig.up);
  const down = cross([0, 0, 0], view.local, right);
  normalize(right, right);
  normalize(down, down);
  const middle = addScaled([0, 0, 0], view.local, down, 0.62 * widest);
  return {
    from: addScaled([0, 0, 0], middle, right, -long / 2),
    to: addScaled([0, 0, 0], middle, right, long / 2),
    text: long < 1 ? `${Math.round(long * 1000)} m` : `${long} km`,
    ...{ kind: 'length', shown },
  };
}

/** Closer to the visitor than this, km, the view is about the visitor and not about its path. */
const CLOSE = 3e5;
/** Smallest angle between the Sun and a mark, radians. */
const APART = 0.035;

/** What has happened so far to the visitor in view, on its path. */
export function eventsInView(simulation: Simulation) {
  const id = visitorInView(simulation);
  if (!id) return [];
  const { tdb } = simulation.snapshot;
  const sun = simulation.views.get('sun');
  if ((simulation.views.get(id)?.cameraDistance ?? 0) < CLOSE) return [];
  return pathEvents[id].flatMap(({ date, mark }) => {
    const place = dateOf(date) <= tdb && visitorPlace(simulation, id, dateOf(date));
    const at = place && fromCamera(simulation, place);
    // From far out, all of them would lie on top of the Sun.
    return at && sun && distance(at, sun.local) > APART * length(at) ? [{ at, mark }] : [];
  });
}

/** The two places of ’Oumuamua show as soon as they are this far apart, in distances of the camera. */
const APART_FROM = 0.02;

/** Where ’Oumuamua would be without the push, relative to the camera. */
export function ghostInView(simulation: Simulation): Vec3 | null {
  if (visitorInView(simulation) !== 'oumuamua') return null;
  const gap = gapWithoutPush(simulation, simulation.snapshot.tdb);
  const own = simulation.views.get('oumuamua');
  if (!gap || !own?.available) return null;
  // From close by it is somewhere off to the side, and from far away both are in one place.
  const share = length(gap) / own.cameraDistance;
  return share > APART_FROM && share < 1 ? add([0, 0, 0], own.local, gap) : null;
}

/** Camera distances between which the two bright spots of Borisov show, and their radius, km. */
const SPOTS = { from: 60, to: 4000, radius: 42 };

interface Spot {
  /** Relative to the camera, km. */
  at: Vec3;
  /** From the Sun, of length 1. */
  away: Vec3;
  radius: number;
  shown: number;
}

/** The celestial north pole on the axes of the scene. */
const NORTH = apply([0, 0, 0], ICRF_TO_ECLIPTIC, [0, 0, 1]);

/** The nucleus of Borisov and what probably came off, as two spots that are about as bright. */
export function spotsInView(simulation: Simulation): Spot[] {
  const id = visitorInView(simulation);
  const [own, sun, earth] = ['borisov', 'sun', 'earth'].map((one) => simulation.views.get(one));
  if (id !== 'borisov' || !own?.available || !sun || !earth) return [];
  const { cameraDistance } = own;
  const clear = Math.min(
    ramp(cameraDistance, SPOTS.from, 2 * SPOTS.from),
    1 - ramp(cameraDistance, 0.6 * SPOTS.to, SPOTS.to),
  );
  if (clear <= 0) return [];
  const away = sub([0, 0, 0], own.position, sun.position);
  normalize(away, away);
  const spots: Spot[] = [{ at: own.local, away, radius: SPOTS.radius, shown: clear }];
  const second = secondSpotAt(simulation.snapshot.tdb);
  if (second) {
    const south = southOnSky(sub([0, 0, 0], own.position, earth.position), NORTH);
    const at = addScaled([0, 0, 0], own.local, south, second.apart);
    spots.push({ at, away, radius: SPOTS.radius, shown: clear * second.shown });
  }
  return spots;
}

/** The dust of 3I/ATLAS that still leaves towards the Sun: how far it gets, km, and its tip relative to the camera. */
function fanInView(simulation: Simulation): { reach: number; tip: Vec3; shown: number } | null {
  const [own, sun] = [simulation.views.get('atlas-3i'), simulation.views.get('sun')];
  const { fan } = cometActivity['atlas-3i'];
  const shown = fanShare(cometActivity['atlas-3i'], simulation.snapshot.tdb);
  if (visitorInView(simulation) !== 'atlas-3i' || !own?.available || !sun || !shown) return null;
  const toSun = sub([0, 0, 0], sun.position, own.position);
  const far = length(toSun);
  const reach = fanReach(fan, far / AU_KM);
  return { reach, tip: addScaled([0, 0, 0], own.local, toSun, reach / far), shown };
}

/** How far from the middle of a visitor its name would lie on something bright, km. */
export function glareOf(simulation: Simulation, id: VisitorId): number {
  // Only while there are two spots to look at. On the way out the camera passes through the glow.
  const [spot, second] = id === 'borisov' ? spotsInView(simulation) : [];
  if (spot && second) return 0.6 * spot.radius * second.shown;
  const fan = id === 'atlas-3i' ? fanInView(simulation) : null;
  return fan ? fan.reach * fan.shown : 0;
}

/** Length of the arrow for the push, in distances of the camera. */
const ARROW = 0.3;
/** Which way the push of ’Oumuamua goes, while the story is about it. */
export function pushInView(simulation: Simulation): Line | null {
  const ghost = ghostInView(simulation);
  const [own, sun] = [simulation.views.get('oumuamua'), simulation.views.get('sun')];
  if (!ghost || !own || !sun) return null;
  const away = sub([0, 0, 0], own.position, sun.position);
  const to = addScaled([0, 0, 0], own.local, away, (ARROW * own.cameraDistance) / length(away));
  const shown = ramp(distance(ghost, own.local) / own.cameraDistance, APART_FROM, 2 * APART_FROM);
  return { from: own.local, to, kind: 'push', text: 'Push, away from the Sun', shown };
}

/** Far enough to look infinitely far, but still in view, km. */
const SKY = 2e12;
/** Closer to the Sun than this, au, neither end of the path is what the view is about. */
const FAR_OUT = 12;

/** Where the visitor in view comes from or goes to, among the stars. */
export function skyMarksInView(simulation: Simulation): { at: Vec3; text: string }[] {
  const id = visitorInView(simulation);
  const path = id && knownPath(simulation, id);
  const [own, sun] = [id && simulation.views.get(id), simulation.views.get('sun')];
  if (!path || !own?.available || !sun) return [];
  if (distance(own.position, sun.position) < FAR_OUT * AU_KM) return [];
  const { from, to } = skySigns[id];
  const coming = simulation.snapshot.tdb < path.days[path.days.length >> 1];
  const way = coming ? comesFrom(path) : goesTo(path);
  return [{ at: scale([0, 0, 0], way, SKY / length(way)), text: coming ? from : to }];
}

/** Angle from the middle of the picture within which a text still fits, radians. */
const ROOM_ASIDE = 0.28;
/** The middle of a line, or as close to it as is in the picture. */
function middleInView({ rig }: Simulation, from: Readonly<Vec3>, to: Readonly<Vec3>): Vec3 {
  const at: Vec3 = [0, 0, 0];
  for (let share = 0.5; share > 0; share -= 0.05) {
    lerp(at, from, to, share);
    if (-dot(at, rig.backward) > Math.cos(ROOM_ASIDE) * length(at)) break;
  }
  return at;
}

/** Dates get a name from this many CSS pixels between them on. */
const DATE_ROOM = 86;

const km = (value: number): string =>
  value < 1e6
    ? `${(Math.round(value / 100) * 100).toLocaleString('en-US')} km`
    : `${(value / 1e6).toFixed(value < 1e8 ? 1 : 0)} million km`;
const light = (value: number): string => {
  const seconds = value / SPEED_OF_LIGHT_KMS;
  return seconds < 90
    ? `${seconds.toFixed(0)} s`
    : `${(seconds / 60).toFixed(seconds < 600 ? 1 : 0)} min`;
};

export function locateVisitorMarks(simulation: Simulation): VisitorMark[] {
  const { views, snapshot } = simulation;
  const marks: VisitorMark[] = [];
  const sun = snapshot.get('sun');
  for (const id of visitorsInView(simulation)) {
    const [view, own] = [views.get(id), snapshot.get(id)];
    if (!view?.available || !own || !sun) continue;
    const speed = distance(own.velocity, sun.velocity);
    marks.push({
      id: speedMark(id),
      text: `${speed.toFixed(1)} km/s`,
      at: view.local,
      by: [8, 14],
      beside: id,
      needed: true,
    });
  }
  sightsInView(simulation).forEach(({ from, to, text, kind, shown }, i) => {
    if (shown < 0.5) return;
    const far = distance(from, to);
    const words =
      kind === 'light' ? `${text}: ${km(far)}, light takes ${light(far)}` : `${text}: ${km(far)}`;
    marks.push({
      id: sightMark(i),
      text: words,
      at: middleInView(simulation, from, to),
      by: [0, 16],
      centered: true,
    });
  });
  const ruler = rulerInView(simulation);
  if (ruler) {
    const at = lerp([0, 0, 0], ruler.from, ruler.to, 0.5);
    marks.push({ id: RULER, text: ruler.text, at, by: [0, 14], centered: true, needed: true });
  }
  const ghost = ghostInView(simulation);
  const own = views.get('oumuamua');
  if (ghost && own) {
    const gap = distance(ghost, own.local);
    const push = pushInView(simulation);
    if (push) marks.push({ id: PUSH, text: push.text, at: push.to, by: [8, 0] });
    marks.push({ id: GHOST, text: `Without the push: ${km(gap)} behind`, at: ghost, by: [12, 0] });
  }
  const [, second] = spotsInView(simulation);
  if (second && second.shown > 0.4) {
    marks.push({ id: SPOT, text: 'Second spot, 230 km away', at: second.at, by: [34, 0] });
  }
  const fan = fanInView(simulation);
  // Only from close by. From further away it is a dot.
  if (fan && fan.shown > 0.5 && fan.reach > 0.1 * length(fan.tip))
    marks.push({ id: FAN, text: 'Dust towards the Sun', at: fan.tip, by: [8, -10] });
  skyMarksInView(simulation).forEach(({ at, text }, i) =>
    marks.push({ id: skyMark(i), text, at, by: [14, 0] }),
  );
  eventsInView(simulation).forEach(({ at, mark }, i) =>
    marks.push({ id: eventMark(i), text: mark, at, by: [10, -16] }),
  );
  return marks;
}

/** Round dates on the paths. @param pixels CSS pixels per unit of slope */
export function locateVisitorDates(simulation: Simulation, pixels: number): VisitorMark[] {
  const { snapshot } = simulation;
  const marks: VisitorMark[] = [];
  let used = 0;
  for (const id of visitorsInView(simulation)) {
    // The big steps first, because they get the room.
    const dates = datesOn(simulation, id)
      .map((date) => ({ ...date, at: fromCamera(simulation, date.place) }))
      .filter(({ gap, at }) => (gap / length(at)) * pixels > DATE_ROOM)
      .sort(
        (a, b) =>
          b.rank - a.rank || Math.abs(a.tdb - snapshot.tdb) - Math.abs(b.tdb - snapshot.tdb),
      );
    for (const { text, at } of dates) {
      if (used >= MOST.dates) break;
      marks.push({ id: dateMark(used++), text, at, by: [8, 10] });
    }
  }
  return marks;
}
