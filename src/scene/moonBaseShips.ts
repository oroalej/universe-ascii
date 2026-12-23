import { type BufferGeometry, BufferGeometry as Geometry, Float32BufferAttribute } from 'three';
import { LEGS, STARSHIP } from '@/core/missions/starship.ts';
import type { Fire } from '@/scene/missionModels.ts';
import {
  BLACK,
  cells,
  chance,
  COLD,
  DARK,
  FOIL,
  GREY,
  lamp,
  moved,
  NAVY,
  onGround,
  PALE,
  pipe,
  RED,
  WARM,
  bar,
} from '@/scene/moonBaseParts.ts';
import { bell, both, box, crumpled, lathe, paint, type Triple } from '@/scene/parts/craft.ts';

/**
 * The ships that land at the Moon base, in m: x up from the ground on which their legs stand, and their doors look
 * along +z.
 *
 * The cargo Starship has the hull, the black bays with four legs, the lamps and the dark ring of small engines of the
 * lunar Starship in NASA's and SpaceX's picture of November 2024 ("NASA, SpaceX Illustrate Key Moments of Artemis Lunar
 * Lander Mission"), 9 m wide and 52.1 m high (NASA OIG, report IG-26-004). NASA wants such a cargo version to bring the
 * pressurised rover and a habitat (nasa.gov, "NASA Plans to Assign Missions for Two Future Artemis Cargo Landers",
 * 2024). Its door, which is also the lift, is made up: nobody has published one.
 *
 * Blue Moon Mark 1 is 8.05 m high and 3.08 m wide and lands 3 t, and Mark 2 is 16 m high and 7 m wide: Wikipedia, "Blue
 * Moon (spacecraft)", and blueorigin.com, "Blue Moon Mark 1".
 */

const R = STARSHIP.wide / 2;
const FEET = LEGS.moon;
/** The door of the cargo hold: its lower and upper edge above the ground, and half of its angle around the hull. */
export const DOOR = { low: 27, high: 36, half: 0.73 } as const;
/** How far the floor of the hold and of the open door is from the axis, where the hinge is. */
export const HINGE = R * Math.cos(DOOR.half);

const tint = (color: Triple, share: number): Triple => [
  color[0] * share,
  color[1] * share,
  color[2] * share,
];

/** Part of a round hull between two heights, with a radius at each, and between two angles from +z over +y. */
export function shell(
  [low, high]: readonly [number, number],
  [below, above]: readonly [number, number],
  [from, to]: readonly [number, number],
  steps: number,
  color: Triple | ((step: number) => Triple),
): BufferGeometry {
  const places: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const slope = (below - above) / (high - low);
  const far = Math.hypot(1, slope);
  for (let i = 0; i < steps; i++) {
    const [a, b] = [from + ((to - from) * i) / steps, from + ((to - from) * (i + 1)) / steps];
    const place = (x: number, r: number, angle: number) => {
      places.push(x, r * Math.sin(angle), r * Math.cos(angle));
      normals.push(slope / far, Math.sin(angle) / far, Math.cos(angle) / far);
    };
    place(low, below, a);
    place(high, above, a);
    place(low, below, b);
    place(low, below, b);
    place(high, above, a);
    place(high, above, b);
    const c = typeof color === 'function' ? color(i) : color;
    for (let k = 0; k < 6; k++) colors.push(...c);
  }
  const geometry = new Geometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}
const ALL = [0, 2 * Math.PI] as const;

/** Half the width of the hull at a height above the ground: straight, and then a slender nose. */
function widthAt(x: number): number {
  const nose = FEET + 36.5;
  if (x <= nose) return R;
  const s = (x - nose) / (FEET + STARSHIP.ship - nose);
  return R * Math.max(0.03, Math.sqrt(Math.max(0, 1 - s ** 1.75)) * (1 - 0.12 * s));
}

