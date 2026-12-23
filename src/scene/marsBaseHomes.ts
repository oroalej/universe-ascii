import { type BufferGeometry, IcosahedronGeometry, Vector3 } from 'three';
import {
  ball,
  bar,
  drum,
  GLASS,
  GREY,
  LAMP,
  ORANGE,
  WARM,
  WHITE,
} from '@/scene/marsBaseMachines.ts';
import { chance, DUST, dusty } from '@/scene/marsBasePieces.ts';
import {
  both,
  box,
  crumpled,
  lathe,
  paint,
  sheet,
  SILVER,
  type Triple,
} from '@/scene/parts/craft.ts';

/**
 * Where people live on Mars, in m: x up, z along the longest side.
 *
 * SpaceX says that the first people prepare landing surfaces, set up power and build habitats (spacex.com, "Mars"), and
 * its pictures of a later city show domes with green and lights in them, roads and pads with ships. "Life in glass domes
 * at first" is how E. Musk put it (November 2020). Soil on top of the first homes keeps radiation out, as in most
 * studies of NASA. The shapes and sizes here are made up.
 */

const SOIL: Triple = [0.3, 0.12, 0.058];
const PAVED: Triple = [0.3, 0.21, 0.17];
const LINE: Triple = [0.75, 0.72, 0.68];
const LEAF: Triple = [0.1, 0.5, 0.1];
const LEAF_TOO: Triple = [0.3, 0.72, 0.14];

const shaded = (color: Triple, shade: number): Triple => [
  color[0] * shade,
  color[1] * shade,
  color[2] * shade,
];

/** A home of 15 m, lying on its side, on the wheels on which it came. Its doors are at both ends. */
export const home = (): BufferGeometry[] => {
  const hull = lathe(
    [
      [-7.6, 0],
      [-7.6, 1.5],
      [-7, 2.5],
      [-6, 2.8],
      [6, 2.8],
      [7, 2.5],
      [7.6, 1.5],
      [7.6, 0],
    ],
    WHITE,
    16,
  );
  hull.rotateY(-Math.PI / 2).translate(3.5, 0, 0);
  return dusty(
    [
      hull,
      ...[-5, -1.7, 1.7, 5].map((z) => drum([3.5, 0, z - 0.15], [3.5, 0, z + 0.15], 0.1, GREY, 4)),
      ...both((end) => [
        // Airlocks, with a lit window in the door.
        box([2.6, 2.2, 2.2], [2.2, 0, end * 8.4], SILVER),
        box([1.9, 1.1, 0.1], [2, 0, end * 9.55], GREY),
        box([0.4, 0.5, 0.06], [2.5, 0, end * 9.63], LAMP),
        box([0.14, 1.8, 0.14], [3.6, 0, end * 9.5], LAMP),
        ...both((side) => [
          drum(
            [0.6, side * 2 - 0.3, end * 5],
            [0.6, side * 2 + 0.3, end * 5],
            1.2,
            [0.06, 0.06, 0.07],
            8,
          ),
        ]),
      ]),
      box([0.5, 3, 13], [0.9, 0, 0], GREY),
      // Windows, which the soil leaves open.
      ...both((side) => [-4, 0, 4].map((z) => box([0.8, 0.2, 1.4], [3.9, side * 2.76, z], WARM))),
    ],
    3,
    0.5,
  );
};

