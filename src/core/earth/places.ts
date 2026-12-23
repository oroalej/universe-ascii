import record from '@/core/earth/tracks.json';
import { DEG } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** Places that move with their plates: names of points of today, whose way is known from the plate models. */
export type SpotId = keyof typeof record.spots;
type Row = readonly number[];

const M = 1e6;

/** Unit vector to a place, on the axes of the body: x to longitude 0, z to the north pole. */
export const directionTo = (longitude: number, latitude: number): Vec3 => {
  const [lon, lat] = [longitude * DEG, latitude * DEG];
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
};

/** The other way round, degrees. */
export const placeOf = ([x, y, z]: Readonly<Vec3>): [longitude: number, latitude: number] => [
  Math.atan2(y, x) / DEG,
  Math.asin(Math.min(1, Math.max(-1, z / Math.hypot(x, y, z)))) / DEG,
];

/** A direction on the way from one to another. */
function betweenRows(a: Row, b: Row, share: number): Vec3 {
  const [from, to] = [directionTo(a[0], a[1]), directionTo(b[0], b[1])];
  const mixed = from.map((value, i) => value + share * (to[i] - value)) as Vec3;
  const size = Math.hypot(...mixed) || 1;
  return mixed.map((value) => value / size) as Vec3;
}

/** Below the ice of the first snowball, the story changes to another plate model: no way leads across. */
const JOIN = 69;

/** Where a place of today was at a moment, as a unit vector on the maps of that time. */
export function spotAt(id: SpotId, moment: number): Vec3 {
  const rows: readonly Row[] = record.spots[id];
  const at = Math.min(rows.length - 1.001, Math.max(0, -moment / (record.step * M)));
  const i = Math.floor(at);
  if (i === JOIN) return directionTo(rows[i + 1][0], rows[i + 1][1]);
  return betweenRows(rows[i], rows[i + 1], at - i);
}

/** Longitude, latitude and age in millions of years, for names of seas that belong to no plate. */
type Way = readonly (readonly [age: number, longitude: number, latitude: number])[];

function wayAt(way: Way, moment: number): Vec3 {
  const age = -moment / M;
  const next = way.findIndex(([at]) => at <= age);
  if (next === 0) return directionTo(way[0][1], way[0][2]);
  const last = way[way.length - 1];
  if (next < 0) return directionTo(last[1], last[2]);
  const [a, b] = [way[next - 1], way[next]];
  return betweenRows(a.slice(1), b.slice(1), (a[0] - age) / (a[0] - b[0]));
}

export interface EarthName {
  id: string;
  label: string;
  /** Millions of years ago, or with a decimal point for thousands of years. */
  from: number;
  to: number;
  at: SpotId | Way;
  /** Names of events come first, then seas and continents. */
  kind: 'event' | 'land' | 'sea';
}

const event = (
  id: string,
  label: string,
  from: number,
  to: number,
  at: SpotId | Way,
): EarthName => ({
  ...{ id: `earth-${id}`, label, from, to, at },
  kind: 'event',
});
const land = (
  id: string,
  label: string,
  from: number,
  to: number,
  at: SpotId | Way,
): EarthName => ({
  ...{ id: `earth-${id}`, label, from, to, at },
  kind: 'land',
});
const sea = (id: string, label: string, from: number, to: number, at: Way): EarthName => ({
  ...{ id: `earth-${id}`, label, from, to, at },
  kind: 'sea',
});
/** A place that has hardly moved since. */
const here = (longitude: number, latitude: number): Way => [[0, longitude, latitude]];

