import type { BufferGeometry } from 'three';
import { STARSHIP } from '@/core/missions/starship.ts';
import { once } from '@/core/once.ts';
import { beam, both, box, build, lathe, solid, type Triple, tube } from '@/scene/parts/craft.ts';
import { shipEngines } from '@/scene/starshipEngines.ts';
import { flap, flapRoots } from '@/scene/starshipFlaps.ts';
import {
  around,
  blend,
  dice,
  fromBelly,
  hills,
  HULL,
  RING,
  ringRows,
  shade,
  shipRadius,
  SHOULDER,
  skin,
  smooth,
  STEEL,
  steelTone,
  TILE,
  tileLine,
  tiles,
  tileTone,
  turnedTo,
} from '@/scene/starshipHull.ts';

/**
 * Starship in version 3, m: x from the lower edge of its skirt, tiles towards -z. Every place is from "Starship and Super
 * Heavy dimensions", github.com/spacecraft-models/starship, 2026, which gives how each was published, reported or
 * measured in photos by NASASpaceFlight. Colours, how dirty the ship is, and the size of a drawn tile are made up.
 */

export type Door =
  /** The slot through which satellites leave. */
  | 'slot'
  /** A large door for cargo: closed, or without its two halves, for a model that moves them. */
  | 'cargo'
  | 'behind'
  | 'none';

export interface ShipOptions {
  /** Angles of the flaps, degrees: 0 straight out to the side, and more to the back of the ship. Null leaves them off. */
  forward?: number | null;
  aft?: number | null;
  /** 0 as new, 1 after the way through the air. */
  worn?: number;
  door?: Door;
  /** Halves of the docking ports: cones that receive, or probes, which make a tanker of a ship. */
  docking?: 'cones' | 'probes';
}

const LAMP: Triple = [5, 4, 2.4];
const DARK: Triple = [0.13, 0.13, 0.14];
const GREY: Triple = [0.4, 0.41, 0.44];
const BRONZE: Triple = [0.5, 0.36, 0.2];

const noseRows = [39.45, 40.6, 42, 43.4, 44.8, 46.2, 47.6, 49, 50.1, 51, 51.6, 51.95];

/** What the hot air left on the steel. */
function covered(color: Triple, x: number, azimuth: number, worn: number): Triple {
  const beyond = fromBelly(azimuth) - tileLine(x);
  if (worn === 0 || beyond <= -1) return color;
  // It came around the edge of the tiles: brown next to them, with tongues to the back.
  const tongue = 14 + 34 * hills(x / 1.7, 3) * hills(x / 6, 9);
  const brown = worn * 0.85 * (1 - smooth(0, tongue, beyond));
  const out = blend(color, [0.3, 0.2, 0.15], brown);
  return blend(out, [0.4, 0.4, 0.52], worn * 0.35 * hills(x / 4, azimuth / 20, 5));
}

/** Barrel and nose, half of them behind tiles. */
function hull({ worn = 0, door }: ShipOptions): BufferGeometry[] {
  const barrel = ringRows(0, SHOULDER);
  const grout = shade(TILE, 0.5);
  const tiled = (x: number, azimuth: number) => x > 50.4 || fromBelly(azimuth) < tileLine(x);
  return [
    skin({
      rows: [...barrel, ...noseRows, STARSHIP.ship],
      radius: shipRadius,
      columns: 48,
      dents: 0.085,
      color: (x, azimuth, row) => {
        if (tiled(x, azimuth)) return grout;
        if (door === 'behind' && inDoor(x, azimuth)) return null;
        return shade(STEEL, steelTone(x, azimuth, row < barrel.length - 1 ? row : 0));
      },
      cover: (color, x, azimuth) => covered(color, x, azimuth, worn),
    }),
    tiles({
      ...{ from: 0.05, to: 50.6, size: 0.86, radius: shipRadius },
      reach: tileLine,
      lift: 0.035,
      color: (x, azimuth, chance) => {
        const tone = tileTone(chance, 0.012, worn * 0.22);
        // Hot air leaves pale streaks behind joints, most of them near the middle.
        const streak = dice(Math.floor(azimuth / 9), Math.floor(x / 9), 31);
        const pale = worn * 0.3 * smooth(0.55, 1, streak) * (0.4 + 0.6 * chance);
        return blend(tone, [0.46, 0.42, 0.38], pale);
      },
    }),
    tiles({
      ...{ from: 50.35, to: 51.9, size: 0.5, radius: shipRadius },
      reach: () => 180,
      color: (_x, _azimuth, chance) => tileTone(chance, 0, worn * 0.4),
    }),
  ];
}

