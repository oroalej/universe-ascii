import { type BufferGeometry, SphereGeometry } from 'three';
import { chanceAt } from '@/core/math/noise.ts';
import {
  arms,
  ARM_SECONDS,
  type Landmark,
  landmarks,
  pad,
  PAD_HEIGHT,
} from '@/core/missions/launchPad.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import {
  beam,
  both,
  box,
  build,
  paint,
  solid,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';

/** The pad of Apollo 11 with the tower and all around it, in m: x up from the pad, y to the east, z to the north. */

const DARK: Triple = [0.2, 0.2, 0.23];
const STEEL: Triple = [0.5, 0.52, 0.56];
const RED: Triple = [0.85, 0.16, 0.1];
const CONCRETE: Triple = [0.66, 0.64, 0.59];
const BRICK: Triple = [0.36, 0.3, 0.26];
const BUILDING: Triple = [0.82, 0.83, 0.84];
const POND: Triple = [0.16, 0.34, 0.42];

/** Height of the feet of the platform, of its deck, and of the top of the tower. */
const [FOOT, DECK, TOP] = [6.7, 14.3, 130.1];
/** Where the tower stands, and half its width. */
const [NORTH, HALF] = [21, 6];

/** A block on the ground whose sides slope outwards by some m. */
export function mound(
  [east0, east1]: readonly [number, number],
  [north0, north1]: readonly [number, number],
  slopes: readonly [west: number, east: number, south: number, north: number],
  color: Triple,
  [top, bottom]: readonly [number, number] = [0, -PAD_HEIGHT],
): BufferGeometry {
  const [west, east, south, north] = slopes;
  return solid(
    [
      ...[east0, east1].flatMap((y) => [north0, north1].map((z) => [top, y, z] as const)),
      ...[east0 - west, east1 + east].flatMap((y) =>
        [north0 - south, north1 + north].map((z) => [bottom, y, z] as const),
      ),
    ],
    color,
  );
}

/** The raised pad, open in the middle for the fire, and the ramp up to it. */
export function hardstand(): BufferGeometry[] {
  const [wide, long] = pad.half;
  const { trench, deflector, lanes, ramp } = pad;
  const edge = trench.wide / 2;
  const outer = lanes.from + lanes.wide;
  return [
    mound([edge, wide], [-long, long], [0, 22, 0, 22], CONCRETE),
    mound([-wide, -edge], [-long, long], [22, 0, 0, 22], CONCRETE),
    // The two lanes of the ramp, which get lower to the south, and what lies between them behind the trench.
    ...both((side) => [
      solid(
        [
          ...[lanes.from, outer].flatMap((y) => [
            [0, side * y, -long] as const,
            [-PAD_HEIGHT, side * (y === outer ? y + 20 : y), -long] as const,
            [-PAD_HEIGHT, side * y, -long - ramp] as const,
          ]),
        ],
        [0.6, 0.55, 0.45],
      ),
    ]),
    solid(
      [-edge, edge].flatMap((y) => [
        [-1.5, y, -trench.long / 2 - 14] as const,
        [-PAD_HEIGHT, y, -trench.long / 2] as const,
        [-PAD_HEIGHT, y, -long - ramp] as const,
      ]),
      [0.46, 0.45, 0.33],
    ),
    box([0.3, trench.wide, trench.long], [-PAD_HEIGHT + 0.15, 0, 0], BRICK),
    // It parts the fire to the north and to the south.
    solid(
      [
        ...[-1, 1].map((y) => [-0.6, (y * deflector.wide) / 2, 0] as const),
        ...[-1, 1].flatMap((y) =>
          [-1, 1].map(
            (z) => [-PAD_HEIGHT, (y * deflector.wide) / 2, (z * deflector.long) / 2] as const,
          ),
        ),
      ],
      [0.3, 0.27, 0.25],
    ),
    // Rails, a room for the machines, and pipes for the water.
    ...both((side) => [
      box([0.8, 0.8, 2 * long], [0.4, side * (wide - 1), 0], STEEL),
      box([5, 11, 17], [2.5, side * 38, -34], BUILDING),
      box([3.4, 7, 9], [1.7, side * 37, 40], STEEL),
      beam([0.9, side * 30, -long], [0.9, side * 30, long], 0.8, WHITE),
    ]),
  ];
}