/** Rings of steel sheet of 1.8 m, painted white. No two of them look quite the same. */
function hull(detail: boolean, open: boolean): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const sides = detail ? 28 : 16;
  const high = detail ? 1.83 : 3.9;
  const top = FEET + STARSHIP.ship;
  let ring = 0;
  for (let x = FEET + 1.6; x < top - 0.05; ring++) {
    const [low, wanted] = [x, Math.min(top, x + high)];
    // The rings end where the door does.
    const next =
      open && low < DOOR.low && wanted > DOOR.low
        ? DOOR.low
        : open && low < DOOR.high && wanted > DOOR.high
          ? DOOR.high
          : wanted;
    const tone = 0.95 + 0.07 * chance(ring);
    const color = (i: number): Triple =>
      tint(PALE, tone * (0.985 + 0.03 * chance(ring * 31 + Math.floor(i / 4))));
    const doorway = open && low >= DOOR.low - 0.01 && next <= DOOR.high + 0.01;
    const around = doorway ? ([DOOR.half, 2 * Math.PI - DOOR.half] as const) : ALL;
    parts.push(shell([low, next], [widthAt(low), widthAt(next)], around, sides, color));
    // The weld between two rings, at every second one.
    if (detail && ring % 2 && next < FEET + 37) {
      parts.push(shell([next - 0.07, next + 0.07], [R + 0.03, R + 0.03], around, sides, GREY));
    }
    x = next;
  }
  return parts;
}

const LEG_ANGLES = [0.25, 0.75, 1.25, 1.75].map((share) => share * Math.PI);

function legs(): BufferGeometry[] {
  return LEG_ANGLES.flatMap((angle) => {
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const at = (x: number, r: number, aside = 0): Triple => [
      x,
      r * sin + aside * cos,
      r * cos - aside * sin,
    ];
    return [
      bar(at(FEET + 7.4, R + 0.1), at(0.5, R + 3.7), 0.62, DARK),
      ...both((side) => [bar(at(FEET + 0.9, R - 0.4, side * 2.3), at(1.6, R + 3.3), 0.34, DARK)]),
      bar(at(1.5, R + 3.4), at(0.35, R + 3.8), 0.8, GREY),
      pipe('x', 0.3, 2.3, at(0.15, R + 3.8), GREY, 10),
      // The dark bay from which it folded out.
      shell([FEET + 1.4, FEET + 8.6], [R + 0.05, R + 0.05], [angle - 0.34, angle + 0.34], 4, BLACK),
    ];
  });
}

/** Small letters and flags that are only seen from close by. */
function marks(): BufferGeometry[] {
  const on = (x: number, high: number, angle: number, half: number, color: Triple) =>
    shell([x, x + high], [R + 0.07, R + 0.07], [angle - half, angle + half], 2, color);
  return both((side) => {
    const angle = Math.PI / 2 + (side * Math.PI) / 2 + 1.35 * side;
    return [
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => on(41 - 0.24 * i, 0.24, angle, 0.34, i % 2 ? PALE : RED)),
      on(40.26, 0.98, angle - 0.2, 0.13, NAVY),
      // A lamp over each side, as in the pictures.
      on(12.2, 0.3, angle, 0.09, COLD),
      on(37.2, 0.3, angle, 0.09, COLD),
    ];
  });
}

/** The floor, walls and lamps that can be seen through the open door. */
function hold(): BufferGeometry[] {
  const { low, high, half } = DOOR;
  const inside = R - 0.3;
  return [
    shell([low, high], [inside, inside], [half, 2 * Math.PI - half], 14, [0.3, 0.31, 0.34]),
    pipe('x', 0.3, 2 * inside, [low - 0.05, 0, 0], [0.34, 0.35, 0.38], 20),
    pipe('x', 0.3, 2 * inside, [high + 0.05, 0, 0], [0.3, 0.3, 0.33], 20),
    ...both((side) => [
      box([6.6, 0.16, 0.16], [(low + high) / 2, side * 2.5, 2.9], WARM),
      box([0.12, 0.3, 4.4], [high - 0.25, side * 1.6, 0], WARM),
    ]),
    // The rails on which the lift goes down.
    ...both((side) => [
      box([low - 1.2, 0.24, 0.3], [low / 2 + 1.1, side * 2.4, HINGE + 0.55], GREY),
    ]),
  ];
}

