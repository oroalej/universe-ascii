import { bodyById } from '@/core/bodies/index.ts';
import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { ageAt } from '@/core/cosmos/cosmology.ts';
import { length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { DISTANCE as MOON_AWAY } from '@/core/moon/drift.ts';
import { capitalised, figures } from '@/core/reach/words.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { FAMOUS, realFlights } from '@/core/trip/flown.ts';
import { type FarId, type Goal, isFar } from '@/core/trip/goals.ts';
import type { Machine } from '@/core/trip/machines.ts';
import { type Film, GO, secondsFor, secondsTo, type TripStageId } from '@/core/trip/story.ts';
import { dayText, farText, timeText, whole, YEAR } from '@/core/trip/units.ts';
import type { Way } from '@/core/trip/way.ts';

/** What a trip says. All numbers follow from the way there and from the speed. */

const widthOf = (id: string): number => 2 * bodyById(id)!.radius.mean;
export const EARTH_WIDE = widthOf('earth');
const MOON_WIDE = widthOf('moon');
const MILKY_WAY_WIDE = 100_000 * LIGHT_YEAR_KM;

/** How far the goal is, or how long the curve is that leads there, km. */
export const kmOf = (way: Way): number => (way.coast ? way.flownAt(way.km) : way.km);
/** How long the trip takes, as a text. */
export const tripText = (machine: Machine, way: Way): string => timeText(secondsTo(machine, way));

/** A lifetime that others are measured by, years. */
const LIFETIME = 80;
/** 13.8 billion years, s. */
const AGE_OF_ALL = ageAt(0) * 1e9 * YEAR;

/** A long time next to one that people know, or null for one that needs no help. */
export function timeCompared(seconds: number): readonly [label: string, value: string] | null {
  const years = seconds / YEAR;
  if (seconds >= AGE_OF_ALL) {
    return ['Ages of the universe', figures(seconds / AGE_OF_ALL, 2)];
  }
  if (years < 1.5 * LIFETIME || years > 1e6) return null;
  return [`Lives of ${LIFETIME} years`, figures(years / LIFETIME, 2)];
}

/** From the middle of the Earth to that of the Moon at the end of a way there, km. */
export const toMoon = ({ fromEarth, km, beside }: Way): Vec3 =>
  sub([0, 0, 0], fromEarth(km), beside);
/** How many Earths fit next to each other between the surfaces of the Earth and the Moon, km. */
export const earthsBetween = (km: number): number =>
  Math.floor((km - EARTH_WIDE / 2 - MOON_WIDE / 2) / EARTH_WIDE);

/** At what speed the straight trips go. */
export const speedOf = ({ ofToday }: Machine): string =>
  ofToday ? 'its speed of today' : 'its top speed';

/** What is at the end of the far ways. */
const BEYOND: Record<FarId, string> = {
  edge: 'There the wind of the Sun ends. No known planet of the Sun is that far out',
  star: 'Proxima Centauri, the closest star after the Sun',
  galaxy: 'The middle of the Milky Way, one of many billions of galaxies',
  all: 'Space grows. In truth, no machine could ever get there',
};

interface Remark {
  text: string;
  from: number;
  to: number;
}
const known = new WeakMap<Film, Map<Machine, readonly Remark[]>>();

/** One line at a time on what the distance means. */
function remarksFor(machine: Machine, film: Film): readonly Remark[] {
  let ofFilm = known.get(film);
  if (!ofFilm) known.set(film, (ofFilm = new Map()));
  let list = ofFilm.get(machine);
  if (!list) ofFilm.set(machine, (list = remarksOf(machine, film)));
  return list;
}

function remarksOf(machine: Machine, film: Film): readonly Remark[] {
  const { way, out, back, there } = film;
  const { goal } = way;
  const { size, inText: { short } = machine } = machine;
  const vehicle = capitalised(short);
  const needs = (length: number): string => timeText(secondsFor(machine, way, length));
  const list: Remark[] = [
    {
      text: `The Earth is ${whole(EARTH_WIDE)} km wide. ${vehicle} takes ${needs(EARTH_WIDE)} to go as far`,
      ...{ from: GO + 1.2, to: out.leave + 1 },
    },
    {
      text: `${vehicle} is ${size.toLocaleString('en-US')} m long. From here it is far too small to see`,
      ...{ from: out.leave + 1, to: out.arrive - 1 },
    },
  ];
  const total = secondsTo(machine, way);
  const lines: string[] = [];
  if (goal.id === 'moon') {
    lines.push(
      `On this day, ${earthsBetween(length(toMoon(way)))} Earths fit between the Earth and the Moon`,
    );
  } else if (!isFar(goal.id) || goal.id === 'edge') {
    lines.push(`This way is ${figures(kmOf(way) / MOON_AWAY, 3)} times as long as to the Moon`);
  }
  const light = timeText(kmOf(way) / SPEED_OF_LIGHT_KMS);
  lines.push(`Light needs ${light} for this way, and nothing is faster`);
  const [, lives] = timeCompared(total) ?? [];
  if (lives) {
    const ages = total >= AGE_OF_ALL;
    lines.push(
      ages
        ? `${lives} times as long as the universe has been there`
        : `That is ${lives} lives of ${LIFETIME} years, one after the other`,
    );
  }
  if (goal.id === 'galaxy') {
    lines.push(`Once across all of the Milky Way: ${needs(MILKY_WAY_WIDE)}`);
  }
  if (isFar(goal.id)) lines.push(BEYOND[goal.id]);
  const flown = realFlights[goal.id]?.find(({ name }) => name === FAMOUS[goal.id]);
  const real = flown && `${flown.name} really got there, after ${flown.time}`;
  if (real && !back) lines.push(real);
  const [from, to] = [out.arrive - 1, back ? back.leave + 1 : there];
  const each = (to - from) / lines.length;
  lines.forEach((text, i) => {
    const last = i === lines.length - 1 && !back;
    list.push({ text, from: from + i * each, to: last ? Infinity : from + (i + 1) * each });
  });
  if (back) {
    list.push({
      text: 'Almost there. The film slows down again now, to show the end of the way',
      ...{ from: back.leave + 1, to: back.arrive - 0.5 },
    });
    const wide = widthOf(goal.id);
    const text = way.coast
      ? `${goal.name} is ${whole(wide)} km wide, ${compared(wide)}`
      : `${goal.name} is ${whole(wide)} km wide. ${vehicle} takes ${needs(wide)} to go as far`;
    const next = real ? there + 2 : Infinity;
    list.push({ text, from: back.arrive - 0.5, to: next });
    if (real) list.push({ text: real, from: next, to: Infinity });
  }
  return list;
}
/** The width of a body next to that of the Earth. */
const compared = (wide: number): string => {
  const times = wide / EARTH_WIDE;
  return times >= 1
    ? `${figures(times, 2)} times as wide as the Earth`
    : `${figures(100 * times, 2)}% of the width of the Earth`;
};

export const remarkAt = (machine: Machine, film: Film, seconds: number): string | null =>
  remarksFor(machine, film).find(({ from, to }) => seconds >= from && seconds < to)?.text ?? null;

/** When a straight trip begins, and why then. */
function startOf({ goal, leaves }: Way): string {
  if (goal.kind === 'far') return 'It leaves today';
  if (goal.id === 'moon') return `It leaves on ${dayText(leaves)}, when the Moon is full`;
  return `It leaves on ${dayText(leaves)}, when ${goal.inText} is closest to the Earth next`;
}

/** What the card says about a part of the film. */
export function tell(machine: Machine, film: Film, id: TripStageId): string {
  const { size, inText: { name } = machine } = machine;
  const { way } = film;
  const { goal, coast } = way;
  const total = tripText(machine, way);
  const long = `${capitalised(name)} is ${size.toLocaleString('en-US')} m long, and the Earth ${whole(EARTH_WIDE)} km wide.`;
  switch (id) {
    case 'ready':
      return coast
        ? `${long} It leaves on ${dayText(coast.leaves)}${goal.id === 'moon' ? ', to meet the full Moon' : `, the next good day for a flight to ${goal.inText}. On most other days it would need much more fuel`}.`
        : `${long} ${startOf(way)}. From here on it goes straight ahead at ${speedOf(machine)}.`;
    case 'away':
      return coast
        ? 'One push of the engines, and they are off again. From here on nothing drives it. It is only held by the Earth and the Sun, like a stone that was thrown. That is how almost all spacecraft get to other worlds.'
        : 'The film begins slowly, and then runs faster and faster. The time and the distance at the top of the picture stay true.';
    case 'way':
      return onTheWay(way, total);
    case 'there':
      return atTheEnd(way, total);
  }
}

function onTheWay(way: Way, total: string): string {
  const { id, inText } = way.goal;
  const far = farText(kmOf(way));
  if (way.coast && id === 'moon') {
    return `The way is half of a long ellipse around the Earth, ${far} long. The Earth holds the ship back all the way, so it gets slower and slower. The Moon comes along just in time.`;
  }
  if (way.coast) {
    return `The way is a part of an ellipse around the Sun, ${far} long. ${capitalised(inText)} is somewhere else when the flight begins. Both have to get to the same place on the same day.`;
  }
  switch (id) {
    case 'moon':
      return `Everything here is true to scale. The way to the Moon is ${far} long, and almost all of it is empty.`;
    case 'edge':
      return `This is ${far} away. Of all spacecraft, only the two Voyagers are known to have crossed this edge, after 35 and 41 years.`;
    case 'star':
      return `The next star is Proxima Centauri, ${figures(way.km / LIGHT_YEAR_KM, 3)} light-years away. The Sun and all planets are one dot in this picture.`;
    case 'galaxy':
      return `The Sun is one of at least 100 billion stars in the Milky Way. To its middle it is ${far}.`;
    case 'all':
      return `The place that sent the oldest light we can see is now ${far} away. Space grows in the meantime, so the trip would never end. The time is for space that stands still.`;
    default:
      return `On ${dayText(way.leaves)}, when ${inText} is closest to the Earth next, the way is ${far} long. In this film all planets wait where they are. In truth they would move on in ${total}.`;
  }
}

function atTheEnd(way: Way, total: string): string {
  const { id, inText } = way.goal;
  if (way.coast) {
    return `It gets to ${inText} after ${total}, on ${dayText(way.coast.arrives)}. To stay there, it has to brake then, or it flies past.`;
  }
  if (id === 'all')
    return `${total}, if space stood still. It does not: most of what we see is out of reach for ever.`;
  return `It gets to ${inText} after ${total}, without a stop, and with nothing that pulls or brakes on the way.`;
}

/** Sources for what a trip says about the way, whatever the vehicle. */
export const TRIP_SOURCES: readonly string[] = [
  'JPL DE440: where the planets are on each date, and their masses',
  'IAU Working Group on Cartographic Coordinates 2015: sizes of the Earth, the Moon and the planets',
  'NASA, Moon facts: 384,400 km away on average',
  'NASA, Voyager: edge of the solar wind, 2012 and 2018',
  'Gaia DR3: distance of Proxima Centauri',
  'NASA, “How big is our galaxy, the Milky Way?”',
  'GRAVITY Collaboration 2021, A&A 647, A59: distance to the middle of the Milky Way',
  'Planck Collaboration 2020, A&A 641, A6: the age of the universe, and where its oldest light is now',
];

/** Whether a vehicle could really go to a place. */
export function couldGo({ name, truly, elsewhere }: Machine, { id }: Goal): string {
  const own = realFlights[id]?.find((flight) => flight.name === name);
  if (own) {
    return `It did. It left in ${own.year} and took ${own.time}. But it did not fly straight ahead, and it was not always this fast.`;
  }
  if (id === 'all') return 'No. Space grows, and nothing that leaves now could ever get there.';
  if (id === 'star' || id === 'galaxy') {
    return 'No. Of all that people have built, Voyager 1 is the farthest away. That is less than a thousandth of the distance to the next star.';
  }
  return elsewhere?.[id] ?? truly;
}
