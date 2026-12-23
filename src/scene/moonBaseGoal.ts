import { COMES, fromSun, PLACES, type Spot } from '@/core/missions/moonBase.ts';
import { massDriver } from '@/scene/moonBaseDriver.ts';
import { ball, HALL, hall, printedHouse, tank } from '@/scene/moonBaseHabitat.ts';
import { BELOW, lampPosts, lampShine, SHIP, truck, walkers } from '@/scene/moonBaseLiving.ts';
import {
  type Chapter,
  rises,
  starshipLanding,
  starshipLands,
  unloaded,
} from '@/scene/moonBaseMoves.ts';
import { ahead, CELLS_LOOK } from '@/scene/moonBaseOutpost.ts';
import {
  bar,
  COLD_POOL,
  ease,
  follow,
  mix,
  pool,
  Route,
  type Shine,
  standing,
  type Thing,
  WARM_POOL,
} from '@/scene/moonBaseParts.ts';
import { lampTower, MAST_LOW, mastSail, TALL_MAST } from '@/scene/moonBasePower.ts';
import { cargoShip } from '@/scene/moonBaseShips.ts';
import { hauler, trackLayer } from '@/scene/moonBaseVehicles.ts';
import { box, build } from '@/scene/parts/craft.ts';

/**
 * What SpaceX wants the Moon base to become one day: "lunar factories to manufacture AI satellites", solar power and a
 * mass driver (sec.gov, SpaceX's slides for investors of June 2026). Nobody has published a plan of it with sizes, so
 * where everything stands and what the halls look like is made up.
 */

/** The halls stand next to each other, and their gates look to the south, where the camera is, and to the north. */
const HALL_LOOKS = 180;
/** Round houses for more people are printed at the same time. */
const HOUSES_LOOK = [150, 100, 210] as const;

/** Robots print them from dust: a gantry runs over each of them, back and forth, while the walls grow. */
function halls(): Thing[] {
  const [from, to] = COMES.halls;
  // They come from the north, where the ships with the parts have landed, and leave to the same side.
  const [drives, far] = [150, 420];
  return [
    {
      geometry: build([
        ...PLACES.halls.flatMap((spot, i) => standing(hall(i), spot, HALL_LOOKS)),
        ...PLACES.printed.flatMap((spot, i) =>
          standing(printedHouse(i, 13 + i), spot, HOUSES_LOOK[i]),
        ),
      ]).hull,
      casts: true,
      move: rises(0, COMES.halls),
    },
    {
      geometry: build(
        PLACES.halls.flatMap((spot) =>
          standing(
            trackLayer().map((part) => part.scale(1.38, 2.05, 1)),
            spot,
            HALL_LOOKS,
          ),
        ),
      ).hull,
      casts: true,
      move: (mesh, seconds) => {
        const comes = 1 - ease(seconds, from - drives, from);
        const leaves = ease(seconds, to, to + drives);
        // Slower in the end, until they stand still.
        const works = seconds > from ? 0.4 * HALL.long * Math.sin((seconds - from) / 13) : 0;
        const still = 1 - ease(seconds, to - 14, to);
        // They unfold on the way, and fold again.
        const up = ease(seconds, from - drives, from - 60) - ease(seconds, to + 60, to + drives);
        mesh.position.set(0, 0, far * (comes + leaves) + works * still);
        mesh.scale.set(mix(0.06, 1, up), 1, 1);
        return seconds >= from - drives && leaves < 1;
      },
    },
  ];
}

/** Light in front of the gates, around the houses, and below the tower. */
const shines = (): Shine[] => [
  {
    from: COMES.halls[1],
    pools: PLACES.halls.map((spot) =>
      pool(12, [0, ...fromSun(ahead(spot, HALL_LOOKS, HALL.long / 2 + 8))], WARM_POOL, 1.5),
    ),
  },
  {
    from: COMES.halls[1] + 8,
    pools: PLACES.printed.flatMap((spot, i) => [
      pool(14, [-0.004, ...fromSun(spot)], WARM_POOL),
      pool(6, [0.006, ...fromSun(ahead(spot, HOUSES_LOOK[i], 12))], COLD_POOL),
    ]),
  },
  { from: COMES.tower[1], pools: [pool(34, [-0.006, ...fromSun(PLACES.tower)], COLD_POOL)] },
  lampShine(LAMPS, LAMPS_COME, 10),
];

/** How many tall masts stand in a row, and where. */
const FIELD_COUNT = 14;
const fieldAt = (i: number): Spot => {
  const [first, last] = PLACES.field;
  const s = i / (FIELD_COUNT - 1);
  return [mix(first[0], last[0], s), mix(first[1], last[1], s)];
};
/** A foot is so low that the truck that brings it drives over it. */
const foot = () => [
  box([1.6, 1.2, 1.2], [0.9, 0, 0], [0.8, 0.81, 0.85]),
  ...[0, 120, 240].map((angle) => {
    const a = (angle * Math.PI) / 180;
    return bar([1.2, 0, 0], [-0.3, 2.6 * Math.sin(a), 2.6 * Math.cos(a)], 0.24, [0.6, 0.62, 0.66]);
  }),
];

