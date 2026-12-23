import { AMONG_GALAXIES, type ReachView } from '@/app/reach.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { EVENT_HORIZON_MPC, MPC_KM } from '@/core/cosmos/cosmology.ts';
import { apply, applyTranspose } from '@/core/math/mat3.ts';
import { add, distance, sub, type Vec3 } from '@/core/math/vec3.ts';
import { brightStars } from '@/core/reach/brightStars.ts';
import { flashArrival } from '@/core/reach/flash.ts';
import { agoOf, distanceOfView, earthMoments, yearsSeen } from '@/core/reach/lookBack.ts';
import { messages } from '@/core/reach/messages.ts';
import { broadcasts, FIRST_ESCAPE } from '@/core/reach/radio.ts';
import { flightText, whenText, yearsText } from '@/core/reach/words.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { cosmicMarks } from '@/scene/cosmicMarks.ts';
import { isBrightest, isMinor } from '@/scene/starMarks.ts';

/** Something on the map that light from the Earth gets to. */
export interface ReachMark {
  id: string;
  text: string;
  /** Relative to the camera, km. */
  at: Vec3;
  /** Seconds of the story since the light got there. Negative before that. */
  age: number;
  /** Those with a lower one get their name first. */
  rank: number;
  /** Where a click leads: an id for `focusBody`. */
  link: string | null;
  /** A line runs there from the Earth. */
  joined: boolean;
}

/** A ring around the Earth that says how far something is, or how far it got. */
export interface ReachRing {
  text: string;
  km: number;
  color: Readonly<Vec3>;
}

/** Rings at once: more than any part of the story ever needs. */
export const MOST_RINGS = 24;
/** Names at once. More would hide what they are about. */
const MOST_NAMES = 28;
/** Names of places at these distances, in those of the light so far. Closer to the Earth they would pile up. */
const NAMED = { from: 0.05, to: 1.7 };
/** Seconds since an arrival that count as long ago. */
const LONG_AGO = 99;

interface Candidate {
  id: string;
  name: string;
  at: Vec3;
  km: number;
  rank: number;
  link: string | null;
}

/** Everything with a name that is about as far away as the light has got, apart from the solar system. */
function candidates(simulation: Simulation, view: ReachView): Candidate[] {
  const { rig, reach, starViews } = simulation;
  const [least, most] = [NAMED.from * view.km, NAMED.to * view.km];
  const list: Candidate[] = [];
  const add = (
    id: string,
    name: string,
    place: Readonly<Vec3>,
    rank: number,
    link: string | null,
  ) => {
    const km = distance(place, reach.origin);
    if (km < least || km > most) return;
    list.push({ ...{ id, name, km, rank, link }, at: sub([0, 0, 0], place, rig.position) });
  };
  if (view.km < 3000 * LIGHT_YEAR_KM) {
    for (const { star, position } of starViews.map) {
      const rank = isBrightest(star) ? 1 : isMinor(star) ? 4 : star.planets ? 2.5 : 3;
      add(star.id, star.name, position, rank, star.id);
    }
    for (const { id, name, position, magnitude } of brightStars) {
      add(id, name, position, 1.5 + magnitude / 4, null);
    }
  }
  // Nebulae and galaxies, as far as they have a name in this view anyway.
  cosmicMarks(simulation).forEach(({ id, name, offset }, i) => {
    const place = simulation.cosmos.place(id);
    if (place) add(id, name, place.position, 1.2 + i / 20, id);
    else if (view.km > AMONG_GALAXIES) {
      list.push({ ...{ id, name, km: 0, rank: 0, link: null }, at: offset });
    }
  });
  return list;
}

/** Finds the second of the story at which light had come so far. */
class Moments {
  private readonly known = new Map<string, { value: number; seconds: number }>();

  at(simulation: Simulation, id: string, value: number): number {
    const { reach } = simulation;
    const key = `${reach.id} ${id}`;
    const last = this.known.get(key);
    // A planet moves a little until the light is there.
    if (last && Math.abs(last.value / value - 1) < 1e-4) return last.seconds;
    const seconds = value === Infinity ? Infinity : reach.course.secondsAt(value);
    this.known.set(key, { value, seconds });
    return seconds;
  }
}
const moments = new Moments();

const ageOf = (simulation: Simulation, id: string, value: number, past: boolean): number => {
  const age = simulation.reach.seconds - moments.at(simulation, id, value);
  // At the very end of a story everything counts as reached by its last second.
  return past ? Math.max(0, age) : Math.min(-1e-3, Math.max(-LONG_AGO, age));
};