/** The platform on its feet, with what holds the rocket until its engines run. */
function platform(): BufferGeometry[] {
  const middle = (FOOT + DECK) / 2;
  const high = DECK - FOOT;
  const parts = [
    // Its long side points from the rocket to the tower, and there is a hole below the engines.
    ...both((side) => [box([high, 14, 49], [middle, side * 13.7, 9], STEEL)]),
    box([high, 13.7, 27], [middle, 0, 20.4], STEEL),
    box([high, 13.7, 8.5], [middle, 0, -11.2], STEEL),
    ...both((y) =>
      [-1, 0.2, 1].map((z) => box([FOOT, 3, 3], [FOOT / 2, y * 17, 9 + z * 20], DARK)),
    ),
    // Rails around the deck, and boxes with equipment.
    ...both((side) => [
      beam([DECK + 1.2, side * 20.5, -15], [DECK + 1.2, side * 20.5, 33], 0.25, RED),
    ]),
    box([3, 6, 5], [DECK + 1.5, 15, 24], STEEL),
    box([2.4, 5, 8], [DECK + 1.2, -15.5, 22], BUILDING),
  ];
  // Four arms hold the rocket down until all engines run, and three masts bring fuel to its tail.
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * (Math.PI / 2);
    const [y, z] = [7.4 * Math.cos(a), 7.4 * Math.sin(a)];
    parts.push(box([3.35, 1.8, 1.8], [DECK + 1.68, y, z], RED));
  }
  for (const a of [0.2, 2.2, 4.1]) {
    const [y, z] = [Math.cos(a), Math.sin(a)];
    parts.push(beam([DECK, 9.5 * y, 9.5 * z], [DECK + 6.5, 8.4 * y, 8.4 * z], 1.5, WHITE));
  }
  return parts;
}

function tower(): BufferGeometry[] {
  const corners = [-HALF, HALF].flatMap((y) => [-HALF, HALF].map((z) => [y, NORTH + z] as const));
  const parts = [
    // Two lifts and the pipes, in the middle.
    box([TOP - DECK, 3.4, 3.4], [(TOP + DECK) / 2, 0, NORTH + 1], [0.5, 0.12, 0.1]),
    ...both((side) => [
      beam([DECK, side * 4, NORTH - HALF], [TOP - 14, side * 4, NORTH - HALF], 0.5, STEEL),
    ]),
    // The crane on top, and a rod against lightning.
    box([3, 4, 5], [TOP + 1.5, 0, NORTH], RED),
    box([1.6, 1.8, 34], [TOP + 4, 0, NORTH - 9], RED),
    beam([TOP + 4, 0, NORTH], [TOP + 14, 0, NORTH], 0.5, WHITE),
  ];
  for (const [y, z] of corners) parts.push(beam([DECK, y, z], [TOP, y, z], 0.9, RED));
  const floors = 17;
  for (let i = 0; i <= floors; i++) {
    const x = DECK + ((TOP - DECK) * i) / floors;
    const next = x + (TOP - DECK) / floors;
    parts.push(box([0.5, 2 * HALF, 2 * HALF], [x, 0, NORTH], RED));
    if (i === floors) break;
    for (const side of [-1, 1]) {
      const turn = i % 2 ? side : -side;
      parts.push(
        beam(
          [x, -HALF * turn, NORTH - HALF * side],
          [next, HALF * turn, NORTH - HALF * side],
          0.45,
          RED,
        ),
        beam(
          [x, HALF * side, NORTH - HALF * turn],
          [next, HALF * side, NORTH + HALF * turn],
          0.45,
          RED,
        ),
      );
    }
  }
  return parts;
}

