import { bodyById } from '@/core/bodies/index.ts';
import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { ageAt } from '@/core/cosmos/cosmology.ts';
import { DISTANCE as MOON_AWAY } from '@/core/moon/drift.ts';
import { capitalised, figures, flightText } from '@/core/reach/words.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { formatUtc, MONTHS } from '@/core/time/index.ts';
import { FAMOUS, realFlights } from '@/core/trip/flown.ts';
import { type FarId, isFar } from '@/core/trip/goals.ts';
import type { Machine } from '@/core/trip/machines.ts';
import { type Film, GO, secondsFor, secondsTo, type TripStageId } from '@/core/trip/story.ts';
import type { Way } from '@/core/trip/way.ts';

/** What a trip says. All numbers follow from the way there and from the speed. */

const YEAR = LIGHT_YEAR_KM / SPEED_OF_LIGHT_KMS;
const whole = (value: number): string => Math.round(value).toLocaleString('en-US');

/** "0.8 ms", "35 min 32 s", "222 days", "72 trillion years" */
export function timeText(seconds: number): string {
  if (seconds > 0 && seconds < 0.1) return `${figures(seconds * 1000, 2)} ms`;
  const years = seconds / YEAR;
  if (years >= 999.5e12) return `${figures(years / 1e15, 3)} quadrillion years`;
  if (years >= 999.5e9) return `${figures(years / 1e12, 3)} trillion years`;
  return flightText(seconds);
}

/** "146 m", "42,586 km", "70.7 million km", "40.2 trillion km" */
export function kmText(km: number): string {
  if (km < 1) return `${whole(km * 1000)} m`;
  if (km < 100) return `${km.toFixed(1)} km`;
  if (km < 1e6) return `${whole(km)} km`;
  if (km < 1e9) return `${(km / 1e6).toFixed(km < 1e8 ? 1 : 0)} million km`;
  if (km < 1e12) return `${(km / 1e9).toFixed(2)} billion km`;
  return `${(km / 1e12).toFixed(1)} trillion km`;
}

/** The same, in light-years from among the stars on. */
export function farText(km: number): string {
  const years = km / LIGHT_YEAR_KM;
  if (years < 5) return kmText(km);
  if (years < 999.5e3) return `${figures(years, 3)} light-years`;
  if (years < 999.5e6) return `${figures(years / 1e6, 3)} million light-years`;
  return `${figures(years / 1e9, 3)} billion light-years`;
}

/** "10 December 2028" */
export function dayText(tdb: number): string {
  const [date] = formatUtc(tdb).split(' ');
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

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

/** How many Earths fit next to each other between the surfaces of the Earth and the Moon, km. */
export const earthsBetween = (km: number): number =>
  Math.floor((km - EARTH_WIDE / 2 - MOON_WIDE / 2) / EARTH_WIDE);

/** At what speed the straight trips go. */
export const speedOf = ({ ofToday }: Machine): string =>
  ofToday ? 'its speed of today' : 'its top speed';

/** What is at the end of the far ways. */
const BEYOND: Record<FarId, string> = {
  edge: 'Here the wind of the Sun ends. No known planet of the Sun is this far out',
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
  const needs = (length: number): string => timeText(secondsFor(machine, way, length));
  const list: Remark[] = [
    {
      text: `The Earth is ${whole(EARTH_WIDE)} km wide. It took ${needs(EARTH_WIDE)} to go as far`,
      ...{ from: GO + 1.2, to: out.leave + 1 },
    },
  ];
  const total = secondsTo(machine, way);
  const lines: string[] = [];
  if (goal.id === 'moon') {
    lines.push(`About ${earthsBetween(MOON_AWAY)} Earths fit between the Earth and the Moon`);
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
  const real = flown && `${flown.name} really came here, after ${flown.time}`;
  if (real && !back) lines.push(real);
  const [from, to] = [out.arrive - 1, back ? back.leave + 1 : there];
  const each = (to - from) / lines.length;
  lines.forEach((text, i) => {
    const last = i === lines.length - 1 && !back;
    list.push({ text, from: from + i * each, to: last ? Infinity : from + (i + 1) * each });
  });
  if (back) {
    const wide = widthOf(goal.id);
    const text = way.coast
      ? `${goal.name} is ${whole(wide)} km wide, ${compared(wide)}`
      : `${goal.name} is ${whole(wide)} km wide. ${machine.short} takes ${needs(wide)} to go as far`;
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
  const when = goal.id === 'sun' ? 'is closest' : 'comes closest';
  return `It leaves on ${dayText(leaves)}, when ${goal.inText} ${when} to the Earth`;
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
        ? `${long} It leaves on ${dayText(coast.leaves)}${goal.id === 'moon' ? ', to meet the full Moon' : `, the best day of the next launch window. It takes the least fuel to get to ${goal.inText} then`}.`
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
      return `This is ${far} away. Of all spacecraft, only the two Voyagers have got this far, after 35 and 41 years.`;
    case 'star':
      return `The next star is Proxima Centauri, ${figures(way.km / LIGHT_YEAR_KM, 3)} light-years away. The Sun and all planets are one dot in this picture.`;
    case 'galaxy':
      return `The Sun is one of at least 100 billion stars in the Milky Way. To its middle it is ${far}.`;
    case 'all':
      return `The place that sent the oldest light we can see is now ${far} away. Space grows in the meantime, so the trip would never end. The time is for space that stands still.`;
    default:
      return `It is ${far} to ${inText}, on the day when that is shortest. In this film all planets wait where they are. In truth they would move on in ${total}.`;
  }
}

function atTheEnd(way: Way, total: string): string {
  const { id, inText } = way.goal;
  if (way.coast) {
    return `${capitalised(inText)} after ${total}, on ${dayText(way.coast.arrives)}. To stay there, the ship would have to brake now, or it flies past.`;
  }
  if (id === 'all')
    return `${total}, if space stood still. It does not: most of what we see is out of reach for ever.`;
  return `${capitalised(inText)} after ${total}, without a stop, and with nothing that pulls or brakes on the way.`;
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