function flashMarks(simulation: Simulation, view: ReachView): ReachMark[] {
  const { reach } = simulation;
  const marks: ReachMark[] = [];
  const stops = new Set<string>();
  for (const { stop, place, km, seconds } of view.arrivals) {
    stops.add(stop.id);
    if (!place || km < NAMED.from * view.km || km > NAMED.to * view.km) continue;
    const past = reach.value >= seconds;
    marks.push({
      ...{ id: stop.id, rank: 0, joined: true },
      text: past ? `${stop.name} · ${flightText(seconds)}` : stop.name,
      at: sub([0, 0, 0], place, simulation.rig.position),
      age: ageOf(simulation, stop.id, seconds, past),
      link: stop.id,
    });
  }
  if (view.km < 0.3 * LIGHT_YEAR_KM) return marks;
  for (const { id, name, km, at, rank, link } of candidates(simulation, view)) {
    if (stops.has(id)) continue;
    const seconds = flashArrival(km);
    const past = reach.value >= seconds;
    const text = past
      ? `${name} · ${flightText(seconds)}`
      : seconds === Infinity
        ? `${name} · never`
        : name;
    const age = ageOf(simulation, id, seconds, past);
    marks.push({ ...{ id, at, rank, link, age }, text: km === 0 ? name : text, joined: false });
  }
  return marks;
}

/** The brightest signs of us travel along beams. This is where each message is, and how that is said. */
export interface Beam {
  id: string;
  /** Unit vector from the Earth. */
  towards: Vec3;
  /** Light-years from the Earth to the front of the message, and to its star. */
  reached: number;
  distance: number;
  /** Years since it was sent. Negative before that. */
  years: number;
}

export const beamsIn = (simulation: Simulation): Beam[] =>
  messages.map(({ id, sent, distance: far, position }) => {
    const years = simulation.reach.value - sent;
    const size = far * LIGHT_YEAR_KM;
    return {
      ...{ id, distance: far, years, reached: Math.min(far, Math.max(0, years)) },
      towards: position.map((value) => value / size) as Vec3,
    };
  });

function radioMarks(simulation: Simulation, view: ReachView): ReachMark[] {
  const year = simulation.reach.value;
  const marks: ReachMark[] = [];
  const beams = beamsIn(simulation);
  messages.forEach((message, i) => {
    const { towards, reached, years, distance: far } = beams[i];
    if (years < 0) return;
    const past = years >= far;
    const at = view.center.map(
      (value, axis) => value + towards[axis] * reached * LIGHT_YEAR_KM,
    ) as Vec3;
    const age = ageOf(simulation, message.id, message.arrives, past);
    const fresh = past && age < 3.5;
    if (past && !fresh) return;
    marks.push({
      ...{ id: `to-${message.id}`, at, age, link: message.star, joined: false },
      text: past ? `${message.target} · ${message.name} arrives` : message.name,
      rank: fresh ? -1 : 1.9,
    });
  });
  for (const { id, name, km, at, rank, link } of candidates(simulation, view)) {
    const left = year - km / LIGHT_YEAR_KM;
    const past = left >= FIRST_ESCAPE;
    marks.push({
      ...{ id, at, link, rank: past ? rank : rank + 1, joined: false },
      text: past ? `${name} · hears ${Math.floor(left)}` : name,
      age: ageOf(simulation, id, FIRST_ESCAPE + km / LIGHT_YEAR_KM, past),
    });
  }
  return marks;
}

function seenMarks(simulation: Simulation, view: ReachView): ReachMark[] {
  const { reach } = simulation;
  const beginning = agoOf(earthMoments[earthMoments.length - 1], reach.today);
  return candidates(simulation, view).map(({ id, name, km, at, rank, link }) => {
    if (km === 0) return { ...{ id, at, rank, link }, text: name, age: LONG_AGO, joined: false };
    const ago = yearsSeen(km);
    const past = ago <= reach.value;
    const seen = ago > beginning ? 'sees no Earth yet' : `sees ${whenText(ago, reach.today)}`;
    return {
      ...{ id, at, link, rank: past ? rank : rank + 2 },
      text: past ? `${name} · ${seen}` : name,
      age: ageOf(simulation, id, ago, past),
      joined: past && rank < 3,
    };
  });
}

const KINDS = { flash: flashMarks, radio: radioMarks, seen: seenMarks };
let last: { view: ReachView; marks: readonly ReachMark[] } | null = null;

/** What gets a name in this frame, the most important first. */
export function reachMarks(simulation: Simulation): readonly ReachMark[] {
  const view = simulation.reachView;
  if (!view) return [];
  if (last?.view === view) return last.marks;
  const marks = KINDS[view.id](simulation, view)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MOST_NAMES);
  last = { view, marks };
  return marks;
}

