import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { ageAt, MPC_KM, OLDEST_LIGHT_MPC } from '@/core/cosmos/cosmology.ts';
import { KPC_KM, SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';
import { capitalised, figures, flightText } from '@/core/reach/words.ts';
import { starPlace } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM, starDistanceKm } from '@/core/stars/position.ts';
import type { Machine } from '@/core/trip/machines.ts';
import { PASSED, type PassedId } from '@/core/trip/road.ts';
import {
  BEATS,
  COAST,
  type FarId,
  FAR,
  farBeats,
  farShare,
  kmAt,
  pace,
  passing,
  ROAD_KM,
  secondsFor,
  stageAt,
  type TripStageId,
} from '@/core/trip/story.ts';

/** What the trip says about how large space is. All numbers follow from the distances and the speed. */

const YEAR = LIGHT_YEAR_KM / SPEED_OF_LIGHT_KMS;
const whole = (value: number): string => Math.round(value).toLocaleString('en-US');

/** "0.8 ms", "35 min 32 s", "8.2 years", "72 trillion years" */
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

const widthOf = (id: string): number => 2 * bodyById(id)!.radius.mean;
const EARTH_WIDE = widthOf('earth');
const NEXT_STAR = starPlace('proxima-centauri')!.star;
const MILKY_WAY_WIDE = 100_000 * LIGHT_YEAR_KM;

/** From the solar system to the end of each of the last ways, km. */
export const FAR_KM: Readonly<Record<FarId, number>> = {
  star: starDistanceKm(NEXT_STAR),
  galaxy: SUN_GALACTIC_RADIUS_KPC * KPC_KM,
  all: OLDEST_LIGHT_MPC * MPC_KM,
};

/** How far the machine is at a place in the film, km: along the road, and then on the way to each of the last places. */
export function kmDone(seconds: number): number {
  const { id } = stageAt(seconds);
  const i = FAR.findIndex((far) => far === id);
  if (i < 0) return kmAt(seconds);
  const before = i > 0 ? FAR_KM[FAR[i - 1]] : ROAD_KM.edge;
  return Math.max(before, FAR_KM[FAR[i]] * farShare(FAR[i], seconds));
}

const nameOf = (id: PassedId): string => (id === 'moon' ? 'The Moon' : bodyById(id)!.name);
/** What each way to the next body is compared with. */
const times = (km: number, than: number): string => figures(km / than, 2);
const way = (from: PassedId | 'earth', to: PassedId | 'edge'): number =>
  ROAD_KM[to] - ROAD_KM[from];
/** Planets as large as Jupiter that would fit between Jupiter and Saturn. */
const JUPITERS = way('jupiter', 'saturn') / widthOf('jupiter');

const LEGS: Record<PassedId | 'edge', readonly string[]> = {
  moon: ['Apollo 10 really took 76 hours for this way'],
  mars: [
    'No human has ever been this far out',
    `The way to Mars: ${figures(ROAD_KM.mars / ROAD_KM.moon, 3)} times as far as to the Moon`,
  ],
  jupiter: [
    `The way to Jupiter: ${times(way('mars', 'jupiter'), ROAD_KM.mars)} times as long as all the way so far`,
  ],
  saturn: [`About ${figures(JUPITERS, 1)} Jupiters would fit between Jupiter and Saturn`],
  uranus: ['The way to Uranus: as long again as all the way so far'],
  neptune: ['Only one spacecraft has ever visited Uranus and Neptune: Voyager 2'],
  edge: [
    `The way to the edge: ${times(way('neptune', 'edge'), ROAD_KM.neptune)} times as long as all the way so far`,
  ],
};

interface Remark {
  text: string;
  from: number;
  to: number;
}

const remarks = new Map<Machine, readonly Remark[]>();
/** One line at a time on what the distance means. */
function remarksFor(machine: Machine): readonly Remark[] {
  const known = remarks.get(machine);
  if (known) return known;
  const list: Remark[] = [];
  const at = (km: number): number => BEATS.go + pace.secondsAt(km);
  const wide = (name: string, km: number): string =>
    `${name} is ${whole(km)} km wide: ${timeText(secondsFor(machine, km))} to go as far`;
  list.push({ text: wide('The Earth', EARTH_WIDE), from: BEATS.go + 1.5, to: at(40_000) });
  let left = at(40_000);
  for (const id of PASSED) {
    const pass = passing(id);
    const lines = LEGS[id];
    const each = (pass - 1.3 - left) / lines.length;
    lines.forEach((text, i) =>
      list.push({ text, from: left + i * each, to: left + (i + 1) * each }),
    );
    left = pass + 3.2;
    list.push({ text: wide(nameOf(id), widthOf(id)), from: pass - 1.3, to: left });
  }
  list.push({ text: LEGS.edge[0], from: left, to: COAST.from + 5.5 });
  list.push({
    text: 'Here the wind of the Sun ends. No known planet of the Sun is this far out',
    ...{ from: COAST.from + 6, to: farBeats('star').leave + 1 },
  });
  const across = timeText(secondsFor(machine, MILKY_WAY_WIDE));
  const far: Record<FarId, string> = {
    star: `The closest star after the Sun. The whole road to the edge was ${figures(FAR_KM.star / ROAD_KM.edge, 3)} times shorter`,
    galaxy: `The middle of the Milky Way. Once across all of it: ${across}`,
    all: 'The farthest that we can see. Space grows, so no machine could ever get there',
  };
  for (const id of FAR) {
    const { leave, arrive } = farBeats(id);
    const next = FAR[FAR.indexOf(id) + 1];
    const to = next ? farBeats(next).leave + 1 : Infinity;
    list.push({ text: far[id], from: (leave + arrive) / 2 + 1, to });
  }
  remarks.set(machine, list);
  return list;
}