/** A flat piece on the outside, turned with the slope of the nose. */
export function onHull(
  [x, azimuth]: readonly [number, number],
  [long, across, high]: Triple,
  color: Triple,
  radius: (x: number) => number = shipRadius,
): BufferGeometry {
  const slope = Math.atan2(radius(x - 0.2) - radius(x + 0.2), 0.4);
  const piece = box([long, across, high], [0, 0, high / 2 - 0.02], color).rotateY(slope);
  return turnedTo(piece.translate(x, 0, radius(x) * Math.cos(across / 2 / radius(x))), azimuth);
}

/** Along +z, from x where it is made. */
const toBack = (geometry: BufferGeometry): BufferGeometry => geometry.rotateY(-Math.PI / 2);

/** All four docking ports look straight to the back. */
export const DOCKING_PORTS = [
  { x: 34.5, azimuth: 140 },
  { x: 34.5, azimuth: 220 },
  { x: 2.55, azimuth: 156 },
  { x: 2.55, azimuth: 204 },
] as const;

export function dockingPorts(kind: 'cones' | 'probes', wide = HULL): BufferGeometry[] {
  return DOCKING_PORTS.flatMap(({ x, azimuth }) => {
    const [, y, z] = around(x, wide, azimuth);
    const end = z + 0.45;
    const parts = [
      tube('z', 1.5, 0.8, [x, y, end - 0.75], [0.56, 0.57, 0.6]),
      // The cone goes in, and is dark.
      toBack(
        lathe(
          [
            [0.06, 0.4],
            [0.06, 0.32],
            [-0.02, 0.27],
            [-0.03, 0],
          ],
          DARK,
          14,
        ),
      ).translate(x, y, end),
    ];
    if (kind === 'probes') {
      // A probe reaches out of a tanker, with a round tip.
      parts.push(
        toBack(
          lathe(
            [
              [0, 0.2],
              [0.35, 0.13],
              [0.95, 0.1],
              [1.02, 0.15],
              [1.12, 0.15],
              [1.22, 0],
            ],
            [0.78, 0.7, 0.5],
            12,
          ),
        ).translate(x, y, end),
      );
    }
    return parts;
  });
}

/** Covers over cables and pipes, 15 degrees to both sides of the middle of the back, and what is at their ends. */
export function raceways(high = 35): BufferGeometry[] {
  const low = 2.4;
  return both((side) => {
    const azimuth = 180 + side * 15;
    const steps = Math.floor((high - low) / 1.9);
    return [
      onHull([(low + high) / 2, azimuth], [high - low, 0.62, 0.24], [0.5, 0.51, 0.54]),
      ...Array.from({ length: steps }, (_, k) =>
        onHull([low + 1.4 + k * 1.9, azimuth], [0.16, 0.74, 0.3], [0.34, 0.34, 0.36]),
      ),
      ...[21.5, 29.3].map((x) => onHull([x, azimuth], [0.55, 0.95, 0.34], BRONZE)),
      // The hood over the vent at the lower end, and a thin pipe next to it.
      onHull([3, 180 + side * 13], [1.3, 0.75, 0.5], [0.66, 0.67, 0.7]),
      beam(
        around(0.9, HULL + 0.05, 180 + side * 18),
        around(7.2, HULL + 0.05, 180 + side * 18),
        0.09,
        [0.62, 0.4, 0.24],
      ),
    ];
  });
}