/** The arms with the cables and pipes to the rocket. Five of them swing back when it moves. */
export const towerArms = (countdown: number): LoosePart[] =>
  arms.map(({ height, swings }, i) => {
    const long = i > 4 ? 13.5 : 11.5;
    const [wide, high] = [1.1, 1.3];
    const bars: BufferGeometry[] = [];
    for (const y of [-wide, wide]) {
      for (const x of [-high, high]) bars.push(beam([x, y, 0], [x, 0.7 * y, -long], 0.38, RED));
    }
    for (let k = 0; k < 5; k++) {
      const [z, next] = [(-long * k) / 5, (-long * (k + 1)) / 5];
      for (const y of [-wide, wide]) {
        bars.push(beam([k % 2 ? high : -high, y, z], [k % 2 ? -high : high, y, next], 0.28, RED));
      }
    }
    // Its end with the plugs, and the hoses that hang below it.
    bars.push(box([3, 2.6, 1], [0, 0, -long], STEEL));
    bars.push(beam([-1.6, 0.4, -0.12 * long], [-2.3, 0.2, -0.86 * long], 0.5, WHITE));
    return {
      geometry: build(bars).hull,
      move: (mesh, age) => {
        const since = swings === null ? Infinity : age - countdown - swings;
        const share = Math.min(1, Math.max(0, since / ARM_SECONDS));
        // From its place at the hull around to the west side of the tower.
        const turned = 1 - (1 - share) ** 2.4;
        mesh.position.set(DECK + height, -HALF + 0.5, NORTH - HALF);
        mesh.rotation.set(-0.42 + 2.35 * turned, 0, 0);
        return true;
      },
    };
  });

/** Round tanks on legs, and the pipes from there. */
export function tanks(from: readonly Landmark[] = landmarks): BufferGeometry[] {
  return from
    .filter(({ id }) => id === 'oxygen' || id === 'hydrogen')
    .flatMap(({ place: [east, north], height }) => {
      const middle = -PAD_HEIGHT + 13;
      const legs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const [y, z] = [8.6 * Math.cos((i * Math.PI) / 4), 8.6 * Math.sin((i * Math.PI) / 4)];
        return beam([-PAD_HEIGHT, east + y, north + z], [middle, east + y, north + z], 0.7, WHITE);
      });
      const side = Math.sign(east);
      return [
        paint(new SphereGeometry(height / 2 - 1, 28, 18), WHITE, [middle, east, north]),
        ...legs,
        beam([-PAD_HEIGHT + 1.5, east, north - 12], [-PAD_HEIGHT + 1.5, side * 72, 90], 1, WHITE),
        beam([-PAD_HEIGHT + 1.5, side * 72, 90], [1, side * 34, 58], 1, WHITE),
        box([4, 14, 8], [-PAD_HEIGHT + 2, east + side * 24, north - 18], BUILDING),
      ];
    });
}

/** Water that caught fuel and fire, and small buildings along the fence. */
export function grounds(): BufferGeometry[] {
  const flat = (wide: number, long: number, east: number, north: number, color: Triple) =>
    box([0.3, wide, long], [-PAD_HEIGHT + 0.1, east, north], color);
  const parts = [
    flat(30, 30, 330, 120, POND),
    flat(46, 76, 190, 210, POND),
    flat(46, 76, -200, 200, POND),
  ];
  for (let i = 0; i < 16; i++) {
    const around = 2 * Math.PI * chanceAt(i, 31);
    const out = 250 + 150 * chanceAt(i, 32);
    const [east, north] = [Math.cos(around) * out, Math.sin(around) * out];
    if (Math.abs(east) < 60 && north < 0) continue;
    const size = 4 + 9 * chanceAt(i, 33);
    parts.push(box([4.5, size, 1.6 * size], [-PAD_HEIGHT + 2.2, east, north], BUILDING));
  }
  // Lamps for the night, and the fence.
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const [y, z] = [445 * Math.cos(a), 445 * Math.sin(a)];
    parts.push(beam([-PAD_HEIGHT, y, z], [-PAD_HEIGHT + 24, y, z], 0.9, STEEL));
  }
  return parts;
}