/** A truck sets down the feet of the tall masts one by one, and then their sheets go up. */
function solarField(): Thing[] {
  const spots = Array.from({ length: FIELD_COUNT }, (_, i) => fieldAt(i));
  const drive = new Route([
    BELOW,
    [51, -112],
    [40, -103],
    [14, -118],
    [-30, -138],
    [-90, -138],
    [-136, -146],
    ...[0, 3, 6, 10, 13].map(fieldAt),
    [-352, -326],
    [-384, -330],
  ]);
  const reached = spots.map((spot) => drive.near(spot));
  const [, ready] = COMES.field;
  const starts = 1595;
  const metres = (seconds: number) => drive.long * ease(seconds, starts, ready + 20);
  const feet = build(spots.flatMap((spot) => standing(foot(), spot, CELLS_LOOK))).hull;
  const each = feet.getAttribute('position').count / FIELD_COUNT;
  const half = FIELD_COUNT / 2;
  return [
    {
      geometry: feet,
      casts: true,
      move: (_, seconds) => {
        const made = reached.filter((there) => there < metres(seconds)).length;
        feet.setDrawRange(0, made * each);
        return made > 0;
      },
    },
    {
      geometry: build(hauler('boxes')).hull,
      casts: true,
      move: unloaded(SHIP, 4, [0, 0], (mesh, seconds) => {
        follow(mesh, drive, metres(seconds), 0.006);
        return true;
      }),
    },
    ...COMES.sails.map((span, k): Thing => ({
      geometry: build(
        spots
          .slice(k * half, (k + 1) * half)
          .flatMap((spot) => standing(mastSail(TALL_MAST, [8, 1]), spot, CELLS_LOOK)),
      ).hull,
      casts: true,
      move: rises(MAST_LOW, span),
    })),
  ];
}

/** Tanks for oxygen and fuel next to the halls and more lamps, and a tower with lamps. */
function tanks(): Thing[] {
  const lying: readonly Spot[] = [
    [196, -146],
    [203, -139],
    [210, -132],
  ];
  const round: readonly Spot[] = [
    [186, -122],
    [196, -110],
  ];
  return [
    {
      geometry: build([
        ...lying.flatMap((spot, i) =>
          standing(tank(11, 4.4, i ? [0.88, 0.89, 0.92] : [0.95, 0.72, 0.32]), spot, 180),
        ),
        ...round.flatMap((spot) => standing(ball(9, [0.9, 0.91, 0.94]), spot, 20)),
        ...lampPosts(LAMPS),
      ]).hull,
      casts: true,
      move: rises(0, LAMPS_COME),
    },
    {
      geometry: build(standing(lampTower(), PLACES.tower)).hull,
      casts: true,
      move: rises(0, COMES.tower),
    },
  ];
}

/** From the halls to the pads and back, for the trucks of a busy base. */
const LONG_WAY = new Route(
  [
    [116, -105],
    [138, -104],
    [146, -114],
    [134, -126],
    [102, -146],
    [76, -166],
    [30, -196],
    [-40, -246],
    [-104, -380],
    [-146, -490],
    [-158, -512],
    [-146, -524],
    [-130, -508],
    [-86, -380],
    [-24, -238],
    [36, -178],
    [72, -150],
    [86, -120],
    [98, -108],
  ],
  true,
);
/** From below the ship on to that way. */
const JOIN = new Route([BELOW, [52, -113], [60, -106], [86, -107], [116, -105]]);

/** Both trucks come down with the lift of the second ship, one after the other. */
const traffic = (): Thing[] =>
  (
    [
      ['tank', 5],
      ['soil', 6],
    ] as const
  ).map(([load, run]) => {
    const below = SHIP.lift[run][1] + 7;
    const joins = below + 44;
    return truck(load, LONG_WAY, {
      ...{ from: joins, pace: 1.1 },
      comes: unloaded(SHIP, run, [0, 0], (mesh, seconds) => {
        follow(mesh, JOIN, JOIN.long * ease(seconds, below, joins), 0.006);
        return true;
      }),
    });
  });

const LAMPS: readonly Spot[] = [
  [84, -147],
  [118, -122],
  [160, -116],
  [58, -186],
  [104, -96],
  [22, -168],
  [-4, 104],
  [24, 100],
  [-34, 92],
  [54, 104],
  [-92, 32],
  [-150, -64],
  [-60, -92],
  [172, -132],
];

const LAMPS_COME = [1800, 1860] as const;

export function goal(): Chapter {
  const far = build(cargoShip('far')).hull;
  const landings = PLACES.pads
    .slice(1)
    .map((spot, i) => starshipLanding(spot, COMES.ships[i], i === 0 ? COMES.leaves : undefined));
  return {
    things: [
      ...halls(),
      ...solarField(),
      ...tanks(),
      ...massDriver(),
      ...landings.flatMap(({ spot, span, rises }) =>
        starshipLands({ hull: far, spot, heading: 120, span }, rises),
      ),
      ...traffic(),
      ...walkers(
        new Route([
          ahead(PLACES.printed[0], 150, 3),
          ahead(PLACES.printed[0], 150, 11),
          [10, 102],
          [18, 112],
          [16, 126],
          [2, 128],
          [-6, 116],
          [-4, 98],
          [-14, 88],
          [-30, 88],
          [-44, 78],
        ]),
        { inside: 3 },
        1850,
        0.16,
      ),
    ],
    landings,
    shines: shines(),
  };
}