/** Soil on top of a home, which excavators pile up. Only its ends with the doors stay free. */
export function soilCover(long: number): BufferGeometry[] {
  const steps = 7;
  const arc = 10;
  const parts: BufferGeometry[] = [];
  const at = (i: number, k: number): Triple => {
    const a = (k / arc) * Math.PI;
    const z = (i / steps - 0.5) * long;
    // It is highest in the middle, and uneven.
    const uneven = 1 + 0.05 * Math.sin(3.1 * i + 2.3 * k) - 0.05 * Math.abs(i / steps - 0.5);
    return [7.6 * Math.sin(a) ** 0.85 * uneven - 0.4, 8.4 * Math.cos(a) * uneven, z];
  };
  /** Where the wall of the home comes out of the soil. */
  const wall = (end: 1 | -1, k: number): Triple => {
    const a = (k / arc) * Math.PI;
    return [
      3.5 + 2.75 * Math.sin(a) - 2.9 * (1 - Math.sin(a)),
      2.75 * Math.cos(a),
      end * (long / 2 + 1.9),
    ];
  };
  const patch = (corners: readonly Triple[], seed: number) =>
    parts.push(sheet(corners, shaded(SOIL, 0.8 + 0.36 * chance(seed))));
  for (let k = 0; k < arc; k++) {
    for (let i = 0; i < steps; i++)
      patch([at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], 9 * i + k);
    patch([wall(-1, k), at(0, k), at(0, k + 1), wall(-1, k + 1)], 90 + k);
    patch([at(steps, k), wall(1, k), wall(1, k + 1), at(steps, k + 1)], 120 + k);
  }
  return parts;
}

/** The room between the homes, with windows all around it. */
export const node = (): BufferGeometry[] =>
  dusty(
    [
      drum([-0.6, 0, 0], [4.4, 0, 0], 9, WHITE, 14),
      ...Array.from({ length: 14 }, (_, i) => {
        const a = ((i + 0.5) * Math.PI) / 7;
        return box([1.3, 1.2, 0.2], [0, 0, 4.42], i % 7 === 3 ? LAMP : WARM)
          .rotateX(-a)
          .translate(3, 0, 0);
      }),
      drum([4.4, 0, 0], [6.6, 0, 0], [9, 4], [0.75, 0.76, 0.8], 14),
      drum([6.6, 0, 0], [7.5, 0, 0], [3.4, 1.6], GLASS, 10),
      bar([7.4, 0, 0], [13, 0, 0], 0.2, SILVER),
      box([0.4, 0.4, 0.4], [13, 0, 0], [5, 0.5, 0.3]),
    ],
    3,
    0.5,
  );

/** A tunnel of clear foil that is blown up, with plants in rows. The light in it is that of lamps, pink and white. */
export function greenhouse(long: number, wide: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const r = wide / 2;
  const ribs = Math.round(long / 3);
  const arc = 8;
  const at = (z: number, k: number, grow = 1): Triple => {
    const a = (k / arc) * Math.PI;
    return [r * 1.05 * Math.sin(a) * grow + 0.4, r * Math.cos(a) * grow, z];
  };
  for (let i = 0; i <= ribs; i++) {
    const z = (i * long) / ribs - long / 2;
    for (let k = 0; k < arc; k++) {
      parts.push(bar(at(z, k), at(z, k + 1), 0.24, WHITE, 3));
      // Between the ribs, foil that shines here and there. What is behind it shows in between.
      if (i < ribs && (i + k) % 3 === 0) {
        const next = z + long / ribs;
        parts.push(
          sheet([at(z, k), at(next, k), at(next, k + 1), at(z, k + 1)], [0.6, 0.78, 0.72]),
        );
      }
    }
  }
  for (const y of [-0.55, 0, 0.55]) {
    for (let i = 0; i < ribs * 1.5; i++) {
      const z = ((i + 0.5) * long) / (ribs * 1.5) - long / 2;
      const high = 1 + 1.2 * chance(i + 50 * y);
      parts.push(box([high, 1.3, 1.6], [0.6 + high / 2, y * r, z], i % 2 ? LEAF : LEAF_TOO));
    }
  }
  parts.push(
    box([1, wide + 1, long + 0.6], [0.1, 0, 0], shaded(WHITE, 0.7)),
    ...[-0.4, 0.4].map((y) => box([0.12, 0.2, long * 0.96], [r * 0.9, y * r, 0], [4.5, 1.6, 3.6])),
    ...both((end) => [
      sheet(
        [...Array.from({ length: arc + 1 }, (_, k) => at((end * long) / 2, k))],
        shaded(WHITE, 0.8),
      ),
      box([2.4, 2, 2.4], [1.5, 0, end * (long / 2 + 1.2)], SILVER),
      box([0.16, 1.4, 0.16], [2.8, 0, end * (long / 2 + 2.4)], LAMP),
    ]),
  );
  return parts;
}

