import { marsPlaces, type Spot } from '@/core/missions/marsBase.ts';
import { someone, type Someone } from '@/scene/marsBaseFigures.ts';
import type { Leg, Move, Piece } from '@/scene/marsBasePieces.ts';
import { CREW } from '@/scene/marsBaseWorks.ts';

/** Who works at the Mars base, and where. All of this is made up. */

/** m that somebody walks in a second of the story: 1.5 in one of the film. */
const WALKS = 0.075;

/** From one spot to the next, with something to do at each of them, until the base is as large as it gets. */
function round(begins: number, spots: readonly Spot[], stays: number, ends = 2360): Leg[] {
  const legs: Leg[] = [];
  let time = begins;
  for (let i = 0; time < ends; i++) {
    const [from, to] = [spots[i % spots.length], spots[(i + 1) % spots.length]];
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const takes = long / WALKS;
    // A little to one side, as people walk.
    const middle: Spot = [
      (from[0] + to[0]) / 2 + (to[1] - from[1]) * 0.08,
      (from[1] + to[1]) / 2 - (to[0] - from[0]) * 0.08,
    ];
    legs.push({ from: time, to: time + takes, through: [from, middle, to] });
    time += takes + stays * (0.7 + 0.2 * ((i * 7) % 4));
  }
  return legs;
}

const around = ([right, beyond]: Spot, places: readonly Spot[]): Spot[] =>
  places.map(([a, b]) => [right + a, beyond + b]);

export interface Rides {
  drill: Move;
  cells: Move;
  dish: Move;
  crate: Move;
  plant: Move;
}

/** Robots come with the first machines, and stand on them on the way. */
export function robots(rides: Rides): Piece[] {
  const { drill, dish, plant, crates, homes } = marsPlaces;
  const all: Someone[] = [
    {
      ...{
        kind: 'robot',
        from: 60,
        task: 'works',
        comesOn: { carrier: rides.drill, at: [1.32, 0.9, 1.4] },
      },
      legs: round(
        272,
        around(drill, [
          [4, 3],
          [5, -4],
          [-3, -6],
          [-5, 2],
        ]),
        130,
      ),
    },
    {
      ...{
        kind: 'robot',
        from: 60,
        task: 'stands',
        comesOn: { carrier: rides.drill, at: [1.32, -0.9, 1.9] },
      },
      legs: round(
        286,
        around(drill, [
          [7, -1],
          [12, -7],
          [6, 7],
          [-8, 9],
        ]),
        160,
      ),
    },
    {
      ...{
        kind: 'robot',
        from: 118,
        task: 'works',
        comesOn: { carrier: rides.cells, at: [1.32, 0.9, 0.8] },
      },
      legs: round(
        282,
        [
          [32, -28],
          [40, -28],
          [54, -28],
          [46, -40],
        ],
        120,
      ),
    },
    {
      ...{
        kind: 'robot',
        from: 118,
        task: 'kneels',
        comesOn: { carrier: rides.cells, at: [1.32, -0.9, 0.2] },
      },
      legs: round(
        286,
        [
          [33, -40],
          [38, -39.5],
          [30, -30],
        ],
        220,
      ),
    },
    {
      ...{
        kind: 'robot',
        from: 158,
        task: 'works',
        comesOn: { carrier: rides.dish, at: [1.32, 0.9, 0.9] },
      },
      legs: round(
        338,
        around(dish, [
          [4, 4],
          [-4, 5],
          [-5, -3],
          [4, -4],
        ]),
        150,
      ),
    },
    {
      ...{
        kind: 'robot',
        from: 203,
        task: 'works',
        comesOn: { carrier: rides.crate, at: [2.82, 0, 1.4] },
      },
      legs: round(
        340,
        around(crates, [
          [4, -3],
          [4, 3],
          [-5, 5],
          [-11, -5],
        ]),
        130,
      ),
    },
    {
      ...{
        kind: 'robot',
        from: 203,
        task: 'stands',
        comesOn: { carrier: rides.crate, at: [2.82, 0, -1.2] },
      },
      legs: round(
        352,
        [
          [-6, -46],
          [4, -38],
          [-3, -31],
          [7, -47],
        ],
        110,
      ),
    },
    {
      ...{
        kind: 'robot',
        from: 713,
        task: 'works',
        comesOn: { carrier: rides.plant, at: [5.62, 0.9, 2] },
      },
      legs: round(
        940,
        around(plant, [
          [2, -5],
          [-14, -5],
          [-14, 10],
          [2, 11],
        ]),
        100,
      ),
    },
    {
      ...{
        kind: 'robot',
        from: 713,
        task: 'kneels',
        comesOn: { carrier: rides.plant, at: [5.62, 0.9, -2] },
      },
      legs: round(
        946,
        around(plant, [
          [28, -16],
          [24, -2],
          [23, 10],
        ]),
        160,
      ),
    },
    {
      ...{ kind: 'robot', from: 1300, task: 'works', comesOn: undefined },
      legs: round(
        1300,
        around(homes, [
          [-22, -9],
          [-10, -11],
          [10, -11],
          [24, -9],
        ]),
        90,
      ),
    },
  ];
  return all.flatMap(someone);
}