/** The plate through which it is filled on the pad, and in space from another ship. */
export const fillPlate = (): BufferGeometry[] => [
  onHull([3.05, 180], [1.05, 0.95, 0.12], GREY),
  ...both((side) => [
    onHull([3.05, 180 + side * 2.6], [0.87, 0.3, 0.2], [0.72, 0.72, 0.74]),
    tube('z', 0.12, 0.26, [2.86, side * 0.2, HULL + 0.18], DARK),
  ]),
];

/** A band with a slot in it, or a ring of slots, on the back. */
const slots = (
  x: number,
  long: number,
  [from, to]: readonly [number, number],
  step: number,
): BufferGeometry[] =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, k) => from + k * step)
    .filter((azimuth) => Math.abs(Math.abs(azimuth - 180) - 15) > 4)
    .map((azimuth) => onHull([x, azimuth], [long, 0.14, 0.09], DARK));

/** A piece of skin that lies on the hull. */
const patch = (
  [low, high]: readonly [number, number],
  [from, to]: readonly [number, number],
  lift: number,
  color: Triple,
): BufferGeometry =>
  skin({
    rows: [low, high],
    radius: (x) => shipRadius(x) + lift,
    columns: Math.max(2, Math.round((to - from) / 7)),
    ...{ from, to },
    color: () => color,
  });

/**
 * Where the door for cargo is: above the tanks, on the back, m and degrees. SpaceX plans a double door like that of the
 * Space Shuttle for ships with cargo (NASASpaceFlight, "The Future of the Starship Program, Block 3 and Mars", May 2025).
 * Its size and place are made up: three rings of the payload bay.
 */
export const CARGO_DOOR = { low: 18 * RING, high: SHOULDER - 0.07, from: 157.5, to: 202.5 };
const inDoor = (x: number, azimuth: number): boolean =>
  x > CARGO_DOOR.low && x < CARGO_DOOR.high && azimuth > CARGO_DOOR.from && azimuth < CARGO_DOOR.to;

function doors(door: Door): BufferGeometry[] {
  if (door === 'slot') {
    return [
      patch([35.28, 36.22], [124, 236], 0.02, [0.2, 0.2, 0.22]),
      patch([35.38, 36.12], [125.5, 234.5], 0.045, shade(STEEL, 1.08)),
    ];
  }
  if (door === 'none') return [];
  const { low, high, from, to } = CARGO_DOOR;
  // A frame around it, with lamps below its upper edge that show what is let down.
  const frame = [
    ...[from, to].map((azimuth) =>
      onHull([(low + high) / 2, azimuth], [high - low + 0.4, 0.2, 0.16], GREY),
    ),
    ...[low, high].map((x) => patch([x - 0.1, x + 0.1], [from, to], 0.1, GREY)),
  ];
  if (door === 'cargo') return [...frame, ...leaf(1), ...leaf(-1)];
  return [...frame, ...hold()];
}

/** One half of the double door, closed. */
export function leaf(side: 1 | -1): BufferGeometry[] {
  const { low, high } = CARGO_DOOR;
  const span = (a: number, b: number): [number, number] => [
    180 + Math.min(side * a, side * b),
    180 + Math.max(side * a, side * b),
  ];
  return [
    patch([low + 0.1, high - 0.1], span(0.4, 22), 0.055, shade(STEEL, 0.62)),
    ...[0, 1, 2].map((k) => {
      const step = (high - low - 0.3) / 3;
      const x = low + 0.15 + k * step;
      return patch(
        [x + 0.05, x + step - 0.05],
        span(1.1, 21.3),
        0.09,
        shade(STEEL, 1.02 + 0.05 * k),
      );
    }),
  ];
}

/** The hold behind the open door: a floor, a ceiling with lamps, walls, and what still stands there. */
function hold(): BufferGeometry[] {
  const { low, high } = CARGO_DOOR;
  const wall: Triple = [0.3, 0.3, 0.32];
  const middle = (low + high) / 2;
  // Its walls stay clear of the docking ports next to it.
  const wide = 2.25;
  return [
    tube('x', 0.12, 8.8, [low - 0.05, 0, 0], [0.24, 0.24, 0.26]),
    tube('x', 0.12, 8.8, [high + 0.05, 0, 0], wall),
    box([high - low, 2 * wide, 0.12], [middle, 0, -2.2], wall),
    ...both((side) => [
      box([high - low, 0.1, 6], [middle, side * wide, 0.82], wall),
      box([0.1, 0.3, 4.6], [high - 0.08, side * 1.85, 1.2], LAMP),
      box([1.5, 1.3, 1.6], [low + 0.8, side * 1.3, -1.2], [0.7, 0.69, 0.66]),
      box([1.2, 1.1, 1.3], [low + 2.2, side * 1.3, -1.3], [0.78, 0.5, 0.2]),
    ]),
  ];
}