/** What is written on the ancient Earth, and when. The names of seas are put where the maps show them. */
export const earthNames: readonly EarthName[] = [
  event('midcontinent-rift', 'Midcontinent Rift', 1109, 1084, 'midcontinent-rift'),
  event('grenville', 'Grenville mountains', 1080, 960, 'grenville'),
  event('franklin', 'Franklin lava', 719.86, 717.3, 'franklin'),
  event('gondwana-mountains', 'Mountains of Gondwana', 632, 530, 'mozambique-belt'),
  event('white-sea', 'Dickinsonia', 562, 548, 'white-sea'),
  event('hirnantian', 'Ice on the south pole', 447, 442, [[445, 10, -72]]),
  event('caledonides', 'Caledonian mountains', 428, 393, 'caledonides'),
  event('forest', 'Oldest known forest', 392, 383, 'somerset'),
  event('tiktaalik', 'Tiktaalik', 377, 371, 'ellesmere'),
  event('gondwana-ice', 'Ice sheets', 315, 287, [
    [310, 40, -72],
    [290, 60, -72],
  ]),
  event('coal', 'Coal swamps', 318, 300, 'laurentia'),
  event('pangaea-mountains', 'Mountains of Pangaea', 312, 262, 'appalachians'),
  event('emeishan', 'Emeishan lava', 260.55, 256, 'emeishan'),
  event('zechstein', 'Zechstein Sea', 257, 252, [[255, 17.5, 20.5]]),
  event('siberian-traps', 'Siberian Traps', 252.25, 249, 'siberian-traps'),
  event('first-dinosaurs', 'Oldest known dinosaurs', 236, 226, 'ischigualasto'),
  event('atlantic-traps', 'Lava along the rift', 201.68, 197, 'atlantic-traps'),
  event('karoo', 'Karoo lava', 183.25, 174, 'karoo'),
  event('archaeopteryx', 'Archaeopteryx', 151, 144, 'bavaria'),
  event('parana', 'Paraná lava', 134.6, 126, 'parana'),
  event('patagotitan', 'Patagotitan', 104, 97, 'patagonia'),
  event('polar-forest', 'Forest near the pole', 93, 85, 'west-antarctica'),
  event('deccan', 'Deccan Traps', 66.45, 66.0002, 'deccan'),
  event('himalaya', 'Himalaya', 47, 8, 'himalaya'),
  event('antarctic-ice', 'Ice on Antarctica', 34, 20, 'antarctica'),
  event('ethiopia', 'Lava in Ethiopia', 30.5, 26, 'ethiopia'),
  event('paratethys', 'Paratethys', 11.6, 7.6, here(42, 46)),
  event('mediterranean', 'Mediterranean dries out', 5.97, 5.33, here(36, 33)),
  event('panama', 'Panama closes', 3.6, 2.6, here(-80, 9)),
  event('laurentide', 'Laurentide ice sheet', 0.034, 0.0115, here(-88, 54)),
  event('agassiz', 'Lake Agassiz', 0.0128, 0.0082, here(-97, 50)),
  event('fennoscandian', 'Fennoscandian ice sheet', 0.028, 0.0125, here(20, 63)),
  event('beringia', 'Land bridge', 0.034, 0.0112, here(-170, 65)),
  event('doggerland', 'Britain joined to Europe', 0.024, 0.0095, here(2.5, 54.5)),
  event('jebel-irhoud', 'Oldest known Homo sapiens', 0.315, 0.27, here(-8.9, 31.9)),
  event('sahara', 'Green Sahara', 0.0105, 0.0052, here(12, 22)),
  event('fertile-crescent', 'First farms', 0.0118, 0.0085, here(41, 36)),
  land('nuna', 'Nuna', 1600, 1460, 'laurentia'),
  land('rodinia', 'Rodinia', 900, 750, 'laurentia'),
  land('laurentia', 'Laurentia', 1800, 425, 'laurentia'),
  land('baltica', 'Baltica', 1800, 425, 'baltica'),
  land('siberia', 'Siberia', 1800, 300, 'siberia'),
  land('gondwana', 'Gondwana', 530, 320, 'africa'),
  land('pangaea', 'Pangaea', 315, 180, 'atlantic-traps'),
  land('north-america', 'North America', 175, 0, 'laurentia'),
  land('south-america', 'South America', 125, 0, 'south-america'),
  land('africa', 'Africa', 175, 0, 'africa'),
  land('india', 'India', 125, 0, 'india'),
  land('australia', 'Australia', 125, 0, 'australia'),
  land('antarctica', 'Antarctica', 125, 34, 'antarctica'),
  land('europe', 'Europe', 100, 0, 'baltica'),
  land('asia', 'Asia', 175, 0, 'siberia'),
  land('greenland', 'Greenland', 60, 0, 'greenland'),
  land('arabia', 'Arabia', 30, 0, 'arabia'),
  sea('panthalassa', 'Panthalassa', 480, 170, [
    [480, 20, 45],
    [400, -130, 20],
    [250, -130, 10],
    [180, -140, 10],
  ]),
  sea('iapetus', 'Iapetus Ocean', 570, 430, [
    [540, -35, -25],
    [450, -28, -12],
  ]),
  sea('tethys', 'Tethys Ocean', 270, 50, [
    [250, 57, -4],
    [180, 70, 5],
    [95, 65, 8],
    [60, 70, 5],
  ]),
  sea('seaway', 'Western Interior Seaway', 104, 71, [
    [100, -66, 50],
    [70, -72, 52],
  ]),
  sea('atlantic', 'Atlantic Ocean', 150, 0, [
    [150, -28, 22],
    [95, -35, 25],
    [0, -45, 30],
  ]),
  sea('indian-ocean', 'Indian Ocean', 60, 0, [
    [60, 80, -45],
    [0, 80, -25],
  ]),
  sea('pacific', 'Pacific Ocean', 160, 0, here(-150, 5)),
];

/** Where a name belongs at a moment: a unit vector on the map of that time. Null before and after its time. */
export function nameAt({ from, to, at }: EarthName, moment: number): Vec3 | null {
  const age = -moment / M;
  if (age > from || age < to) return null;
  return typeof at === 'string' ? spotAt(at, moment) : wayAt(at, moment);
}