/** People come down next to their ship, and drive to the base. */
export function people(lift: Move, rovers: readonly Move[]): Piece[] {
  const { crewFoot, homes, greenhouse } = marsPlaces;
  const near = (places: readonly Spot[]) => around(crewFoot, places);
  const nearby = (
    index: number,
    at: Spot,
    places: readonly Spot[],
    stays: number,
    task: Someone['task'],
  ): Someone => ({
    ...{ kind: 'person', task, from: CREW.first - 54 },
    comesOn: { carrier: lift, at: [0.3, at[0], at[1]] },
    legs: round(CREW.first + 8 + 9 * index, near(places), stays),
  });
  const fromRover = (
    which: 0 | 1,
    side: 1 | -1,
    z: number,
    begins: number,
    spots: readonly Spot[],
    stays: number,
    task: Someone['task'],
  ): Someone => ({
    // Until then they sit in the rover, whose door is behind its wheels.
    ...{ kind: 'person', task, from: begins },
    comesOn: { carrier: rovers[which], at: [1, side * 0.6, z] },
    legs: round(begins + 1, spots, stays),
  });
  const all: Someone[] = [
    nearby(
      0,
      [0.9, 0.9],
      [
        [4, -3],
        [12, -10],
        [20, -8],
        [10, -1],
      ],
      80,
      'stands',
    ),
    nearby(
      1,
      [-0.9, 0.9],
      [
        [1, -5],
        [6, -16],
        [-6, -14],
        [-4, -4],
      ],
      110,
      'works',
    ),
    nearby(
      2,
      [0, -0.9],
      [
        [6, 2],
        [16, 6],
        [22, -2],
        [12, -4],
      ],
      140,
      'kneels',
    ),
    fromRover(
      0,
      1,
      -2.8,
      1564,
      [
        [34, 44],
        [44, 47],
        [50, 50],
        [40, 52],
      ],
      80,
      'stands',
    ),
    fromRover(
      0,
      -1,
      -2.8,
      1575,
      [
        [30, 46],
        [26, 38],
        [36, 34],
        [46, 40],
      ],
      110,
      'works',
    ),
    fromRover(
      1,
      1,
      -2.8,
      1740,
      around(greenhouse, [
        [-22, -18],
        [-20, -4],
        [-19, 8],
        [-24, 2],
      ]),
      90,
      'works',
    ),
    fromRover(
      1,
      -1,
      -2.8,
      1752,
      around(homes, [
        [30, -22],
        [22, -12],
        [34, -8],
      ]),
      120,
      'stands',
    ),
  ];
  return all.flatMap(someone);
}