/** A level pad for landings: ground that was melted or pressed hard, with a wall of soil around it. */
export function pad(radius: number, sides = 28): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const at = (r: number, i: number, x: number): Triple => {
    const a = (i * 2 * Math.PI) / sides;
    return [x, r * Math.sin(a), r * Math.cos(a)];
  };
  const ring = (
    from: readonly [number, number],
    to: readonly [number, number],
    color: Triple,
    speckle = 0.14,
  ) => {
    for (let i = 0; i < sides; i++) {
      parts.push(
        sheet(
          [
            at(from[0], i, from[1]),
            at(from[0], i + 1, from[1]),
            at(to[0], i + 1, to[1]),
            at(to[0], i, to[1]),
          ],
          shaded(color, 1 - speckle / 2 + speckle * chance(7 * i + from[0])),
        ),
      );
    }
  };
  ring([radius, -0.4], [radius, 0.36], PAVED);
  ring([radius, 0.36], [radius * 0.94, 0.38], LINE, 0.05);
  ring([radius * 0.94, 0.38], [radius * 0.5, 0.38], PAVED);
  ring([radius * 0.5, 0.38], [radius * 0.45, 0.38], LINE, 0.05);
  ring([radius * 0.45, 0.38], [0.01, 0.38], shaded(PAVED, 0.7));
  return parts;
}

/** The wall around it, which stops stones that the engines blow away. It leaves a gap for the road, at +z. */
export function rim(radius: number, high: number, sides = 30): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const at = (r: number, i: number, x: number): Triple => {
    const a = ((i + 1.5) * 2 * Math.PI) / sides;
    return [x * (1 + 0.16 * Math.sin(5 * i)), r * Math.sin(a), r * Math.cos(a)];
  };
  for (let i = 0; i < sides - 3; i++) {
    const shade = 0.84 + 0.32 * chance(i + radius);
    parts.push(
      sheet(
        [
          at(radius - high * 1.4, i, -0.4),
          at(radius - high * 1.4, i + 1, -0.4),
          at(radius, i + 1, high),
          at(radius, i, high),
        ],
        shaded(SOIL, shade),
      ),
      sheet(
        [
          at(radius, i, high),
          at(radius, i + 1, high),
          at(radius + high * 1.7, i + 1, -0.4),
          at(radius + high * 1.7, i, -0.4),
        ],
        shaded(SOIL, shade * 0.95),
      ),
    );
  }
  return parts;
}

/** Hard ground for driving, along z from 0, with light lines at its sides. */
export function road(long: number, wide: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const count = Math.max(1, Math.round(long / 14));
  const h = wide / 2;
  const strip = (y: number, y2: number, z: number, next: number, x: number, color: Triple) =>
    sheet(
      [
        [x, y, z],
        [x, y2, z],
        [x, y2, next],
        [x, y, next],
      ],
      color,
    );
  for (let i = 0; i < count; i++) {
    const [z, next] = [(i * long) / count, ((i + 1) * long) / count];
    parts.push(strip(-h, h, z, next, 0.34, shaded(PAVED, 0.9 + 0.2 * chance(i + long))));
    parts.push(strip(-0.2, 0.2, z + 2, next - 5, 0.38, LINE));
  }
  parts.push(
    ...both((side) => [strip(side * h, side * (h + 0.9), 0, long, 0.2, shaded(SOIL, 1.1))]),
  );
  return parts;
}

/** A lamp on a pole, whose foot is at the origin. */
export const lamp = (high = 7): BufferGeometry[] => [
  bar([-0.4, 0, 0], [high, 0, 0], 0.22, SILVER),
  bar([high, 0, 0], [high + 0.3, 0, 1.6], 0.18, SILVER, 3),
  box([0.18, 0.5, 1.1], [high + 0.25, 0, 1.6], LAMP),
];

