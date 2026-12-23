import { DEG } from '@/core/constants.ts';
import { chanceAt } from '@/core/math/noise.ts';
import { dot, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';
import { once } from '@/core/once.ts';

/**
 * The ground around the south pole of the Moon, where the first Starship lands: a model, because measured heights
 * (LOLA, pgda.gsfc.nasa.gov) would be far too much data for this. Real are:
 * - The landing place, the first of the regions that NASA looked at: 89.45 S, 222.69 E, about 1.9 km above the mean
 *   radius, the highest part of the ridge between Shackleton and its neighbours (Boazman et al. 2022, Planet. Sci. J. 3,
 *   275, boris.unibe.ch/179288). It lies on the ball of the app here, so all heights are counted from it.
 * - Places and widths of the craters with a name: IAU Gazetteer of Planetary Nomenclature, as listed in Wikipedia,
 *   "List of craters on the Moon" (en.wikipedia.org/wiki/List_of_craters_on_the_Moon).
 * - Shackleton: a rim 1.3 km above the mean radius, 4.1 km deep, with walls of 30 degrees and hills of 0.2 km on its floor
 *   (Zuber et al. 2012, ntrs.nasa.gov/citations/20120009640), and the floor 6.6 km wide (Wikipedia, "Shackleton (crater)").
 * - Depths of Shoemaker (3.81 km), Amundsen (5.65 km, with mountains in the middle) and Cabeus (4 km, with a floor 60 km
 *   wide): Wikipedia, "Shoemaker (lunar crater)", "Amundsen (crater)" and "Cabeus (crater)".
 * - Slopes: walls of 15 degrees in Haworth, Shoemaker and Faustini, and of 29 in Shackleton (Tye et al. 2015,
 *   ntrs.nasa.gov/citations/20150006822).
 * - Mons Mouton: 84.6 S, 31 E, almost 100 km wide, 6 km from its foot to its level top (Wikipedia, "Mons Mouton"). The
 *   Malapert massif: 86 S, 0 E, more than 5 km high (science.nasa.gov/resource/malapert-massif, lroc.im-ldi.com/posts/1294).
 * - The usual depth of craters by their width: 0.196 D^1.01 km below 15 km and 1.044 D^0.301 above (Pike 1977, as quoted
 *   in arxiv.org/abs/2103.00291).
 * - The usual number of small craters, where new ones wipe out old ones: 0.021 / r^2 with a radius of more than r (Gault
 *   1970, as quoted in Minton et al. 2019, arxiv.org/abs/1902.07746).
 * - Height differences between places that grow with their distance to the power 0.95, and a median slope of 7.6 degrees
 *   at the south pole (Rosenburg et al. 2011, authors.library.caltech.edu/22811, and her thesis, chapter 2,
 *   thesis.library.caltech.edu/8408).
 *
 * Made up are: all hills and craters without a name, how high the rims of all craters but Shackleton are, how worn they are,
 * the outlines of the mountains, and the ground within 3 km of the landing place, which is level and then gentle.
 */

type Place = readonly [east: number, north: number];

/** The ridge between Shackleton and de Gerlache, where the first Starship lands. */
export const LANDING_PLACE = { latitude: -89.45, longitude: 222.69 } as const;

/** The mean radius of the Moon that the app uses, km. The ground at the landing place is exactly this high. */
const RADIUS = 1737.4;
/** The real place is about this much higher, km. */
const REAL_HEIGHT = 1.9;

/**
 * The Sun as seen from there at 2028-09-11 06:00 UTC, as a unit vector to the east, to the north and up, worked out with
 * the positions of the app: 1.67 degrees high, and 49.7 degrees from north over east. The shadows are stored for it.
 */
export const LANDING_SUN: Readonly<Vec3> = [0.76199526, 0.64692368, 0.0292058];

/**
 * How the heights and the light are stored: by the direction, from north over east, and by the distance, which grows by
 * the same share from ring to ring, km. Closer than the first ring the ground is level.
 */
export const SITE_GRID = { from: 0.1, to: 400, around: 768, rings: 330, light: 1024 } as const;

/** The ground is level up to here, and then goes over into hills up to there, km. */
const LEVEL = { from: 0.4, to: 3.4 };
/**
 * The shadow of a landed ship is 1.8 km long. The ground on which it falls is level as well: half the width of that, over
 * which it ends, and the same for its length, km.
 */
const STRIP = { half: 0.09, soft: 0.5, from: 2, to: 3.4 };
/** From here to there the hills get lower and end, km. */
const ENDS = { from: 270, to: 390 };

export interface NamedCrater {
  name: string;
  latitude: number;
  longitude: number;
  /** Diameter, km. */
  wide: number;
  /** Heights of its rim and of its floor above the mean radius of the Moon, km. */
  rim: number;
  floor: number;
  /** How much of the way from the middle to the rim is level, 0 to 1. */
  level: number;
  /** How round time has made its rim, 0 to 1. */
  worn: number;
  /** Height of the mountains in its middle, km. */
  peak: number;
}

type CraterMore = Partial<Pick<NamedCrater, 'level' | 'peak'>> & { depth?: number };

/** Depth of a fresh crater so many km wide, km (Pike 1977). */
const freshDepth = (wide: number): number =>
  wide < 15 ? 0.196 * wide ** 1.01 : 1.044 * wide ** 0.301;

/**
 * The places and widths are measured. A depth is measured where it is given here, and that of a fresh crater, less up to 40
 * percent for its age, where it is not. How worn it is and the height of its rim are guesses, except for Shackleton: the
 * land is high on the near side of the Moon and low on the far side.
 */
function crater(
  name: string,
  [latitude, longitude, wide]: readonly [number, number, number],
  [rim, worn]: readonly [number, number],
  more: CraterMore = {},
): NamedCrater {
  const { depth = freshDepth(wide) * (1 - 0.4 * worn), peak = 0 } = more;
  // The walls are 29 degrees steep in Shackleton and 15 in the old craters around it (Tye et al. 2015).
  const wall = Math.tan((29.5 - 18 * worn) * DEG);
  const { level = Math.max(0.05, 1 - depth / wall / (wide / 2)) } = more;
  return { name, latitude, longitude, wide, rim, floor: rim - depth, level, worn, peak };
}

/** Roughly from the oldest to the youngest, because those that are younger cut into the older ones. */
export const namedCraters: readonly NamedCrater[] = [
  crater('Ashbrook', [-81.1, -110.58, 157.7], [-1.2, 0.8]),
  crater('Drygalski', [-79.57, -87.18, 162.5], [0.2, 0.8], { peak: 1 }),
  crater('Demonax', [-78.08, 59.37, 121.9], [0.8, 0.8]),
  crater('Scott', [-82.35, 48.52, 107.8], [1, 0.95]),
  crater('Ganswindt', [-79.42, 111.17, 77.5], [-0.5, 0.7]),
  crater('Hédervári', [-81.77, 85.6, 74.1], [0.5, 0.8]),
  crater("Idel'son", [-81.35, 112.68, 59.8], [-0.3, 0.7]),
  crater("Nefed'ev", [-81.07, 135.77, 52.9], [-1.2, 0.8]),
  crater('Oberbeck', [-83.55, 68.13, 58], [0.8, 0.9]),
  crater('Cabeus', [-85.33, -42.13, 100.6], [0.2, 0.9], { depth: 4, level: 0.6 }),
  crater('Nobile', [-85.28, 53.27, 79.3], [1.8, 0.95]),
  crater('Malapert', [-85, 11.4, 72.4], [1.2, 0.9]),
  crater('Haworth', [-87.45, -5.17, 51.4], [1.2, 0.8]),
  crater('Shoemaker', [-88.13, 45.92, 51.8], [1, 0.78], { depth: 3.81 }),
  crater('Faustini', [-87.18, 84.32, 42.5], [0.7, 0.75]),
  crater('de Gerlache', [-88.48, -88.33, 32.7], [0.8, 0.7]),
  crater('Sverdrup', [-88.32, -153.38, 32.8], [0.1, 0.7]),
  crater('Wiechert', [-84.03, 164.7, 40.8], [-1.2, 0.7]),
  crater('Kocher', [-84.47, -134.02, 24], [-1.5, 0.7]),
  crater('Kuhn', [-84.48, -152.48, 16.6], [-1.8, 0.7]),
  crater('Slater', [-88.08, 111.28, 25.1], [0.2, 0.6]),
  crater('Cartwright', [-87.65, -46.95, 17], [0.7, 0.6]),
  crater('Haynes', [-88.75, 167.38, 17], [0, 0.6]),
  crater('Whitaker', [-84.67, 0.68, 20], [2.4, 0.6]),
  crater('Stose', [-86.38, 32.13, 16.7], [1.8, 0.6]),
  crater('Ibn Bajja', [-86.3, -75.03, 12], [0.4, 0.4]),
  crater('Malinkin', [-87.22, 75.93, 8.3], [0.4, 0.5]),
  crater('Spudis', [-89.52, -84.62, 13], [0.8, 0.5]),
  crater('Bay', [-88.77, -36.85, 3.5], [0.6, 0.3]),
  crater('Amundsen', [-84.43, 83.07, 103.4], [1.4, 0.4], { depth: 5.65, peak: 1.5 }),
  crater('Shackleton', [-89.67, 129.78, 20.9], [1.3, 0.03], { depth: 4.1, level: 0.31 }),
];

export interface Mountain {
  name: string;
  latitude: number;
  longitude: number;
  /** Its length and width at the foot, km, and the direction of its length, degrees from north over east at its own place. */
  long: number;
  wide: number;
  along: number;
  /** Of its top above the mean radius of the Moon, km. */
  top: number;
  /** How much of it is level on top, 0 to 1. */
  level: number;
}

/** Their places, heights and widths are measured. How level they are on top and where they point to is a guess. */
export const mountains: readonly Mountain[] = [
  {
    ...{ name: 'Malapert massif', latitude: -86, longitude: 0 },
    ...{ long: 70, wide: 26, along: 90, top: 5, level: 0.15 },
  },
  {
    ...{ name: 'Mons Mouton', latitude: -84.6, longitude: 31 },
    ...{ long: 98, wide: 74, along: 20, top: 5.5, level: 0.5 },
  },
];

/** East, north and up at the landing place, on the axes of the Moon. */
const axesOf = ({ latitude, longitude }: { latitude: number; longitude: number }) => {
  const [sinLat, cosLat] = [Math.sin(latitude * DEG), Math.cos(latitude * DEG)];
  const [sinLon, cosLon] = [Math.sin(longitude * DEG), Math.cos(longitude * DEG)];
  return {
    east: [-sinLon, cosLon, 0] as Vec3,
    north: [-sinLat * cosLon, -sinLat * sinLon, cosLat] as Vec3,
    up: [cosLat * cosLon, cosLat * sinLon, sinLat] as Vec3,
  };
};
const site = axesOf(LANDING_PLACE);

/** How far a place is from the landing place along the ground, to the east and to the north, km. */
export function placeOf(latitude: number, longitude: number): Place {
  const { up } = axesOf({ latitude, longitude });
  const [east, north] = [dot(up, site.east), dot(up, site.north)];
  const away = Math.acos(Math.min(1, dot(up, site.up))) * RADIUS;
  const turn = Math.atan2(east, north);
  return [Math.sin(turn) * away, Math.cos(turn) * away];
}

const smooth = (value: number, from: number, to: number): number => {
  const t = ramp(value, from, to);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
/** The lower of two heights, without a kink of this size where they meet. */
function lower(a: number, b: number, soft: number): number {
  const h = Math.max(soft - Math.abs(a - b), 0) / soft;
  return Math.min(a, b) - h * h * soft * 0.25;
}

/** Slopes of the smooth noise at its corners: 16 directions. */
const TURNS = Array.from({ length: 16 }, (_, i) => {
  const turn = ((i + 0.5) / 16) * 2 * Math.PI;
  return [Math.cos(turn), Math.sin(turn)] as const;
});

/** Smooth random hills from about -0.7 to 0.7 with a mean of 0. Unlike those of `noise.ts` they show no lattice in low light. */
function rolling(x: number, y: number, key: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j];
  const corner = (a: number, b: number): number => {
    const [p, q] = TURNS[Math.floor(chanceAt(i + a, j + b, key) * 16) & 15];
    return p * (u - a) + q * (v - b);
  };
  const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
  const [s, t] = [ease(u), ease(v)];
  return mix(mix(corner(0, 0), corner(1, 0), s), mix(corner(0, 1), corner(1, 1), s), t);
}

/**
 * Hills of all sizes, km. Height differences over a distance L grow with L to the power 0.95, as measured in the
 * highlands (Rosenburg et al. 2011). Those that are too small to be stored at a place are left out there.
 */
const HILLS = { longest: 26, tall: 0.03, power: 0.95, count: 12 };
function hills(east: number, north: number, away: number): number {
  let sum = 0;
  let size = HILLS.longest;
  let [x, y] = [east, north];
  for (let i = 0; i < HILLS.count; i++) {
    const seen = smooth(size / Math.max(away, 0.4), 0.02, 0.05);
    if (seen === 0) break;
    sum += seen * HILLS.tall * size ** HILLS.power * 2 * rolling(x / size, y / size, 900 + i);
    size *= 0.51;
    // Turned from one size to the next, so that their lattices do not line up.
    [x, y] = [0.8 * x - 0.6 * y, 0.6 * x + 0.8 * y];
  }
  return sum;
}

interface Hollow extends NamedCrater {
  at: Place;
  radius: number;
  key: number;
}
const hollows: readonly Hollow[] = namedCraters.map((one, key) => ({
  ...one,
  ...{ at: placeOf(one.latitude, one.longitude), radius: one.wide / 2, key },
}));
const byName = (name: string): Hollow => hollows.find((one) => one.name === name)!;

/** How far the ground that a crater threw out reaches, in its radii. */
const REACH = 2.3;

/** Cuts one crater with known heights into the ground, whose height so far is `height`. */
function cut(height: number, one: Hollow, east: number, north: number, rough: number): number {
  const { at, radius, rim, floor, worn, peak, key } = one;
  const [x, y] = [(east - at[0]) / radius, (north - at[1]) / radius];
  const straight = Math.hypot(x, y);
  if (straight > REACH * 1.1) return height;
  const [p, q] = straight > 0 ? [x / straight, y / straight] : [1, 0];
  // No rim is a perfect circle, or level all around.
  const r = straight * (1 + (0.07 + 0.08 * worn) * rolling(p * 1.7 + 9, q * 1.7, 700 + key));
  const crest = rim + 0.5 * rolling(p * 1.4, q * 1.4 + 5, 720 + key) * (0.35 + worn) + 0.4 * rough;
  const level = one.level * (1 + 0.4 * rolling(p * 1.9 - 7, q * 1.9, 740 + key));
  const wall = Math.max(0, (r - level) / (1 - level));
  // The wall starts with a slope of debris, and large craters have terraces, which makes theirs steeper at the top.
  const up = r < 1 ? (wall * wall) / (wall + 0.12) / (1 / 1.12) : 1 + 1.15 * (wall - 1);
  const inside =
    floor + (crest - floor) * up + peak * Math.exp(-((r / 0.13) ** 2)) + 0.45 * rough * (1 - up);
  const out = Math.max(0, 1 - Math.max(0, r - 1) / (REACH - 1));
  const outside = height + (crest - height) * out ** 3.2 + Math.max(0, 1 - r) * (crest - floor);
  return lower(inside, outside, 0.04 + 0.5 * worn);
}

/** Raises one mountain out of the ground. */
function raise(
  height: number,
  one: Mountain & { at: Place; turn: number },
  east: number,
  north: number,
  rough: number,
): number {
  const [x, y] = [east - one.at[0], north - one.at[1]];
  const [sin, cos] = [Math.sin(one.turn), Math.cos(one.turn)];
  const r = Math.hypot((x * sin + y * cos) / (one.long / 2), (x * cos - y * sin) / (one.wide / 2));
  const edge = r * (1 + 0.5 * rolling(east / 19, north / 19, 760));
  if (edge > 1.25) return height;
  const share = 1 - smooth(edge, one.level, 1.25);
  return mix(height, one.top + 1.2 * rough, share);
}
const massifs = mountains.map((one) => {
  const at = placeOf(one.latitude, one.longitude);
  // Its own north is another one than that of the landing place.
  const [east, north] = placeOf(one.latitude + 0.01, one.longitude);
  return { ...one, at, turn: one.along * DEG + Math.atan2(east - at[0], north - at[1]) };
});

/** Heights of the land between the craters, km above the mean radius, as their rims say. */
const land = [
  ...hollows.map(({ at, rim }) => ({ at, height: rim - 0.9 })),
  { at: placeOf(-80, 180), height: -3.5 },
];
function landAt(east: number, north: number): number {
  let [sum, weights] = [0, 0];
  for (const { at, height } of land) {
    const weight = 1 / ((east - at[0]) ** 2 + (north - at[1]) ** 2 + 20 ** 2) ** 1.5;
    sum += weight * height;
    weights += weight;
  }
  return sum / weights;
}

/** The ridge: from the rim of Shackleton over the landing place to that of de Gerlache. */
const ridge = (() => {
  const towards = ({ at, radius }: Hollow, height: number) => {
    const away = Math.hypot(...at);
    const share = (away - radius) / away;
    return { at: [at[0] * share, at[1] * share] as Place, height };
  };
  return [
    towards(byName('Shackleton'), 1.4),
    { at: [0, 0] as Place, height: REAL_HEIGHT },
    towards(byName('de Gerlache'), 0.9),
  ];
})();
/** Half its width, km. Its flanks are about 15 degrees steep, on which most of its boulders lie (Boazman et al. 2022). */
const RIDGE_WIDTH = 5.2;
function onRidge(height: number, east: number, north: number): number {
  let [crest, weights, rest] = [0, 0, 1];
  for (let i = 1; i < ridge.length; i++) {
    const [a, b] = [ridge[i - 1], ridge[i]];
    const [x, y] = [b.at[0] - a.at[0], b.at[1] - a.at[1]];
    const share = ramp((east - a.at[0]) * x + (north - a.at[1]) * y, 0, x * x + y * y);
    const far = Math.hypot(east - a.at[0] - share * x, north - a.at[1] - share * y);
    const weight = Math.exp(-((far / RIDGE_WIDTH) ** 2));
    crest += weight * mix(a.height, b.height, share);
    weights += weight;
    rest *= 1 - weight;
  }
  return weights > 1e-6 ? mix(height, crest / weights, 1 - rest) : height;
}

interface MadeUp {
  at: Place;
  away: number;
  radius: number;
  depth: number;
}

/**
 * All craters without a name are made up. So many are wider than D: 0.084 / D^2 per square km, D in km (Gault 1970).
 * Around a place only those are here that are large enough to be stored there.
 */
const COUNT = { perKm2: 0.084, least: 0.032, step: 1.5, widest: 11 };
const madeUp = once((): readonly MadeUp[] => {
  const list: MadeUp[] = [];
  for (let ring = 0, from = LEVEL.from; from < ENDS.to; ring++, from *= COUNT.step) {
    const least = COUNT.least * from * 1.22;
    const area = Math.PI * from * from * (COUNT.step ** 2 - 1);
    const count = Math.round((area * COUNT.perKm2) / least ** 2);
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = [0, 1, 2, 3].map((which) => chanceAt(i, ring, 40 + which));
      const away = from * Math.sqrt(1 + a * (COUNT.step ** 2 - 1));
      const at: Place = [Math.sin(2 * Math.PI * b) * away, Math.cos(2 * Math.PI * b) * away];
      const wide = Math.min(least / Math.sqrt(Math.max(c, 1e-4)), 0.3 * away, COUNT.widest);
      // Fresh ones are a fifth as deep as they are wide, and few are fresh.
      const depth = wide * (0.035 + 0.165 * d ** 3.5);
      list.push({ at, away, radius: wide / 2, depth });
    }
  }
  return list.filter(({ at, away, radius }) => {
    if (away - 2 * radius < LEVEL.from) return false;
    // Walls as steep as those of Shackleton have few.
    const { at: middle, radius: large } = byName('Shackleton');
    return Math.hypot(at[0] - middle[0], at[1] - middle[1]) > large * 1.02 + radius;
  });
});