const placeOf = (id: string) => landmarks.find((one) => one.id === id)!.place;

/** The hall in which the rocket was put together, with its tall doors, and the control centre next to it. */
export function assemblyBuilding([east, north]: Landmark['place']): BufferGeometry[] {
  const block = (size: Triple, y: number, z: number, color: Triple, up = 0) =>
    box(size, [-PAD_HEIGHT + up + size[0] / 2, east + y, north + z], color);
  return [
    block([160, 134, 158], 0, 0, BUILDING),
    block([64, 84, 135], -109, 0, [0.74, 0.76, 0.8]),
    // Dark bands on the corners, and two doors on the side of the pads, each as tall as the rocket.
    ...both((side) => [
      block([139, 1, 23], 67.4, side * 40, [0.32, 0.36, 0.42]),
      block([35, 1, 46], 67.6, side * 40, [0.32, 0.36, 0.42]),
      block([160, 134.6, 7], 0, side * 76, [0.42, 0.46, 0.52]),
    ]),
    block([6, 60, 60], 0, 0, STEEL, 160),
    block([24, 55, 115], 125, -60, [0.88, 0.89, 0.9]),
    block([16, 57, 100], 125, -60, [0.2, 0.26, 0.32], 6),
  ];
}

/** The tower with platforms around the rocket, which had been driven back before the start. */
function serviceStructure(): BufferGeometry[] {
  const [east, north] = placeOf('service');
  const grey: Triple = [0.56, 0.5, 0.47];
  const parts: BufferGeometry[] = [];
  const levels = 10;
  const half = (x: number) => 20 - (7 * x) / 125;
  for (let i = 0; i < levels; i++) {
    const [x, next] = [(i * 125) / levels, ((i + 1) * 125) / levels];
    const [a, b] = [half(x), half(next)];
    for (const [y, z] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const at = (up: number, s: number, t: number): Triple => [
        up - PAD_HEIGHT,
        east + s,
        north + t,
      ];
      parts.push(
        beam(at(x, a * y, a * z), at(next, b * y, b * z), 1.8, grey),
        beam(at(x, a * y, a * z), at(next, -b * z, b * y), 1, grey),
        beam(at(next, b * y, b * z), at(next, -b * z, b * y), 1.1, grey),
      );
    }
    if (i > 4) {
      parts.push(
        box([5, 1.6 * b, 1.2 * b], [next - PAD_HEIGHT - 3, east, north], [0.7, 0.7, 0.72]),
      );
    }
  }
  return parts;
}

export function otherPad([east, north]: Landmark['place']): BufferGeometry[] {
  return [
    mound([-50, 50], [-60, 60], [24, 24, 24, 24], CONCRETE, [2, -PAD_HEIGHT]).translate(
      0,
      east,
      north,
    ),
    solid(
      [-20, 20].flatMap((y) => [
        [2, y, -60] as const,
        [-PAD_HEIGHT, y, -60] as const,
        [-PAD_HEIGHT, y, -300] as const,
      ]),
      [0.6, 0.55, 0.45],
    ).translate(0, east, north),
    paint(new SphereGeometry(10, 16, 10), WHITE, [1, east - 290, north + 285]),
    paint(new SphereGeometry(10, 16, 10), WHITE, [1, east + 290, north + 285]),
  ];
}

export const launchPad = (): BufferGeometry[] => [
  ...hardstand(),
  ...platform(),
  ...tower(),
  ...tanks(),
  ...grounds(),
  ...assemblyBuilding(placeOf('assembly')),
  ...serviceStructure(),
  ...otherPad(placeOf('pad-b')),
  // A mast for the weather.
  tube('x', 60, 1.2, [30 - PAD_HEIGHT, 260, -230], STEEL),
];