/** A wall around x, without a floor and a roof. */
const wall = (x: number, high: number, wide: number, color: Triple, sides = 9): BufferGeometry =>
  bar([x, 0, 0], [x + high, 0, 0], wide, color, sides);

/** A round house with floors, as they stand in the domes. */
const house = (wide: number, floors: number, seed: number): BufferGeometry[] =>
  Array.from({ length: floors }, (_, i) => {
    const w = wide * (1 - 0.12 * i);
    const x = 0.4 + i * 3.4;
    return [
      wall(x, 2.2, w, WHITE),
      wall(x + 2.2, 0.9, w * 0.94, chance(seed + i) < 0.75 ? WARM : LAMP),
      lathe(
        [
          [x + 3, w * 0.55],
          [x + 3.5, 0.001],
        ],
        [0.78, 0.8, 0.84],
        9,
      ),
    ];
  }).flat();

const tree = (high: number, seed: number): BufferGeometry[] => [
  bar([0, 0, 0], [high * 0.5, 0, 0], 0.4, [0.3, 0.18, 0.09], 3),
  crumpled(
    ball(
      high * 0.75,
      [high * 0.66, 0, 0],
      shaded(chance(seed) < 0.5 ? LEAF : LEAF_TOO, 0.8 + 0.5 * chance(seed + 3)),
      5,
    ),
    9,
    0.3,
    0.3,
  ),
];

/** What is in a dome: grass, ways, houses with lights, trees and water. */
export function garden(radius: number, seed: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const sides = 24;
  const at = (r: number, i: number, x: number): Triple => {
    const a = (i * 2 * Math.PI) / sides;
    return [x, r * Math.sin(a), r * Math.cos(a)];
  };
  const rings = [1, 0.74, 0.68, 0.36, 0.3, 0.001];
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let i = 0; i < sides; i++) {
      const way = k === 1 || k === 3 || i % 6 === 0;
      const color = way
        ? ([0.62, 0.5, 0.4] as Triple)
        : i % 5 === 2 && k === 2
          ? ([0.12, 0.4, 0.7] as Triple)
          : chance(i + 40 * k + seed) < 0.5
            ? LEAF
            : LEAF_TOO;
      parts.push(
        sheet(
          [
            at(radius * rings[k], i, 0.6),
            at(radius * rings[k], i + 1, 0.6),
            at(radius * rings[k + 1], i + 1, 0.62),
            at(radius * rings[k + 1], i, 0.62),
          ],
          shaded(color, 0.8 + 0.4 * chance(i + 3 * k)),
        ),
      );
    }
  }
  const middle = Math.max(2, Math.round(radius / 11));
  parts.push(...house(radius * 0.3, middle, seed));
  const around = Math.round(radius / 7);
  for (let i = 0; i < around; i++) {
    const a = ((i + 0.3 * chance(seed + i)) * 2 * Math.PI) / around;
    const r = radius * (0.5 + 0.06 * chance(seed + 9 * i));
    const floors = 1 + Math.floor(2.4 * chance(seed + 5 * i));
    parts.push(
      ...house(radius * 0.17, floors, seed + i).map((part) =>
        part.translate(0, r * Math.sin(a), r * Math.cos(a)),
      ),
    );
  }
  for (let i = 0; i < radius * 0.5; i++) {
    const a = 2.4 * i + seed;
    const r = radius * (i % 3 ? 0.86 : 0.6) * (0.92 + 0.1 * chance(i + seed));
    parts.push(
      ...tree(3 + 4 * chance(i + 2 * seed), i).map((part) =>
        part.translate(0.5, r * Math.sin(a), r * Math.cos(a)),
      ),
    );
  }
  return parts;
}