/** Those that may reach a place, by its distance. */
const NEAR = { from: 0.3, step: 1.12 };
const nearby = once((): readonly (readonly MadeUp[])[] =>
  Array.from({ length: 65 }, (_, i) => {
    const [from, to] = [NEAR.from * NEAR.step ** i, NEAR.from * NEAR.step ** (i + 1)];
    return madeUp().filter(
      ({ away, radius }) => away + 2 * radius > from && away - 2 * radius < to,
    );
  }),
);

function small(east: number, north: number, away: number): number {
  let sum = 0;
  const index = Math.floor(Math.log(Math.max(away, NEAR.from) / NEAR.from) / Math.log(NEAR.step));
  for (const { at, radius, depth } of nearby()[index] ?? []) {
    const [x, y] = [east - at[0], north - at[1]];
    const far = x * x + y * y;
    if (far > 4 * radius * radius) continue;
    const r = Math.sqrt(far) / radius;
    const rim = 0.2 * depth;
    // The rim of a fresh crater is about a fifth as high as the crater is deep.
    sum += r < 1 ? rim - depth * (1 - r * r) : rim * (2 - r) ** 3;
  }
  return sum;
}

/** The height that all of it would have at the landing place, km. */
const atSite = once(() => full(0, 0, 0));

/** Height of the ground above a ball through the landing place, km, by the distances along the ground, km. */
export function heightAt(east: number, north: number): number {
  const away = Math.hypot(east, north);
  if (away <= LEVEL.from || away >= ENDS.to) return 0;
  const along = -(east * LANDING_SUN[0] + north * LANDING_SUN[1]);
  const aside = Math.abs(east * LANDING_SUN[1] - north * LANDING_SUN[0]);
  const strip =
    along > 0
      ? (1 - smooth(aside, STRIP.half, STRIP.half + STRIP.soft)) *
        (1 - smooth(along, STRIP.from, STRIP.to))
      : 0;
  const share = smooth(away, LEVEL.from, LEVEL.to) * (1 - strip);
  if (share === 0) return 0;
  return share * (full(east, north, away) - atSite()) * (1 - smooth(away, ENDS.from, ENDS.to));
}