/** @param kind with a door for cargo, or a plain one that is only seen from far away */
export function cargoShip(kind: 'near' | 'far'): BufferGeometry[] {
  const near = kind === 'near';
  const band = FEET + 30.2;
  const sides = near ? 28 : 16;
  const engines = near
    ? [0, 1, 2].flatMap((i) => {
        const a = (i * 2 * Math.PI) / 3;
        const b = a + Math.PI / 3;
        return [
          bell(FEET + 1.5, FEET - 0.2, 1.3, [0.3, 0.28, 0.27], 10).translate(
            0,
            1 * Math.sin(a),
            1 * Math.cos(a),
          ),
          bell(FEET + 1.6, FEET - 0.7, 2.3, [0.3, 0.28, 0.27], 12).translate(
            0,
            2.75 * Math.sin(b),
            2.75 * Math.cos(b),
          ),
        ];
      })
    : [];
  return [
    ...hull(near, near),
    ...legs(),
    ...engines,
    // Without paint near the engines.
    shell([FEET, FEET + 1.6], [R, R], ALL, sides, BLACK),
    pipe('x', 0.1, 2 * R - 0.1, [FEET + 1.5, 0, 0], DARK, sides),
    // The engines for the last metres sit high on the sides, so that they blow away less dust.
    ...(near
      ? [0, 1, 2, 3].flatMap((k) => {
          const middle = Math.PI / 4 + (k * Math.PI) / 2;
          return [
            shell(
              [band - 4.6, band - 2.3],
              [R + 0.06, R + 0.06],
              [middle - 0.5, middle + 0.5],
              6,
              BLACK,
            ),
            ...[-0.3, 0, 0.3].map((off) =>
              shell(
                [band - 4.2, band - 2.7],
                [R + 0.1, R + 0.1],
                [middle + off - 0.09, middle + off + 0.09],
                2,
                [0.24, 0.23, 0.25],
              ),
            ),
          ];
        })
      : [shell([band - 4.6, band - 2.3], [R + 0.06, R + 0.06], ALL, sides, BLACK)]),
    ...(near ? [...hold(), ...marks()] : []),
    // The port at the very top is only open where a capsule docks.
    lathe(
      [
        [FEET + STARSHIP.ship - 1.2, 0.95],
        [FEET + STARSHIP.ship - 0.3, 0.8],
        [FEET + STARSHIP.ship - 0.2, 0],
      ],
      GREY,
      12,
    ),
    // A row of lamps below the nose, by which the ship is found from far away.
    ...[0, 1, 2, 3].map((k) =>
      shell(
        [FEET + 37.6, FEET + 38.1],
        [R + 0.06, R + 0.02],
        [k * 1.571 - 0.12, k * 1.571 + 0.12],
        1,
        COLD,
      ),
    ),
  ];
}

/** The door, which folds down and is the lift then. Its hinge is at the origin, and closed it goes up from there. */
export function shipLift(): BufferGeometry[] {
  const { low, high, half } = DOOR;
  const long = high - low;
  const wide = 2 * R * Math.sin(half);
  return [
    shell([0, long], [R, R], [-half, half], 8, tint(PALE, 0.98)).translate(0, 0, -HINGE),
    box([long, wide - 0.2, 0.22], [long / 2, 0, 0], [0.42, 0.43, 0.47]),
    ...[0.12, 0.5, 0.88].map((s) => box([0.3, wide - 0.4, 0.3], [long * s, 0, 0.3], GREY)),
    // Rails along both edges, with lamps at their ends.
    ...both((side) => [
      box([long, 0.12, 0.12], [long / 2, side * (wide / 2 - 0.1), -1.05], GREY),
      ...[0.02, 0.35, 0.68, 0.99].map((s) =>
        box([0.12, 0.12, 1.05], [long * s, side * (wide / 2 - 0.1), -0.55], GREY),
      ),
      box([0.3, 0.3, 0.2], [long - 0.2, side * (wide / 2 - 0.1), -1.2], WARM),
      // Two arms reach back to the rails on the hull.
      box([0.5, 0.4, 0.8], [0.1, side * 2.4, 0.35], DARK),
    ]),
  ];
}

