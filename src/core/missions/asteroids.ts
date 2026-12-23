import type { RotationModel } from '@/core/bodies/types.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { chanceAt, clouds } from '@/core/math/noise.ts';
import { addScaled, dot, length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

/**
 * The two asteroids that Rosetta passed. Poles and spins: IAU Working Group on Cartographic Coordinates and Rotational
 * Elements, report of 2015. Craters: IAU Gazetteer of Planetary Nomenclature. Sizes: Sierks et al. 2011 for Lutetia, and
 * ESA, "OSIRIS unveils asteroid Šteins", 2010.
 */
export interface Asteroid {
  id: 'steins' | 'lutetia';
  /** Half of its size along its three axes, km. Of the last one, to the south and to the north. */
  radii: readonly [x: number, y: number, south: number, north: number];
  rotation: RotationModel;
  craters: readonly Crater[];
  /** Large flat sides, made up after the pictures: a direction in the round shape, and how far out it is flat, 0 to 1. */
  sides: readonly (readonly [towards: Readonly<Vec3>, far: number])[];
  /** Height of its hills, and how many craters without a name are drawn on it, of which sizes, km. */
  hills: number;
  others: { count: number; from: number; to: number };
}

export interface Crater {
  name: string;
  /** Degrees north, and to the east. */
  latitude: number;
  longitude: number;
  /** km */
  width: number;
}

const crater = (name: string, latitude: number, longitude: number, width: number): Crater => ({
  ...{ name, latitude, longitude, width },
});

const direction = (latitude: number, longitude: number): Vec3 => {
  const [lat, lon] = [(latitude * Math.PI) / 180, (longitude * Math.PI) / 180];
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
};

/** A ring of flat sides around the pole, not quite even. */
const ring = (count: number, latitude: number, far: number, key: number): Asteroid['sides'] =>
  Array.from({ length: count }, (_, k) => {
    const [a, b, c] = [0, 1, 2].map((which) => chanceAt(k, key, which) - 0.5);
    return [
      direction(latitude + 9 * a, ((k + 0.5 * b) * 360) / count + 40 * key),
      far + 0.05 * c,
    ] as const;
  });

/** Cut like a diamond: a flat top at the south pole, and a cone that ends in the north pole. */
export const steins: Asteroid = {
  id: 'steins',
  radii: [3.335, 2.905, 2.05, 2.42],
  rotation: {
    ...{ model: 'iau', poleRa: [91, 0], poleDec: [-62, 0], w: [321.76, 1428.09917, 0] },
  },
  craters: [
    crater('Diamond', -54.6, 13.4, 2.1),
    crater('Zircon', -13.5, -25, 1.77),
    crater('Chrysoberyl', -2, 29.6, 1.55),
    crater('Onyx', 10.9, 8.9, 1),
    crater('Topaz', -7.7, 0, 0.65),
    crater('Citrine', 13.7, -19.4, 0.61),
    crater('Sapphire', -31.3, 31.3, 0.6),
    crater('Almandine', 29.5, 53.8, 0.52),
    crater('Emerald', -3.9, 139.3, 0.52),
    crater('Obsidian', -10.6, 43.6, 0.51),
    crater('Agate', 57.6, 1.8, 0.5),
    crater('Amazonite', 9.6, 75.6, 0.47),
    crater('Malachite', 11.8, 49.9, 0.47),
    crater('Turquoise', -31.6, 113.4, 0.47),
    crater('Amethyst', 28.9, -16.8, 0.45),
    crater('Lapis', -31.5, -30.3, 0.44),
    crater('Opal', 1.1, -22.2, 0.4),
    crater('Garnet', -8.6, -21.7, 0.39),
    crater('Aquamarine', 7.2, 120.3, 0.37),
    crater('Alexandrite', -7, 20.7, 0.31),
    crater('Peridot', -25.1, -24, 0.27),
    crater('Jade', -18, -24.7, 0.26),
    crater('Tourmaline', -20.9, -12.4, 0.22),
  ],
  sides: [...ring(9, 42, 0.83, 1), ...ring(8, -38, 0.9, 2), [[0.1, 0.05, -1], 0.86]],
  hills: 0.05,
  // Few are smaller than 0.5 km: landslides have filled them up.
  others: { count: 46, from: 0.3, to: 0.9 },
};

export const lutetia: Asteroid = {
  id: 'lutetia',
  radii: [60.5, 50.5, 37.5, 37.5],
  rotation: { model: 'iau', poleRa: [52, 0], poleDec: [12, 0], w: [94, 1057.7515, 0] },
  craters: [
    crater('Massilia', 41, 96, 61),
    crater('Nicaea', 43, 181, 21),
    crater('Roma', 13, 243, 19),
    crater('Lugdunum', 10, 219, 17),
    crater('Florentia', 23, 137, 10.9),
    crater('Burdigala', 52, 211, 10),
    crater('Patavium', 31, 52, 9.3),
    crater('Salona', 32, 37, 7.1),
    crater('Salomacus', 11, 109, 7),
    crater('Syracusae', 39, 328, 7),
    crater('Gaudiaco', 58, 5, 6.7),
    crater('Bonna', 62, 67, 6),
    crater('Toletum', 87, 161, 6),
    crater('Gerunda', 78, 68, 4.7),
    crater('Turicum', 20, 158, 3.8),
    crater('Bagacum', 46, 49, 3.7),
    crater('Basilia', 73, 184, 3.5),
  ],
  sides: [
    ...ring(6, 48, 0.86, 3),
    ...ring(7, 2, 0.88, 4),
    ...ring(6, -46, 0.86, 5),
    [[0.12, -0.2, 1], 0.92],
    [[-0.1, 0.1, -1], 0.9],
  ],
  hills: 1.1,
  others: { count: 230, from: 2.4, to: 13 },
};

export const asteroids: Readonly<Record<Asteroid['id'], Asteroid>> = { steins, lutetia };

/** How soft the edges between the flat sides are. */
const EDGE = 0.022;
/** A crater is so deep for its width, and its rim so high. Those of Šteins were measured: 80 m for Topaz of 650 m. */
const DEEP = { usual: 0.12, large: 0.075, rim: 0.03 };
/** Craters from this width on are flatter, km. */
const LARGE = 30;

interface Bowl {
  towards: Vec3;
  /** km */
  radius: number;
  deep: number;
  /** Cosine of the angle up to which it changes the ground. */
  reach: number;
}

/** Craters on ground at about this distance from the middle, km. */
function bowls({ craters, others, radii }: Asteroid): Bowl[] {
  const middle = (radii[0] + radii[1] + radii[2]) / 3;
  const bowl = (towards: Vec3, width: number, soft: number): Bowl => ({
    towards,
    radius: width / 2,
    deep: width * (width > LARGE ? DEEP.large : DEEP.usual) * soft,
    reach: Math.cos(Math.min(1.4, (0.95 * width) / middle)),
  });
  return [
    ...craters.map(({ latitude, longitude, width }) =>
      bowl(direction(latitude, longitude), width, 1),
    ),
    ...Array.from({ length: others.count }, (_, i) => {
      const [a, b, c, d] = [0, 1, 2, 3].map((which) => chanceAt(i, 90 + others.count, which));
      const { from, to } = others;
      // Half as wide, and four times as many.
      const width = from / Math.sqrt(1 - a * (1 - (from / to) ** 2));
      return bowl(
        direction((Math.asin(2 * b - 1) * 180) / Math.PI, 360 * c),
        width,
        0.35 + 0.65 * d,
      );
    }),
  ];
}

/** A place on the ground in a direction of the round shape, km, and how it differs from its surroundings. */
export interface Ground {
  at: Vec3;
  /** Below the ground around it as a share of the depth of a crater, or above it on a rim. */
  sunk: number;
}

/** The shape of an asteroid: its measured size, flat sides, craters and hills. */
export function groundOf(asteroid: Asteroid): (towards: Readonly<Vec3>) => Ground {
  const { radii, sides, hills } = asteroid;
  const flat = sides.map(([towards, far]) => ({
    normal: scale([0, 0, 0], towards, 1 / length(towards)),
    far,
  }));
  const holes = bowls(asteroid);
  const [x, y, south, north] = radii;
  return (towards) => {
    let sum = Math.exp(-1 / EDGE);
    for (const { normal, far } of flat) {
      const facing = dot(normal, towards);
      if (facing > 0.4) sum += Math.exp(-far / facing / EDGE);
    }
    // The least of them, without sharp edges.
    const out = -EDGE * Math.log(sum);
    const at: Vec3 = [
      towards[0] * out * x,
      towards[1] * out * y,
      towards[2] * out * (towards[2] < 0 ? south : north),
    ];
    const away = length(at);
    const up = scale([0, 0, 0], at, 1 / away);
    let height = 2 * hills * (clouds(2.1 * up[0] + 7, 2.1 * up[1] + 3, 2.1 * up[2] + 5) - 0.5);
    height += 0.5 * hills * (clouds(9 * up[0], 9 * up[1] + 11, 9 * up[2]) - 0.5);
    let sunk = 0;
    for (const { towards: middle, radius, deep, reach } of holes) {
      const near = dot(middle, up);
      if (near < reach) continue;
      const from = (Math.acos(Math.min(1, near)) * away) / radius;
      const edge = Math.max(0, 1 - Math.abs(from - 1) / 0.75) ** 2;
      const rim = (DEEP.rim / DEEP.usual) * edge * (3 - 2 * Math.sqrt(edge));
      const bowl = from < 1 ? (1 - from * from) * (1 + 0.35 * from * from) : 0;
      height += deep * (rim - bowl);
      sunk += bowl - rim;
    }
    addScaled(at, at, up, height);
    return { at, sunk };
  };
}

const places = new Map<Asteroid['id'], readonly (Crater & { at: Vec3 })[]>();
/** The craters with a name, and where the middle of each is, km on the axes of the asteroid. */
export function craterPlaces(asteroid: Asteroid): readonly (Crater & { at: Vec3 })[] {
  const known = places.get(asteroid.id);
  if (known) return known;
  const ground = groundOf(asteroid);
  const list = asteroid.craters.map((one) => {
    const towards = direction(one.latitude, one.longitude);
    // The round shape is stretched, so the direction has to be too.
    const [x, y, south, north] = asteroid.radii;
    const round: Vec3 = [
      towards[0] / x,
      towards[1] / y,
      towards[2] / (towards[2] < 0 ? south : north),
    ];
    return { ...one, at: ground(scale(round, round, 1 / length(round))).at };
  });
  places.set(asteroid.id, list);
  return list;
}

/** How an asteroid goes by a craft: where it was from there at one moment, and how fast it moved. On ICRF axes. */
export interface Pass {
  by: string;
  at: number;
  from: Readonly<Vec3>;
  speed: Readonly<Vec3>;
  /** Seconds before and after that for which it is drawn. */
  within: number;
}

/**
 * Lutetia: JPL Horizons, 15:46 TDB on 10 July 2010, which is 3,174 km from its middle.
 *
 * Šteins: Horizons has it 563 km from Rosetta, and four minutes too early, because its orbit is not known well enough.
 * So this is the measured time and distance, 18:38:20 UTC and 803 km (Lamy et al. 2010, EPSC2010-204), with the speed
 * from Horizons. The side follows from the light: at 18:36 the Sun was right behind Rosetta (ESA, Rosetta status report
 * 104). With that, the angle between the Sun and Rosetta is 51 degrees at the closest, as it was measured.
 */
export const passes: Readonly<Record<Asteroid['id'], Pass>> = {
  steins: {
    by: 'rosetta',
    at: utcMsToTdb(Date.parse('2008-09-05T18:38:20Z')),
    from: [402.1476, -529.7985, -449.8887],
    speed: [7.128168, 4.783834, 0.7381982],
    within: 0.25 * SECONDS_PER_DAY,
  },
  lutetia: {
    by: 'rosetta',
    at: 2455388.156944444 - 2451545,
    from: [-83.9208, -3096.2027, -691.6187],
    speed: [14.98714, -0.3133162, -0.3869249],
    within: 0.25 * SECONDS_PER_DAY,
  },
};