/** The pins by which the arms of the tower catch and lift it, below the forward flaps. */
export const catchPins = (color = shade(TILE, 1.5)): BufferGeometry[] =>
  both((side) => {
    const out = (away: number) => side * (HULL + away);
    return [
      solid(
        [
          [39, out(-0.1), -0.75],
          [39, out(-0.1), 0.75],
          [39, out(0.44), -0.28],
          [39, out(0.44), 0.28],
          [39.15, out(0.44), -0.28],
          [39.15, out(0.44), 0.28],
          [39.95, out(-0.12), -0.3],
          [39.95, out(-0.12), 0.3],
        ],
        color,
      ),
      box([0.12, 0.2, 0.36], [38.95, out(0.32), 0], [0.62, 0.62, 0.66]),
    ];
  });

/** Inside of the skirt: a metal roof over the engines, with pipes below it. */
export function engineBay(wide = HULL): BufferGeometry[] {
  const roof = 3.3;
  return [
    lathe(
      [
        [roof, wide - 0.07],
        [0, wide - 0.07],
      ],
      [0.2, 0.2, 0.215],
      40,
    ),
    lathe(
      [
        [0, wide - 0.07],
        [0, wide],
      ],
      [0.4, 0.4, 0.42],
      40,
    ),
    lathe(
      [
        [roof - 0.9, 0],
        [roof - 0.8, 1.7],
        [roof, wide - 0.07],
      ],
      [0.15, 0.15, 0.165],
      28,
    ),
    ...Array.from({ length: 12 }, (_, k) =>
      beam(
        around(roof - 0.5, 1.9, 30 * k + 15),
        around(roof - 1.6, wide - 0.16, 30 * k + 15),
        0.1,
        GREY,
      ),
    ),
    ...shipEngines(20),
  ];
}

/** The flaps lie back like this during the launch and in space. Photos of ships on the tower show about the same. */
export const FOLDED = { forward: 58, aft: 62 };

/** Starship as it flies today. */
export function shipParts(options: ShipOptions = {}): BufferGeometry[] {
  const { forward = FOLDED.forward, aft = FOLDED.aft, worn = 0 } = options;
  const { door = 'slot', docking = 'cones' } = options;
  const look = { worn };
  return [
    ...hull(options),
    ...both((side) => [
      ...(forward === null ? [] : [flap('forward', side, forward, look)]),
      ...(aft === null ? [] : [flap('aft', side, aft, look)]),
      ...flapRoots(side),
    ]),
    ...doors(door),
    ...catchPins(),
    ...dockingPorts(docking),
    ...raceways(door === 'slot' || door === 'none' ? 35 : CARGO_DOOR.low - 0.4),
    ...fillPlate(),
    ...slots(door === 'slot' ? 32.8 : 31.6, 1, [128, 232], 4),
    ...slots(6, 1.5, [130, 230], 4.5),
    // Dishes for the link to satellites, a round port, and two thrusters.
    ...both((side) => [
      onHull([41, 180 + side * 32], [0.75, 0.75, 0.06], DARK),
      onHull([31.3, 180 + side * 38], [0.34, 0.34, 0.2], GREY),
      onHull([31.3, 180 + side * 44], [0.34, 0.34, 0.2], GREY),
    ]),
    onHull([9, 224], [0.95, 0.95, 0.07], GREY),
    onHull([9, 224], [0.6, 0.6, 0.1], DARK),
    ...engineBay(),
  ];
}

/** The same without its flaps, which move by themselves. More than one look of it shares this. */
export const bareShip = once(() => build(shipParts({ forward: null, aft: null, door: 'cargo' })));