export const remarkAt = (machine: Machine, seconds: number): string | null =>
  remarksFor(machine).find(({ from, to }) => seconds >= from && seconds < to)?.text ?? null;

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
  Math.floor((km - EARTH_WIDE / 2 - widthOf('moon') / 2) / EARTH_WIDE);

/** At what speed the trip goes. */
export const speedOf = ({ ofToday }: Machine): string =>
  ofToday ? 'its speed of today' : 'its top speed';

/** What the card says about a part of the film. */
export function tell(machine: Machine, id: TripStageId): string {
  const { size, inText: { name, short } = machine } = machine;
  const by = (km: number): string => timeText(secondsFor(machine, km));
  const speed = speedOf(machine);
  switch (id) {
    case 'record':
      return machine.record;
    case 'reach':
      return machine.reach;
    case 'line':
      return 'To show how large space is, this trip needs a straight road. So all planets glide into one line, each on its real orbit and at its real distance from the Sun. In truth they never stand like this.';
    case 'pair':
      return `The Earth, the Moon and what is in between, all true to scale. It is mostly gap: about thirty Earths fit into it, side by side. At ${speed}, ${name} would need ${by(ROAD_KM.moon)}.`;
    case 'start':
      return `${capitalised(name)} is ${size.toLocaleString('en-US')} m long, and the Earth ${whole(EARTH_WIDE)} km wide. From here on it goes at ${speed}, all the way out. The film begins slowly and then runs faster and faster. The numbers at the top stay true.`;
    case 'moon': {
      const faster = secondsFor(machine, ROAD_KM.moon) < 76 * 3600;
      const slowed = faster ? ', because the Earth held it back all the way' : '';
      return `The Moon after ${by(ROAD_KM.moon)}. Apollo 10 really took 76 hours${slowed}. Nobody has ever been farther from home than about here: 406,771 km.`;
    }
    case 'mars':
      return `Mars after ${by(ROAD_KM.mars)}. The Moon looked far, but this is ${figures(ROAD_KM.mars / ROAD_KM.moon, 3)} times as far. Mars and the Earth pass each other about every 26 months, and mostly farther apart than this. The rover Perseverance really took 203 days, on a longer, curved way.`;
    case 'jupiter':
      return `Jupiter after ${by(ROAD_KM.jupiter)}. The asteroid belt was on the way, and still there was nothing to see: its larger asteroids are, on average, hundreds of thousands of km apart.`;
    case 'saturn':
      return `Saturn after ${by(ROAD_KM.saturn)}. About ${figures(JUPITERS, 1)} planets as large as Jupiter would fit between the two. They are the two largest planets of the Sun, and still only dots in the dark.`;
    case 'uranus':
      return `Uranus after ${by(ROAD_KM.uranus)}. From Saturn it was as far again as all the way from the Earth to Saturn. Each gap out here is larger than the one before.`;
    case 'neptune':
      return `Neptune, the last planet, after ${by(ROAD_KM.neptune)}. Only Voyager 2 has ever been here, in August 1989, twelve years after its launch. The Sun gives 900 times less light than at home.`;
    case 'edge':
      return `The end of the road after ${by(ROAD_KM.edge)}: here the wind of the Sun stops, ${Math.round(ROAD_KM.edge / AU_KM)} times as far away as the Earth is from the Sun. Of all spacecraft, only the two Voyagers have left this bubble.`;
    case 'star':
      return `The next star is Proxima Centauri, ${(FAR_KM.star / LIGHT_YEAR_KM).toFixed(2)} light-years away. ${capitalised(short)} would get there after ${by(FAR_KM.star)}. The Sun, all planets and the whole road are now one dot.`;
    case 'galaxy':
      return `One of at least 100 billion stars in the Milky Way is ours. ${capitalised(short)} would need ${by(FAR_KM.galaxy)} to its middle, and ${by(MILKY_WAY_WIDE)} once across.`;
    case 'all':
      return `The place that sent the oldest light we can see is now ${farText(FAR_KM.all)} away: ${by(FAR_KM.all)}, if space stood still. But it grows, and faster than any machine goes. Most of what we see is out of reach for ever.`;
  }
}

/** Sources for what the trip says about the way, whatever the machine. */
export const TRIP_SOURCES: readonly string[] = [
  'JPL DE440: orbits of the planets, distances along the road, and the masses for the speeds to get away',
  'IAU Working Group on Cartographic Coordinates 2015: sizes of the Earth, the Moon and the planets',
  'JPL Horizons: Parker Solar Probe, Voyager 1 and New Horizons',
  'NASA SP-4029, Apollo by the Numbers: Apollo 10 in orbit around the Moon after 76 hours',
  'NASA, Artemis II blog, 6 April 2026: 406,771 km, the farthest that people have been',
  'NASA, Voyager 2: Uranus, Neptune, the edge of the solar wind',
  'NASA, “Touchdown! NASA’s Mars Perseverance rover safely lands on Red Planet”: 203 days',
  'SwRI, Lucy mission, “The density of the asteroid belt”: distances for asteroids larger than 1 km',
  'Gaia DR3: distance of Proxima Centauri',
  'NASA, “How big is our galaxy, the Milky Way?”',
  'GRAVITY Collaboration 2021, A&A 647, A59: distance to the middle of the Milky Way',
  'Planck Collaboration 2020, A&A 641, A6: the age of the universe, and where its oldest light is now',
];