function full(east: number, north: number, away: number): number {
  const rough = hills(east, north, away);
  let height = onRidge(landAt(east, north), east, north) + rough;
  for (const one of hollows) height = cut(height, one, east, north, rough);
  for (const one of massifs) height = raise(height, one, east, north, rough);
  return height + small(east, north, away);
}

/**
 * Height of the ground in m at a place so many m to the east and to the north of the landing place, on the axes of the
 * models there: level with the ground at the landing place, so that the round Moon falls off from it by 0.3 m in 1 km.
 */
export function groundHeight([east, north]: Place): number {
  return (
    heightAt(east * 1e-3, north * 1e-3) * 1e3 - (east * east + north * north) / (2 * RADIUS * 1e3)
  );
}

/** A place as the models have it: up, east and north of the landing place, m. */
function onAxes(east: number, north: number): Vec3 {
  const away = Math.hypot(east, north);
  const angle = away / RADIUS;
  const height = RADIUS + heightAt(east, north);
  const flat = (Math.sin(angle) * height) / Math.max(away, 1e-9);
  return [Math.cos(angle) * height - RADIUS, east * flat, north * flat].map((v) => v * 1e3) as Vec3;
}

export interface PoleName {
  name: string;
  /** Up, east and north of the landing place, m: the crest of the rim on the side of the landing place, or the top. */
  at: Readonly<Vec3>;
  /** The middle of the crater floor. For a mountain the same place again. */
  middle: Readonly<Vec3>;
  /** Half its width, m. */
  radius: number;
}