/** Methane without air: clear, violet and faint, and wider than it is anywhere near the Earth. */
export const SHIP_FIRE: Fire = {
  ...{ at: FEET - 0.6, width: 5.4, length: 78, color: [0.62, 0.6, 1] },
  ...{ spread: 1.1, unbound: 1.2, light: 1.35 },
};
/** The ring of small engines, around the hull. */
export const RING_FIRE: Fire = {
  ...{ at: FEET + 26.4, width: 10.4, length: 44, color: [0.6, 0.62, 1] },
  ...{ spread: 0.7, unbound: 0.5, light: 0.8 },
};
/** Hydrogen gives hardly any light. */
export const BLUE_MOON_FIRE: Fire = {
  ...{ at: 1.3, width: 1.5, length: 26, color: [0.55, 0.72, 1] },
  ...{ spread: 1.6, unbound: 1.5, light: 1.1 },
};

/** Blue Moon Mark 1, a lander for cargo without a crew. What it brings stands on top. */
export function blueMoonOne(): BufferGeometry[] {
  const leg = (angle: number): BufferGeometry[] =>
    moved(
      [
        bar([3.6, 0, 1.35], [0.25, 0, 2.7], 0.2, PALE),
        ...both((side) => [bar([1.7, side * 0.9, 1.05], [0.6, 0, 2.55], 0.12, GREY)]),
        pipe('x', 0.12, 0.95, [0.06, 0, 2.75], GREY, 10),
      ],
      [0, 0, 0],
      angle,
    );
  return [
    bell(1.75, 0.75, 0.95, [0.35, 0.3, 0.27], 10),
    // The tank for oxygen, and the wider one for hydrogen above it.
    crumpled(
      lathe(
        [
          [1.6, 0.3],
          [1.75, 0.95],
          [2.2, 1.32],
          [3, 1.4],
          [3.5, 1.2],
        ],
        FOIL,
        14,
      ),
      1.1,
      0.25,
      0.14,
    ),
    crumpled(
      lathe(
        [
          [3.4, 1.15],
          [3.7, 1.5],
          [6.9, 1.54],
          [7.15, 1.42],
        ],
        [0.8, 0.82, 0.87],
        16,
      ),
      1.8,
      0.1,
      0.06,
    ),
    ...[4.5, 5.6].map((x) => shell([x, x + 0.08], [1.57, 1.57], ALL, 16, GREY)),
    // Radiators and solar cells around the tank.
    ...[0, 1, 2, 3].flatMap((k) =>
      moved(
        cells(2.4, 1.15, 4, 2).map((part) => part.translate(5.4, 0, 1.6)),
        [0, 0, 0],
        90 * k + 45,
      ),
    ),
    ...[0, 90, 180, 270].flatMap(leg),
    pipe('x', 0.2, 3.1, [7.25, 0, 0], [0.45, 0.46, 0.5], 14),
    ...[0, 1, 2, 3, 4, 5].map((k) => {
      const a = (k * Math.PI) / 3;
      return pipe('x', 0.6, 0.07, [7.6, 1.45 * Math.sin(a), 1.45 * Math.cos(a)], GREY, 4);
    }),
    // Two small cranes that let the cargo down.
    ...both((side) => [
      bar([7.3, side * 1.3, 0.9], [8.05, side * 1.3, 1.9], 0.1, PALE),
      box([0.16, 0.2, 0.1], [4.2, side * 0.6, 1.56], COLD),
    ]),
  ];
}

