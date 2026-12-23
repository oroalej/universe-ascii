import type { BufferGeometry } from 'three';
import type { Fire } from '@/scene/missionModels.ts';
import { along, box, copyOf, lathe, type Triple } from '@/scene/parts/craft.ts';
import { around, DEGREE } from '@/scene/starshipHull.ts';

/**
 * Raptor 3 and Raptor 3 Vacuum, m. Outlines and places: "Starship and Super Heavy dimensions",
 * github.com/spacecraft-models/starship, 2026, measured in photos by SpaceX and NASASpaceFlight: exits of 1.3 and 2.3 m,
 * 2.9 and 4.4 m long. How the six engines of the ship are turned around its axis is not published, so that is made up.
 */

const METAL: Triple = [0.47, 0.455, 0.45];
const PALE: Triple = [0.52, 0.51, 0.52];
const DARK: Triple = [0.2, 0.195, 0.2];
/** Soot inside of the bell, where little light gets in. */
const INSIDE: Triple = [0.075, 0.066, 0.064];
const COPPER: Triple = [0.36, 0.25, 0.18];

type Profile = readonly (readonly [height: number, radius: number])[];

/** Opens towards -x with its exit at x = 0. The profiles go up from the exit. */
function engine(bell: Profile, head: Profile, throat: number, sides: number): BufferGeometry[] {
  const [[, exit]] = bell;
  return [
    lathe(bell, METAL, sides),
    lathe(head, DARK, Math.max(6, sides - 5)),
    // The inside goes down again, so that its light side looks at the axis.
    lathe(
      [
        [throat, 0.1],
        [throat * 0.55, exit * 0.6],
        [0, exit * 0.965],
        [0, exit],
      ],
      INSIDE,
      sides,
    ),
  ];
}

const RAPTOR: Profile = [
  [0, 0.65],
  [0.3, 0.6],
  [0.6, 0.52],
  [0.9, 0.41],
  [1.08, 0.35],
];
const RAPTOR_HEAD: Profile = [
  [1.08, 0.36],
  [1.18, 0.42],
  [1.3, 0.24],
  [1.5, 0.17],
  [1.83, 0.28],
  [1.98, 0.28],
  [2.08, 0.21],
  [2.6, 0.25],
  [2.9, 0.12],
];

/** A bar with four sides. */
const rod = (from: Triple, to: Triple, wide: number, color: Triple): BufferGeometry => {
  const long = Math.hypot(...to.map((value, i) => value - from[i]));
  return along(box([long, wide, wide], [0, 0, 0], color), from, to);
};

/** The two pipes for the cooling run down at its sides. */
const pipes = (up: number): BufferGeometry[] =>
  [-1, 1].flatMap((side) => [
    rod([up + 2.02, side * 0.24, 0], [up + 1.86, side * 0.56, 0], 0.1, COPPER),
    rod([up + 1.86, side * 0.56, 0], [up + 1.34, side * 0.52, 0], 0.1, COPPER),
    rod([up + 1.34, side * 0.52, 0], [up + 1.2, side * 0.36, 0], 0.1, COPPER),
  ]);

const raptor = (sides = 16, plumbing = true): BufferGeometry =>
  copyOf(`raptor ${sides} ${plumbing}`, () => [
    ...engine(RAPTOR, RAPTOR_HEAD, 1.3, sides),
    ...(plumbing ? pipes(0) : []),
  ]);

/** Its long bell has ribs in the lower part, with rings around it. */
const vacuumRaptor = (sides: number): BufferGeometry =>
  copyOf(`vacuum raptor ${sides}`, () => [
    ...engine(
      [
        [0, 1.15],
        [0.85, 1],
        [1.8, 0.73],
      ],
      [
        [2.7, 0.36],
        [2.85, 0.24],
        [3, 0.17],
        [3.3, 0.27],
        [3.5, 0.29],
        [3.6, 0.21],
        [4.1, 0.25],
        [4.12, 0.13],
        [4.4, 0.11],
      ],
      2.8,
      sides,
    ),
    lathe(
      [
        [1.8, 0.7],
        [2.1, 0.595],
        [2.5, 0.44],
        [2.7, 0.33],
      ],
      DARK,
      sides,
    ),
    ...(
      [
        [0.26, 1.19],
        [0.85, 1.05],
        [1.8, 0.77],
      ] as const
    ).map(([x, r]) =>
      lathe(
        [
          [x - 0.05, r - 0.06],
          [x, r],
          [x + 0.05, r - 0.06],
        ],
        PALE,
        sides,
      ),
    ),
    ...pipes(1.5),
  ]);

/** From the lower edge of the skirt up to the exits: all of them are inside of it. */
const EXIT = { sea: 0.4, vacuum: 0.1 };
export const SEA_LEVEL = [60, 180, 300].map((azimuth) => around(EXIT.sea, 0.98, azimuth));
export const VACUUM = [0, 120, 240].map((azimuth) => around(EXIT.vacuum, 2.95, azimuth));

/** Three engines for the air in the middle, and three with long bells for empty space around them. */
export const shipEngines = (sides = 20): BufferGeometry[] => [
  ...SEA_LEVEL.map((at) => raptor(sides, sides > 12).translate(...at)),
  ...VACUUM.map((at) => vacuumRaptor(sides + 4).translate(...at)),
];

/** The engines of the booster by their rings: how many, from which azimuth on, how far out, and how high the exits are. */
const RINGS = {
  middle: { azimuths: [0, 108, 252], out: 1.1, exit: -0.5 },
  inner: { azimuths: Array.from({ length: 10 }, (_, k) => 18 + 36 * k), out: 2.5, exit: -0.2 },
  outer: { azimuths: Array.from({ length: 20 }, (_, k) => 9 + 18 * k), out: 4.4, exit: 0 },
};
type Ring = keyof typeof RINGS;
export const boosterEngine = (ring: Ring): Triple[] =>
  RINGS[ring].azimuths.map((azimuth) => around(RINGS[ring].exit, RINGS[ring].out, azimuth));

/** All 33, each with its front to the outside. */
export const boosterEngines = (sides = 12): BufferGeometry[] =>
  (['middle', 'inner', 'outer'] as const).flatMap((ring) =>
    RINGS[ring].azimuths.map((azimuth, k) =>
      raptor(ring === 'outer' ? sides : 10, ring === 'outer')
        .rotateX(azimuth * DEGREE)
        .translate(...boosterEngine(ring)[k]),
    ),
  );

/** A fire that starts at one engine. */
export const flame = (at: Triple, fire: Omit<Fire, 'at' | 'aside'>): Fire => ({
  ...fire,
  at: at[0],
  aside: { from: [0, at[1], at[2]], way: 0 },
});

/**
 * Methane burns blue and violet, and orange-pink where it is dense: photos of the landings of Super Heavy by SpaceX. In
 * empty space hardly any of it is left to see.
 */
export const METHANE: Triple = [0.62, 0.46, 1];
export const METHANE_CORE: Triple = [1, 0.5, 0.42];
export const METHANE_SPACE: Triple = [0.4, 0.55, 1];