/** The rims that rise above the horizon of a ship 100 km high are not further away than this, km. */
const NAMED_WITHIN = 200;

function rimOf({ name, at, radius }: Hollow): PoleName {
  const away = Math.hypot(...at);
  const crests = [0.94, 0.98, 1.02, 1.06, 1.1].map((share) => {
    const rest = (away - share * radius) / away;
    return onAxes(at[0] * rest, at[1] * rest);
  });
  const crest = crests.reduce((a, b) => (b[0] > a[0] ? b : a));
  return { name, at: crest, middle: onAxes(...at), radius: radius * 1e3 };
}

/**
 * The craters and mountains with a name, for a view of the Moon from up to about 100 km. The axes are those of the look
 * `moon-base`: x up, y east, z north. Write a name at `at`, a little above it, while its `radius` is wider on the screen
 * than about two letters. Seen from close to the ground, most are behind the horizon: show a name only from where the
 * camera is higher than about 1 km, except for Shackleton and Spudis, which begin 7 to 10 km from the ship.
 */
export const poleNames = once((): readonly PoleName[] => [
  ...hollows
    .filter(({ at, radius }) => Math.hypot(...at) - radius < NAMED_WITHIN && radius > 4)
    .map(rimOf),
  ...massifs.map(({ name, at, long }) => {
    const top = onAxes(...at);
    return { name, at: top, middle: top, radius: long * 500 };
  }),
]);