/** The glass of a dome in its frame. Some of the glass shines with the sky, and through the rest one can see inside. */
export function glassDome(
  radius: number,
  low: number,
  fine: number,
  seed: number,
): BufferGeometry[] {
  const ball = new IcosahedronGeometry(radius, fine);
  const at = ball.getAttribute('position');
  const parts: BufferGeometry[] = [];
  const corner = (i: number) => new Vector3(at.getY(i), at.getX(i), at.getZ(i));
  const triple = (v: Vector3): Triple => [v.x, v.y, v.z];
  for (let i = 0; i < at.count; i += 3) {
    const corners = [corner(i), corner(i + 1), corner(i + 2)];
    const middle = new Vector3().add(corners[0]).add(corners[1]).add(corners[2]).divideScalar(3);
    if (middle.x < low) continue;
    for (const place of corners) {
      // The lowest row ends on the ring that carries it.
      if (place.x < low) {
        const wide = Math.sqrt(radius ** 2 - low ** 2) / Math.hypot(place.y, place.z);
        place.set(low, place.y * wide, place.z * wide);
      }
    }
    const inner = corners.map((place) => place.clone().lerp(middle, 0.17));
    corners.forEach((place, k) => {
      const next = (k + 1) % 3;
      parts.push(
        sheet(
          [triple(place), triple(corners[next]), triple(inner[next]), triple(inner[k])],
          [0.86, 0.87, 0.9],
        ),
      );
    });
    const up = middle.x / radius;
    // Seen from the ground, the upper part is a mirror for the sky, and the lower one is clear.
    if (chance(i + seed) < 0.16 + 0.62 * up) {
      const shade = 0.75 + 0.5 * chance(i + 7 * seed);
      parts.push(sheet(inner.map(triple), shaded([0.5, 0.68, 0.8], shade)));
    }
  }
  return parts.map((part) => part.translate(-low + 1.4, 0, 0));
}

/** The wall on which a dome stands, with doors and lamps. */
export function domeFoot(wide: number): BufferGeometry[] {
  const sides = 24;
  return [
    ...Array.from({ length: sides }, (_, i) => {
      const [a, b] = [(i * 2 * Math.PI) / sides, ((i + 1) * 2 * Math.PI) / sides];
      const on = (r: number, angle: number, x: number): Triple => [
        x,
        r * Math.sin(angle),
        r * Math.cos(angle),
      ];
      return [
        sheet(
          [
            on(wide + 0.6, a, 1.6),
            on(wide + 0.6, b, 1.6),
            on(wide + 2.4, b, -0.6),
            on(wide + 2.4, a, -0.6),
          ],
          i % 2 ? shaded(WHITE, 0.9) : shaded(WHITE, 0.72),
        ),
        sheet(
          [
            on(wide + 0.6, a, 1.6),
            on(wide + 0.6, b, 1.6),
            on(wide - 1, b, 1.6),
            on(wide - 1, a, 1.6),
          ],
          WHITE,
        ),
        ...(i % 3
          ? []
          : [
              paint(box([0.7, 1.4, 0.5], [0, 0, 0], LAMP), LAMP, [0, 0, 0])
                .rotateX(-(a + b) / 2)
                .translate(
                  1.1,
                  (wide + 1.5) * Math.sin((a + b) / 2),
                  (wide + 1.5) * Math.cos((a + b) / 2),
                ),
            ]),
      ];
    }).flat(),
    ...[0, 1, 2, 3].flatMap((i) => {
      const a = (i * Math.PI) / 2;
      return [
        box([4, 4.4, 9], [1.5, 0, wide + 4], WHITE).rotateX(-a),
        box([0.5, 4.5, 9.1], [3, 0, wide + 4], ORANGE).rotateX(-a),
        box([2.2, 2.6, 0.2], [1.5, 0, wide + 8.6], WARM).rotateX(-a),
      ];
    }),
  ];
}