/** Blue Moon Mark 2: the cabin is low above the ground, below a wide tank for hydrogen. */
export function blueMoonTwo(): BufferGeometry[] {
  const window = lamp(1.15, 0.95, 0.6);
  return [
    ...[0, 1, 2].map((i) => {
      const a = (i * 2 * Math.PI) / 3;
      return bell(1.9, 0.9, 0.95, [0.34, 0.3, 0.27], 10).translate(
        0,
        1.6 * Math.sin(a),
        1.6 * Math.cos(a),
      );
    }),
    pipe('x', 0.6, 5.4, [2, 0, 0], DARK, 18),
    crumpled(
      lathe(
        [
          [2.2, 1.7],
          [2.4, 2.3],
          [5.2, 2.35],
          [5.5, 1.9],
        ],
        PALE,
        18,
      ),
      1.8,
      0.06,
      0.05,
    ),
    crumpled(
      lathe(
        [
          [5.4, 2.4],
          [5.9, 3.35],
          [6.8, 3.5],
          [13.2, 3.5],
          [14.4, 3.1],
          [15.3, 2],
          [15.7, 0.9],
          [16, 0],
        ],
        [0.83, 0.85, 0.9],
        20,
      ),
      3,
      0.06,
      0.05,
    ),
    ...[7.4, 9.4, 11.4, 13].map((x) => shell([x, x + 0.1], [3.56, 3.56], ALL, 20, GREY)),
    shell([9.6, 11.2], [3.55, 3.55], [-0.35, 0.35], 4, NAVY),
    // Windows and a hatch with a short ladder.
    ...[-0.75, 0.75, 2.4, 3.9].map((a) =>
      shell([3.7, 4.4], [2.4, 2.4], [a - 0.16, a + 0.16], 2, window),
    ),
    shell([2.5, 4.6], [2.4, 2.4], [-0.26, 0.26], 2, GREY),
    ...both((side) => [bar([2.5, side * 0.35, 2.5], [0.1, side * 0.35, 3.3], 0.09, PALE)]),
    ...[0.5, 1, 1.5, 2].map((x) => box([0.06, 0.7, 0.06], [x, 0, 3.34 - 0.33 * x], PALE)),
    ...[45, 135, 225, 315].flatMap((angle) =>
      moved(
        [
          bar([5.6, 0, 2.6], [0.3, 0, 4.9], 0.3, PALE),
          ...both((side) => [bar([2.2, side * 1.5, 2], [0.9, 0, 4.7], 0.18, GREY)]),
          pipe('x', 0.16, 1.5, [0.08, 0, 4.95], GREY, 10),
        ],
        [0, 0, 0],
        angle,
      ),
    ),
    // Radiators and solar cells stick out like wings.
    ...both((side) =>
      moved(cells(4.6, 2.6, 5, 3), [9.5, side * 4.9, 0], 0).concat([
        bar([9.5, side * 3.4, 0], [9.5, side * 3.7, 0], 0.2, GREY),
      ]),
    ),
  ];
}

/**
 * Dust that the engines blow away: without air it flies out flat, in long streaks, a few degrees above the ground. The
 * sheet is a very flat cone, so that it can sink into the ground from its middle outwards when the engines stop.
 */
export function dustSheet(radius: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const rays = 60;
  for (let i = 0; i < rays; i++) {
    const a = ((i + 0.5 * chance(i)) * 2 * Math.PI) / rays;
    const half = (0.028 + 0.05 * chance(i * 3)) * 1.1;
    const [near, far] = [
      radius * (0.07 + 0.12 * chance(i * 5)),
      radius * (0.5 + 0.5 * chance(i * 7)),
    ];
    const tone = 0.42 + 0.3 * chance(i * 11);
    const at = (r: number, angle: number): Triple => [
      0.06 + 0.022 * r,
      r * Math.sin(angle),
      r * Math.cos(angle),
    ];
    const middle = near + (far - near) * 0.45;
    const geometry = new Geometry();
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(
        [
          ...[at(near, a), at(middle, a + half), at(middle, a - half)],
          ...[at(far, a), at(middle, a - half), at(middle, a + half)],
        ].flat(),
        3,
      ),
    );
    geometry.computeVertexNormals();
    parts.push(paint(geometry, onGround(tone, tone * 0.98, tone * 0.95), [0, 0, 0]));
  }
  return parts;
}