const COLOR = {
  scale: [0.1, 0.22, 0.34],
  shell: [0.3, 0.24, 0.55],
  limit: [0.95, 0.2, 0.12],
  sent: [0.75, 0.42, 0.12],
  weak: [0.42, 0.16, 0.1],
  seen: [0.5, 0.36, 0.12],
} satisfies Record<string, Vec3>;

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;
const scaleRing = (text: string, km: number): ReachRing => ({ text, km, color: COLOR.scale });
/** Round distances, to read the others from. */
const SCALE: readonly ReachRing[] = [
  ...(
    [
      ['1 light-second', 1],
      ['10 light-seconds', 10],
      ['1 light-minute', MINUTE],
      ['10 light-minutes', 10 * MINUTE],
      ['1 light-hour', HOUR],
      ['5 light-hours', 5 * HOUR],
      ['1 light-day', DAY],
      ['10 light-days', 10 * DAY],
      ['100 light-days', 100 * DAY],
    ] as const
  ).map(([text, seconds]) => scaleRing(text, seconds * SPEED_OF_LIGHT_KMS)),
  scaleRing('1 light-year', LIGHT_YEAR_KM),
  ...[1, 10, 100, 1000, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9]
    .flatMap((power) => [3 * power, 10 * power])
    .filter((years) => years <= 1e10)
    .map((years) =>
      scaleRing(yearsText(years).replace(' years', ' light-years'), years * LIGHT_YEAR_KM),
    ),
];

const LIMIT: ReachRing = {
  text: 'Light of today never gets past here',
  km: EVENT_HORIZON_MPC * MPC_KM,
  color: COLOR.limit,
};
/** From this share of the way on, the limit comes into view. */
const LIMIT_FROM = 0.06;

function ringsOf(simulation: Simulation, view: ReachView): ReachRing[] {
  const { reach } = simulation;
  if (view.id === 'flash') {
    const shells = view.arrivals
      .filter(({ place }) => place === null)
      .map(({ stop, km, seconds }) => ({
        text: reach.value >= seconds ? `${stop.name} · ${flightText(seconds)}` : stop.name,
        ...{ km, color: COLOR.shell },
      }));
    return [...shells, ...(view.km > LIMIT_FROM * LIMIT.km ? [LIMIT] : []), ...SCALE];
  }
  if (view.id === 'radio') {
    const waves = broadcasts.flatMap(({ ring, year, escapes }) => {
      const km = (reach.value - year) * LIGHT_YEAR_KM;
      if (!ring || km <= 0) return [];
      return [
        { text: `${ring} ${Math.floor(year)}`, km, color: escapes ? COLOR.sent : COLOR.weak },
      ];
    });
    return [...waves, ...SCALE];
  }
  return [...momentRingsOf(reach.today), ...SCALE];
}

let momentRings: ReachRing[] | null = null;
/** The rings stay where they are: only the moments that belong to them move on, by a hair. */
const momentRingsOf = (today: number): ReachRing[] =>
  (momentRings ??= earthMoments.map((moment) => {
    const ago = agoOf(moment, today);
    const when = whenText(ago, today);
    return { text: `${moment.ring}, ${when}`, km: distanceOfView(ago), color: COLOR.seen };
  }));

/** Sizes, in distances of the camera, between which a ring is drawn. */
const SHOWN = { from: 0.035, full: 0.1, fades: 0.75, to: 1.25 };
const between = (value: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (value - from) / (to - from)));

export interface DrawnRing extends ReachRing {
  strength: number;
  /** Whether its name goes to the left, where the round distances are, so that both can be read. */
  left: boolean;
}

/** The rings that are in view. */
export function reachRings(simulation: Simulation): DrawnRing[] {
  const view = simulation.reachView;
  if (!view) return [];
  return ringsOf(simulation, view).flatMap((ring) => {
    const size = ring.km / view.unit;
    const strength =
      between(size, SHOWN.from, SHOWN.full) * (1 - between(size, SHOWN.fades, SHOWN.to));
    return strength > 0.01 ? [{ ...ring, strength, left: ring.color === COLOR.scale }] : [];
  });
}

/** How far from the middle of the picture the names of rings are, radians around the ring. */
const NAME_TURN = 0.62;

/** Where the name of a ring goes: on its near side, relative to the camera, km. */
export function ringNameAt({ center, plane }: ReachView, { km, left }: DrawnRing): Vec3 {
  const eye = applyTranspose([0, 0, 0], plane, center);
  const angle = Math.atan2(-eye[1], -eye[0]) + (left ? -NAME_TURN : NAME_TURN);
  const at = apply([0, 0, 0], plane, [km * Math.cos(angle), km * Math.sin(angle), 0]);
  return add(at, at, center);
}