/** A covered way between two houses, along z from 0, with soil on its sides and lit windows. */
export function tunnel(long: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const count = Math.max(2, Math.round(long / 11));
  const profile = [
    [-0.4, 4.6],
    [2.1, 2.7],
    [3, 2.4],
    [4, 1],
    [4, -1],
    [3, -2.4],
    [2.1, -2.7],
    [-0.4, -4.6],
  ] as const;
  for (let i = 0; i < count; i++) {
    const [z, next] = [(i * long) / count, ((i + 1) * long) / count];
    for (let k = 0; k + 1 < profile.length; k++) {
      const [[x, y], [x2, y2]] = [profile[k], profile[k + 1]];
      const soil = k === 0 || k === 6;
      const lit = (k === 1 || k === 5) && i % 2 === 0;
      const color = soil
        ? shaded(SOIL, 0.8 + 0.4 * chance(i + k))
        : lit
          ? WARM
          : shaded(WHITE, 0.82 + 0.16 * chance(i + k));
      parts.push(
        sheet(
          [
            [x, y, z],
            [x, y, next],
            [x2, y2, next],
            [x2, y2, z],
          ],
          color,
        ),
      );
    }
  }
  return parts;
}

/** A long greenhouse of the city, along z from 0: green shows through some of its panes. */
export function vault(long: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const count = Math.round(long / 7);
  const arc = 7;
  const at = (k: number, z: number): Triple => {
    const a = (k / arc) * Math.PI;
    return [6.2 * Math.sin(a) - 0.3, 6.6 * Math.cos(a), z];
  };
  for (let i = 0; i < count; i++) {
    const [z, next] = [(i * long) / count, ((i + 1) * long) / count];
    for (let k = 0; k < arc; k++) {
      const seed = 11 * i + k + long;
      const color =
        (i + k) % 2 ? (chance(seed) < 0.5 ? LEAF : LEAF_TOO) : ([0.62, 0.8, 0.76] as Triple);
      parts.push(
        sheet(
          [at(k, z + 0.5), at(k, next), at(k + 1, next), at(k + 1, z + 0.5)],
          shaded(color, 0.8 + 0.4 * chance(seed + 5)),
        ),
        sheet([at(k, z), at(k, z + 0.5), at(k + 1, z + 0.5), at(k + 1, z)], WHITE),
      );
    }
  }
  return parts;
}

/** A round tank for one of the two fuels, on legs, with frost on it. Ships are filled from here. */
export function sphere(wide: number, seed: number): BufferGeometry[] {
  const middle = wide / 2 + 2;
  const profile = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 8) * Math.PI;
    return [middle - (wide / 2) * Math.cos(a), Math.max(0.001, (wide / 2) * Math.sin(a))] as const;
  });
  const frost = 3 + Math.floor(3 * chance(seed));
  return [
    lathe(profile.slice(0, frost + 1), [0.84, 0.92, 1.04], 14),
    lathe(profile.slice(frost), [0.78, 0.79, 0.82], 14),
    ...Array.from({ length: 7 }, (_, i) => {
      const a = (i * 2 * Math.PI) / 7;
      const [y, z] = [(wide / 2) * Math.sin(a), (wide / 2) * Math.cos(a)];
      return bar([-0.6, y, z], [middle, y * 0.98, z * 0.98], 0.7, GREY);
    }),
    lathe(
      [
        [middle - 0.3, wide / 2 + 0.5],
        [middle, wide / 2 + 0.7],
        [middle + 0.3, wide / 2 + 0.5],
      ],
      ORANGE,
      14,
    ),
    bar([wide + 2, 0, 0], [wide + 5, 0, 0], 0.3, GREY),
  ];
}

/** Loose stones next to the way, which lay there before anybody came. */
export function stones(places: readonly (readonly [number, number])[]): BufferGeometry[] {
  return places.map(([y, z], i) => {
    const size = 0.35 + 1.1 * chance(i) ** 3;
    return ball(size, [0, 0, 0], shaded(DUST, 0.45 + 0.4 * chance(i + 60)), 4)
      .scale(0.7, 1 + 0.5 * chance(i + 30), 1)
      .translate(size * 0.16, y, z);
  });
}
